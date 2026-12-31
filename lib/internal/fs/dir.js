'use strict';

const {
  ArrayPrototypePush,
  ArrayPrototypeShift,
  FunctionPrototypeBind,
  ObjectDefineProperties,
  PromisePrototypeThen,
  PromiseReject,
  SafePromiseAllReturnVoid,
  SymbolAsyncDispose,
  SymbolAsyncIterator,
  SymbolDispose,
} = primordials;

const pathModule = require('path');
const binding = internalBinding('fs');
const dirBinding = internalBinding('fs_dir');
const {
  codes: {
    ERR_DIR_CLOSED,
    ERR_DIR_CONCURRENT_OPERATION,
    ERR_INVALID_THIS,
    ERR_MISSING_ARGS,
  },
} = require('internal/errors');

const { FSReqCallback, kUsePromises } = binding;
const { UV_DIRENT_UNKNOWN } = internalBinding('constants').fs;
const {
  promisify,
} = require('internal/util');
const {
  getDirent,
  getOptions,
  getValidatedPath,
  vfsState,
} = require('internal/fs/utils');
const {
  validateFunction,
  validateUint32,
} = require('internal/validators');

const getDirentAsync = promisify(getDirent);

class Dir {
  #handle;
  #path;
  #bufferedEntries = [];
  #closed = false;
  #options;
  #readPromisified;
  #closePromisified;
  #operationQueue = null;
  #handlerQueue = [];

  constructor(handle, path, options) {
    if (handle == null) throw new ERR_MISSING_ARGS('handle');
    this.#handle = handle;
    this.#path = path;
    this.#options = {
      bufferSize: 32,
      ...getOptions(options, {
        encoding: 'utf8',
      }),
    };

    try {
      validateUint32(this.#options.bufferSize, 'options.bufferSize', true);
    } catch (validationError) {
      // Userland won't be able to close handle if we throw, so we close it first
      this.#handle.close();
      throw validationError;
    }

    this.#readPromisified = FunctionPrototypeBind(
      promisify(this.#readImpl), this, false);
    this.#closePromisified = FunctionPrototypeBind(
      promisify(this.close), this);
  }

  get path() {
    if (!(#path in this))
      throw new ERR_INVALID_THIS('Dir');
    return this.#path;
  }

  #processHandlerQueue() {
    while (this.#handlerQueue.length > 0) {
      const handler = ArrayPrototypeShift(this.#handlerQueue);
      const { handle, path } = handler;

      const result = handle.read(
        this.#options.encoding,
        this.#options.bufferSize,
      );

      if (result !== null) {
        this.#processReadResult(path, result);
        if (result.length > 0) {
          ArrayPrototypePush(this.#handlerQueue, handler);
        }
      } else {
        handle.close();
      }

      if (this.#bufferedEntries.length > 0) {
        break;
      }
    }

    return this.#bufferedEntries.length > 0;
  }

  read(callback) {
    return arguments.length === 0 ? this.#readPromisified() : this.#readImpl(true, callback);
  }

  #readImpl(maybeSync, callback) {
    if (this.#closed === true) {
      throw new ERR_DIR_CLOSED();
    }

    if (callback === undefined) {
      return this.#readPromisified();
    }

    validateFunction(callback, 'callback');

    if (this.#operationQueue !== null) {
      ArrayPrototypePush(this.#operationQueue, () => {
        // A queued close may have run before this read. The caller has
        // already returned, so report the error through its callback.
        if (this.#closed) return callback(new ERR_DIR_CLOSED());
        this.#readImpl(maybeSync, callback);
      });
      return;
    }

    if (!this.#options.recursive && this.#bufferedEntries.length > 0) {
      const dirent = ArrayPrototypeShift(this.#bufferedEntries);
      if (maybeSync)
        process.nextTick(callback, null, dirent);
      else
        callback(null, dirent);
      return;
    }

    this.#operationQueue = [];
    const done = (err, dirent) => {
      process.nextTick(() => {
        const queue = this.#operationQueue;
        this.#operationQueue = null;
        for (const op of queue) op();
      });
      callback(err, dirent);
    };

    if (this.#options.recursive) {
      PromisePrototypeThen(this.#readRecursive(),
                           (dirent) => process.nextTick(done, null, dirent),
                           (err) => process.nextTick(done, err));
      return;
    }

    const req = new FSReqCallback();
    req.oncomplete = (err, result) => {
      if (err || result === null) return done(err, result);
      try {
        this.#processReadResult(this.#path, result);
      } catch (error) {
        return done(error);
      }
      done(null, ArrayPrototypeShift(this.#bufferedEntries));
    };

    this.#handle.read(
      this.#options.encoding,
      this.#options.bufferSize,
      req,
    );
  }

  #processReadResult(path, result) {
    for (let i = 0; i < result.length; i += 2) {
      ArrayPrototypePush(
        this.#bufferedEntries,
        getDirent(
          path,
          result[i],
          result[i + 1],
        ),
      );
    }
  }

  async #readRecursive() {
    const { encoding, bufferSize } = this.#options;

    // As in readSync(), read one batch from the next subdirectory before
    // serving buffered entries, and only return to the root when needed.
    while (this.#handlerQueue.length > 0 || this.#bufferedEntries.length === 0) {
      const child = this.#handlerQueue[0];
      const handle = child?.handle ?? this.#handle;
      const result = await handle.read(encoding, bufferSize, kUsePromises);

      if (child) {
        ArrayPrototypeShift(this.#handlerQueue);
        if (result === null) {
          await handle.close(kUsePromises);
        } else {
          ArrayPrototypePush(this.#handlerQueue, child);
        }
      } else if (result === null) {
        return null;
      }

      if (result !== null) {
        const path = child?.path ?? this.#path;
        for (let i = 0; i < result.length; i += 2) {
          const type = result[i + 1];
          const entry = type === UV_DIRENT_UNKNOWN ?
            await getDirentAsync(path, result[i], type) :
            getDirent(path, result[i], type);
          ArrayPrototypePush(this.#bufferedEntries, entry);
        }
      }
      if (this.#bufferedEntries.length > 0) break;
    }

    const dirent = ArrayPrototypeShift(this.#bufferedEntries);
    if (dirent.isDirectory()) {
      const path = pathModule.join(dirent.parentPath, dirent.name);
      const handle = await dirBinding.opendir(path, encoding, kUsePromises);
      ArrayPrototypePush(this.#handlerQueue, { handle, path });
    }
    return dirent;
  }

  #readSyncRecursive(dirent) {
    const path = pathModule.join(dirent.parentPath, dirent.name);
    const handle = dirBinding.opendir(
      path,
      this.#options.encoding,
    );

    if (handle === undefined) {
      return;
    }

    ArrayPrototypePush(this.#handlerQueue, { handle, path });
  }

  readSync() {
    if (this.#closed === true) {
      throw new ERR_DIR_CLOSED();
    }

    if (this.#operationQueue !== null) {
      throw new ERR_DIR_CONCURRENT_OPERATION();
    }

    if (this.#processHandlerQueue()) {
      const dirent = ArrayPrototypeShift(this.#bufferedEntries);
      if (this.#options.recursive && dirent.isDirectory()) {
        this.#readSyncRecursive(dirent);
      }
      return dirent;
    }

    const result = this.#handle.read(
      this.#options.encoding,
      this.#options.bufferSize,
    );

    if (result === null) {
      return result;
    }

    this.#processReadResult(this.#path, result);

    const dirent = ArrayPrototypeShift(this.#bufferedEntries);
    if (this.#options.recursive && dirent.isDirectory()) {
      this.#readSyncRecursive(dirent);
    }
    return dirent;
  }

  close(callback) {
    if (callback === undefined) {
      if (this.#closed === true) {
        return PromiseReject(new ERR_DIR_CLOSED());
      }
      return this.#closePromisified();
    }

    validateFunction(callback, 'callback');

    if (this.#closed === true) {
      process.nextTick(callback, new ERR_DIR_CLOSED());
      return;
    }

    if (this.#operationQueue !== null) {
      ArrayPrototypePush(this.#operationQueue, () => {
        this.close(callback);
      });
      return;
    }

    this.#closed = true;
    if (this.#handlerQueue.length > 0) {
      // An early return from iteration can leave subdirectories open.
      const handles = this.#handlerQueue;
      this.#handlerQueue = [];
      ArrayPrototypePush(handles, { handle: this.#handle });
      PromisePrototypeThen(SafePromiseAllReturnVoid(handles, ({ handle }) => handle.close(kUsePromises)),
                           () => process.nextTick(callback, null),
                           (err) => process.nextTick(callback, err));
      return;
    }

    const req = new FSReqCallback();
    req.oncomplete = callback;
    this.#handle.close(req);
  }

  closeSync() {
    if (this.#closed === true) {
      throw new ERR_DIR_CLOSED();
    }

    if (this.#operationQueue !== null) {
      throw new ERR_DIR_CONCURRENT_OPERATION();
    }

    while (this.#handlerQueue.length > 0) {
      const handler = ArrayPrototypeShift(this.#handlerQueue);
      handler.handle.close();
    }

    this.#closed = true;
    this.#handle.close();
  }

  async* entries() {
    try {
      while (true) {
        const result = await this.#readPromisified();
        if (result === null) {
          break;
        }
        yield result;
      }
    } finally {
      await this.#closePromisified();
    }
  }

  [SymbolDispose]() {
    if (this.#closed) return;
    this.closeSync();
  }

  async [SymbolAsyncDispose]() {
    if (this.#closed) return;
    await this.#closePromisified();
  }
}

ObjectDefineProperties(Dir.prototype, {
  [SymbolAsyncIterator]: {
    __proto__: null,
    enumerable: false,
    writable: true,
    configurable: true,
    value: Dir.prototype.entries,
  },
});

function opendir(path, options, callback) {
  callback = typeof options === 'function' ? options : callback;
  validateFunction(callback, 'callback');

  const h = vfsState.handlers;
  if (h !== null) {
    try {
      const result = h.opendirSync(path, options);
      if (result !== undefined) {
        process.nextTick(callback, null, result);
        return;
      }
    } catch (err) {
      process.nextTick(callback, err);
      return;
    }
  }

  path = getValidatedPath(path);
  options = getOptions(options, {
    encoding: 'utf8',
  });

  // Validate bufferSize before opening the directory. The Dir constructor
  // validates it too, but an error thrown from opendirCallback can't be caught.
  // Copy the options and validate the copy so that the values checked here are
  // the ones Dir receives.
  options = getOptions({ bufferSize: 32, ...options });
  validateUint32(options.bufferSize, 'options.bufferSize', true);

  function opendirCallback(error, handle) {
    if (error) {
      callback(error);
    } else {
      callback(null, new Dir(handle, path, options));
    }
  }

  const req = new FSReqCallback();
  req.oncomplete = opendirCallback;

  dirBinding.opendir(
    path,
    options.encoding,
    req,
  );
}

function opendirSync(path, options) {
  const h = vfsState.handlers;
  if (h !== null) {
    const result = h.opendirSync(path, options);
    if (result !== undefined) return result;
  }

  path = getValidatedPath(path);
  options = getOptions(options, { encoding: 'utf8' });

  const handle = dirBinding.opendirSync(path);

  return new Dir(handle, path, options);
}

module.exports = {
  Dir,
  opendir,
  opendirSync,
};
