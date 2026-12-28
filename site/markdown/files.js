// 문서가 가리키는 파일: 종류와 경로.
import { isObject, isOutside, join, parent, suffix, unquote } from '../shared/text.js';

const PREVIEWS = Object.fromEntries(Object.entries({
  csv: '.csv .tsv', map: '.geojson .topojson .kml .gpx', page: '.html .htm', dot: '.dot .gv', score: '.abc .musicxml .mxl', mol: '.smi',
  model: '.stl .glb .pdb', pdf: '.pdf', notebook: '.ipynb', audio: '.mp3 .m4a .ogg .opus .wav .flac', video: '.mp4 .m4v .webm',
  image: '.png .jpg .jpeg .gif .svg .webp .avif', text: '.txt .json .py .r .js .ts .css .sh .sql .yaml .yml .toml .bib .tex .log .xml',
}).flatMap(([kind, ends]) => ends.split(' ').map(end => [end, kind])));

/** 미리보기의 종류(data-preview). 없으면 undefined. */
export const fileKind = path => /\.v[lg]\.json$/i.test(path) ? 'graph' : PREVIEWS[suffix(path)];

/** JSON 안의 "url" 값(Vega-Lite의 데이터와 이미지). */
export function urlsIn(value) {
  if (Array.isArray(value)) return value.flatMap(urlsIn);
  if (isObject(value)) return Object.entries(value).flatMap(([k, v]) => k === 'url' && typeof v === 'string' ? [v] : urlsIn(v));
  return [];
}

/** 문서에 적은 상대 링크 → {path: 저장소 맨 위에서 본 경로, name: # 뒤의 이름}. 바깥 주소면 null. */
export function linkTarget(href, md) {
  if (!href || isOutside(href)) return null;
  const cut = href.indexOf('#'), path = cut < 0 ? href : href.slice(0, cut);
  return { path: path ? join(parent(md), unquote(path)) : md, name: cut < 0 ? '' : unquote(href.slice(cut + 1)) };
}
