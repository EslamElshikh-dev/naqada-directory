import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const nodeRequire = createRequire(import.meta.url);
function loader(stubs = {}) {
  const modules = new Map();
  function load(name, parent = root) {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    if (!name.startsWith('.') && !name.startsWith('@/')) return nodeRequire(name);
    const target = name.startsWith('@/') ? resolve(root, name.slice(2)) : resolve(parent, name);
    const path = [target, `${target}.ts`, `${target}.json`].find(existsSync);
    if (!path) throw Error(`Missing test dependency: ${name}`);
    if (path.endsWith('.json')) return JSON.parse(readFileSync(path, 'utf8'));
    if (modules.has(path)) return modules.get(path).exports;
    const record = { exports: {} };
    modules.set(path, record);
    const output = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    vm.runInNewContext(output, { module: record, exports: record.exports, URL, URLSearchParams,
      require: dependency => load(dependency, dirname(path)),
    }, { filename: path });
    return record.exports;
  }
  return load;
}

const actual = loader();
const { roleModels } = actual('./lib/role-models');
const { localityForRoleModel, roleModelsForLocality } = actual('./lib/local-entity-links');

test('Aya belongs to Bashlaw discovery while retaining her parent locality context', () => {
  const aya = roleModels.find(person => person.slug === 'aya-refai-abdelshafi');
  assert.ok(aya);
  assert.equal(localityForRoleModel(aya)?.name, 'بشلاو');
  assert.ok(aya.locality.includes('الأوسط قمولا'));
  assert.ok(aya.locality.includes('مركز نقادة'));
  assert.ok(roleModelsForLocality(roleModels, 'بشلاو').some(person => person.slug === aya.slug));
  assert.ok(!roleModelsForLocality(roleModels, 'الأوسط قمولا').some(person => person.slug === aya.slug));
});

test('the first explicit locality wins independently of catalog order and business counts', () => {
  const parent = { name: 'الأوسط قمولا', slug: 'الاوسط-قمولا', businessCount: 500 };
  const child = { name: 'بشلاو', slug: 'بشلاو', businessCount: 1 };
  for (const localities of [[parent, child], [child, parent]]) {
    const match = loader({ './data': { localities } })('./lib/local-entity-links').localityForRoleModel;
    assert.equal(match({ locality: 'بشلاو · الأوسط قمولا · مركز نقادة' })?.name, 'بشلاو');
    assert.equal(match({ locality: 'بشلاو، الأوسط قمولا، مركز نقادة' })?.name, 'بشلاو');
  }
});

test('combined names, similar names and district context do not imply a village association', () => {
  for (const locality of ['الأوسط قمولا بشلاو · مركز نقادة', 'بشلاو الجديدة · مركز نقادة', 'مركز نقادة · قنا']) {
    assert.equal(localityForRoleModel({ locality }), undefined, locality);
    assert.equal(roleModelsForLocality([{ locality }], 'بشلاو').length, 0, locality);
  }
  for (const slug of ['wafaa-hamdy-hamed', 'hussein-abu-elsawy-elsawy']) {
    assert.equal(localityForRoleModel(roleModels.find(person => person.slug === slug)), undefined, slug);
  }
  assert.equal(localityForRoleModel(roleModels.find(person => person.slug === 'ahmed-sayed-ahmed-farrag'))?.name, 'بشلاو');
  assert.equal(localityForRoleModel(roleModels.find(person => person.slug === 'mahmoud-ahmed-abdel-sabour'))?.name, 'دنفيق');
});
