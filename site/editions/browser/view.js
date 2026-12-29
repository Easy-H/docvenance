// 지난 판과 마지막 판을 독자의 브라우저에서 견준다(<사이트>/_compare/?from=<판의 폴더>&page=<페이지>&lang=<번역 언어>).
// 본문은 판마다 있는 v/<판>/_edition.json에서 읽고, 견주는 계산은 발행할 때의 것(diff.js)을 그대로 쓴다. page가 없으면 달라진 문서의 목록이다.
import { Diff, MAJOR, markImages } from './editions/diff.js';

const root = new URL('..', import.meta.url);  // 사이트 맨 위
const at = document.querySelector('[data-editions-compare]');
const t = window.rsT;
const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
const link = (url, text) => { const a = make('a', '', text); a.href = url; return a; };
const under = page => page === '.' ? '' : page.split('/').map(encodeURIComponent).join('/') + '/';

const params = new URLSearchParams(location.search);
const { editions, libs } = JSON.parse(at.dataset.editionsCompare);
const latest = editions.at(-1), old = editions.find(e => e.dir === params.get('from'));
const lang = /^[a-z]{2}$/.test(params.get('lang') || '') ? params.get('lang') : '';
const prefix = lang ? lang + '/' : '';

const get = async (url, as) => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} ${answer.status}`);
  return answer[as]();
};
/** 그 판의 {pages: {페이지: {md, title, body}}, images}. 번역 본문을 기록하기 전의 판에는 번역이 없다. */
const recordOf = async edition => {
  const detail = await get(new URL(`v/${encodeURIComponent(edition.dir)}/_edition.json`, root), 'json');
  return { pages: lang ? detail.translated?.[lang]?.pages ?? {} : detail.pages, images: detail.images };
};
const findByMd = (pages, md) => Object.entries(pages).find(([, d]) => d.md === md);
const fileAt = page => !lang ? page : page === '.' ? lang : `${lang}/${page}`;  // 사이트 맨 위에서 본 페이지의 자리
const fileUrl = file => new URL('v/' + file.split('/').map(encodeURIComponent).join('/'), root).href;
let images = [];  // [옛 판의 것, 마지막 판의 것]
const diffOf = (was, wasPage, now, nowPage) => new Diff(...markImages([was.body, fileAt(wasPage)], [now.body, fileAt(nowPage)], ...images, fileUrl));

function note(text, ...links) {
  const p = make('p', '', text);
  links.forEach(a => p.append(' ', a));
  at.append(p);
}

/** 뺀 글의 주소는 옛 판에서, 나머지는 마지막 판에서 본 것이다. 옛 판이 함께 쓰는 자리(v/_objects/)로 옮긴 파일은 옛 화면에 적힌 주소를 쓴다. */
function rebase(box, was, now, moved) {
  for (const attr of ['href', 'src']) {
    for (const el of box.querySelectorAll(`[${attr}]`)) {
      const value = el.getAttribute(attr);
      if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(value)) continue;
      const gone = el.closest('del'), url = new URL(value, gone ? was : now);
      el.setAttribute(attr, gone && moved.get(url.pathname.split('/').at(-1)) || url.href);
    }
  }
}

async function movedFiles(url) {
  const found = new Map();
  try {
    const page = new DOMParser().parseFromString(await get(url, 'text'), 'text/html');
    for (const el of page.querySelectorAll('article [src], article [href]')) {
      const to = new URL(el.getAttribute('src') || el.getAttribute('href'), url);
      if (to.pathname.includes('/v/_objects/')) found.set(to.pathname.split('/').at(-1), to.href);
    }
  } catch { /* 옛 화면을 읽지 못하면 주소를 그대로 둔다 */ }
  return found;
}

function list(then, now) {
  const rows = [], left = new Map(Object.entries(then).map(([page, d]) => [d.md, { ...d, page }]));
  const row = (how, page, title, url) => {
    const li = make('li', '', t(how) + ' · ');
    li.append(link(url, title));
    rows.push(li);
  };
  const here = page => `?from=${encodeURIComponent(old.dir)}&page=${encodeURIComponent(page)}${lang ? '&lang=' + lang : ''}`;
  for (const [page, d] of Object.entries(now)) {
    const was = left.get(d.md);
    left.delete(d.md);
    if (!was) row('changes.added', null, d.title, new URL(prefix + under(page), root));
    else if (!diffOf(was, was.page, d, page).same) row('changes.changed', was.page, d.title, here(was.page));
  }
  for (const d of left.values()) row('changes.removed', d.page, d.title, new URL(`v/${encodeURIComponent(old.dir)}/${prefix}${under(d.page)}`, root));
  at.append(make('h1', '', t('since.title')), make('p', '', `${old.version} → ${latest.version}`));
  if (!rows.length) return note(t('since.same'));
  const ul = make('ul');
  ul.append(...rows);
  at.append(ul);
}

async function show() {
  if (!old || old === latest) return note(t('since.noEdition'), link(new URL('versions/', root), t('editions.title')));
  const records = await Promise.all([recordOf(old), recordOf(latest)]);
  const [then, now] = records.map(r => r.pages);
  images = records.map(r => r.images);
  const page = params.get('page');
  if (page === null) return list(then, now);
  const was = then[page];
  const oldUrl = new URL(`v/${encodeURIComponent(old.dir)}/${prefix}${under(page)}`, root);
  const textOld = () => link(oldUrl, t('editions.textOf', { version: old.version }));
  if (!was) return note(t('since.noPage'), link(`?from=${encodeURIComponent(old.dir)}`, t('since.all')));
  const found = findByMd(now, was.md);
  if (!found) return note(t('since.removed', { version: latest.version }), textOld());
  const [newPage, d] = found, newUrl = new URL(prefix + under(newPage), root);
  const textNew = () => link(newUrl, t('editions.textOf', { version: latest.version }));
  const diff = diffOf(was, page, d, newPage);
  const bar = make('div', 'tm-bar'), said = make('span', '', `${old.version} → ${latest.version}` + (diff.same ? ' · ' + t('since.same') : diff.ratio > MAJOR ? ' · ' + t('compare.restructured') : ''));
  said.setAttribute('role', 'status');
  bar.append(said, textOld(), textNew(), link(`?from=${encodeURIComponent(old.dir)}${lang ? '&lang=' + lang : ''}`, t('since.all')));
  // 크게 바뀐 문서는 색칠하지 않고 마지막 판의 본문을 보인다.
  const body = document.createElement('template');
  body.innerHTML = diff.same || diff.ratio > MAJOR ? d.body : diff.html;
  rebase(body.content, oldUrl, newUrl, body.content.querySelector('del [src], del [href]') ? await movedFiles(oldUrl) : new Map());
  at.append(bar, body.content);
  window.rsViewDiff(bar, libs);
}

show().catch(e => {
  console.warn(e);
  const p = make('p', '', t('compare.failed'));
  p.setAttribute('role', 'alert');
  at.append(p);
});
