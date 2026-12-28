// 번역 사이트(<언어>/)에 원문 사이트와 똑같이 들어간 파일을 지우고, 원문 사이트의 것을 가리키게 한다.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { filesIn, resolveUrl } from '../editions/archive.js';
import { MD_LINK } from '../editions/common.js';
import { esc, join, quote, relative, suffix, unesc } from '../shared/text.js';

// 다른 파일을 상대 주소로 읽지 않는 형식만 옮긴다.
const TYPES = new Set(['.csv', '.tsv', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.mp3', '.mp4', '.wav', '.ogg', '.m4a', '.webm', '.mov', '.zip', '.xlsx']);
// site.js는 map.js를, map.js는 land.json을 제 옆에서 찾으므로 함께 둔다.
const CODE = ['assets/site.js', 'assets/style.css', 'assets/map.js', 'assets/land.json'];
const ATTR = /\b(href|src|poster|srcset)="([^"]*)"/g;

/** out의 langs 사이트에서 원문 사이트와 겹치는 파일을 뺀다.
 *  fixed: 그래프와 웹 페이지가 상대 주소로 읽어 제자리에 있어야 하는 파일. css: 저장소의 CSS(그 안의 url()은 원문 사이트에서 찾는다). */
export function shareTranslations(out, langs, fixed, css) {
  for (const lang of langs) {
    const root = path(out, lang), files = filesIn(root), moved = new Set();
    for (const file of files) {
      const code = CODE.includes(file), own = path(root, file), first = path(out, file);
      if (!code && !css.includes(file) && (fixed.has(file) || !TYPES.has(suffix(file).toLowerCase()))) continue;
      // 번역에만 지도가 있으면 지도의 코드를 원문 사이트로 옮긴다.
      if (code && !existsSync(first)) renameSync(own, first);
      else if (existsSync(first) && readFileSync(own).equals(readFileSync(first))) rmSync(own);
      else continue;
      moved.add(join(lang, file));
    }
    for (const file of files.filter(f => /\.(html|md)$|(^|\/)llms\.txt$/.test(f))) {
      const at = path(root, file), dir = join(lang, file, '..'), text = readFileSync(at, 'utf8');
      const next = (url, encode) => {
        const p = resolveUrl(dir, url);
        return p !== null && moved.has(p) ? encode(quote(relative(p.slice(lang.length + 1), dir)) + unesc(url).slice(unesc(url).split(/[?#]/)[0].length)) : url;
      };
      const changed = file.endsWith('.html')
        ? text.replace(ATTR, (_, attr, value) => `${attr}="${attr === 'srcset' ? value.split(',').map(one => one.trim().replace(/^\S+/, url => next(url, esc))).join(', ') : next(value, esc)}"`)
        : text.replace(MD_LINK, (_, open, url) => open + next(url, x => x));
      if (changed !== text) writeFileSync(at, changed);
    }
  }
}
