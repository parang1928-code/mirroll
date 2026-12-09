import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, stripCode, pagerank, betweenness, isSource } from '../core/core.mjs';

test('stripCode keeps line numbers and drops comments and strings', () => {
  const js = "a // x\n/* b\nc */ d 'e//f' g";
  const out = stripCode(js, false);
  assert.equal(out.split('\n').length, 3);
  assert.ok(!out.includes('x') && !out.includes('e//f'));
  const py = 'a # c\n"""doc\nmore"""\nb';
  assert.equal(stripCode(py, true).split('\n').length, 4);
});

test('regex literals are not mistaken for code, division still is code', () => {
  const out = stripCode("const re = /next\\(\\)|middleware/g; const half = total / 2; x = a / b / c;", false);
  assert.ok(!out.includes('middleware') && !out.includes('next'));
  assert.ok(out.includes('total / 2') && out.includes('a / b / c'));
});

test('isSource skips tests, builds and vendored code', () => {
  assert.ok(isSource('src/index.ts'));
  for (const p of ['test/a.js', 'src/a.test.ts', 'dist/a.js', 'node_modules/x/a.js', 'types/a.d.ts', 'docs/a.py', 'tests/test_a.py']) assert.ok(!isSource(p), p);
});

test('pagerank flows to what everything depends on', () => {
  const e = new Map([['a', new Set(['c'])], ['b', new Set(['c'])], ['c', new Set()]]);
  const r = pagerank(e);
  assert.ok(r.get('c') > r.get('a') && r.get('c') > r.get('b'));
  assert.ok(Math.abs([...r.values()].reduce((x, y) => x + y) - 1) < 1e-9);
});

test('betweenness finds the bridge', () => {
  const e = new Map([['a', new Set(['b'])], ['b', new Set(['c'])], ['c', new Set()]]);
  const c = betweenness(e);
  assert.ok(c.get('b') > 0 && c.get('a') === 0 && c.get('c') === 0);
});

const repo = {
  'src/index.js': "import { App } from './app.js'\nexport default new App()",
  'src/app.js': "import { route } from './router.js'\nimport { log } from './utils.js'\nexport class App {\n  constructor() { this.stack = [] }\n  handle(req, res, next) {\n    route(req)\n    log(req)\n    for (const fn of this.stack) fn(req, res, next)\n    next()\n  }\n  use(fn) {\n    this.stack.push(fn)\n    return this\n  }\n}\n",
  'src/router.js': "import { log } from './utils.js'\nexport function route(req) { log(req); return req }\n",
  'src/plugin.js': "import { App } from './app.js'\nimport { log } from './utils.js'\nexport function install(app) { app.use((req, res, next) => next()) }\n",
  'src/utils.js': "export function log(x) { return x }\n",
  'test/app.test.js': "import { App } from '../src/app.js'\n",
};

test('analyze puts the engine in the core and the helpers in the ground', () => {
  const r = analyze(Object.entries(repo).map(([path, text]) => ({ path, text })));
  assert.ok(r.ok);
  assert.equal(r.stats.files, 5);                    // the test file is ignored
  assert.equal(r.core[0].path, 'src/app.js');
  assert.ok(!r.core.some((c) => c.path === 'src/utils.js'));
  assert.ok(r.ground.some((g) => g.path === 'src/utils.js'));
  assert.ok(r.elements.some((e) => e.name === 'App'));
  assert.ok(r.principles.some((p) => p.id === 'middleware'));
  for (const p of r.principles) for (const e of p.evidence) assert.ok(repo[e.path] && e.line >= 1);
});

test('python relative and absolute imports resolve', () => {
  const r = analyze([
    { path: 'pkg/__init__.py', text: 'from .core import Engine\n' },
    { path: 'pkg/core.py', text: 'from pkg.helpers import tidy\nclass Engine:\n    def run(self):\n        return tidy(1)\n' },
    { path: 'pkg/helpers.py', text: 'def tidy(x):\n    return x\n' },
    { path: 'pkg/cli.py', text: 'from . import core\nfrom pkg import helpers\n' },
  ]);
  assert.ok(r.ok);
  assert.ok(r.stats.edges >= 4, `edges ${r.stats.edges}`);
});

test('too little code is reported, not guessed', () => {
  const r = analyze([{ path: 'a.js', text: 'x' }]);
  assert.equal(r.ok, false);
  assert.match(r.reason, /one source file/);
});

import { twin } from '../core/core.mjs';
test('twin finds the closest codebase in the atlas, and never the repo itself', () => {
  const atlas = [
    { repo: 'a/sun', shape: 'sun', files: 10, chain: 4, coreCode: 0.5, coreGravity: 0.5, core: [{ w: 0.5 }], principles: [{ id: 'cli', t: 'CLI' }] },
    { repo: 'b/tower', shape: 'tower', files: 400, chain: 30, coreCode: 0.05, coreGravity: 0.1, core: [{ w: 0.02 }], principles: [{ id: 'async', t: 'Async' }] },
  ];
  const r = { ok: true, shape: { id: 'sun' }, stats: { files: 12, chain: 4, coreShareOfCode: 0.45, coreShareOfGravity: 0.5 }, ranked: [{ weight: 0.45 }], principles: [{ id: 'cli' }] };
  const t = twin(r, atlas);
  assert.equal(t.repo, 'a/sun'); assert.ok(t.sameShape); assert.deepEqual(t.shared.map((p) => p.id), ['cli']);
  assert.equal(twin(r, atlas, 'a/sun').repo, 'b/tower');
  assert.equal(twin({ ok: false }, atlas), null);
});
