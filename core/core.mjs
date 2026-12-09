// Mirroll core engine — finds the core of a codebase.
// Pure and dependency-free: give it [{ path, text }], get back what everything rests on.
// Runs unchanged in Node (CLI) and in the browser (website).
//
//   1. graph      every import / require / from-import between files in the repo
//   2. gravity    PageRank over that graph: a file is central if central files depend on it
//   3. core       the few heaviest files that hold most of the gravity
//   4. elements   the functions and classes defined in the core that the rest of the code reaches for
//   5. principles architectural ideas detected from code evidence (every claim points at a file and line)
//   6. shape      how the gravity is distributed: one sun, a pair, a constellation, a nebula, a tower

export const VERSION = '1.0.0';

const SRC = /\.(m?js|cjs|jsx|ts|tsx|mts|cts|py|vue|svelte)$/i;
const SKIP_DIR = /(^|\/)(node_modules|vendor|vendors|third_party|dist|build|out|lib-cov|coverage|\.git|\.github|__pycache__|\.venv|venv|env|site-packages|fixtures?|__fixtures__|__mocks__|mocks?|snapshots?|__snapshots__|examples?|demos?|samples?|docs?|docs_src|documentation|website|benchmarks?|bench|perf|scripts|tools?|e2e|cypress|playwright|stories|storybook|\.storybook|types-test|typings-test|tests?|__tests__|spec|specs|testing|test-utils|testutils|test-d|tsd|type-tests|types-tests)(\/|$)/i;
const SKIP_FILE = /(\.min\.js|\.d\.ts|\.d\.mts|\.d\.cts|\.test\.[a-z]+|\.spec\.[a-z]+|\.bench\.[a-z]+|\.stories\.[a-z]+|(^|\/)test_[^/]*\.py|_test\.py|(^|\/)conftest\.py|(^|\/)setup\.py|(^|\/)noxfile\.py|(^|\/)(rollup|rolldown|vite|webpack|babel|jest|vitest|eslint|prettier|tsup|tsdown|esbuild|unbuild|build\.config|karma|gulpfile|gruntfile|commitlint|playwright)[.\w-]*\.[cm]?[jt]s)$/i;

export function isSource(path, size = 0) {
  return SRC.test(path) && !SKIP_DIR.test(path) && !SKIP_FILE.test(path) && size < 1_200_000;   // big enough for a one-file library like lodash.js, small enough to skip bundles
}

// ---------- text helpers ----------

// strip comments and string contents, keep line structure so line numbers stay right
export function stripCode(text, py) {
  let out = '', i = 0, n = text.length;
  while (i < n) {
    const c = text[i], d = text[i + 1];
    if (py && c === '#') { while (i < n && text[i] !== '\n') i++; continue; }
    if (!py && c === '/' && d === '/') { while (i < n && text[i] !== '\n') i++; continue; }
    if (!py && c === '/' && d === '*') { i += 2; while (i < n && !(text[i] === '*' && text[i + 1] === '/')) { if (text[i] === '\n') out += '\n'; i++; } i += 2; continue; }
    if (py && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      const q = text.slice(i, i + 3); i += 3; out += '""';
      while (i < n && !text.startsWith(q, i)) { if (text[i] === '\n') out += '\n'; i++; } i += 3; continue;
    }
    // regex literals: a slash where a value is expected starts a pattern, not a division
    if (!py && c === '/' && d !== '/' && d !== '*') {
      const prev = out.replace(/\s+$/, ''), last = prev.slice(-1);
      if (!prev || '=(,:[!&|?{};+-*%<>~^'.includes(last) || /\b(?:return|typeof|case|in|of|delete|void|throw|new|yield|await)$/.test(prev)) {
        let j = i + 1, cls = false;
        while (j < n && text[j] !== '\n') { const ch = text[j]; if (ch === '\\') { j += 2; continue; } if (ch === '[') cls = true; else if (ch === ']') cls = false; else if (ch === '/' && !cls) break; j++; }
        if (j < n && text[j] === '/') { out += '/r/'; i = j + 1; while (i < n && /[a-z]/i.test(text[i])) i++; continue; }
      }
    }
    if (c === '"' || c === "'" || (!py && c === '`')) {
      out += c; i++;
      while (i < n && text[i] !== c) { if (text[i] === '\\') i++; else if (text[i] === '\n') { out += '\n'; if (c !== '`') break; } i++; }
      out += c; i++; continue;
    }
    out += c; i++;
  }
  return out;
}

const lineOf = (text, idx) => { let l = 1; for (let i = 0; i < idx && i < text.length; i++) if (text.charCodeAt(i) === 10) l++; return l; };

// ---------- 1. imports ----------

function jsImports(text) {
  const out = [];
  const re = /(?:\bimport\s+(?:[\w*${}\s,]+?\s+from\s+)?|\bexport\s+(?:\*|\{[^}]*\})\s*(?:as\s+\w+\s+)?from\s+|\brequire\s*\(\s*|\bimport\s*\(\s*)(['"])([^'"\n]+)\1/g;
  let m; while ((m = re.exec(text))) out.push(m[2]);
  return out;
}

function pyImports(text) {
  const out = [];
  for (const line of text.split('\n')) {
    let m = line.match(/^\s*from\s+(\.*)([\w.]*)\s+import\s+(.+)$/);
    if (m) { const names = m[3].replace(/[()\\]/g, '').split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean); out.push({ dots: m[1].length, mod: m[2], names }); continue; }
    m = line.match(/^\s*import\s+(.+)$/);
    if (m) for (const part of m[1].split(',')) { const mod = part.trim().split(/\s+as\s+/)[0]; if (/^[\w.]+$/.test(mod)) out.push({ dots: 0, mod, names: [] }); }
  }
  return out;
}

const dirname = (p) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
function joinPath(base, rel) {
  const parts = (base ? base.split('/') : []);
  for (const seg of rel.split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); }
  return parts.join('/');
}
const JS_EXT = ['', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.jsx', '.mts', '.cts', '.vue', '.svelte', '/index.ts', '/index.tsx', '/index.js', '/index.mjs', '/index.jsx'];

function resolveJs(from, spec, has) {
  if (!spec.startsWith('.') && !spec.startsWith('/')) return null;   // packages live outside the repo
  const base = joinPath(dirname(from), spec.replace(/\.js$/, ''));
  for (const raw of [joinPath(dirname(from), spec), base]) for (const e of JS_EXT) if (has.has(raw + e)) return raw + e;
  return null;
}

function resolvePy(from, imp, has, roots) {
  const tryMod = (dotted) => {
    for (const root of roots) {
      const p = (root ? root + '/' : '') + dotted.replace(/\./g, '/');
      if (has.has(p + '.py')) return p + '.py';
      if (has.has(p + '/__init__.py')) return p + '/__init__.py';
    }
    return null;
  };
  const hits = [];
  if (imp.dots) {
    let base = dirname(from); for (let k = 1; k < imp.dots; k++) base = dirname(base);
    const modPath = imp.mod ? joinPath(base, imp.mod.replace(/\./g, '/')) : base;
    const asFile = has.has(modPath + '.py') ? modPath + '.py' : has.has(modPath + '/__init__.py') ? modPath + '/__init__.py' : null;
    // `from . import x` usually means the module x
    for (const nm of imp.names) { const sub = modPath + '/' + nm; if (has.has(sub + '.py')) hits.push(sub + '.py'); else if (has.has(sub + '/__init__.py')) hits.push(sub + '/__init__.py'); }
    if (!hits.length && asFile) hits.push(asFile);
  } else if (imp.mod) {
    for (const nm of imp.names) { const r = tryMod(imp.mod + '.' + nm); if (r) hits.push(r); }
    if (!hits.length) { const r = tryMod(imp.mod); if (r) hits.push(r); }
  }
  return hits;
}

export function buildGraph(files) {
  const has = new Set(files.map((f) => f.path));
  // python source roots: the repo root, src/, and every dir that holds a top-level package
  const roots = ['', 'src', 'lib', 'python'];
  const edges = new Map(files.map((f) => [f.path, new Set()]));
  for (const f of files) {
    const py = /\.py$/i.test(f.path);
    if (py) { for (const imp of pyImports(f.code)) for (const t of resolvePy(f.path, imp, has, roots)) if (t !== f.path) edges.get(f.path).add(t); }
    else for (const spec of jsImports(f.raw)) { const t = resolveJs(f.path, spec, has); if (t && t !== f.path) edges.get(f.path).add(t); }
  }
  return edges;
}

// ---------- 2. gravity ----------

export function pagerank(edges, d = 0.85, iters = 60) {
  const nodes = [...edges.keys()], N = nodes.length;
  if (!N) return new Map();
  let r = new Map(nodes.map((n) => [n, 1 / N]));
  for (let it = 0; it < iters; it++) {
    const next = new Map(nodes.map((n) => [n, (1 - d) / N]));
    let dangling = 0;
    for (const n of nodes) {
      const out = edges.get(n);
      if (!out.size) { dangling += r.get(n); continue; }
      const share = (d * r.get(n)) / out.size;
      for (const t of out) next.set(t, next.get(t) + share);
    }
    for (const n of nodes) next.set(n, next.get(n) + (d * dangling) / N);
    r = next;
  }
  return r;
}

export function betweenness(edges) {
  const nodes = [...edges.keys()], C = new Map(nodes.map((n) => [n, 0]));
  for (const s of nodes) {
    const S = [], P = new Map(), sigma = new Map(), dist = new Map();
    for (const n of nodes) { P.set(n, []); sigma.set(n, 0); dist.set(n, -1); }
    sigma.set(s, 1); dist.set(s, 0); const Q = [s];
    for (let qi = 0; qi < Q.length; qi++) { const v = Q[qi]; S.push(v);
      for (const w of edges.get(v)) { if (dist.get(w) < 0) { dist.set(w, dist.get(v) + 1); Q.push(w); }
        if (dist.get(w) === dist.get(v) + 1) { sigma.set(w, sigma.get(w) + sigma.get(v)); P.get(w).push(v); } } }
    const delta = new Map(nodes.map((n) => [n, 0]));
    while (S.length) { const w = S.pop(); for (const v of P.get(w)) delta.set(v, delta.get(v) + (sigma.get(v) / sigma.get(w)) * (1 + delta.get(w))); if (w !== s) C.set(w, C.get(w) + delta.get(w)); }
  }
  return C;
}

// files whose job is to be leaned on rather than to do the work
const GROUND_NAME = /(\w(?:Error|Errors|Exception|Exceptions|Warning|Types|Typings|Constants|Utils|Helpers)\.[a-z]+$)|(^|\/|_|-)(utils?|util|helpers?|compat|_compat|constants?|consts|types?|_types|typings|interfaces?|errors?|exceptions?|exc|warnings?|globals?|shared|common|shims?|polyfills?|logger|logging|debug|env|defaults?|symbols|enums?|regex(?:es)?|is|assert)(\.[a-z]+$|\/|$)/i;
// lines that do something at run time: return, branch, loop, construct, build a function
function doesThings(f) {
  // (a property signature such as `walk?: (t: Token) => void` describes a function, it does not run one)
  return f.code.split('\n').filter((l) => /\b(return|if\s*\(|for\s*\(|while\s*\(|new\s+[A-Z]|function\b|def\s)|=>\s*\{|=>\s*[^{\s]/.test(l) && !/^\s*(export\s+)?(declare\s+)?(type|interface)\s|^\s*(readonly\s+)?[\w$]+\??\s*:\s|^\s*[|&]/.test(l)).length > 4;
}
function typeOnly(f) {
  if (!/\.(ts|tsx|mts|cts)$/.test(f.path)) return false;
  // a file that does things is not a type file, however many types it declares
  if (doesThings(f)) return false;
  // closing brackets say nothing either way, so they count for neither side
  const lines = f.code.split('\n').filter((l) => l.trim() && !/^\s*[}\])>;,]+\s*$/.test(l));
  const decl = lines.filter((l) => /^\s*(export\s+)?(declare\s+)?(type|interface|enum)\s|^\s*(readonly\s+)?[\w$?]+\s*[?]?:\s|^\s*[|&]|^\s*\/?\*|^\s*import\s+type\b/.test(l)).length;
  return lines.length > 0 && decl / lines.length > 0.7;
}

// ---------- 4. elements ----------

const GENERIC = new Set(('new from of to is as and or not toJSON inspect constructor toString valueOf init setup main run get set has add remove delete update create make build call apply bind then catch finally next done error err cb callback fn func handler options opts config settings data value values key keys item items obj object result res req request response ctx context self cls this args kwargs props state name type id index list map filter reduce push pop default exports module require render use parse format check validate test describe it expect log debug warn info noop identity resolve reject wrap merge clone copy extend assign keyof typeof instanceof len str int float bool dict tuple print open close read write emit on off once start stop reset clear size length').split(' '));

function definitions(f) {
  const out = [], code = f.code, py = /\.py$/i.test(f.path);
  const pats = py
    ? [/^(?:async\s+)?def\s+([A-Za-z_]\w{2,})\s*\(/gm, /^class\s+([A-Za-z_]\w{2,})/gm]
    : [/\bfunction\s*\*?\s*([A-Za-z_$][\w$]{2,})\s*\(/g, /\bclass\s+([A-Z_$][\w$]+)/g,
       /\b(?:const|let|var)\s+([A-Za-z_$][\w$]{2,})\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g,
       /\b(?:exports|module\.exports|proto|prototype)\.([A-Za-z_$][\w$]{2,})\s*=\s*(?:async\s*)?(?:function\b|\()/g,
       /\bexport\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|interface|type|enum)\s+([A-Za-z_$][\w$]{2,})/g,
       /^\s*(?:static\s+|async\s+|get\s+|set\s+|public\s+|private\s+|protected\s+)*(?!if\b|for\b|while\b|switch\b|catch\b|function\b|return\b|with\b)([A-Za-z_$][\w$]{2,})\s*\([^()]*\)\s*(?::\s*[^{=]+)?\{/gm,
       /\b([A-Za-z_$][\w$]{2,})\s*:\s*(?:async\s*)?function\b/g,
       /\b(?:app|res|req|request|response|context|ctx|proto|[A-Z]\w*\.prototype)\.([A-Za-z_$][\w$]{2,})\s*=\s*(?:async\s*)?function\b/g];
  for (const re of pats) { let m; while ((m = re.exec(code))) if (!GENERIC.has(m[1]) && !/^_?_?(test|Test)/.test(m[1]) && !/^__\w+__$/.test(m[1])) out.push({ name: m[1], line: lineOf(code, m.index) }); }
  const seen = new Set(); return out.filter((x) => !seen.has(x.name) && seen.add(x.name));
}

// ---------- 5. principles ----------
// Each detector counts concrete code evidence. A principle is only reported when the evidence clears its bar.
const PRINCIPLES = [
  { id: 'middleware', title: 'A chain of middleware', line: 'Every request walks a line of small functions, each deciding whether to pass it on with next().',
    re: /\(\s*(?:req|request|ctx|context)\s*,\s*(?:res|response|next)\b|(?<![.\w$])next\s*\(\s*(?:err)?\s*\)|\bcompose\s*\(\s*(?:this\.)?middleware|\bmiddleware\b/g, min: 6 },
  { id: 'interceptors', title: 'Interceptors around a core call', line: 'One central call is wrapped by layers that can inspect and rewrite what goes in and comes out.',
    re: /\binterceptors?\b|\bhooks\.(?:beforeRequest|afterResponse|beforeRetry|beforeError)\b|\b(?:before|after)(?:Request|Response)\b/g, min: 6 },
  { id: 'adapters', title: 'Swappable adapters', line: 'The same logic runs on different backends through interchangeable adapters.',
    re: /\badapters?\b|\btransport(?:s|Adapter)?\b|\bHTTPAdapter\b|\bBaseAdapter\b/g, min: 6 },
  { id: 'vdom', title: 'A virtual tree and a diff', line: 'The UI is described as a lightweight tree, and only the differences are written to the real screen.',
    re: /\bvnode\b|\bVNode\b|\bdiff(?:Children|Props|Element)?\s*\(|\bpatch(?:Element|Children|Prop)?\s*\(|\bcreateElement\s*\(|\bh\s*\(\s*['"]/g, min: 10 },
  { id: 'reactivity', title: 'Reactive state', line: 'Reading a value subscribes to it; writing it re-runs whatever depended on it.',
    re: /\bnew\s+Proxy\s*\(|\btrack\s*\(|\btrigger\s*\(|\beffect\s*\(|\bsignal\s*\(|\bcomputed\s*\(|\bReactiveEffect\b|\bsubscribe\s*\(/g, min: 10 },
  { id: 'schema', title: 'Schemas that parse, not just check', line: 'Data is described once as a schema, and parsing it both validates and shapes the result.',
    re: /\bsafeParse\b|\b_parse\s*\(|\bschema\b|\bSchema\b|\bvalidat(?:e|or|ion)\b|\bBaseModel\b|\bField\s*\(/g, min: 12 },
  { id: 'decorators', title: 'Registration by decorator', line: 'You attach behaviour by decorating functions; the framework collects them into a registry.',
    re: /^\s*@(?!(?:property|staticmethod|classmethod|abstractmethod|dataclass|overload|override|final|cached_property|wraps|t\.overload|typing\.\w+|functools\.\w+|pytest\.\w+|contextmanager|contextlib\.\w+|\w+\.(?:setter|getter|deleter))\b)\w[\w.]*(?:\(|$)|\bdef\s+(?:route|get|post|put|delete|patch|command|group|option|argument|api_route|add_api_route)\s*\(/gm, min: 8 },
  { id: 'dependency-injection', title: 'Dependency injection', line: 'Functions declare what they need, and the framework resolves and supplies it.',
    re: /\bDepends\s*\(|\bdependant\b|\bDependant\b|\binject(?:able|ion|or)?\b|\bprovide\s*\(/g, min: 8 },
  { id: 'events', title: 'Events and listeners', line: 'Parts of the system talk by emitting events instead of calling each other directly.',
    re: /\.emit\s*\(|\bEventEmitter\b|\baddEventListener\s*\(|\.on\s*\(\s*['"]/g, min: 10 },
  { id: 'plugins', title: 'A plugin system', line: 'The core stays small; features arrive as plugins that register themselves.',
    re: /\bplugins?\b|\bregister(?:Plugin)?\s*\(|\.use\s*\(/g, min: 10 },
  { id: 'compiler', title: 'Parse, transform, generate', line: 'Text becomes tokens or a tree, the tree is transformed, and new output is generated from it.',
    re: /\btokeni[sz]e\b|\b[Ll]exer\b|\bTokenizer\b|\bParser\b|\blex\s*\(|\bAST\b|\bast\b|\bcodegen\b|\bgenerate\s*\(|\btransform\s*\(|(?<!JSON\.)\bparse\s*\(/g, min: 14 },
  { id: 'immutability', title: 'Immutable builders', line: 'Every call returns a new object instead of changing the old one, so pieces can be chained and reused safely.',
    re: /\breturn\s+new\s+(?:this\.constructor|\w+)\s*\(\s*\{\s*\.\.\.this\._def|\bObject\.freeze\s*\(|\bclone\s*\(|\bextend\s*\(/g, min: 10 },
  { id: 'sessions', title: 'Sessions that remember', line: 'A session object keeps state between calls: settings, cookies and open connections are reused.',
    re: /\bSession\b|\bsession\b|\bcookies?\b|\bpool(?:manager)?\b/gi, min: 20 },
  { id: 'retry', title: 'Retries and timeouts as first-class', line: 'Failure is expected: calls are retried and bounded by timeouts by design.',
    re: /\bretr(?:y|ies)\b|\btimeout\b|\bbackoff\b|\bAbortController\b/gi, min: 14 },
  { id: 'cli', title: 'Commands from declarations', line: 'A command-line interface is assembled from declared commands, options and arguments.',
    re: /\bargv\b|\bcommand\b|\boption\b|\bargument\b|\bparse_args\b/gi, min: 30 },
  { id: 'async', title: 'Async all the way down', line: 'The control flow is built on promises and awaits, so slow work never blocks.',
    re: /\bawait\b|\basync\s+(?:def|function)\b|\.then\s*\(/g, min: 60 },
  { id: 'env', title: 'Configuration from the environment', line: 'Behaviour is set from outside, through environment variables, not hard-coded.',
    re: /\bprocess\.env\b|\bos\.environ\b|\bgetenv\s*\(|\.env\b/g, min: 10 },
  { id: 'static', title: 'Serving files from disk', line: 'Requests are mapped onto files on disk and streamed back.',
    re: /\bcreateReadStream\b|\bsendFile\b|\bserve-?static\b|\bstat\s*\(|\bmime\b/g, min: 10 },
];

function detectPrinciples(files, weight) {
  const found = [];
  const loc = files.reduce((s, f) => s + f.loc, 0), scale = Math.min(1.5, Math.max(0.35, Math.sqrt(loc / 8000)));
  for (const P of PRINCIPLES) {
    let score = 0, count = 0; const per = [];
    for (const f of files) {
      const re = new RegExp(P.re.source, P.re.flags); let m, local = 0, first = null;
      const text = f.code;
      const rawLines = f.raw.split('\n');
      while ((m = re.exec(text)) && local < 400) {
        if (m[0] === '') { re.lastIndex++; continue; }
        local++;
        // evidence should read well: prefer a line that starts with a word, not a stray bracket
        if (!first || first.weak) { const ln = lineOf(text, m.index), snip = (rawLines[ln - 1] || '').trim().slice(0, 72); const weak = !/^[@\w$]/.test(snip) || snip.length < 10; if (!first || !weak) first = { line: ln, snip, weak }; }
      }
      if (first) delete first.weak;
      if (local) per.push({ path: f.path, n: local, w: weight.get(f.path) || 0, ...first });
      count += local; score += local * (0.25 + 40 * (weight.get(f.path) || 0));
    }
    if (count >= Math.max(3, Math.round(P.min * scale))) {
      per.sort((a, b) => b.n * (0.3 + b.w * 20) - a.n * (0.3 + a.w * 20));
      const evidence = per.slice(0, 3).map((e) => ({ path: e.path, line: e.line, snip: e.snip, n: e.n }));
      found.push({ id: P.id, title: P.title, line: P.line, count, score, evidence });
    }
  }
  found.sort((a, b) => b.score - a.score);
  if (!found.length) return [];
  // keep the clear leaders only: within reach of the strongest
  return found.filter((p, i) => i === 0 || p.score >= found[0].score * 0.35).slice(0, 3);
}

// ---------- 6. shape ----------
export const SHAPES = {
  sun:           { name: 'Sun',           letter: 'S', line: 'One file holds the whole system in orbit.' },
  binary:        { name: 'Binary',        letter: 'B', line: 'Two centres pull on each other and share the weight.' },
  constellation: { name: 'Constellation', letter: 'C', line: 'A handful of bright files, each with its own pull.' },
  tower:         { name: 'Tower',         letter: 'T', line: 'Layers stacked on layers: each one stands on the one below.' },
  nebula:        { name: 'Nebula',        letter: 'N', line: 'Loose and spread out: many small files, few strong ties.' },
};

function longestChain(edges, cap = 40) {
  const memo = new Map(), onStack = new Set();
  const depth = (n) => {
    if (memo.has(n)) return memo.get(n);
    if (onStack.has(n)) return 0;
    onStack.add(n); let best = 0;
    for (const t of edges.get(n) || []) best = Math.max(best, 1 + depth(t));
    onStack.delete(n); best = Math.min(best, cap); memo.set(n, best); return best;
  };
  let m = 0; for (const n of edges.keys()) m = Math.max(m, depth(n));
  return m;
}

// ---------- main ----------
export function analyze(input, opts = {}) {
  const files = input
    .filter((f) => isSource(f.path, f.text.length))
    .map((f) => { const py = /\.py$/i.test(f.path); return { path: f.path, raw: f.text, code: stripCode(f.text, py), loc: f.text.split('\n').filter((l) => l.trim()).length }; })
    .filter((f) => f.loc > 0);
  if (files.length < 2) return { ok: false, reason: files.length ? 'Only one source file — there is nothing to orbit.' : 'No JavaScript, TypeScript or Python source found.', files: files.length };

  const edges = buildGraph(files);
  const pr = pagerank(edges);
  const indeg = new Map(files.map((f) => [f.path, 0]));
  for (const [, out] of edges) for (const t of out) indeg.set(t, indeg.get(t) + 1);
  const nEdges = [...edges.values()].reduce((s, o) => s + o.size, 0);

  // gravity = PageRank, tempered by how much code the file actually holds.
  // A three-line re-export barrel or a constants file should not outrank the engine room.
  const byPath = new Map(files.map((f) => [f.path, f]));
  // a barrel re-exports, a registry lists: both route traffic without holding any of the logic
  const isBarrel = (f) => {
    const lines = f.code.split('\n').filter((l) => l.trim() && !/^\s*[}\])>;,]+\s*$/.test(l));
    if (!lines.length) return false;
    const routed = lines.filter((l) => /^\s*(export\s+(\*|\{)|from\s+\S+\s+import|import\s|module\.exports\s*=\s*require|__all__)|\brequire\s*\(|\bimport\s*\(/.test(l)).length / lines.length;
    return (lines.length < 60 && routed > 0.6) || routed > 0.75;
  };
  const btw = betweenness(edges);
  const norm = (m) => { const t = [...m.values()].reduce((a, b) => a + b, 0) || 1; return new Map([...m].map(([k, v]) => [k, v / t])); };
  const prN = norm(pr), btN = norm(btw);
  const flat = [...btw.values()].every((v) => v === 0);
  const ground = new Set(files.filter((f) => GROUND_NAME.test(f.path) || typeOnly(f) || (edges.get(f.path).size === 0 && f.loc < 120 && indeg.get(f.path) >= 3 && !doesThings(f))).map((f) => f.path));
  // engine weight: depended on (PageRank) AND in the middle of the traffic (betweenness), scaled by how much code it holds
  const raw = new Map();
  for (const f of files) {
    const outShare = nEdges ? edges.get(f.path).size / nEdges : 0;
    // betweenness is noisy in tiny graphs, so it only gets its full say once a repo has ~30 files
    const a = Math.min(1, files.length / 30);
    const mid = (flat ? 1 : a * (btN.get(f.path) + 0.08) + (1 - a) / files.length) + 0.6 * outShare;
    const lean = ground.has(f.path) ? 0.12 : 1, barrel = isBarrel(f) ? 0.15 : 1;
    // a file of a few lines can be load-bearing, but it cannot be where the logic lives
    const tiny = f.loc < 40 && !flat ? 0.35 + 0.65 * (f.loc / 40) : 1;
    raw.set(f.path, Math.sqrt(prN.get(f.path) * mid) * Math.log2(2 + f.loc) * lean * barrel * tiny);
  }
  const weight = norm(raw);
  const ranked = files.map((f) => ({ path: f.path, loc: f.loc, weight: weight.get(f.path), gravity: prN.get(f.path), usedBy: indeg.get(f.path), uses: edges.get(f.path).size, ground: ground.has(f.path) })).sort((a, b) => b.weight - a.weight);
  // the ground: what most of the code stands on (high PageRank, but plumbing rather than engine)
  const groundList = files.filter((f) => ground.has(f.path) && indeg.get(f.path) >= 2).map((f) => ({ path: f.path, loc: f.loc, usedBy: indeg.get(f.path), gravity: prN.get(f.path) })).sort((a, b) => b.gravity - a.gravity).slice(0, 3);

  // 3. core: the smallest head of the ranking that clearly stands above the rest
  //    (up to the largest relative drop within the first eight, at least one file, never more than 7)
  const top = ranked.slice(0, Math.min(8, ranked.length));
  let cut = 1, bestDrop = 0;
  for (let i = 0; i < top.length - 1; i++) { const drop = top[i].weight / Math.max(top[i + 1].weight, 1e-9); if (drop > bestDrop * 1.08 && top[i].weight > 0.03) { bestDrop = drop; cut = i + 1; } }
  if (bestDrop < 1.25) cut = Math.min(top.length, Math.max(3, cut));
  cut = Math.max(cut, files.length < 10 ? 1 : files.length < 40 ? 2 : 3);
  const core = ranked.slice(0, Math.min(cut, 7, Math.max(1, Math.floor(files.length / 2))));  // a core is never most of the code
  const coreSet = new Set(core.map((c) => c.path));
  const coreWeight = core.reduce((s, c) => s + c.weight, 0);
  const totalLoc = files.reduce((s, f) => s + f.loc, 0), coreLoc = core.reduce((s, c) => s + c.loc, 0);

  // 4. elements: names defined in the core that other files reach for
  const others = files.filter((f) => !coreSet.has(f.path));
  const elements = [];
  for (const c of core) {
    const f = byPath.get(c.path);
    for (const d of definitions(f)) {
      const re = new RegExp(`(?<![\\w$])${d.name.replace(/\$/g, '\\$')}(?![\\w$])`);
      const users = others.filter((o) => re.test(o.code)).length + core.filter((o) => o.path !== c.path && re.test(byPath.get(o.path).code)).length;
      const inside = (f.code.match(new RegExp(`(?<![\\w$])${d.name.replace(/\$/g, '\\$')}(?![\\w$])`, 'g')) || []).length - 1;
      const score = users * 3 + Math.min(inside, 12) * 0.5 + (/^[A-Z]/.test(d.name) ? 0.5 : 0);
      if (users > 0 || inside >= 3) elements.push({ name: d.name, path: c.path, line: d.line, usedBy: users, score });
    }
  }
  elements.sort((a, b) => b.score - a.score);
  const seenEl = new Set();
  const topElements = elements.filter((e) => !seenEl.has(e.name.toLowerCase()) && seenEl.add(e.name.toLowerCase())).slice(0, 8);

  // 5. principles
  const principles = detectPrinciples(files, weight);

  // 6. shape
  const w0 = ranked[0].weight, w1 = ranked[1]?.weight || 0, w2 = ranked[2]?.weight || 0;
  const density = nEdges / files.length, chain = longestChain(edges);
  let shape;
  // calibrated on 52 well-known open-source repos (see the atlas): a chain of imports 3.5x deeper than
  // a balanced tree of the same size is a stack of layers; a leader holding under 2% of the gravity is a spread-out field
  const tall = chain >= 7 && chain >= Math.log2(files.length) * 3.5;
  if (w0 > 0.24 && w0 > 1.8 * w1) shape = 'sun';
  else if (w0 + w1 > 0.3 && w1 > 0.6 * w0 && w1 > 1.5 * w2) shape = 'binary';
  else if (tall) shape = 'tower';
  else if ((density < 0.6 && files.length > 6) || w0 < 0.02) shape = 'nebula';
  else shape = 'constellation';

  return {
    ok: true, version: VERSION, name: opts.name || '',
    stats: { files: files.length, loc: totalLoc, edges: nEdges, chain, coreFiles: core.length, coreLoc, coreShareOfCode: coreLoc / totalLoc, coreShareOfGravity: coreWeight },
    shape: { id: shape, ...SHAPES[shape] },
    core, ground: groundList, elements: topElements, principles, ranked,
  };
}

// Directory → colour, so the mirror shows the neighbourhoods of a codebase.
export const PALETTE = ['#FF2E63', '#00B8FF', '#FFB000', '#7A3CFF', '#00D68F', '#FF3DCB', '#2257FF', '#FF6A00', '#FFE14D', '#9B7BFF'];
export function neighbourhood(path) { const p = path.split('/'); return p.length > 2 ? p.slice(0, 2).join('/') : p.length === 2 ? p[0] : '.'; }

// ---------- twin: which well-known codebase is shaped most like this one ----------
// Compares an analysis with the atlas (site/atlas.json) on the things the engine measures:
// shape, size, depth of the import chain, how much of the code and of the gravity the core holds,
// how dominant the top file is, and which principles it is built on.
export function twin(r, atlas, self = '') {
  if (!r?.ok || !atlas?.length) return null;
  const me = {
    shape: r.shape.id, files: r.stats.files, depth: r.stats.chain / Math.log2(r.stats.files + 1),
    code: r.stats.coreShareOfCode, grav: r.stats.coreShareOfGravity, top: r.ranked[0]?.weight || 0,
    prin: new Set(r.principles.map((p) => p.id)),
  };
  let best = null;
  for (const a of atlas) {
    if (a.repo.toLowerCase() === String(self).toLowerCase()) continue;
    const prin = new Set(a.principles.map((p) => p.id));
    const shared = [...me.prin].filter((p) => prin.has(p));
    const union = new Set([...me.prin, ...prin]).size || 1;
    const d = (a.shape === me.shape ? 0 : 1.2)
      + Math.abs(Math.log((a.files + 1) / (me.files + 1))) / 3
      + Math.abs(a.chain / Math.log2(a.files + 1) - me.depth) / 2
      + Math.abs(a.coreCode - me.code) * 2 + Math.abs(a.coreGravity - me.grav) * 2
      + Math.abs((a.core[0]?.w || 0) - me.top) * 3
      + 1.6 * (1 - shared.length / union);
    if (!best || d < best.d) best = { repo: a.repo, d, sameShape: a.shape === me.shape, shared: a.principles.filter((p) => shared.includes(p.id)).map((p) => ({ id: p.id, title: p.t })) };
  }
  return best && { ...best, closeness: Math.max(0, Math.round(100 - best.d * 30)) };
}
