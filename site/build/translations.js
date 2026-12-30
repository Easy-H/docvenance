// 번역 문서: a.md의 영어 번역은 a.en.md, 일본어 번역은 a.ja.md다. 언어를 붙이지 않은 문서가 configure.yaml의 language로 쓴 원문이다.
// 번역이 있는 언어마다 사이트를 한 벌 더 만들어 <사이트>/<언어>/에 둔다. 번역이 없는 문서는 원문을 보인다.
import { posix } from 'node:path';
import { LANGUAGES, tr } from '../shared/i18n.js';
import { esc, quote } from '../shared/text.js';

export const NAMES = { ko: '한국어', en: 'English', ja: '日本語' };
const MISSING = { ko: 'translation.missingKo', en: 'translation.missingEn', ja: 'translation.missingJa' };

/** 문서 목록에서 번역을 갈라낸다. {mdList: 원문, translations: 언어 → (원문 → 번역 파일)}
 *  원문이 없는 a.en.md는 보통 문서다. */
export function splitTranslations(all, language) {
  const names = new Set(all), translations = new Map(), taken = new Set();
  for (const lang of LANGUAGES.filter(l => l !== language)) {
    for (const file of all.filter(f => f.endsWith(`.${lang}.md`))) {
      const base = `${file.slice(0, -`.${lang}.md`.length)}.md`;
      if (!names.has(base)) continue;
      if (!translations.has(lang)) translations.set(lang, new Map());
      translations.get(lang).set(base, file);
      taken.add(file);
    }
  }
  return { mdList: all.filter(f => !taken.has(f)), translations };
}

/** 언어마다 번역이 없는 문서와, 원문이 번역보다 뒤에 바뀐 문서를 알린다. */
export function reportTranslations(translations, mdList, commitOf, notice) {
  const some = list => `${list.length}개: ${list.slice(0, 10).join(', ')}${list.length > 10 ? ', …' : ''}`;
  for (const [lang, files] of translations) {
    const missing = mdList.filter(md => !files.has(md)), stale = mdList.filter(md => files.has(md) && isStale(commitOf(md), commitOf(files.get(md))));
    if (missing.length) notice(`${lang} 번역이 없는 문서 ${some(missing)}`);
    if (stale.length) notice(`${lang} 번역보다 원문이 뒤에 바뀐 문서 ${some(stale)}`);
  }
}

export const isStale = (original, translated) => !!original && !!translated && Date.parse(original.time) > Date.parse(translated.time);

/** 지금 언어(from)의 page 폴더에서 다른 언어(to)의 target 페이지로 가는 상대 주소. 원문의 언어는 ''다. */
export function across(from, page, to, target) {
  const at = posix.relative(posix.join('/', from, page), posix.join('/', to, target));
  return at ? `${at}/` : './';
}

/** 상단의 언어 고르기. 번역이 하나도 없는 사이트에는 넣지 않는다. */
export function langSwitch(site, page) {
  if (!site.translations.size) return '';
  const options = [['', site.original], ...[...site.translations.keys()].map(l => [l, l])].map(([prefix, lang]) =>
    `<option value="${esc(quote(across(site.lang, page, prefix, page), '/'))}" lang="${lang}"${prefix === site.lang ? ' selected' : ''}>${NAMES[lang]}</option>`);
  return `<select class="lang-switch" aria-label="${tr('translation.language')}" data-lang-switch>${options.join('')}</select>\n  `;
}

/** 번역의 <언어>/를 뺀 사이트 주소. 베타면 beta/까지다. */
export const siteRoot = site => site.lang ? site.url.slice(0, -`${site.lang}/`.length) : site.url;

/** 검색 엔진에 알리는 대표 주소(canonical)와 다른 언어의 같은 문서(hreflang).
 *  번역이 없어 원문을 보이는 페이지는 원문이 대표 주소고, hreflang은 넣지 않는다. */
export function searchLinks(site, md) {
  const root = siteRoot(site);
  const page = site.page(md), at = prefix => esc(quote(root + (prefix ? `${prefix}/` : '') + (page === '.' ? '' : `${page}/`), ':/'));
  const canonical = href => `\n<link rel="canonical" href="${href}">`;
  const others = [...site.translations].filter(([, files]) => files.has(md)).map(([l]) => l);
  if (site.lang && !others.includes(site.lang)) return canonical(at(''));
  const alternates = others.length ? [[site.original, ''], ...others.map(l => [l, l]), ['x-default', '']] : [];
  return canonical(at(site.lang)) + alternates.map(([lang, prefix]) => `\n<link rel="alternate" hreflang="${lang}" href="${at(prefix)}">`).join('');
}

/** 번역 사이트의 문서 맨 위에 붙는 안내. 번역이 없거나, 원문이 번역보다 뒤에 바뀌었을 때다. */
export function translationNote(site, md, page, commitOf) {
  if (!site.lang) return '';
  const original = `<a href="${esc(quote(across(site.lang, page, '', page), '/'))}">${tr('translation.readOriginal')}</a>`;
  const file = site.file(md), note = text => `<p class="translation-note" role="note">${text}</p>\n`;
  if (file === md) return note(tr(MISSING[site.lang]));
  const [was, is] = [commitOf.original(md), commitOf(md)];
  return isStale(was, is) ? note(`${tr('translation.stale', { date: was.date })} ${original}`) : '';
}
