// Flags: --enable-source-maps --experimental-vm-modules --expose-gc
import '../common/index.mjs';
import { gcUntil } from '../common/gc.js';
import assert from 'node:assert';
import { findSourceMap, setSourceMapsSupport } from 'node:module';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const map = { version: 3, sources: ['original.ts'], names: [], mappings: 'AAAA' };
const encoded = Buffer.from(JSON.stringify(map)).toString('base64');
const code = `throw new Error("oops");\n//# sourceMappingURL=data:application/json;base64,${encoded}`;
const mapped = { stack: /original\.ts:1:1/ };

const filename = `${import.meta.filename}.script.js`;
assert.throws(() => new vm.Script(code, { filename }).runInThisContext(), mapped);
assert(findSourceMap(filename));

assert.throws(() => vm.runInContext(code, vm.createContext(), `${filename}.context`), mapped);
assert.throws(vm.compileFunction(code, [], { filename: `${filename}.function` }), mapped);

const mod = new vm.SourceTextModule(code, { identifier: pathToFileURL(`${filename}.module`).href });
await mod.link(() => {});
await assert.rejects(mod.evaluate(), mapped);

await gcUntil('discarded script releases its source map', () => !findSourceMap(filename));

class CustomScript extends vm.Script {
  get sourceMapURL() { throw new Error('unexpected sourceMapURL read'); }
}
assert(new CustomScript(code, { filename }) instanceof vm.Script);

if (!process.env.NODE_V8_COVERAGE) {
  setSourceMapsSupport(true, { generatedCode: false });
  const disabled = new vm.Script(code, { filename: `${filename}.disabled` });
  assert.throws(() => disabled.runInThisContext(), { stack: /disabled:1:7/ });
}
