// 펼칠 파일이 그 형식이 맞는지 본다.
import { SaxesParser } from 'saxes';
import { decode, isObject, loose, parseJson, Problem, suffix, words } from '../shared/text.js';
import { warnOf } from './core.js';
import { linkTarget, urlsIn } from './files.js';

// 펼칠 파일이 그 형식이 맞는지 본다. 아니면 Problem을 낸다.
export const must = (good, message) => { if (!good) throw new Problem(message); };

export function checkGeojson(text) {
  const data = parseJson(text);
  must(isObject(data) && ['features', 'geometry', 'coordinates', 'geometries'].some(k => k in data), 'GeoJSON이 아닙니다');
}

/** XML 맨 바깥 요소의 이름. */
function xmlRoot(data) {
  const text = data[0] === 0xff && data[1] === 0xfe ? new TextDecoder('utf-16le').decode(data)
    : data[0] === 0xfe && data[1] === 0xff ? new TextDecoder('utf-16be').decode(data) : loose(data);
  const parser = new SaxesParser({ xmlns: true });
  let root;
  parser.on('opentag', tag => { root ??= tag.local; });
  parser.on('error', e => { throw new Problem(`XML이 아닙니다: ${e.message}`); });
  parser.write(text).close();
  must(root, 'XML이 아닙니다');
  return root;
}

export const CHECKS = {
  map(data, path) {
    const kind = suffix(path);
    if (kind === '.kml' || kind === '.gpx') return must(xmlRoot(data) === kind.slice(1), `${kind.slice(1).toUpperCase()}이 아닙니다`);
    if (kind === '.geojson') return checkGeojson(decode(data));
    const spec = parseJson(decode(data));
    must(isObject(spec) && spec.type === 'Topology' && isObject(spec.objects) && Object.keys(spec.objects).length, 'TopoJSON이 아닙니다');
  },
  graph(data, path, env) {
    const spec = parseJson(decode(data));
    if (/\.vg\.json$/i.test(path)) must(isObject(spec) && 'marks' in spec, 'Vega 그래프가 아닙니다');
    else must(isObject(spec) && ['$schema', 'mark', 'layer', 'facet', 'repeat', 'concat', 'hconcat', 'vconcat', 'spec'].some(k => k in spec), 'Vega-Lite 그래프가 아닙니다');
    for (const url of urlsIn(spec)) {
      const found = linkTarget(url, path);
      if (found && !env.read(found.path)) warnOf(env)(`${env.md}: ${path}: 데이터 파일이 없습니다: ${url}`);
    }
  },
  score(data, path) {
    const kind = suffix(path);
    if (kind === '.mxl') return must(data.subarray(-65557).includes('PK\x05\x06'), '압축된 MusicXML이 아닙니다');
    if (kind === '.abc') return must(['X', 'K'].every(field => new RegExp(`^${field}:`, 'm').test(decode(data))), 'ABC 악보가 아닙니다(X:와 K: 줄이 있어야 합니다)');
    must(['score-partwise', 'score-timewise'].includes(xmlRoot(data)), 'MusicXML 악보가 아닙니다');
  },
  mol(data) {
    const lines = decode(data).split('\n').filter(line => line.trim()).map(line => words(line)[0]);
    must(lines.length, '비어 있습니다');
    const bad = lines.find(s => !/^[A-Za-z0-9@+\-[\]()=#$:/\\.%*~]+$/.test(s));
    must(!bad, `SMILES가 아닙니다: ${bad}`);
  },
  dot(data) {
    const text = decode(data).replace(/\/\*[^]*?\*\/|\/\/[^\n]*|^\s*#[^\n]*/gm, ' ');
    must(/^\s*(strict\s+)?(di)?graph\b[^{]*\{/i.test(text), 'Graphviz 그래프가 아닙니다(graph나 digraph로 시작해야 합니다)');
  },
  model(data, path) {
    const kind = suffix(path);
    const text = (from, to) => data.toString('latin1', from, to);
    const good = kind === '.glb' ? text(0, 4) === 'glTF' : kind === '.pdb' ? /^(ATOM {2}|HETATM)/m.test(text())
      : text(0, 5).toLowerCase() === 'solid' || data.length > 84 && data.readUInt32LE(80) > 0 && data.length >= 84 + 50 * data.readUInt32LE(80);
    must(good, `${kind.slice(1).toUpperCase()} 파일이 아닙니다`);
  },
  pdf(data) {
    must(data.subarray(0, 1024).includes('%PDF-'), 'PDF가 아닙니다');
  },
};
