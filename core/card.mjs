// The Mirroll card: one glowing bar per file, the core burning at the centre, its reflection below.
// Returns an SVG string. Used by the CLI (written to mirroll.svg) and by the website (rendered to PNG for sharing).
import { PALETTE } from './core.mjs';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clip = (s, n) => (s.length > n ? '…' + s.slice(-(n - 1)) : s);

// place the heaviest file in the middle, the next ones alternating outwards
export function mirrorOrder(ranked, max = 96) {
  const list = ranked.slice(0, max), out = new Array(list.length);
  const mid = Math.floor((list.length - 1) / 2);
  list.forEach((f, i) => { const k = i % 2 ? mid + Math.ceil(i / 2) : mid - i / 2; out[Math.min(Math.max(k, 0), list.length - 1)] = f; });
  return out.filter(Boolean);
}

// colour by neighbourhood (folder below the shared prefix); a repo living in one folder gets a colour per file instead
export function colours(ranked) {
  const dirs = ranked.map((f) => f.path.split('/').slice(0, -1));
  let common = 0; if (dirs.length) while (dirs.every((d) => d.length > common && d[common] === dirs[0][common])) common++;
  const hood = (f) => { const p = f.path.split('/'); return p.length - 1 > common ? p[common] : '.'; };
  const groups = [...new Set(ranked.map(hood))];
  if (groups.length < 3) return new Map(ranked.map((f, i) => [f.path, PALETTE[(i * 3) % PALETTE.length]]));
  return new Map(ranked.map((f) => [f.path, PALETTE[groups.indexOf(hood(f)) % PALETTE.length]]));
}

export function card(r, { name = r.name || '', width = 1200, height = 630 } = {}) {
  const W = width, H = height, col = colours(r.ranked), core = new Set(r.core.map((c) => c.path));
  const bars = mirrorOrder(r.ranked);
  const top = Math.max(...bars.map((b) => b.weight));
  const n = bars.length, x0 = 64, x1 = W - 64, step = (x1 - x0) / n, bw = Math.max(2, Math.min(9, step * 0.55));
  const horizon = 300, maxH = 220;
  let glow = '', crisp = '', refl = '';
  bars.forEach((b, i) => {
    const h = Math.max(8, Math.sqrt(b.weight / top) * maxH), x = x0 + step * (i + 0.5), c = core.has(b.path) ? '#FFFFFF' : col.get(b.path);
    const tint = core.has(b.path) ? col.get(b.path) : c;
    crisp += `<rect x="${(x - bw / 2).toFixed(1)}" y="${(horizon - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${(bw / 2).toFixed(1)}" fill="${c}" opacity="${core.has(b.path) ? 1 : 0.92}"/>`;
    glow += `<rect x="${(x - bw).toFixed(1)}" y="${(horizon - h).toFixed(1)}" width="${(bw * 2).toFixed(1)}" height="${h.toFixed(1)}" rx="${bw.toFixed(1)}" fill="${tint}"/>`;
    refl += `<rect x="${(x - bw / 2).toFixed(1)}" y="${horizon + 6}" width="${bw.toFixed(1)}" height="${(h * 0.45).toFixed(1)}" rx="${(bw / 2).toFixed(1)}" fill="${tint}"/>`;
  });
  const p = r.principles[0];
  const coreLines = r.core.slice(0, 3).map((c, i) => `<text x="64" y="${452 + i * 30}" class="f">${esc(clip(c.path, 44))}</text>`).join('');
  const more = r.core.length > 3 ? `<text x="64" y="${452 + 3 * 30}" class="m">+ ${r.core.length - 3} more</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <filter id="g" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="s" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
  <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <mask id="rm"><rect x="0" y="${horizon}" width="${W}" height="120" fill="url(#fade)"/></mask>
  <linearGradient id="hz" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <style>
    text{font-family:"Pretendard Variable",Pretendard,Inter,-apple-system,"Segoe UI",Roboto,sans-serif;fill:#EEEAE3}
    .t{font-size:30px;font-weight:800;letter-spacing:-.02em}.k{font-size:15px;fill:#8F8A82;font-weight:600}
    .f{font-size:21px;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.m{font-size:17px;fill:#8F8A82}
    .sh{font-size:44px;font-weight:850;letter-spacing:-.03em}.p{font-size:22px;font-weight:700}.pl{font-size:17px;fill:#B9B3AA}
  </style>
</defs>
<rect width="${W}" height="${H}" fill="#121110"/>
<text x="64" y="58" class="t">${esc(name || 'this codebase')}</text>
<text x="${W - 64}" y="58" class="k" text-anchor="end">mirroll · ${r.stats.files} files · ${r.stats.loc.toLocaleString('en-US')} lines</text>
<g filter="url(#g)" opacity=".85">${glow}</g>
<g filter="url(#s)" opacity=".7">${glow}</g>
<g>${crisp}</g>
<rect x="40" y="${horizon + 2}" width="${W - 80}" height="1" fill="url(#hz)"/>
<g mask="url(#rm)" filter="url(#s)" opacity=".8">${refl}</g>
<text x="64" y="416" class="k">The core · ${r.core.length} of ${r.stats.files} files</text>
${coreLines}${more}
<text x="640" y="416" class="k">Shape</text>
<text x="640" y="462" class="sh">${esc(r.shape.name)}</text>
${p ? `<text x="640" y="508" class="p">${esc(p.title)}</text><text x="640" y="538" class="pl">${esc(p.evidence[0].path.split('/').pop())}:${p.evidence[0].line} and ${p.count - 1} more places</text>` : `<text x="640" y="508" class="pl">${esc(r.shape.line)}</text>`}
</svg>`;
}
