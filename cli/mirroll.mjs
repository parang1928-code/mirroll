#!/usr/bin/env node
// mirroll — find the core of any codebase.
//   npx github:parang1928-code/mirroll                 this folder
//   npx github:parang1928-code/mirroll expressjs/express   any public GitHub repo
// Zero dependencies. Writes mirroll.svg unless --no-svg.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join, relative, resolve, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { analyze, isSource, VERSION } from '../core/core.mjs';
import { card, mirrorOrder, colours } from '../core/card.mjs';

const args = process.argv.slice(2);
const flag = (k) => args.includes(k);
const val = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const target = args.find((a, i) => !a.startsWith('-') && !['--svg', '--name'].includes(args[i - 1]));

if (flag('-h') || flag('--help')) {
  console.log(`mirroll ${VERSION} — find the core of any codebase

  usage   mirroll [folder | owner/repo | https://github.com/owner/repo] [options]

  --svg <file>   where to write the card (default mirroll.svg)
  --no-svg       do not write a card
  --json         print the full analysis as JSON
  --name <text>  name shown on the card

  How it works: every import between files becomes an edge. PageRank says what
  the code depends on; betweenness says what sits in the middle of the traffic.
  Together they find the engine (the core) and the ground it stands on.
  Then it lists the core's most-used functions and the architectural ideas it
  can prove, each with a file and line. JavaScript, TypeScript and Python.`);
  process.exit(0);
}

// ---------- read ----------
let root = resolve(target && existsSync(target) ? target : '.'), cleanup = null, name = val('--name');
const gh = target && !existsSync(target) && target.match(/^(?:https?:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/);
if (target && !existsSync(target) && !gh) { console.error(`mirroll: "${target}" is not a folder or a GitHub repo (owner/repo).`); process.exit(1); }
if (gh) {
  const dir = mkdtempSync(join(tmpdir(), 'mirroll-'));
  process.stderr.write(`Cloning ${gh[1]}/${gh[2]}…\n`);
  try { execFileSync('git', ['clone', '--depth', '1', '--quiet', `https://github.com/${gh[1]}/${gh[2]}.git`, dir], { stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) { console.error(`mirroll: could not clone ${gh[1]}/${gh[2]}. Is it public, and is git installed?`); process.exit(1); }
  root = dir; cleanup = () => rmSync(dir, { recursive: true, force: true }); name ||= `${gh[1]}/${gh[2]}`;
}
name ||= basename(root);

const files = [];
(function walk(d) {
  let entries; try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = join(d, e.name), rel = relative(root, p).split('\\').join('/');
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) { const size = statSync(p).size; if (isSource(rel, size)) files.push({ path: rel, text: readFileSync(p, 'utf8') }); }
  }
})(root);

const r = analyze(files, { name });
cleanup?.();
if (flag('--json')) { if (r.ok && val('--svg') && !flag('--no-svg')) writeFileSync(val('--svg'), card(r, { name })); const { ranked, ...rest } = r; console.log(JSON.stringify({ ...rest, ranked: ranked?.slice(0, 50) }, null, 2)); process.exit(r.ok ? 0 : 2); }
if (!r.ok) { console.error(`mirroll: ${r.reason}`); process.exit(2); }

// ---------- print ----------
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const fg = (hex, s) => (tty ? `\x1b[38;2;${rgb(hex).join(';')}m${s}\x1b[0m` : s);
const dim = (s) => (tty ? `\x1b[2m${s}\x1b[0m` : s), bold = (s) => (tty ? `\x1b[1m${s}\x1b[0m` : s);
const cols = Math.min(process.stdout.columns || 80, 100) - 4;

const bars = mirrorOrder(r.ranked, cols), col = colours(r.ranked), core = new Set(r.core.map((c) => c.path));
const top = Math.max(...bars.map((b) => b.weight)), ROWS = 8, BL = ' ▁▂▃▄▅▆▇█';
const level = (b) => Math.max(1, Math.round(Math.sqrt(b.weight / top) * ROWS * 8));
let out = '\n';
for (let row = ROWS - 1; row >= 0; row--) {
  out += '  ' + bars.map((b) => { const l = level(b) - row * 8; const ch = l >= 8 ? '█' : l > 0 ? BL[l] : ' '; return fg(core.has(b.path) ? '#FFFFFF' : col.get(b.path), ch); }).join('') + '\n';
}
out += '  ' + dim('─'.repeat(bars.length)) + '\n';
for (let row = 0; row < 2; row++) out += '  ' + bars.map((b) => (level(b) > (row + 1) * 16 ? fg(col.get(b.path), dim('▒')) : ' ')).join('') + '\n';

const L = (k, v) => `  ${dim(k.padEnd(10))}${v}\n`;
const pct = (x) => `${Math.round(x * 100)}%`;
out += '\n' + L('', bold(name) + dim(`  ${r.stats.files} files · ${r.stats.loc.toLocaleString('en-US')} lines`));
out += L('Shape', bold(r.shape.name) + '  ' + r.shape.line);
out += '\n' + L('Core', r.core.map((c, i) => (i ? ' '.repeat(12) : '') + fg('#FFFFFF', c.path) + dim(`  ${c.loc} lines${c.usedBy ? ` · used by ${c.usedBy}` : ''}`)).join('\n'));
out += L('', dim(`${r.core.length} of ${r.stats.files} files hold ${pct(r.stats.coreShareOfGravity)} of the weight with ${pct(r.stats.coreShareOfCode)} of the code`));
if (r.ground.length) out += '\n' + L('Ground', r.ground.map((g) => g.path + dim(` (used by ${g.usedBy})`)).join(dim(' · ')));
if (r.elements.length) out += '\n' + L('Elements', r.elements.map((e) => bold(e.name)).join(dim(' · ')));
if (r.principles.length) {
  out += '\n';
  r.principles.forEach((p, i) => {
    out += L(i ? '' : 'Principle', bold(p.title));
    out += L('', p.line);
    const e = p.evidence[0];
    out += L('', dim(`${e.path}:${e.line}  `) + dim(e.snip) + dim(`  (+${p.count - 1} more)`));
  });
} else out += '\n' + L('Principle', dim('No single architectural pattern dominates.'));

if (!flag('--no-svg')) {
  const file = val('--svg') || 'mirroll.svg';
  writeFileSync(file, card(r, { name }));
  out += '\n' + L('Card', `${file}  ${dim('→ add it to your README: ![core](./' + file + ')')}`);
}
process.stdout.write(out + '\n');
