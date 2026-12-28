// 파일 펼치기: 링크 하나만 있는 문단을 표, 지도, 그래프 같은 화면으로 바꾼다.
import * as csvtable from '../data/csvtable.js';
import * as datadict from '../data/datadict.js';
import { decode, esc, parent, Problem, quote, relative, unquote } from '../shared/text.js';
import { CHECKS, must } from './check.js';
import { htmlBlock, noticeOf, token } from './core.js';
import { fileKind, linkTarget, urlsIn } from './files.js';
import * as notebook from './notebook.js';
import { ONLY_MARK } from './refs.js';
import { tr } from '../shared/i18n.js';

// 파일 펼치기: 문단에 저장소 안의 펼칠 수 있는 파일(PREVIEWS 가운데 EMBEDS에 있는 종류)을 가리키는 링크만 있으면
// 그 자리에 표, 지도, 그래프, 악보, 3D 모델, 영상 등으로 보인다.
// 링크의 글이 설명이 되고 번호가 붙는다. 이름은 링크의 글로 만들며, 끝에 {#이름}을 적으면 그것을 쓴다.
// 글과 함께 있거나 목록, 인용문 안에 있는 링크는 그대로 둔다.
/** 문단에 링크 하나만 있으면(끝의 {#이름}은 있어도 된다) 그 링크. */
export function soleLink(inline) {
  const kids = inline.children.filter(c => c.type !== 'text' || c.content.trim());
  if (kids.at(-1)?.type === 'text' && ONLY_MARK.test(kids.at(-1).content)) kids.pop();
  if (kids.length < 3 || kids[0].type !== 'link_open' || kids.at(-1).type !== 'link_close') return null;
  return kids.slice(1).some(c => ['link_open', 'image'].includes(c.type)) ? null : kids[0];
}

// 펼칠 수 있는 파일. 종류 → [캡션의 종류, 알림에 쓸 이름, 파일 링크의 글]. 「자료」에는 번호를 붙이지 않는다.
export const EMBEDS = {
  csv: ['표', '표', ''], map: ['그림', '지도', 'file.downloadGeojson'],
  graph: ['그래프', '그래프', 'file.downloadVegaLite'], page: ['그래프', '웹 페이지', 'file.openSeparately'],
  score: ['그림', '악보', 'file.downloadScore'], mol: ['그림', '구조식', 'file.downloadSmiles'],
  dot: ['그림', '관계도', 'file.downloadGraphviz'], model: ['그림', '3D 모델', 'file.download3d'],
  pdf: ['자료', 'PDF', 'file.openPdf'], audio: ['자료', '소리', 'file.downloadAudio'], video: ['자료', '영상', 'file.downloadVideo'], notebook: ['자료', '노트북', ''],
};
const LINK_WORDS = { '.vg.json': 'file.downloadVega', '.topojson': 'file.downloadTopojson', '.kml': 'file.downloadKml', '.gpx': 'file.downloadGpx' };
const BIG = 50_000_000;  // 이보다 큰 파일을 펼치면 알린다. 저장소와 보관한 판마다 들어간다
const HEAVY = 5_000_000;  // 노트북이 페이지에 이보다 많이 더하면 알린다
const WAIT = 5_000_000;  // 이보다 큰 3D 모델은 읽는 사람이 단추를 눌러야 불러온다(site.js의 미리보기도 같은 값을 쓴다)

/** 그래프가 읽는 데이터 파일들의 「열 설명」. */
function graphDict(data, path, env) {
  const files = [...new Set(urlsIn(JSON.parse(decode(data))).map(url => linkTarget(url, path)?.path).filter(Boolean))];
  return files.map(f => datadict.render(datadict.find(f, env.read), files.length > 1 ? f.split('/').at(-1) : '')).join('');
}

/** 펼칠 파일을 가리키는 문단이면 {kind: 캡션의 종류, inside: 내용}. 읽을 수 없는 파일은 알리고 링크로 둔다. */
export function openFile(inline, line, env) {
  const link = env.read ? soleLink(inline) : null;
  const href = link?.attrGet('href'), path = link ? linkTarget(href, env.md)?.path : null;
  const kind = path && fileKind(path);
  if (!Object.hasOwn(EMBEDS, kind ?? '')) return null;
  const data = env.read(path);
  if (!data) return null;  // 없는 파일은 rewriteLinks가 알린다
  try {
    must(data.toString('latin1', 0, 23) !== 'version https://git-lfs', 'Git LFS에 둔 파일은 받지 않습니다. 저장소에 바로 올리세요');
    if (kind === 'csv') {
      const dict = datadict.find(path, env.read);
      return { kind: '표', inside: htmlBlock(csvtable.render(data, path.split('/').at(-1), env.fileLink ? env.fileLink(path) : href, env.csv_row_limit, datadict.hints(dict), datadict.primaryKeyOf(dict).length ? datadict.keyColumns(dict, csvtable.table(data, path)) : []) + datadict.render(dict)) };
    }
    if (kind === 'notebook') {
      // 노트북 안의 상대 주소는 노트북이 있는 폴더를 기준으로 한다. 없는 파일이면 알리고 링크를 뺀다.
      const missing = new Set(), link = url => {
        const { path: to, name } = linkTarget(url, path);
        if (env.has?.(to)) return quote(relative(to, parent(env.md))) + (name ? `#${quote(name)}` : '');
        missing.add(unquote(url));
        return null;
      };
      const html = notebook.render(data, path.split('/').at(-1), href, link);
      if (missing.size) noticeOf(env)(`${env.md}: ${line}행: ${path}: 노트북 안의 링크가 가리키는 파일이 없어 링크를 뺐습니다: ${[...missing].join(', ')}`);
      if (html.length > HEAVY) noticeOf(env)(`${env.md}: ${line}행: ${path}은(는) 페이지에 ${Math.round(html.length / 1e6)}MB를 더합니다. 출력의 그림을 줄이거나 필요 없는 출력을 지우는 것이 좋습니다`);
      return { kind: '자료', top: true, inside: htmlBlock(html) };
    }
    CHECKS[kind]?.(data, path, env);
    must(data.length, '비어 있습니다');
    if (data.length > BIG) noticeOf(env)(`${env.md}: ${line}행: ${path}은(는) ${Math.floor(data.length / 1e6)}MB입니다. 저장소와 보관한 판마다 들어가니 줄이는 것이 좋습니다`);
    const dict = kind === 'graph' ? graphDict(data, path, env) : '';
    return { kind: EMBEDS[kind][0], inside: token('embed', '', 0, { meta: { kind, href, line, size: data.length, dict }, block: true }) };
  } catch (e) {
    if (!(e instanceof Problem)) throw e;
    noticeOf(env)(`${env.md}: ${line}행: ${path}을(를) 펼치지 못해 링크로 둡니다: ${e.message}`);
    return null;
  }
}

/** 소리와 영상은 브라우저의 재생기로, 나머지(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지)는 스크립트로 보인다.
 *  브라우저에서 보이고(site.js의 EMBEDS), 인쇄와 스크립트가 없을 때 쓸 그림은 빌드가 만든다(build/snaps.js의 fillSnaps). */
export function embedBox(env, { kind, line, href = null, text = '', size = 0, dict = '' }) {
  const [, what, link] = EMBEDS[kind];
  let name, tools;
  if (href) {
    name = unquote(href.split('#')[0]).split('/').at(-1);
    const how = kind === 'page' || kind === 'pdf' ? 'target="_blank" rel="noopener"' : 'download';
    const said = Object.entries(LINK_WORDS).find(([end]) => name.toLowerCase().endsWith(end))?.[1] ?? link;
    tools = `<div class="file-tools"><a href="${esc(href)}" ${how}>${tr(said)}</a></div>`;
  }
  if (kind === 'audio' || kind === 'video') {
    // 종이에는 재생기 대신 파일 이름을 찍는다.
    return `<div class="rs-media"><${kind} controls preload="metadata"${kind === 'video' ? ' playsinline' : ''} src="${esc(href)}"></${kind}>`
      + `<p class="print-only">${tr('file.named', { what: tr(kind === 'audio' ? 'file.audio' : 'file.video'), name: esc(name) })}</p>${tools}</div>\n`;
  }
  let attrs = ` data-preview="${kind}"`, inner = '<div class="run-out"></div>';
  if (kind === 'model' && size > WAIT) attrs += ` data-wait="${Math.round(size / 1e6)}"`;
  if (!href) attrs += ` data-geojson="${esc(text)}"`;
  if (env.snaps) {
    const n = env.snaps.push({ page: env.page, md: env.md, line, what }) - 1;
    attrs += ` data-snap="${n}"`;
    inner += `<!--rs-snap:${n}--><!--/rs-snap:${n}-->`;
  }
  return `<div class="js-run"${attrs}>${inner}${tools ?? ''}${dict}</div>\n`;
}

export const renderEmbed = (tokens, idx, options, env) => embedBox(env, tokens[idx].meta);
