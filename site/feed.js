// 검색 엔진이 읽는 sitemap.xml과, 바뀐 문서를 알리는 Atom 피드(feed.xml)를 만든다.
import { esc } from './text.js';

const LIMIT = 30;  // 피드에 넣는 문서 수

/** XML에 넣을 글. XML 1.0이 허용하지 않는 제어 문자는 뺀다. */
const text = s => esc(s.replace(/[^\t\n\r\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, ''));

/** pages는 [{url, commit: {sha, date, time} 또는 null, …}]. */
export function sitemap(pages) {
  const rows = pages.map(p => `<url><loc>${text(p.url)}</loc>${p.commit ? `<lastmod>${p.commit.date}</lastmod>` : ''}</url>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}</urlset>\n`;
}

/** 피드 리더는 ID가 같은 글이 고쳐져도 알리지 않는 일이 많다. 날짜를 넣어 문서마다 하루에 한 번까지 새 글로 뜨게 한다. */
function entryId(url, date) {
  const [, host, path] = url.match(/^\w+:\/\/([^/:]+)[^/]*([^?#]*)/);
  return `tag:${host.toLowerCase()},${date}:${path}`;
}

/** 최근에 바뀐 순서. pages의 항목에는 title, summary, authors도 있고 commit은 모두 있어야 한다. */
export function atom(pages, siteName, base, owner) {
  const recent = [...pages].sort((a, b) => Date.parse(b.commit.time) - Date.parse(a.commit.time)).slice(0, LIMIT);
  const people = names => names.map(n => `<author><name>${text(n)}</name></author>\n`).join('');
  const rows = recent.map(p => `<entry>\n<id>${text(entryId(p.url, p.commit.date))}</id>\n<title>${text(p.title)}</title>\n`
    + `<link href="${text(p.url)}"/>\n<updated>${p.commit.time}</updated>\n${people(p.authors)}`
    + `<summary>${text(p.summary)}</summary>\n</entry>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ko">\n<id>${text(base)}</id>\n`
    + `<title>${text(siteName)}</title>\n<link href="${text(base)}"/>\n<link rel="self" type="application/atom+xml" href="${text(base)}feed.xml"/>\n`
    + `<updated>${recent[0].commit.time}</updated>\n${people([owner])}${rows}</feed>\n`;
}
