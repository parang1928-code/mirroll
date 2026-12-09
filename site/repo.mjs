// The code mirror: owner/repo in, its core out. Everything runs in this browser.
import { analyze, isSource, twin } from './core/core.mjs';
import { card, mirrorOrder, colours } from './core/card.mjs';

const $ = (id) => document.getElementById(id);
const L = () => (window.mirrollLang ? window.mirrollLang() : 'en');
const t = (k, ...a) => { const v = window.mirrollT?.[L()]?.[k] ?? window.mirrollT?.en?.[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// where this site's own repo lives, for the "run it yourself" command
const HOME = (() => { const m = location.hostname.match(/^([\w-]+)\.github\.io$/); const seg = location.pathname.split('/').filter(Boolean)[0]; return m ? `${m[1]}/${seg && !seg.includes('.') ? seg : m[1] + '.github.io'}` : 'parang1928-code/mirroll'; })();

// Korean for what the engine says
const KO = {
  sun: ['태양', '파일 하나가 시스템 전체를 궤도에 붙잡고 있습니다.'], binary: ['쌍성', '두 중심이 서로를 끌어당기며 무게를 나눕니다.'],
  constellation: ['별자리', '밝은 파일 몇 개가 각자의 인력을 가집니다.'], tower: ['탑', '층 위에 층이 쌓여, 각 층이 아래층을 딛고 섭니다.'], nebula: ['성운', '느슨하게 퍼져 있습니다. 작은 파일이 많고 강한 연결은 적습니다.'],
  middleware: ['미들웨어 사슬', '모든 요청이 작은 함수들의 줄을 지나가고, 각 함수가 next()로 넘길지 정합니다.'],
  interceptors: ['핵심 호출을 감싸는 인터셉터', '중심 호출 하나를 여러 겹이 감싸, 들어가고 나오는 것을 검사하고 바꿉니다.'],
  adapters: ['갈아끼우는 어댑터', '같은 로직이 어댑터만 바꿔 서로 다른 환경에서 돌아갑니다.'],
  vdom: ['가상 트리와 비교', '화면을 가벼운 트리로 표현하고, 달라진 부분만 실제 화면에 씁니다.'],
  reactivity: ['반응형 상태', '값을 읽으면 구독이 되고, 값을 바꾸면 그 값에 기대던 것이 다시 실행됩니다.'],
  schema: ['검사하는 대신 파싱하는 스키마', '데이터를 스키마로 한 번 정의하면, 파싱이 검증과 변환을 동시에 합니다.'],
  decorators: ['데코레이터로 등록', '함수에 데코레이터를 붙이면 프레임워크가 그것을 모아 등록합니다.'],
  'dependency-injection': ['의존성 주입', '함수가 필요한 것을 선언하면 프레임워크가 찾아서 넣어줍니다.'],
  events: ['이벤트와 리스너', '부분들이 서로 직접 부르지 않고 이벤트를 내보내며 대화합니다.'],
  plugins: ['플러그인 시스템', '핵심은 작게 두고, 기능은 스스로 등록하는 플러그인으로 들어옵니다.'],
  compiler: ['파싱, 변환, 생성', '소스 텍스트가 트리가 되고, 트리가 변환되고, 거기서 새 코드가 만들어집니다.'],
  immutability: ['불변 빌더', '호출마다 기존 객체를 바꾸지 않고 새 객체를 돌려주어 안전하게 이어 붙입니다.'],
  sessions: ['기억하는 세션', '세션 객체가 호출 사이의 상태(설정, 쿠키, 연결)를 이어갑니다.'],
  retry: ['재시도와 타임아웃이 기본', '실패를 전제로 설계해서, 호출을 다시 시도하고 시간 제한을 둡니다.'],
  cli: ['선언으로 만드는 명령어', '명령, 옵션, 인자를 선언하면 명령줄 도구가 조립됩니다.'],
  async: ['처음부터 끝까지 비동기', '프로미스와 await로 흐름을 짜서, 느린 작업이 다른 일을 막지 않습니다.'],
  env: ['환경에서 오는 설정', '동작을 코드에 박지 않고 환경 변수로 바깥에서 정합니다.'],
  static: ['디스크의 파일을 내보내기', '요청을 디스크의 파일에 대응시켜 흘려보냅니다.'],
};
const tr = (id, en, i) => (L() === 'ko' && KO[id] ? KO[id][i] : en);

const MAX_FILES = 600, MAX_BYTES = 8e6, PAR = 16;
let last = null, busy = false;

function parse(v) {
  const m = v.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/.*)?$/);
  return m && !/^\.+$/.test(m[1]) ? { owner: m[1], repo: m[2] } : null;
}

class Fail extends Error { constructor(msg) { super(msg); } }
async function gh(url) {
  let r;
  try { r = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } }); } catch { throw new Fail(t('eNet')); }
  if (r.status === 404) throw new Fail(t('e404'));
  if (r.status === 403 || r.status === 429) {
    const reset = +r.headers.get('x-ratelimit-reset'); const min = reset ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000)) : 30;
    throw new Fail(t('eLimit', min));
  }
  if (!r.ok) throw new Fail(t('eNet'));
  return r.json();
}

async function fetchRepo({ owner, repo }, progress) {
  const meta = await gh(`https://api.github.com/repos/${owner}/${repo}`);
  const branch = meta.default_branch;
  const tree = await gh(`https://api.github.com/repos/${meta.full_name}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  // shallow, source-looking files first; stop at the budget
  let list = tree.tree.filter((x) => x.type === 'blob' && isSource(x.path, x.size || 0));
  list.sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  let bytes = 0; list = list.filter((x) => (bytes += x.size || 0) <= MAX_BYTES).slice(0, MAX_FILES);
  const files = []; let done = 0;
  const q = list.slice();
  async function worker() {
    while (q.length) {
      const x = q.shift();
      try {
        const r = await fetch(`https://raw.githubusercontent.com/${meta.full_name}/${encodeURIComponent(branch)}/${x.path.split('/').map(encodeURIComponent).join('/')}`);
        if (r.ok) files.push({ path: x.path, text: await r.text() });
      } catch {}
      progress(++done, list.length);
    }
  }
  await Promise.all(Array.from({ length: PAR }, worker));
  return { meta, branch, files, truncated: tree.truncated || list.length === MAX_FILES };
}

function bars(r) {
  const ord = mirrorOrder(r.ranked, 96), col = colours(r.ranked), core = new Set(r.core.map((c) => c.path));
  const top = Math.max(...ord.map((b) => b.weight));
  return { cols: ord.map((b) => (core.has(b.path) ? '#FFFFFF' : col.get(b.path))), heights: ord.map((b) => Math.sqrt(b.weight / top)) };
}

function render() {
  if (!last) return;
  const { r, meta, branch, ms } = last;
  const blob = (p, line) => `https://github.com/${meta.full_name}/blob/${encodeURIComponent(branch)}/${p.split('/').map(encodeURIComponent).join('/')}${line ? '#L' + line : ''}`;
  $('cName').textContent = meta.full_name; $('cName').href = meta.html_url;
  $('cMeta').textContent = t('cMeta', r.stats.files, r.stats.loc, ms);
  $('cShapeN').textContent = tr(r.shape.id, r.shape.name, 0); $('cShapeL').textContent = tr(r.shape.id, r.shape.line, 1);
  $('cCoreL').innerHTML = r.core.map((c) => `<li><a href="${blob(c.path)}" target="_blank" rel="noopener">${esc(c.path)}</a><small>${t('cLines', c.loc)}${c.usedBy ? ' · ' + t('cUsed', c.usedBy) : ''}</small></li>`).join('');
  $('cSum').textContent = t('cSum', r.core.length, r.stats.files, Math.round(r.stats.coreShareOfGravity * 100), Math.round(r.stats.coreShareOfCode * 100));
  $('cPrinL').innerHTML = r.principles.length ? r.principles.map((p) => `<div class="prin"><b>${esc(tr(p.id, p.title, 0))}</b><p>${esc(tr(p.id, p.line, 1))}</p>${p.evidence.slice(0, 2).map((e) => `<a href="${blob(e.path, e.line)}" target="_blank" rel="noopener"><code>${esc(e.snip)}</code><small>${esc(e.path)}:${e.line}</small></a>`).join('')}<p class="cgl">${t('cMore', Math.max(0, p.count - 2))}</p></div>`).join('') : `<p class="csum">${t('cNone')}</p>`;
  $('cElL').innerHTML = r.elements.map((e) => `<a href="${blob(e.path, e.line)}" target="_blank" rel="noopener">${esc(e.name)}${e.usedBy ? `<small>${e.usedBy}</small>` : ''}</a>`).join('');
  $('cElL').previousElementSibling.hidden = $('cElL').hidden = !r.elements.length;
  $('cGroundW').hidden = !r.ground.length;
  $('cGroundL').innerHTML = r.ground.map((g) => `<li><a href="${blob(g.path)}" target="_blank" rel="noopener">${esc(g.path)}</a><small>${t('cUsed', g.usedBy)}</small></li>`).join('');
  $('cCmd').textContent = `npx github:${HOME} ${meta.full_name}`;
  $('cCard').alt = `${meta.full_name}: ${r.shape.name}. Core: ${r.core.map((c) => c.path).join(', ')}`;
  // the famous codebase it is shaped most like, from the atlas
  const tw = last.twin;
  $('cTwin').hidden = !tw;
  if (tw) {
    const why = [tw.sameShape ? t('twinShape', tr(r.shape.id, r.shape.name, 0)) : '', tw.shared.length ? t('twinPrin', tw.shared.map((p) => tr(p.id, p.title, 0)).join(', ')) : ''].filter(Boolean).join(' · ');
    $('cTwin').innerHTML = `${esc(t('twinL'))}<br><a href="atlas.html#${encodeURIComponent(tw.repo).replace('%2F', '/')}">${esc(tw.repo)}</a>${why ? `<small>${esc(why)}</small>` : ''}`;
  }
}
let ATLAS = null;
const atlas = async () => { if (!ATLAS) try { ATLAS = await (await fetch('atlas.json')).json(); } catch { ATLAS = []; } return ATLAS; };

async function run(input, { push = true } = {}) {
  if (busy) return;
  const target = parse(input || ''), hint = $('repoHint');
  hint.classList.remove('err'); hint.textContent = t('repoH');
  if (!target) { hint.classList.add('err'); hint.textContent = t('eFormat'); $('repo').focus(); return; }
  busy = true; const t0 = performance.now();
  window.mirrollShow('read');
  $('read').querySelector('.stage').textContent = t('rStage');
  $('read').querySelector('h2').textContent = t('rRead');
  $('readp').textContent = t('rFetch');
  scrollTo({ top: 0 });
  try {
    const { meta, branch, files } = await fetchRepo(target, (i, n) => { $('readp').textContent = t('rFiles', i, n); });
    await new Promise((r) => setTimeout(r, 30));
    const r = analyze(files, { name: meta.full_name });
    if (!r.ok) throw new Fail(r.reason);
    last = { r, meta, branch, ms: performance.now() - t0, twin: twin(r, await atlas(), meta.full_name) };
    window.codeBars = bars(r);
    const svg = card(r, { name: meta.full_name });
    if ($('cCard').src.startsWith('blob:')) URL.revokeObjectURL($('cCard').src);
    $('cCard').src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    last.svg = svg;
    render();
    window.mirrollShow('codeRes');
    if (push) history.pushState({ repo: meta.full_name }, '', `?repo=${meta.full_name}`);
    document.title = `${meta.full_name} · Mirroll`;
  } catch (e) {
    window.mirrollShow('intro');
    hint.classList.add('err'); hint.textContent = e instanceof Fail ? e.message : t('eNet');
    if (e instanceof Fail && /limit|한도|시간당/.test(e.message)) hint.textContent += ` npx github:${HOME} ${target.owner}/${target.repo}`;
    $('repo').value = `${target.owner}/${target.repo}`;
  } finally { busy = false; }
}

async function savePng() {
  if (!last) return;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(last.svg);
  await img.decode();
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630; c.getContext('2d').drawImage(img, 0, 0);
  const a = document.createElement('a'); a.download = `mirroll-${last.meta.full_name.replace('/', '-')}.png`; a.href = c.toDataURL('image/png'); a.click();
}

addEventListener('DOMContentLoaded', () => {
  $('repoForm').addEventListener('submit', (e) => { e.preventDefault(); run($('repo').value); });
  document.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { $('repo').value = b.dataset.r; run(b.dataset.r); }));
  $('cAgain').onclick = () => { window.codeBars = null; window.mirrollShow('intro'); history.pushState({}, '', location.pathname); document.title = 'Mirroll · a mirror for what matters'; $('repo').value = ''; $('repo').focus(); };
  $('cSave').onclick = savePng;
  $('cLink').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('cLink').textContent = t('cCopied'); setTimeout(() => ($('cLink').textContent = t('cCopy')), 1600); } catch {} };
  addEventListener('mirroll:lang', render);
  addEventListener('popstate', () => { const q = new URLSearchParams(location.search).get('repo'); if (q) run(q, { push: false }); else { window.codeBars = null; window.mirrollShow('intro'); } });
  const q = new URLSearchParams(location.search).get('repo');
  if (q) run(q, { push: false });
});
