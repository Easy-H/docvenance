// 만든 사이트를 보관 폴더에 고정한다.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join as path } from 'node:path';
import { esc, join, quote, relative, suffix, unesc } from '../shared/text.js';
import { filesIn, resolveUrl, share } from './archive.js';
import { ATTR, DETAIL, MD_LINK, read, write } from './common.js';
import { LANGUAGES, language, setLanguage, tr } from '../shared/i18n.js';

const SHARED = new Set(['.csv', '.tsv', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']);
const CANONICAL = /<link rel="canonical" href="([^"]*)">\n?/, HREFLANG = /<link rel="alternate" hreflang="[^"]*" href="[^"]*">\n?/g;
const OG_IMAGE = /(<meta property="og:image" content=")([^"]*)">/;
const CODE = ['assets/site.js', 'assets/style.css'], OPTIONAL = ['assets/strings.js', 'assets/map.js', 'assets/land.json'];  // 있는 사이트만. site.js는 map.js를 제 옆에서 찾는다

/** 만든 사이트 tree를 <보관 폴더>/<판>/에 고정한다. 큰 파일과 화면 코드는 함께 쓰는 자리로 옮기고, 그 주소로 고쳐 적는다. */
export function freeze(folder, tree, edition, fixed, latest) {
  const moved = new Map(), all = filesIn(tree);
  // 번역 사이트(<언어>/)의 화면 코드도 함께 쓰는 자리로 옮긴다.
  for (const prefix of ['', ...LANGUAGES.map(l => `${l}/`)].filter(p => all.includes(`${p}assets/site.js`))) {
    const code = [...CODE, ...OPTIONAL].map(f => prefix + f).filter(f => all.includes(f)), codeAt = share(folder, tree, code);
    for (const p of code) moved.set(p, join(codeAt, p.split('/').at(-1)));
  }
  for (const p of all) {
    if (SHARED.has(suffix(p)) && !fixed.has(p)) moved.set(p, join(share(folder, tree, [p]), p.split('/').at(-1)));
  }
  for (const p of ['feed.xml', 'data-feed.xml']) moved.set(p, p);  // 피드는 기본 주소의 것을 구독한다
  const to = path(folder, edition.dir), here = join('v', edition.dir), before = language();
  for (const file of all) {
    if (moved.has(file) || file === 'sitemap.xml') continue;
    const dir = join(file, '..'), real = join(here, dir);
    const moveTo = (url, encode) => {
      const p = resolveUrl(dir, url);
      return p !== null && moved.has(p) ? encode(quote(relative(moved.get(p), real)) + unesc(url).slice(unesc(url).split(/[?#]/)[0].length)) : null;
    };
    const attrs = text => text.replace(ATTR, (whole, attr, value) => {
      const next = moveTo(value, esc);
      return next === null ? whole : `${attr}="${next}"`;
    });
    let out = null;
    if (file.endsWith('.html')) {
      out = attrs(read(path(tree, file)));
      if (file.endsWith('index.html')) {
        setLanguage(out.match(/<html lang="(\w+)"/)?.[1]);
        const page = file.slice(0, -'index.html'.length);
        // 링크 미리보기의 그림은 절대 주소라, 그 판에 보관한 파일을 가리키게 따로 고친다.
        const root = esc(quote(latest, ':/'));
        out = out.replace(OG_IMAGE, (whole, open, url) => {
          if (!url.startsWith(root)) return whole;
          const p = decodeURIComponent(url.slice(root.length));
          return `${open}${root}${quote(moved.get(p) ?? join(here, p), '/')}">`;
        });
        // 지난 판은 검색에 넣지 않는다. 대표 주소는 빌드가 적은 것(번역이 없는 페이지는 원문)을 따르고, hreflang은 뺀다.
        const main = out.match(CANONICAL)?.[1] ?? esc(latest + quote(page, '/'));
        out = out.replace(CANONICAL, '').replace(HREFLANG, '')
          .replace('</head>', `<meta name="robots" content="noindex">\n<link rel="canonical" href="${main}">\n</head>`)
          .replace('<article class="markdown">\n', `<article class="markdown">\n<p class="old-version" role="note">${tr('editions.thisIs', { version: esc(edition.version), date: edition.date })} <a href="rs-top:${esc(quote(page, '/'))}">${tr('editions.viewLatest')}</a> · <a href="rs-top:versions/">${tr('editions.all')}</a></p>\n`);
      }
    } else if (/(\.md|(^|\/)llms\.txt)$/.test(file)) {
      out = read(path(tree, file)).replace(MD_LINK, (whole, open, url) => {
        const next = moveTo(url, x => x);
        return next === null ? whole : open + next;
      });
    } else if (file.endsWith('_diff.json')) {
      const diff = JSON.parse(read(path(tree, file)));
      if (diff.html) diff.html = attrs(diff.html);
      out = JSON.stringify(diff);
    }
    if (out === null) {
      mkdirSync(dirname(path(to, file)), { recursive: true });
      cpSync(path(tree, file), path(to, file), { preserveTimestamps: true });
    } else write(path(to, file), out);
  }
  setLanguage(before);
  const placed = list => Object.fromEntries(Object.entries(list).map(([file, d]) => [file, { ...d, path: moved.has(file) ? moved.get(file).slice('v/'.length) : `${edition.dir}/${file}` }]));
  write(path(to, DETAIL), JSON.stringify({ ...edition.detail, data: placed(edition.detail.data), images: placed(edition.detail.images) }));
}
