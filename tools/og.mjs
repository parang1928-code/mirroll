// Draws the share image (1200×630) as SVG; CI renders it to site/og.png.
import { writeFileSync } from 'node:fs';
const P = ['#FF2E63', '#00B8FF', '#FFB000', '#7A3CFF', '#00D68F', '#FF3DCB', '#2257FF', '#FF6A00'];
const W = 1200, H = 630, n = 72, x0 = 60, step = (W - 120) / n, hz = 330;
let bars = '', refl = '';
for (let i = 0; i < n; i++) {
  const u = (i + 0.5) / n, bell = Math.exp(-(((u - 0.5) / 0.26) ** 2));
  const h = 24 + 250 * bell * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.37 + 1)));
  const x = x0 + step * (i + 0.5) - 4, c = P[(i * 7 + (i >> 2)) % P.length];
  bars += `<rect x="${x.toFixed(1)}" y="${(hz - h).toFixed(1)}" width="8" height="${h.toFixed(1)}" rx="4" fill="${c}"/>`;
  refl += `<rect x="${x.toFixed(1)}" y="${hz + 6}" width="8" height="${(h * 0.4).toFixed(1)}" rx="4" fill="${c}"/>`;
}
const font = 'Pretendard, Inter, DejaVu Sans, sans-serif';
writeFileSync(process.argv[2] || 'og.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="b" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="16"/></filter><filter id="s"><feGaussianBlur stdDeviation="3"/></filter>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121110" stop-opacity=".45"/><stop offset="1" stop-color="#121110"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="#121110"/><g filter="url(#b)" opacity=".8">${bars}</g><g>${bars}</g>
<rect x="60" y="${hz + 2}" width="1080" height="1.5" fill="#fff" opacity=".35"/><g filter="url(#s)" opacity=".55">${refl}</g><rect x="0" y="${hz + 3}" width="${W}" height="130" fill="url(#f)"/>
<text x="600" y="520" text-anchor="middle" font-family="${font}" font-weight="800" font-size="66" fill="#EEEAE3" letter-spacing="-2">Mirroll</text>
<text x="600" y="570" text-anchor="middle" font-family="${font}" font-size="26" fill="#9A948A">A mirror for what matters</text></svg>`);
