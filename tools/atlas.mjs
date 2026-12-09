// Builds the atlas: the core of every repo cloned into one folder (see tools/atlas-list.txt).
import { analyze, isSource } from '../core/core.mjs';
import { card } from '../core/card.mjs';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execSync } from 'node:child_process';
// usage: node tools/atlas.mjs <dir of clones named owner_repo> <out dir>
const A = process.argv[2] || 'atlas-src', OUT = process.argv[3] || 'site', out = [];
for (const dir of readdirSync(A).filter(d => d.includes('_') && statSync(join(A, d)).isDirectory()).sort()) {
  const root = join(A, dir), files = [];
  (function walk(d){ for (const n of readdirSync(d)) { if (n === '.git' || n === 'node_modules') continue; const p = join(d,n); let s; try { s = statSync(p); } catch { continue; } if (s.isDirectory()) walk(p); else { const rel = relative(root,p); if (isSource(rel, s.size)) files.push({ path: rel, text: readFileSync(p,'utf8') }); } } })(root);
  let slug; try { slug = execSync(`git -C ${root} remote get-url origin`).toString().trim().replace(/^https:\/\/github.com\//,'').replace(/\.git$/,''); } catch { slug = dir.replace('_','/'); }
  let sha = ''; try { sha = execSync(`git -C ${root} rev-parse HEAD`).toString().trim(); } catch {}
  const t = Date.now(); const r = analyze(files, { name: slug }); const ms = Date.now() - t;
  if (!r.ok) { console.log(slug, 'SKIP', r.reason); continue; }
  const lang = files.filter(f => f.path.endsWith('.py')).length > files.length / 2 ? 'Python' : 'JS/TS';
  out.push({ repo: slug, sha, lang, ms, files: r.stats.files, edges: r.stats.edges, chain: r.stats.chain,
    shape: r.shape.id, loc: r.stats.loc, coreGravity: +r.stats.coreShareOfGravity.toFixed(3), coreCode: +r.stats.coreShareOfCode.toFixed(3),
    core: r.core.map(c => ({ p: c.path, w: +c.weight.toFixed(3), loc: c.loc, by: c.usedBy })),
    ground: r.ground.slice(0, 4).map(g => ({ p: g.path, by: g.usedBy })),
    elements: r.elements.slice(0, 6).map(e => ({ n: e.name, by: e.usedBy, at: `${e.path}:${e.line}` })),
    principles: r.principles.slice(0, 3).map(p => ({ id: p.id, t: p.title, line: p.line, c: p.count, at: `${p.evidence[0].path}:${p.evidence[0].line}` })) });
  try { writeFileSync(`${OUT}/atlas/${slug.replace('/','__')}.svg`, card(r, { name: slug })); } catch (e) { console.log('card fail', slug, e.message); }
  console.log(slug.padEnd(28), r.shape.id.padEnd(13), String(r.stats.files).padStart(5), (ms+'ms').padStart(7), r.core.map(c => c.path).join(' | ').slice(0, 110));
}
// the best-known projects first, in the order of the list
const list = readFileSync(new URL('./atlas-list.txt', import.meta.url), 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter(Boolean);
const rank = (r) => { const i = list.findIndex((l) => l.replace(/\/$/, '').endsWith(r.repo.toLowerCase())); return i < 0 ? 999 : i; };
out.sort((a, b) => rank(a) - rank(b));
writeFileSync(`${OUT}/atlas.json`, JSON.stringify(out));
console.log(out.length, 'repos', JSON.stringify(out).length, 'bytes');
