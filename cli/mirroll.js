#!/usr/bin/env node
// mirroll for code: what does this codebase actually value?
// Reads every source file, measures what it spends its lines on, and draws one line per file.
// Zero dependencies. Usage: mirroll [dir] [--svg out.svg] [--json]
'use strict';
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const root = path.resolve(args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--svg') || '.');
if (args.includes('--help') || args.includes('-h')) {
  console.log(`mirroll - what does this codebase value?

  usage: mirroll [dir] [--svg mirroll.svg] [--json] [--no-svg]

  Every file is read and scored against eight values by what its lines do:
  tests and error handling, comments and types, auth and validation, caching
  and concurrency, interface and accessibility, languages, data, automation.
  Writes mirroll.svg: one line per file, colored by what that file cares about most.`);
  process.exit(0);
}

const VALUES = [
  { id: 'reliability', name: 'Reliability', color: '#2E7D5B', line: 'It tests itself and plans for failure.',
    path: /(^|[\\/])(tests?|__tests__|spec|e2e|cypress|playwright)[\\/]|\.(test|spec)\.\w+$|_test\.(go|py)$|test_\w+\.py$/i,
    kw: /\b(assert\w*|expect|describe|it\(|test\(|try|catch|except|finally|rescue|retry|retries|fallback|timeout|throw|raise|panic|recover|Result<|unwrap_or|errors?\.(New|Is|As)|ErrorBoundary)\b/g },
  { id: 'clarity', name: 'Clarity', color: '#3D5A98', line: 'It explains itself to the next person.',
    path: /\.(md|mdx|rst|adoc)$|(^|[\\/])docs?[\\/]|\.d\.ts$/i, kw: /(@param|@returns?|@type|@example|"""|\binterface\b|\btype\s+\w+\s*=|:\s*(string|number|boolean)\b|->\s*\w+)/g, comments: true },
  { id: 'security', name: 'Security', color: '#A23B3B', line: 'It guards the door before it opens it.',
    path: /(auth|security|permission|policy|crypto|middleware[\\/]auth|rls|acl)/i,
    kw: /\b(auth\w*|token|jwt|session|csrf|xss|sanitiz\w*|escape|validat\w*|permission|role|rbac|hash|bcrypt|argon2|encrypt\w*|decrypt|secret|signature|verify|rate[_-]?limit|helmet|cors|zod|yup|joi)\b/gi },
  { id: 'speed', name: 'Speed', color: '#C77D1E', line: 'It counts milliseconds.',
    path: /(cache|perf|bench|worker|queue|pool)/i,
    kw: /\b(cache\w*|memo\w*|useMemo|useCallback|lru|debounce|throttle|lazy|prefetch|preload|batch\w*|parallel|concurren\w*|Promise\.all|goroutine|chan\b|async|await|worker|pool|index(es)?|benchmark|perf\w*|stream\w*|buffer)\b/gi },
  { id: 'craft', name: 'Craft', color: '#8E4C9E', line: 'It cares how things look and feel.',
    path: /\.(css|scss|sass|less|styl|svg)$|(^|[\\/])(components?|ui|styles?|theme|design)[\\/]/i,
    kw: /\b(aria-\w+|role=|alt=|className|style|animation|transition|hover|focus|theme|color|font|layout|flex|grid|tailwind|motion|keyframes|responsive|dark)\b/gi },
  { id: 'reach', name: 'Reach', color: '#2A8FA6', line: 'It wants to be used everywhere, by everyone.',
    path: /(i18n|l10n|locales?|translations?|lang)[\\/]|\.(po|pot|xliff|arb)$/i,
    kw: /\b(i18n|t\(|translate|locale|intl|Intl\.|lang|language|rtl|timezone|currency|plural)\b/gi },
  { id: 'data', name: 'Data', color: '#5B6B2E', line: 'It treats information as the real product.',
    path: /\.(sql|prisma|graphql|gql)$|(^|[\\/])(migrations?|models?|schemas?|db|database|entities|repositories)[\\/]/i,
    kw: /\b(select|insert|update|delete|join|where|schema|model|migration|table|column|query|orm|prisma|sequelize|mongoose|sqlalchemy|transaction|foreign key|primary key)\b/gi },
  { id: 'automation', name: 'Automation', color: '#6B6B6B', line: 'It does the boring work for you.',
    path: /(^|[\\/])\.github[\\/]|(^|[\\/])(scripts?|bin|tools?|ci|deploy|infra|terraform|k8s|helm)[\\/]|Dockerfile|Makefile|\.ya?ml$|\.(sh|bash|ps1|tf)$/i,
    kw: /\b(script|cron|schedule|deploy|build|pipeline|workflow|docker|ci|cd|release|publish|lint|format|hook|automat\w*)\b/gi },
];
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'vendor', '.next', 'coverage', '__pycache__', '.venv', 'venv', 'target', '.turbo', '.cache', '.idea', '.vscode']);
const EXT = /\.(js|mjs|cjs|ts|tsx|jsx|py|go|rb|rs|java|kt|swift|php|cs|c|cc|cpp|h|hpp|vue|svelte|css|scss|sass|less|html|sql|prisma|graphql|gql|md|mdx|ya?ml|toml|sh|bash|tf|ex|exs|dart|lua|po|svg)$|Dockerfile$|Makefile$/i;
const COMMENT = /^\s*(\/\/|#(?!!)|\/\*|\*|<!--|--\s|;;|""")/;

function walk(dir, out = [], depth = 0) {
  if (depth > 14) return out;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  ents.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of ents) {
    if (SKIP.has(e.name) || (e.name.startsWith('.') && e.name !== '.github')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out, depth + 1);
    else if (e.isFile() && EXT.test(e.name) && !/\.min\.|lock(file)?\.|-lock\.|\.map$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(root).slice(0, 5000);
const results = [];
for (const f of files) {
  let t; try { const s = fs.statSync(f); if (s.size > 800e3) continue; t = fs.readFileSync(f, 'utf8'); } catch { continue; }
  const r = path.relative(root, f);
  const lines = t.split('\n'); const n = lines.filter((l) => l.trim()).length; if (!n) continue;
  const s = VALUES.map((v) => {
    let x = (t.match(v.kw) || []).length / n;              // how densely the file speaks this value
    if (v.path.test(r)) x += 0.6;                          // what the file is, by where it lives
    if (v.comments) x += lines.filter((l) => COMMENT.test(l)).length / n;
    return x;
  });
  const sum = s.reduce((a, b) => a + b, 0) || 1;
  const mix = s.map((x) => x / sum);
  const top = mix.indexOf(Math.max(...mix));
  results.push({ file: r, lines: n, mix, top });
}
if (!results.length) { console.error('mirroll: no source files found in ' + root); process.exit(1); }

// weight each file by its size, but dampen giants so one generated file cannot dominate
const w = VALUES.map(() => 0); let W = 0;
for (const r of results) { const k = Math.sqrt(r.lines); r.mix.forEach((x, i) => { w[i] += x * k; }); W += k; }
const share = w.map((x) => x / W);
const order = share.map((x, i) => i).sort((a, b) => share[b] - share[a]);
const A = VALUES[order[0]], B = VALUES[order[1]];
const name = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).name; } catch { return path.basename(root); } })();

if (args.includes('--json')) {
  console.log(JSON.stringify({ name, files: results.length, values: order.map((i) => ({ value: VALUES[i].id, share: +share[i].toFixed(4) })), perFile: results.map((r) => ({ file: r.file, value: VALUES[r.top].id })) }, null, 2));
} else {
  const tty = process.stdout.isTTY && !process.env.NO_COLOR;
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(';');
  const paint = (h, s) => (tty ? `\x1b[38;2;${rgb(h)}m${s}\x1b[0m` : s);
  const bold = (s) => (tty ? `\x1b[1m${s}\x1b[0m` : s);
  console.log(`\n${bold('mirroll')}  ${results.length} files in ${name}\n`);
  const cols = Math.min(results.length, 72);
  const strip = Array.from({ length: cols }, (_, i) => results[Math.floor((i * results.length) / cols)]).map((r) => paint(VALUES[r.top].color, '┃')).join('');
  console.log('  ' + strip + '\n');
  console.log(`  This codebase values ${bold(paint(A.color, A.name))} and ${bold(paint(B.color, B.name))}.\n  ${A.line}\n`);
  const max = share[order[0]];
  for (const i of order) {
    const v = VALUES[i], bar = '━'.repeat(Math.max(1, Math.round((share[i] / max) * 28)));
    console.log(`  ${v.name.padEnd(12)} ${paint(v.color, bar.padEnd(28))} ${(share[i] * 100).toFixed(0).padStart(3)}%`);
  }
  console.log('');
}

/* SVG: one vertical line per file, in path order, then a proportional band */
if (!args.includes('--no-svg') && !args.includes('--json')) {
  const out = path.resolve(opt('--svg') || path.join(root, 'mirroll.svg'));
  const Wd = 840, H = 300, x0 = 40, sw = Wd - 80, n = results.length, step = sw / n, lw = Math.max(1, Math.min(6, step * 0.7));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = results.map((r, i) => `<rect x="${(x0 + i * step).toFixed(2)}" y="96" width="${lw.toFixed(2)}" height="${(60 + 40 * Math.max(...r.mix)).toFixed(1)}" fill="${VALUES[r.top].color}"><title>${esc(r.file)}: ${VALUES[r.top].name}</title></rect>`).join('');
  let bx = x0; const band = order.map((i) => { const bw = share[i] * sw; const s = `<rect x="${bx.toFixed(2)}" y="214" width="${Math.max(0, bw - 2).toFixed(2)}" height="8" fill="${VALUES[i].color}"/>`; bx += bw; return s; }).join('');
  const legend = order.slice(0, 4).map((i, k) => `<g transform="translate(${x0 + k * 200},252)"><rect width="16" height="3" y="-4" fill="${VALUES[i].color}"/><text x="24" font-size="13" fill="#1B1E22">${VALUES[i].name} ${(share[i] * 100).toFixed(0)}%</text></g>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wd} ${H}" width="${Wd}" height="${H}" font-family="ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif">
<rect width="100%" height="100%" fill="#FFFFFF"/>
<text x="${x0}" y="44" font-size="20" font-weight="700" fill="#1B1E22">${esc(name)} values <tspan fill="${A.color}">${A.name}</tspan> and <tspan fill="${B.color}">${B.name}</tspan></text>
<text x="${x0}" y="70" font-size="13" fill="#5F656D">${n} files, one line each · mirroll</text>
${lines}${band}${legend}
</svg>`;
  fs.writeFileSync(out, svg);
  const inRepo = !path.relative(root, out).startsWith('..');
  console.log(`  Wrote ${path.relative(process.cwd(), out) || out}.` + (inRepo ? ` Add it to your README:\n\n  ![What this codebase values](./${path.relative(root, out).replace(/\\/g, '/')})\n` : '\n'));
}
