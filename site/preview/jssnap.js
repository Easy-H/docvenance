// 펼친 파일(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지)을 빌드할 때 Chrome에서 열어 정적 그림으로 꺼낸다. build/가 페이지를 다 쓴 뒤 부른다.
//
// - 만든 사이트를 이 컴퓨터 안에서만 열리는 임시 서버로 띄우고 실제 페이지를 연다. 상대 경로가 배포본과 똑같이 통한다.
// - 페이지마다 밝은·어두운 테마로 한 번씩 연다.
// - SVG는 그대로 꺼내고, 지도와 웹 페이지처럼 HTML로 옮길 수 없는 것은 PNG로 찍어 _run/에 둔다.
// - 그림을 꺼내도 페이지에는 같은 id가 생기지 않게 이름을 바꾼다. 스크립트와 이벤트 속성은 빼고, 입력 칸은 누를 수 없게 한다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { createServer, listen } from './server.js';
import { quote, sha256 } from '../shared/text.js';
import { language } from '../shared/i18n.js';

const MAC = process.platform === 'darwin';
const TIMEOUT = 60;  // 한 페이지를 여는 데서 그림이 모두 나올 때까지(초)
const THEMES = ['light', 'dark'];


// ---------------------------------------------------------------- 페이지 안에서 도는 함수

// HTML로 옮길 수 없는 요소에 번호를 붙이고 개수를 돌려준다.
const MARK = n => {
  const out = document.querySelector(`.js-run[data-snap="${n}"] > .run-out`);
  let k = 0;
  out.querySelectorAll('*').forEach(el => {
    if (!(el.matches('canvas, .rs-map, .rs-3d, iframe, video, object, embed, img[src^="blob:"]') || el.shadowRoot)) return;
    if (el.parentElement.closest('[data-snap-shot]')) return;
    el.setAttribute('data-snap-shot', k++);
  });
  return k;
};

const EXTRACT = ([n, prefix, shots]) => {
  const out = document.querySelector(`.js-run[data-snap="${n}"] > .run-out`);
  const copy = out.cloneNode(true);
  const from = [...out.querySelectorAll('*')], to = [...copy.querySelectorAll('*')];
  const ids = new Set(from.map(el => el.id).filter(Boolean));
  const rename = s => s.replace(/url\((["']?)#([^"')]+)\1\)/g, (m, q, id) => ids.has(id) ? `url(${q}#${prefix}${id}${q})` : m);
  from.forEach((el, i) => {
    const c = to[i];
    if (el.matches('script')) { c.remove(); return; }
    if (el.hasAttribute('data-snap-shot')) {
      const src = shots[el.getAttribute('data-snap-shot')];
      if (!src) { c.remove(); return; }
      const img = document.createElement('img');
      img.src = src;
      img.alt = el.getAttribute('aria-label') || el.getAttribute('alt') || '';
      img.style.cssText = `width: ${el.getBoundingClientRect().width}px; max-width: 100%; height: auto`;
      c.replaceWith(img);
      return;
    }
    // 화면에서 바뀐 값은 속성에 남지 않으므로 옮겨 적는다.
    if (el.matches('input')) { c.setAttribute('value', el.value); c.toggleAttribute('checked', el.checked); }
    if (el.matches('textarea')) c.textContent = el.value;
    if (el.matches('option')) c.toggleAttribute('selected', el.selected);
    if (el.matches('input, select, textarea, button')) c.setAttribute('disabled', '');
    // 좁은 화면에서 잘리지 않고 줄어들려면 viewBox가 있어야 한다.
    if (el.matches('svg') && !el.parentElement.closest('svg') && !el.hasAttribute('viewBox')) {
      const w = el.width.baseVal.value, h = el.height.baseVal.value;
      if (w && h) c.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    for (const a of [...c.attributes]) {
      if (/^on/i.test(a.name)) c.removeAttribute(a.name);
      else if (a.name === 'id') c.id = prefix + a.value;
      else if (/^(xlink:)?href$/.test(a.name) && a.value[0] === '#' && ids.has(a.value.slice(1))) a.value = '#' + prefix + a.value.slice(1);
      else if (/^(for|list|aria-(labelledby|describedby|controls))$/.test(a.name)) a.value = a.value.split(/\s+/).map(v => ids.has(v) ? prefix + v : v).join(' ');
      else if (a.value.includes('url(')) a.value = rename(a.value);
    }
    if (el.matches('style')) c.textContent = rename(el.textContent).replace(/#([\w-]+)(?=[^{}]*\{)/g, (m, id) => ids.has(id) ? '#' + prefix + id : m);
  });
  return copy.innerHTML;
};

const DONE = () => [...document.querySelectorAll('.js-run[data-snap]')].every(b => b.classList.contains('ready') || b.dataset.error !== undefined);

const SETTLE = async () => {
  const wait = Promise.all([...document.querySelectorAll('.js-run[data-snap] img')].map(i => i.decode().catch(() => {})));
  await Promise.race([Promise.all([wait, document.fonts.ready]), new Promise(r => setTimeout(r, 5000))]);
  await new Promise(r => setTimeout(r, 400));
};

const FRAME = n => { const f = document.querySelector(`.js-run[data-snap="${n}"][data-preview="page"] iframe`); return f && f.src; };

const STATE = n => {
  const b = document.querySelector(`.js-run[data-snap="${n}"]`);
  if (b.dataset.error !== undefined) return b.dataset.error || '알 수 없는 오류';
  if (!b.classList.contains('ready')) return 'timeout';
  return b.querySelector('.run-out').childNodes.length ? null : '결과가 없습니다';
};


// ----------------------------------------------------------------

const ARGS = ['--enable-unsafe-swiftshader'];  // 그래픽 카드가 없는 컴퓨터(GitHub Actions)에서도 3D를 그린다
const firstLine = e => e.message.trim().split('\n')[0];

/** 설치된 Chrome을 쓰고, 없으면 playwright가 내려받은 Chromium을 쓴다. 멈춘 페이지가 있어도 끝낼 수 있게 프로세스를 쥐고 있는다. */
async function launch() {
  const options = { args: ARGS, handleSIGINT: false };
  return chromium.launchServer({ ...options, channel: 'chrome' }).catch(() => chromium.launchServer(options));
}

/** 안의 일이 끝나거나 이 시간이 지날 때까지 기다린다. 시간이 지났으면 late를 돌려준다. */
async function within(seconds, work, late) {
  let timer;
  const limit = new Promise(done => { timer = setTimeout(done, seconds * 1000, late); });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** pages: 페이지 폴더(맨 위는 '.') → 블록 번호들. 돌려주는 값: 블록 번호 → {light: HTML, dark: HTML} 또는 {error: 까닭} */
export async function take(out, pages, repo, timeout = TIMEOUT) {
  const server = createServer(() => out);
  const origin = `http://127.0.0.1:${await listen(server)}/`;
  const result = new Map(), todo = [...pages], again = new Set();
  const reset = (numbers, error) => { for (const n of numbers) result.set(n, error ? { error } : {}); };
  for (const [, numbers] of todo) reset(numbers);
  try {
    while (todo.length) {
      const why = await session(out, todo, repo, origin, result, timeout);
      if (!why) continue;  // 다 했거나, Chrome을 새로 열 때가 되었다
      if (why !== 'closed' && why !== 'late') {  // Chrome을 열 수 없다
        for (const [, numbers] of todo) reset(numbers, why);
        break;
      }
      const [page, numbers] = todo[0];
      if (why === 'closed' && !again.has(page)) {
        again.add(page);  // Chrome이 꺼졌으면 새로 열어 한 번 더 한다
        reset(numbers);
        continue;
      }
      todo.shift();
      reset(numbers, why === 'closed' ? 'Chrome이 꺼졌습니다' : `${timeout}초 안에 끝나지 않았습니다`);
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
  // 저자가 만든 절대 주소에 임시 서버 주소가 남지 않게 한다.
  for (const [page, numbers] of pages) {
    const root = page === '.' ? './' : '../'.repeat(page.split('/').length);
    for (const n of numbers) for (const theme of THEMES) if (theme in result.get(n)) result.get(n)[theme] = result.get(n)[theme].replaceAll(origin, root);
  }
  return result;
}

/** Chrome을 한 번 열어 todo를 앞에서부터 처리하고 뺀다. 맨 앞의 페이지를 마치지 못했으면 'late'(멈춤), 'closed'(Chrome이 꺼짐), 또는 오류 문구를 돌려준다. */
async function session(out, todo, repo, origin, result, timeout) {
  let chrome;
  try {
    chrome = await launch();
  } catch (e) {
    return `Chrome을 열지 못했습니다: ${firstLine(e)}`;
  }
  try {
    const browser = await chromium.connect(chrome.wsEndpoint());
    const closed = new Promise(done => { browser.once('disconnected', () => done('closed')); });
    const born = Date.now(), contexts = {};
    const issues = url => url.href.startsWith(`https://api.github.com/repos/${repo}/issues?labels=`);
    for (const theme of THEMES) {
      const c = contexts[theme] = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, colorScheme: theme, locale: { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP' }[language()] });
      await c.addInitScript(t => { try { localStorage.setItem('rs-theme', t); } catch { /* 저장할 수 없는 페이지 */ } }, theme);
      // 제안 목록은 그림과 상관없다. 빌드가 GitHub API 횟수를 쓰지 않게 막는다.
      await c.route(issues, r => r.abort());
    }
    // Mac의 Chrome은 켜고 20초쯤 지나면 업데이터를 띄우고, 더 지나면 스스로 꺼진다. 그 전에 새로 연다.
    while (todo.length && !(MAC && Date.now() - born > 12_000)) {
      const work = visit(contexts, ...todo[0], out, origin, result, timeout).then(() => null, () => 'closed');
      const why = await within(timeout * 1.5, Promise.race([work, closed]), 'late');
      if (why) return why;
      todo.shift();
    }
    return null;
  } catch (e) {
    if (e.message.includes('has been closed')) return 'closed';
    throw e;
  } finally {
    // 업데이터가 이미 떴으면 그것까지 끝나야 Chrome이 닫혔다고 나온다. 그림은 다 꺼냈으므로 오래 기다리지 않는다.
    await within(5, chrome.kill().catch(() => {}));
  }
}

/** 한 페이지를 두 테마로 열어 그림을 꺼낸다. */
async function visit(contexts, page, numbers, out, origin, result, timeout) {
  const url = origin + (page === '.' ? '' : quote(page) + '/'), deadline = Date.now() + timeout * 1000;
  const tabs = {}, errors = [];
  try {
    // 두 테마를 함께 열어 기다리는 시간을 줄인다.
    for (const theme of THEMES) {
      const tab = tabs[theme] = await contexts[theme].newPage();
      tab.on('pageerror', e => errors.push(e));
      await tab.goto(url, { waitUntil: 'commit' });
    }
    for (const theme of THEMES) await snap(tabs[theme], theme, numbers, deadline, join(out, page, '_run'), result, timeout);
  } catch (e) {
    if (e.message.includes('has been closed')) throw e;  // 이 페이지의 오류가 아니라 Chrome이 꺼진 것이다
    for (const n of numbers) result.get(n).error ??= firstLine(e);
  }
  for (const tab of Object.values(tabs)) await tab.close();
  // 틀에 넣은 웹 페이지 안에서 난 오류는 그 파일의 주소로 가린다.
  for (const r of numbers.map(n => result.get(n))) {
    const hit = r.src && errors.find(e => e.stack?.includes(r.src));
    if (hit) r.note = hit.message;
  }
}

async function snap(tab, theme, numbers, deadline, folder, result, timeout) {
  const left = () => ({ timeout: Math.max(1, deadline - Date.now()) });
  await tab.waitForLoadState('domcontentloaded', left());
  await tab.waitForFunction(DONE, null, left()).catch(e => {
    if (e.name !== 'TimeoutError') throw e;  // 끝나지 않은 블록만 아래에서 오류로 적는다
  });
  await tab.evaluate(SETTLE);
  // 이름에는 페이지 안의 순서를 쓴다. 다른 문서가 바뀌어도 이 페이지의 결과가 달라지지 않는다.
  for (const [i, n] of numbers.entries()) {
    const r = result.get(n);
    r.src = await tab.evaluate(FRAME, n);
    const error = await tab.evaluate(STATE, n);
    if (error) {
      r.error ??= error === 'timeout' ? `${timeout}초 안에 끝나지 않았습니다` : error;
      continue;
    }
    const shots = [];
    for (let k = 0, count = await tab.evaluate(MARK, n); k < count; k++) {
      const el = tab.locator(`.js-run[data-snap="${n}"] [data-snap-shot="${k}"]`), box = await el.boundingBox();
      if (!box?.width || !box.height) {
        shots.push(null);
        continue;
      }
      const png = await el.screenshot({ animations: 'disabled', timeout: 10_000, style: '.topbar, .fab, .leaflet-control-zoom { display: none !important; }' });
      const kind = await el.evaluate(e => e.closest('.js-run').dataset.preview);  // archive.js가 지도와 웹 페이지의 그림을 이름으로 가린다
      const name = `${kind}${i + 1}-${k + 1}-${theme}.png`;
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, name), png);
      shots.push(`_run/${name}?v=${sha256(png).slice(0, 10)}`);
    }
    const note = await tab.evaluate(n => document.querySelector(`.js-run[data-snap="${n}"] > .run-out`).dataset.warn, n);
    if (note) r.note = note;
    r[theme] = await tab.evaluate(EXTRACT, [n, `s${i + 1}${theme[0]}-`, shots]);
  }
}
