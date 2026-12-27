// 버전 고정 인용: 인용한 시점의 페이지를 v/<커밋>/<페이지>/에 그대로 보관한다.
//
// - 본문이나 본문이 쓰는 파일(그림, 데이터), 인용문에 들어가는 정보(저자, DOI 등)가 지난 판과 달라졌을 때만 새 판을 만든다. 한 번 만든 판은 고치지 않는다.
// - 판마다 그 페이지, 정적 그림(_run), 본문이 쓰는 파일, 그때의 CSS·JS를 함께 두어 나중에 사이트가 바뀌어도 그대로 열린다.
// - 여러 판이 똑같이 쓰는 파일은 v/_objects/<내용 해시>/<이름>에 한 번만 두고 새 판의 HTML에서 바로 가리킨다. 이 방식이 생기기 전에 보관한 판은 그대로 둔다.
// - 보관 폴더는 워크플로가 연구 저장소의 site-archive 브랜치에 저장한다. index.json에 페이지별 판 목록이 있다.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join as path } from 'node:path';
import { anchorOf, PAGE } from './corrections.js';
import { compare, esc, join, Problem, quote, relative, replaceOnce, sha256, suffix, unesc, unquote } from './text.js';

const ASSETS = ['assets/site.js', 'assets/style.css'];
const MAP = ['assets/map.js', 'assets/land.json'];  // 지도가 있는 페이지만
export const MAP_MARK = 'data-preview="map"';  // 지도와, 지도로 미리 보일 링크에 붙는 속성
// 지도, 웹 페이지, PDF, 3D 모델의 정적 그림. 같은 데이터로 찍어도 눈에 보이지 않을 만큼 색이 달라지므로 판을 비교할 때 뺀다. 데이터 파일은 비교에 들어간다.
const MAP_STILL = String.raw`(_run/(?:map|page|pdf|model)\d+-\d+-\w+\.png)`;
const IS_MAP_STILL = new RegExp(MAP_STILL), STILL_URLS = new RegExp(`${MAP_STILL}\\?v=[0-9a-f]+`, 'g');
const OBJECTS = '_objects';
// 안에서 다른 파일을 상대 주소로 부르지 않는 형식만 옮긴다. SVG는 부를 수 있어 뺀다.
const SHARED = new Set(['.csv', '.tsv', '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif']);
const ATTR = /\b(href|src)="([^"]*)"/g;

const isFile = p => existsSync(p) && statSync(p).isFile();
const pathOf = url => url.split(/[?#]/)[0];

/** 공유 폴더의 이름. files는 [[이름, 내용]]이다. 파일이 하나면 그 내용의 SHA-256이고, 여럿이면 이름과 해시를 이어 적은 글의 것이다. */
const objectName = files => files.length === 1 ? sha256(files[0][1]) : sha256(files.map(([name, data]) => `${name}\0${sha256(data)}\n`).sort(compare).join(''));

/** 폴더 안의 모든 파일. 폴더에서 본 경로로 돌려준다. */
export const filesIn = folder => existsSync(folder) ? readdirSync(folder, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => isFile(path(folder, f))) : [];

/** 페이지에 적힌 제목, 사이트 이름, 저자(순서, ORCID, 소속), DOI, 라이선스. 보관한 페이지에서도 읽으므로 판 목록에는 따로 적지 않는다.
 *  날짜는 넣지 않는다. 화면이 그대로인 커밋에도 바뀌기 때문이다. */
function aboutOf(text) {
  const head = text.slice(0, text.indexOf('</head>')), og = name => head.match(new RegExp(`<meta property="og:${name}" content="([^"]*)">`))?.[1] ?? '';
  const { author, identifier, license } = JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)?.[1] ?? '{}');
  return JSON.stringify([og('title'), og('site_name'), author ?? [], identifier ?? '', license ?? '']);
}

export class Archive {
  /** head는 지금 커밋의 {sha, date}, files는 사이트에 넣은 문서가 아닌 파일들. */
  constructor(folder, out, head, baseUrl, files) {
    Object.assign(this, { folder, out, head, baseUrl, files, indexPath: path(folder, 'index.json') });
    mkdirSync(folder, { recursive: true });
    this.index = existsSync(this.indexPath) ? JSON.parse(readFileSync(this.indexPath, 'utf8')) : {};
  }

  /** 페이지 안의 상대 주소 → 사이트 맨 위에서 본 경로. 바깥 주소면 null. */
  resolve(page, url) {
    url = unesc(url);
    return !url || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(url) ? null : join(page, unquote(pathOf(url)));
  }

  kept(page, p) {
    return this.files.has(p) || ASSETS.includes(p) || p.startsWith(join(page, '_run') + '/');
  }

  /** 이 페이지가 쓰는 파일. extra는 펼친 그래프와 웹 페이지가 읽는 파일이다. */
  used(page, text, extra) {
    const found = new Set([...text.matchAll(ATTR)].map(m => this.resolve(page, m[2])).filter(p => p && this.kept(page, p)));
    for (const f of filesIn(path(this.out, page, '_run'))) found.add(join(page, '_run', f));
    if (text.includes(MAP_MARK)) for (const f of MAP) found.add(f);
    for (const f of extra) if (this.files.has(f)) found.add(f);
    return [...found].filter(p => isFile(path(this.out, p))).sort(compare);
  }

  /** {version: 이 본문의 판, isNew: 새로 만든 판인가}
   *  body는 정적 그림을 넣기 전의 본문이고, incomplete는 그 그림을 다 만들지 못했다는 뜻이다. text는 페이지 전체이고, 적으면 저자 같은 정보도 견준다. */
  version(page, article, extra, { body = article, incomplete = false, text = null } = {}) {
    const digestOf = (text, files) => {
      // 미리보기 표시(markdown.js의 resolveLinks), 그림의 자리 표시, 행을 가려내는 열의 표시(csvtable.js)는 본문이 아니다.
      const hash = createHash('sha256').update(text.replace(/ data-(?:preview="\w+"|snap="\d+"|key="[\d,]+")|<!--\/?rs-snap:\d+-->/g, '').replace(STILL_URLS, '$1'));
      for (const p of files) hash.update(p + '\0').update(createHash('sha256').update(readFileSync(path(this.out, p))).digest());
      return hash.digest('hex');
    };
    const files = this.used(page, article, extra), run = join(page, '_run') + '/';
    const digest = digestOf(article, files.filter(p => !IS_MAP_STILL.test(p))), source = digestOf(body, files.filter(p => !p.startsWith(run)));
    const versions = this.index[page] ??= [], last = versions.at(-1);
    // 그림을 만들지 못한 것은 내용이 바뀐 것이 아니므로, 그때는 그림을 빼고 견준다.
    if (last && (last.digest === digest || incomplete && last.source === source) && (text === null || this.sameAbout(page, last.version, text))) {
      last.source ??= source;  // 이 값이 없던 때에 보관한 판
      return { version: last.version, isNew: false };
    }
    const name = this.head.sha.slice(0, 10);
    let version = name;
    for (let n = 2; existsSync(path(this.folder, version, page, 'index.html')); n++) version = `${name}-${n}`;
    versions.push({ version, commit: this.head.sha, date: this.head.date, digest, source });
    return { version, isNew: true };
  }

  /** 보관한 판에 적힌 저자 같은 정보가 text와 같은가. 보관한 페이지가 없으면 알 수 없으므로 다르다고 본다. */
  sameAbout(page, version, text) {
    const file = path(this.folder, version, page, 'index.html');
    return isFile(file) && aboutOf(readFileSync(file, 'utf8')) === aboutOf(text);
  }

  /** 보관한 페이지의 HTML. */
  html(page, version) {
    const file = path(this.folder, version, page, 'index.html');
    return isFile(file) ? readFileSync(file, 'utf8') : '';
  }

  url(page, version) {
    return `${this.baseUrl}v/${version}/${page === '.' ? '' : page + '/'}`;
  }

  /** 여러 판이 함께 쓰는 자리에 넣고, 사이트 맨 위에서 본 폴더를 돌려준다. */
  share(files) {
    const found = files.map(p => [basename(p), readFileSync(path(this.out, p))]), name = objectName(found), folder = path(this.folder, OBJECTS, name);
    mkdirSync(folder, { recursive: true });
    for (const [file, data] of found) if (!existsSync(path(folder, file))) writeFileSync(path(folder, file), data);
    return join('v', OBJECTS, name);
  }

  /** extra의 파일은 그래프, 웹 페이지, CSS가 상대 주소로 읽으므로 판의 폴더에 원래 경로대로 둔다. */
  save(page, version, text, extra) {
    const here = join('v', version, page), files = this.used(page, text, extra), shared = new Map();
    // site.js는 map.js를, map.js는 land.json을 제 옆에서 찾으므로 한 폴더에 둔다.
    const code = files.filter(p => ASSETS.includes(p) || MAP.includes(p)), folder = code.length ? this.share(code) : '';
    for (const p of code) shared.set(p, join(folder, basename(p)));
    const direct = new Set([...text.matchAll(ATTR)].map(m => this.resolve(page, m[2]))), own = new Set(extra);
    for (const p of files) if (direct.has(p) && !own.has(p) && SHARED.has(suffix(p))) shared.set(p, join(this.share([p]), basename(p)));
    text = text.replace(/[ \t]*<!-- feedback:start -->[^]*?<!-- feedback:end -->\n?/g, '').replace(ATTR, (whole, attr, value) => {
      const p = this.resolve(page, value);
      if (p === null) return whole;
      const url = unesc(value), bare = pathOf(url);
      if (shared.has(p)) return `${attr}="${esc(quote(relative(shared.get(p), here)) + url.slice(bare.length))}"`;
      if (this.kept(page, p)) return whole;
      // 다른 문서는 지금 사이트의 것으로 잇는다
      return `${attr}="${esc(quote(relative(p, here)) + (/[/.]$/.test(bare) ? '/' : '') + url.slice(bare.length))}"`;
    });
    const latest = this.baseUrl + (page === '.' ? '' : page + '/');
    text = replaceOnce(text, /data-root="[^"]*"/, `data-root="${relative('.', here)}/"`);
    text = replaceOnce(text, '</head>', `<meta name="robots" content="noindex">\n<link rel="canonical" href="${esc(quote(latest, ':/'))}">\n</head>`);
    text = replaceOnce(text, '<article class="markdown">\n', '<article class="markdown">\n<p class="old-version" role="note">'
      + `${this.head.date}에 보관한 판(${version.slice(0, 7)})입니다. <a href="${esc(quote(relative(page, here) + '/'))}">최신 판 보기</a> · <a href="${esc(quote(relative(PAGE, here)))}/#${esc(quote(anchorOf(page)))}">정정 이력</a></p>\n`);
    const base = path(this.folder, version);
    mkdirSync(path(base, page), { recursive: true });
    writeFileSync(path(base, page, 'index.html'), text);
    for (const p of files.filter(p => !shared.has(p))) {
      mkdirSync(dirname(path(base, p)), { recursive: true });
      if (!existsSync(path(base, p))) cpSync(path(this.out, p), path(base, p), { preserveTimestamps: true });
    }
  }

  /** 함께 쓰는 파일이 빠졌거나 달라졌으면 멈춘다. 인용한 판이 다른 자료를 보이거나 열리지 않는 채로 배포되지 않게 한다. */
  verify() {
    const root = path(this.folder, OBJECTS), bad = new Set(), there = new Set();
    for (const [name, files] of Map.groupBy(filesIn(root), f => f.split('/')[0])) {
      for (const f of files) there.add(join('v', OBJECTS, f));
      const found = files.map(f => [basename(f), readFileSync(path(root, f))]);
      // 내용이 같고 이름만 다른 파일은 한 폴더에 모인다.
      if (objectName(found) !== name && !found.every(f => objectName([f]) === name)) bad.add(`v/${OBJECTS}/${name}: 내용이 보관한 때와 다릅니다`);
    }
    for (const [page, versions] of Object.entries(this.index)) {
      for (const { version } of versions) {
        for (const [, , url] of this.html(page, version).matchAll(ATTR)) {
          const p = this.resolve(join('v', version, page), url);
          if (p?.startsWith(`v/${OBJECTS}/`) && !there.has(p)) bad.add(`${p}: 파일이 없습니다(v/${join(version, page)}에서 씁니다)`);
        }
      }
    }
    if (bad.size) throw new Problem(`보관한 판이 쓰는 파일이 잘못되었습니다. site-archive 브랜치의 기록에서 되살린 뒤 다시 빌드하세요.\n${[...bad].map(b => `  ${b}`).join('\n')}`);
  }

  /** 목록을 적고 사이트의 v/에 넣는다. */
  publish() {
    this.verify();
    const sorted = Object.fromEntries(Object.entries(this.index).sort(([a], [b]) => compare(a, b))
      .map(([page, versions]) => [page, versions.map(({ commit, date, digest, source, version }) => ({ commit, date, digest, source, version }))]));
    writeFileSync(this.indexPath, JSON.stringify(sorted, null, 1) + '\n');
    const to = path(this.out, 'v');
    cpSync(this.folder, to, { recursive: true, preserveTimestamps: true, filter: f => basename(f) !== '.git' });
  }
}
