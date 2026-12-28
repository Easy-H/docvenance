// 정정과 철회: configure.yaml의 corrections에 적은 것을 그 문서의 맨 위와, 날짜순으로 모은 페이지(_corrections/)에 보인다.
// 사유는 일반 Markdown 문서에 쓴다. 발행한 판의 원문은 고치지 않고, 안내만 배포할 때마다 덧붙인다.
import { esc, isObject, normal } from '../shared/text.js';
import { tr } from '../shared/i18n.js';

/** 모은 페이지의 폴더. _로 시작하는 것은 사이트에 넣지 않으므로 문서 저장소의 파일과 겹치지 않는다. */
export const PAGE = '_corrections';
const TYPES = { correction: 'corrections.correction', retraction: 'corrections.retraction' };
const KEYS = ['doc', 'type', 'date', 'notice', 'versions', 'editions', 'replacement'];

/** 모은 페이지에서 그 문서의 이력이 있는 자리. 보관한 판이 가리키므로 바꾸지 않는다. page는 문서의 페이지 폴더다. */
export const anchorOf = page => `doc-${page === '.' ? '' : page}`;

const dateOf = v => {
  const s = v instanceof Date && !isNaN(v) ? v.toISOString().slice(0, 10) : typeof v === 'string' ? v.trim() : '';
  const d = /^\d{4}-\d\d-\d\d$/.test(s) ? new Date(`${s}T00:00:00Z`) : null;
  return d && !isNaN(d) && d.toISOString().startsWith(s) ? s : null;
};

/** 설정을 읽어 최신부터 [{doc, type, date, notice, versions, replacement}]. 잘못 적은 것은 알리고 뺀다. */
export function read(given, docs, warn, at = () => 'configure.yaml: ') {
  const out = [];
  if (!Array.isArray(given)) {
    warn(`${at('corrections')}corrections에는 정정과 철회의 목록을 적습니다`, 'corrections:\n    - {doc: a.md, type: correction, date: 2026-01-31, notice: notice.md}');
    return out;
  }
  given.forEach((c, i) => {
    const wrong = [], where = `${at('corrections', i)}corrections의 ${i + 1}번째`;
    if (!isObject(c)) return warn(`${where}: doc, type, date, notice를 적습니다`);
    for (const k of Object.keys(c)) if (!KEYS.includes(k)) wrong.push(`알 수 없는 항목 ${k}`);
    const file = k => typeof c[k] === 'string' && c[k].trim() ? normal(c[k].trim()) : null, date = dateOf(c.date), versions = c.versions ?? [];
    if (!Object.hasOwn(TYPES, c.type ?? '')) wrong.push('type에는 correction(정정)이나 retraction(철회)을 적습니다');
    if (!date) wrong.push('date에는 공지한 날짜를 2026-01-31처럼 적습니다');
    // 철회한 문서는 지웠을 수 있다. 지워도 철회한 사실은 모은 페이지에 남는다.
    if (!file('doc')) wrong.push('doc에 대상 문서를 적습니다');
    else if (!docs.has(file('doc')) && c.type !== 'retraction') wrong.push(`doc 문서 ${c.doc}가 없습니다`);
    if (!file('notice')) wrong.push('notice에 사유를 쓴 문서를 적습니다');
    else if (!docs.has(file('notice'))) wrong.push(`notice 문서 ${c.notice}가 없습니다`);
    if (c.replacement != null && !docs.has(file('replacement'))) wrong.push(`replacement 문서 ${c.replacement}가 없습니다`);
    if (!Array.isArray(versions) || !versions.every(v => typeof v === 'string' && /^[0-9a-f]{7,40}$/i.test(v))) wrong.push('versions에는 커밋 해시를 7자 이상, 따옴표로 감싸 목록으로 적습니다');
    const editions = c.editions ?? [];
    if (!Array.isArray(editions) || !editions.every(v => typeof v === 'string' && v.trim())) wrong.push('editions에는 영향받은 판 번호를 따옴표로 감싸 목록으로 적습니다');
    if (wrong.length) for (const w of wrong) warn(`${where}: ${w}`);
    else out.push({ doc: file('doc'), type: c.type, date, notice: file('notice'), versions: versions.map(v => v.toLowerCase()), editions: editions.map(v => v.trim()), replacement: file('replacement') });
  });
  return out.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
}

const time = date => `<time datetime="${date}">${date}</time>`;
/** link(문서)는 그 문서로 가는 링크, version(문서, 커밋)은 그 판의 주소다. edition(문서, 판 번호)은 그 판의 주소이고, 모르면 비운다. */
const details = (c, { link, version, edition = () => '' }) => [`${tr('corrections.reason')} ${link(c.notice)}`,
  ...(c.versions.length ? [`${tr('corrections.affectedVersions')} ${c.versions.map(v => `<a href="${esc(version(c.doc, v))}">${esc(v.slice(0, 7))}</a>`).join(', ')}`] : []),
  ...(c.editions.length ? [`${tr('corrections.affectedEditions')} ${c.editions.map(v => edition(c.doc, v) ? `<a href="${esc(edition(c.doc, v))}">${esc(v)}</a>` : esc(v)).join(', ')}`] : []),
  ...(c.replacement ? [`${tr('corrections.seeInstead')} ${link(c.replacement)}`] : [])].join(' · ');

/** 문서 맨 위의 안내. 철회를 먼저 적는다. 보관한 판의 안내와 같은 모양(old-version)이라 타임머신으로 옛 판을 볼 때도 남는다(site.js). */
export function banner(list, links) {
  if (!list.length) return '';
  const rows = [...list].sort((a, b) => (b.type === 'retraction') - (a.type === 'retraction')).map(c =>
    `<p><strong>${tr(c.type === 'retraction' ? 'corrections.retracted' : 'corrections.corrected')}</strong> (${time(c.date)}) ${details(c, links)}</p>`);
  return `<div class="old-version correction${list.some(c => c.type === 'retraction') ? ' retracted' : ''}" role="note">${rows.join('')}</div>\n`;
}

/** 모은 페이지의 본문. groups는 [{id, title: 제목의 HTML, list}], reason(문서)은 그 문서의 앞부분 글이다. */
export function pageBody(groups, links, reason) {
  const rows = groups.map(({ id, title, list }) => `<h2 id="${esc(id)}">${title}</h2>\n<ul>\n${list.map(c =>
    `<li><strong>${tr(TYPES[c.type])}</strong> ${time(c.date)} · ${details(c, links)}${reason(c.notice) ? `<br>${esc(reason(c.notice))}` : ''}</li>\n`).join('')}</ul>\n`).join('');
  return `<h1 id="정정-이력">${tr('corrections.title')}</h1>\n${rows || `<p>${tr('corrections.none')}</p>\n`}`;
}
