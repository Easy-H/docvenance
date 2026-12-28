// 데이터가 어느 문서의 어느 절에 쓰였는지 찾는다. 문서 아래의 「근거 자료」와, 데이터를 고친 PR에서 다시 읽을 절의 목록에 쓴다.
//
// - 펼친 표, 그래프, 지도, 노트북, 웹 페이지와, 글 속에서 데이터 파일을 가리킨 링크를 센다. 표에 붙는 내려받기 버튼은 세지 않는다.
// - 데이터가 어디서 나왔는지는 datapackage.json의 sources에 적은 것만 따라간다.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { basename, join as path } from 'node:path';
import { sourcesOf } from './datadict.js';
import { fileKind, linkTarget, parse, plainInline, slugger, urlsIn } from '../markdown/index.js';
import { frontMatter } from '../output/paper.js';
import { esc, isOutside, join, loose, quote, relative, unesc } from '../shared/text.js';
import { git, show } from '../shared/gitlog.js';
import { tr } from '../shared/i18n.js';

const isData = f => /\.(csv|tsv|json|geojson|topojson|kml|gpx|ipynb)$/i.test(f) && fileKind(f) !== 'graph';

/** 적은 파일과, 그 파일들이 부르는 저장소 안의 파일 모두. has(경로)는 있는 파일인가, read(경로)는 그 내용이다. */
export function filesFrom(paths, has, read) {
  const queue = [...paths], seen = new Set();
  while (queue.length) {
    const p = queue.pop();
    if (seen.has(p) || !has(p)) continue;
    seen.add(p);
    if (!/\.(html?|m?js|css|json)$/i.test(p)) continue;
    const text = loose(read(p));
    let found;
    if (fileKind(p) === 'graph') {
      try {
        found = urlsIn(JSON.parse(text));
      } catch {
        continue;
      }
    } else {
      found = [...text.matchAll(/(['"`])([^'"`\n]+)\1/g)].map(m => m[2]).concat([...text.matchAll(/url\(\s*([^'"\s)]+)/g)].map(m => m[1]));
    }
    queue.push(...found.map(u => linkTarget(unesc(u).split(/[?#]/)[0], p)?.path).filter(Boolean));
  }
  return seen;
}

/** 링크가 가리킨 파일이 보이는 데이터 파일들. 그래프에 값을 직접 적었으면 그래프 파일이다. */
function dataOf(p, has, read) {
  if (!p || !has(p)) return [];
  if (isData(p)) return [p];
  if (!['graph', 'page'].includes(fileKind(p))) return [];
  const found = [...filesFrom([p], has, read)].filter(isData);
  return found.length || fileKind(p) === 'page' ? found : /"(values|datasets)"\s*:/.test(loose(read(p))) ? [p] : [];
}

/** 읽은 문서(parse의 결과)에서 {uses: [{file, slug, what, section}], sections: 절의 주소들}. slug는 쓰인 자리, what은 「표 1」 같은 이름이고 글 속의 링크면 비어 있다. */
export function scan(tokens, env, has, read) {
  const top = { slug: '', name: '' }, next = slugger(), sections = new Set(['']), uses = [], boxes = new Map((env.embeds ?? []).map(e => [e.box, e]));
  let section = top;
  const add = (p, slug, what) => { for (const file of dataOf(p, has, read)) uses.push({ file, slug, what, section }); };
  tokens.forEach((t, i) => {
    if (t.type === 'heading_open') {
      // 주소는 build/body.js의 addHeadingIds와 같은 규칙으로 붙인다.
      const text = plainInline(tokens[i + 1].children, env).trim(), slug = t.attrGet('data-id') ?? next(text), n = t.attrGet('data-n');
      section = t.tag === 'h1' ? top : { slug, name: n ? `${n} ${text}` : text };
      sections.add(section.slug);
    } else if (t.type === 'footnote_open') {
      section = { slug: `fn${t.meta.id + 1}`, name: tr('footnote.label', { n: t.meta.id + 1 }) };
      sections.add(section.slug);
    } else if (boxes.has(t)) {
      const { path: p, label, caption } = boxes.get(t);
      add(p, t.attrGet('id') ?? section.slug, label ?? tr('cite.title', { title: caption }));
    } else if (t.type === 'inline') {
      for (const c of t.children) if (c.type === 'link_open') add(linkTarget(c.attrGet('href'), env.md)?.path, section.slug, '');
    }
  });
  return { uses, sections };
}

/** 데이터의 출처를 거슬러 올라간 나무 [{title, path 또는 url, from: [...]}]. */
function originsOf(file, read, seen = [file]) {
  return sourcesOf(file, read).filter(s => !seen.includes(s.path)).map(s => ({ ...s, from: s.path ? originsOf(s.path, read, [...seen, s.path]) : [] }));
}


/** 여러 문서를 읽어 [{md, title, uses, sections}]로. env는 문서를 읽을 때 쓰는 것이고, 표의 내용은 만들지 않는다. */
export function scanAll(mds, has, read, env, titleOf) {
  return mds.map(md => {
    const e = { ...env, md, xref: new Map(), read, csv_row_limit: 1 };
    return { md, title: titleOf(md), ...scan(parse(frontMatter(loose(read(md)).replace(/\r\n?/g, '\n'))[1], e), e, has, read) };
  });
}


// ---------------------------------------------------------------- 근거 자료

/** 문서 아래에 넣는 「근거 자료」. docs는 [{md, title, page, uses}]이고, others가 false면 다른 문서에 쓰인 곳은 적지 않는다. */
export function evidence(d, docs, site, read, others) {
  const files = [...new Set(d.uses.map(u => u.file))];
  if (!files.length) return '';
  const places = (uses, url) => [...new Map(uses.map(u => [u.slug, `<a href="${esc(url)}${u.slug ? '#' + esc(quote(u.slug)) : ''}">${esc(u.what || u.section.name || tr('usage.body'))}</a>`])).values()].join(', ');
  const link = (p, name) => {
    const url = site.md.has(p) ? site.linkTo(p, d.page) : site.files.has(p) ? quote(relative(p, d.page)) : site.place.kindOf(site.source(p)) ? site.github(p) : '';
    return url ? `<a href="${esc(url)}" title="${esc(p)}">${esc(name)}</a>` : esc(name);
  };
  const origins = list => list.length ? `<ul>${list.map(o => `<li><span>${tr('usage.source')}</span> ${o.url ? `<a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.title || o.url)}</a>` : o.path ? link(o.path, o.title || basename(o.path)) : esc(o.title)}${origins(o.from)}</li>`).join('')}</ul>` : '';
  const rows = files.map(f => {
    const also = !others ? [] : docs.filter(x => x !== d && !site.hidden.has(x.md)).map(x => ({ x, uses: x.uses.filter(u => u.file === f) })).filter(({ uses }) => uses.length)
      .map(({ x, uses }) => `${tr('cite.title', { title: esc(x.title) })} ${places(uses, site.linkTo(x.md, d.page))}`);
    return `<li>${link(f, basename(f))} <span>› ${places(d.uses.filter(u => u.file === f), '')}${also.length ? ` · ${tr('usage.otherDocs')} ${also.join(', ')}` : ''}</span>${origins(originsOf(f, read))}</li>\n`;
  });
  return `<section class="data-used" aria-labelledby="data-used-title">\n<h2 id="data-used-title">${tr('feedback.evidence')}</h2>\n<ul>\n${rows.join('')}</ul>\n</section>\n`;
}


// ---------------------------------------------------------------- 다시 읽을 절

/** 쓰인 곳을 파일마다 모은다: 파일 → [{md, title, section, what, via}]. via는 이 파일에서 나온 데이터를 쓴 경우 그 데이터다. */
function placesOf(docs, read) {
  const out = new Map(), flat = list => list.flatMap(o => [...(o.path ? [o.path] : []), ...flat(o.from)]), known = new Map();
  const origins = f => known.get(f) ?? known.set(f, [...new Set(flat(originsOf(f, read)))]).get(f);
  for (const { md, title, uses } of docs) {
    for (const u of uses) {
      for (const f of [u.file, ...origins(u.file)]) out.set(f, [...(out.get(f) ?? []), { md, title, section: u.section, what: u.what || tr('usage.textLink'), via: f === u.file ? '' : u.file }]);
    }
  }
  return out;
}

/** 기준 커밋(base)과 견주어, 바뀐 데이터를 쓴 절 [{file, gone: 지운 파일인가, md, title, section, what: [이름], via, lost: 이제 쓰지 않는가}].
 *  docs는 지금 문서 [{md, title, uses, sections}], env는 문서를 읽을 때 쓰는 것이다. now(경로)는 지금 파일이고, 적지 않으면 폴더에서 읽는다. 견줄 수 없으면 {why}. */
export function review(folder, base, docs, env, now = p => !p.startsWith('..') && existsSync(path(folder, p)) ? readFileSync(path(folder, p)) : null) {
  const sha = git(folder, 'merge-base', base, 'HEAD')?.toString().trim();
  if (!sha) return { why: `기준 커밋 ${base}을(를) 찾을 수 없습니다. 전체 Git 기록을 받았는지 확인하세요` };
  const list = git(folder, 'ls-tree', '-r', '-z', '--name-only', sha), names = new Set(loose(list ?? Buffer.alloc(0)).split('\0').filter(Boolean)), kept = new Map();
  const old = p => {
    if (!names.has(p)) return null;
    if (!kept.has(p)) kept.set(p, show(folder, sha, p));
    return kept.get(p);
  };
  const shown = new Map(docs.map(d => [d.md, d]));
  // 지운 문서는 다시 읽을 것이 없으므로 보지 않는다.
  const before = scanAll([...names].filter(p => shown.has(p)), p => names.has(p), old, env, md => shown.get(md).title);
  const [was, is] = [placesOf(before, old), placesOf(docs, now)], rows = [];
  for (const file of new Set([...is.keys(), ...was.keys()])) {
    const a = old(file), b = now(file);
    if (!a || b?.equals(a)) continue;  // 새로 더한 데이터이거나 그대로다
    if (!b && [...is.keys()].some(f => !old(f) && now(f)?.equals(a))) continue;  // 이름만 바꿨다
    const found = new Map(), add = (p, lost) => {
      const key = `${p.md}\0${p.section.slug}`;
      if (!found.has(key)) found.set(key, { file, gone: !b, ...p, what: [], lost });
      const row = found.get(key);
      if (row.lost === lost && !row.what.includes(p.what)) row.what.push(p.what);
      if (!p.via) row.via = '';
    };
    const after = is.get(file) ?? [];
    for (const p of after) add(p, false);
    for (const p of was.get(file) ?? []) {
      const same = after.filter(x => x.md === p.md);
      // 절의 제목만 바꾼 것은 끊긴 것이 아니다.
      if (!same.some(x => x.section.slug === p.section.slug) && (!same.length || shown.get(p.md).sections.has(p.section.slug))) add(p, true);
    }
    rows.push(...found.values());
  }
  return { rows };
}

export const placeText = r => r.section.name ? `${r.title} › ${r.section.name}` : r.title;
const useText = r => [r.lost ? '이제 이 자료를 쓰지 않음' : r.what.join(', '), r.gone ? '파일을 지움' : '', r.via ? `${basename(r.via)}의 출처` : ''].filter(Boolean).join(' · ');

/** 결과를 알린다. GitHub Actions에서는 실행 요약에 표로 적는다. 단계마다 보이는 경고의 수에 한도가 있기 때문이다. */
export function report({ why, rows }, notice, say) {
  if (why) return notice(`데이터가 바뀐 곳을 견주지 않았습니다. ${why}`);
  if (!rows.length) return say('바뀐 데이터를 쓴 절이 없습니다');
  notice(`데이터가 바뀌어 다시 읽을 절이 ${rows.length}곳 있습니다`);
  for (const r of rows) say(`  ${r.file} → ${placeText(r)} (${useText(r)})`);
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  const cell = s => esc(s).replace(/[\\|`*_[\]]/g, '\\$&').replace(/\s+/g, ' ');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## 데이터가 바뀌어 다시 읽을 절\n\n본문에 옮겨 적은 수치, 그래프의 설명, 결론이 바뀐 데이터와 맞는지 확인하세요. 배포를 막지는 않습니다.\n\n`
    + `| 바뀐 자료 | 다시 읽을 곳 | 쓰인 모습 |\n| --- | --- | --- |\n${rows.map(r => `| ${cell(r.file)} | ${cell(placeText(r))} | ${cell(useText(r))} |\n`).join('')}\n`);
}
