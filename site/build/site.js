// 사이트의 주소 규칙, 문서끼리의 링크, 왼쪽과 오른쪽의 목차.
import { basename } from 'node:path';
import { lineIn } from '../shared/report.js';
import { compare, compareAll, esc, isOutside, join, normal, parent, quote, relative, unesc, unquote } from '../shared/text.js';
import { siteUrl } from './config.js';
import { tr } from '../shared/i18n.js';
import { across } from './translations.js';

const FOLDER_NAMES = {
  cases: '사례', sources: '자료', primary: '1차 사료', literature: '연구 문헌', data: '데이터', analysis: '분석', fetch: '수집',
};

export const nfc = s => s.normalize('NFC');
export const blobUrl = (repo, commit, p, kind = 'blob') => `https://github.com/${repo}/${kind}/${commit}/${quote(p)}`;

/** 한 번의 빌드에서 바뀌지 않는 것: 저장소 이름, 문서와 파일, 설정, 주소 규칙 */
export class Site {
  constructor(repo, place, cfg, titles, md, other, { translations = new Map(), original = cfg.language, lang = '' } = {}) {
    // lang은 만들고 있는 번역 사이트의 언어다. 원문 사이트는 ''다.
    Object.assign(this, { translations, original, lang, translated: new Map([...translations].flatMap(([l, files]) => [...files].map(([base, file]) => [file, { lang: l, base }]))) });
    Object.assign(this, { repo, place, cfg, titles, md: new Set(md), files: new Set(other), home: null, links: new Map() });
    this.dirs = new Set();
    for (const f of [...md, ...other]) for (let d = parent(f); d !== '.'; d = parent(d)) this.dirs.add(d);
    this.url = siteUrl(cfg, repo);
    this.hidden = new Set(cfg.nav.hide.map(normal));
  }

  /** 문서 폴더에서 본 경로 → 저장소 맨 위에서 본 경로. 저장소 밖이면 '..'로 시작한다. */
  source(p) {
    return join(this.place.prefix, this.file(p));
  }

  /** 지금 언어로 그 문서를 읽는 파일. 번역이 없으면 원문이다. */
  file(p) {
    return this.translations.get(this.lang)?.get(p) ?? p;
  }

  /** 지금 언어의 번역 파일을 가리키는 경로는 그 원문으로 바꾼다. */
  canon(p) {
    const found = this.translated.get(p);
    return found && found.lang === (this.lang || this.original) ? found.base : p;
  }

  /** 다른 언어의 번역 파일이면 그 페이지로 가는 상대 주소, 아니면 null. */
  otherLanguage(p, page) {
    const found = this.translated.get(p);
    return found && this.canon(p) === p ? across(this.lang, page, found.lang === this.original ? '' : found.lang, this.page(found.base)) : null;
  }

  /** GitHub에 있는 파일의 주소 */
  github(p, commit = this.ref, kind = 'blob') {
    return blobUrl(this.repo, commit, this.source(p), kind);
  }

  /** 문서의 페이지 폴더 */
  page(md) {
    if (this.home && md === this.home) return '.';
    if (this.home && md === 'README.md') return 'readme';
    return basename(md) === 'README.md' ? parent(md) : md.replace(/\.md$/, '');
  }

  pageUrl(md) {
    const page = this.page(md);
    return this.url + (page === '.' ? '' : page + '/');
  }

  /** page 폴더에서 그 문서로 가는 상대 주소(끝에 /). */
  linkTo(md, page) {
    const r = relative(this.page(md), page);
    return r === '.' ? './' : r + '/';
  }

  /** 상대 링크를 사이트 주소로 바꾼다. missing(경로)이 있으면 찾을 수 없는 링크를 그 주소로 잇고 경고하지 않는다.
   *  문서 폴더 밖의 파일은 사이트에 없으므로 GitHub의 그 파일로 잇는다. */
  rewriteLinks(body, src, { warn = () => {}, page = this.page(src), missing, source = '' } = {}) {
    const seen = new Map();
    const target = (rel, attr) => {
      const other = this.otherLanguage(rel, page);
      if (other) return other;
      if (this.md.has(rel)) return this.linkTo(rel, page);
      if (this.dirs.has(rel) && this.md.has(join(rel, 'README.md'))) return this.linkTo(join(rel, 'README.md'), page);
      if (this.files.has(rel)) return relative(rel, page);
      if (this.dirs.has(rel)) return this.github(rel, this.ref, 'tree');
      const outside = this.source(rel).startsWith('..');
      if (missing) return outside ? '#' : missing(rel);
      const kind = outside || !rel.startsWith('..') ? null : this.place.kindOf(this.source(rel));
      if (!kind) return null;
      return this.source(rel) === '.' ? `https://github.com/${this.repo}` : this.github(rel, this.ref, attr === 'src' ? 'raw' : kind);
    };
    return body.replace(/(href|src)="([^"]*)"/g, (whole, attr, value) => {
      const url = unesc(value);
      if (!url || url[0] === '#' || isOutside(url)) return whole;
      const cut = url.indexOf('#'), rel = this.canon(join(parent(src), unquote(cut < 0 ? url : url.slice(0, cut)))), known = rel.startsWith('..') || this.translated.has(rel) || this.md.has(rel) || this.dirs.has(rel) || this.files.has(rel);
      const to = target(rel, attr);
      if (to === null) {
        const plain = unquote(url), nth = seen.get(url) ?? 0, name = basename(plain.split('#')[0]);
        seen.set(url, nth + 1);
        const found = [...this.md, ...this.files].find(f => basename(f).toLowerCase() === name.toLowerCase());
        warn(`${src}: ${lineIn(source, [url, plain], nth)}찾을 수 없는 링크 ${url}`,
          found ? `${relative(found, parent(src))}를 가리키려던 것인지 확인합니다` : '파일 이름과 대소문자를 확인합니다. 경로는 이 문서가 있는 폴더를 기준으로 적습니다(예: ../notes.md)');
        return whole;
      }
      return `${attr}="${esc(to + (known && to !== '#' && cut >= 0 && cut < url.length - 1 ? url.slice(cut) : ''))}"`;
    }).replace(/<a href="(https?:\/\/[^"]*)"/g, '<a href="$1" target="_blank" rel="noopener"');  // 바깥 링크는 새 탭으로
  }

  /** dir 폴더의 항목(문서나 하위 폴더의 경로)마다 README가 처음 링크한 자리. 그 폴더의 README부터 위로 올라가며,
   *  항목을 하나라도 링크한 첫 README를 따른다. 링크하지 않은 항목은 맨 뒤다. 폴더는 그 안의 것을 링크해도 링크한 것으로 본다. */
  linkRank(dir, items) {
    for (let d = dir;; d = parent(d)) {
      const links = this.links.get(d) ?? [];
      const found = new Map(items.map(item => [item, links.findIndex(to => to === item || to.startsWith(item + '/'))]).filter(([, at]) => at >= 0));
      if (found.size || d === '.') return item => found.get(item) ?? Number.MAX_SAFE_INTEGER;
    }
  }

  /** [{title, md 또는 null, children}] */
  tree() {
    const folders = Object.fromEntries(Object.entries(FOLDER_NAMES).map(([k, v]) => [k, tr(v)])), order = this.cfg.nav.order.map(String);
    // 폴더 이름은 글 하나(모든 언어에 쓴다)나 {ko: …, en: …}로 적는다.
    for (const [name, label] of Object.entries(this.cfg.nav.folders)) {
      const text = typeof label === 'object' && label ? label[this.lang || this.original] : label;
      if (text != null) folders[name] = text;
    }
    const shown = [...this.md].filter(p => !this.hidden.has(p));
    const item = (md, title = this.titles.get(md)) => ({ title, md, children: [] });
    const walk = (dir, top) => {
      const inside = shown.filter(p => top || p.startsWith(dir + '/')).map(p => ({ p, rest: top ? p : p.slice(dir.length + 1) }));
      const docs = inside.filter(({ p, rest }) => !rest.includes('/') && rest !== 'README.md' && p !== this.home).map(({ p }) => p);
      const names = [...new Set(inside.filter(({ rest }) => rest.includes('/')).map(({ rest }) => rest.split('/')[0]))].sort(compare);
      const linked = this.linkRank(dir, [...docs, ...names.map(name => join(dir, name))]);
      // 링크하지 않은 문서는 확장자를 뺀 이름으로 정렬해 본문(x.md)이 보조 문서(x-연구-자료.md)보다 앞에 온다.
      const items = docs.sort((a, b) => linked(a) - linked(b) || compare(a.slice(0, -3), b.slice(0, -3))).map(p => item(p));
      if (top && shown.includes('README.md') && this.home !== 'README.md') items.unshift(item('README.md', tr('소개')));
      if (top && this.home && shown.includes(this.home)) items.unshift(item(this.home));
      const sections = [];
      for (const name of names) {
        const sub = join(dir, name), readme = join(sub, 'README.md'), children = walk(sub, false);
        if (shown.includes(readme)) sections.push({ name, title: this.titles.get(readme), md: readme, children });
        else if (children.length) sections.push({ name, title: String(folders[name] ?? name), md: null, children });
      }
      // 절은 configure.yaml의 nav.order, README가 링크한 차례, 보이는 이름(예: 1차 사료, 연구 문헌) 순서로 둔다.
      const rank = ({ name, title }) => [order.includes(name) ? order.indexOf(name) : order.length, linked(join(dir, name)), title];
      return [...items, ...sections.sort((a, b) => compareAll(rank(a), rank(b)))];
    };
    return walk('.', true);
  }

  navHtml(tree, current) {
    const page = this.page(current);
    const contains = items => items.some(x => x.md === current || contains(x.children));
    const walk = items => items.map(({ title, md, children }) => {
      const link = md ? `<a href="${this.linkTo(md, page)}"${md === current ? ' aria-current="page"' : ''}>${esc(title)}</a>` : `<span>${esc(title)}</span>`;
      if (!children.length) return `<li>${link}</li>`;
      return `<li class="section"><details${md === current || contains(children) ? ' open' : ''}><summary>${link}</summary><ul>${walk(children)}</ul></details></li>`;
    }).join('');
    return `<ul>${walk(tree)}</ul>`;
  }
}

export function tocHtml(toc) {
  if (!toc.length) return '';
  return `<p class="toc-title">${tr('이 문서의 목차')}</p><ul>${toc.map(({ level, slug, text }) => `<li class="l${level}"><a href="#${esc(slug)}">${esc(text)}</a></li>`).join('')}</ul>`;
}
