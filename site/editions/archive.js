// 발행한 판을 모아 두는 폴더. 워크플로가 문서 저장소의 Release에 저장하고(store.js), 사이트의 v/에 넣는다.
//
// - <판>/ 에는 발행 당시의 사이트 한 벌이 있다. 한 번 만든 것은 고치지 않는다(editions/).
// - 여러 판이 똑같이 쓰는 파일은 _objects/<내용 해시>/<이름>에 한 번만 둔다.
// - index.json과 <커밋>/ 은 판 번호를 쓰기 전에 보관한 페이지다. 인용한 주소가 열리게 그대로 둔다.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join as path } from 'node:path';
import { compare, join, Problem, sha256, unesc, unquote } from '../shared/text.js';

export const OBJECTS = '_objects';
export const MAP_MARK = 'data-preview="map"';  // 지도와, 지도로 미리 보일 링크에 붙는 속성
const ATTR = /\b(href|src)="([^"]*)"/g;

const isFile = p => existsSync(p) && statSync(p).isFile();

/** 공유 폴더의 이름. files는 [[이름, 내용]]이다. 파일이 하나면 그 내용의 SHA-256이고, 여럿이면 이름과 해시를 이어 적은 글의 것이다. */
const objectName = files => files.length === 1 ? sha256(files[0][1]) : sha256(files.map(([name, data]) => `${name}\0${sha256(data)}\n`).sort(compare).join(''));

/** 폴더 안의 모든 파일. 폴더에서 본 경로로 돌려준다. */
export const filesIn = folder => existsSync(folder) ? readdirSync(folder, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => isFile(path(folder, f))) : [];

/** 페이지 안의 상대 주소 → 사이트 맨 위에서 본 경로. 바깥 주소면 null. */
export function resolveUrl(page, url) {
  url = unesc(url);
  return !url || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(url) ? null : join(page, unquote(url.split(/[?#]/)[0]));
}

/** from 폴더의 파일들을 함께 쓰는 자리에 넣고, 사이트 맨 위에서 본 폴더를 돌려준다. */
export function share(folder, from, files) {
  const found = files.map(p => [basename(p), readFileSync(path(from, p))]), name = objectName(found), to = path(folder, OBJECTS, name);
  mkdirSync(to, { recursive: true });
  for (const [file, data] of found) if (!existsSync(path(to, file))) writeFileSync(path(to, file), data);
  return join('v', OBJECTS, name);
}

/** 판 기록에 있는데 보관 폴더에 없는 페이지. */
function missingPages(folder) {
  const read = file => JSON.parse(readFileSync(path(folder, file), 'utf8'));
  if (!isFile(path(folder, 'editions.json'))) return [];
  return read('editions.json').editions.flatMap(({ version, dir }) => {
    const detail = join(dir, '_edition.json');
    if (!isFile(path(folder, detail))) return [`v/${detail}: ${version} 판의 기록이 없습니다`];
    const { pages, hidden = {} } = read(detail);
    return [...Object.keys(pages), ...Object.values(hidden)].map(page => join(dir, page, 'index.html'))
      .filter(file => !isFile(path(folder, file))).map(file => `v/${file}: ${version} 판의 페이지가 없습니다`);
  });
}

/** 판의 페이지나 함께 쓰는 파일이 빠졌거나 달라졌으면 멈춘다. 인용한 판이 다른 자료를 보이거나 열리지 않는 채로 배포되지 않게 한다. */
export function verify(folder) {
  const root = path(folder, OBJECTS), bad = new Set(missingPages(folder)), there = new Set();
  for (const [name, files] of Map.groupBy(filesIn(root), f => f.split('/')[0])) {
    for (const f of files) there.add(join('v', OBJECTS, f));
    const found = files.map(f => [basename(f), readFileSync(path(root, f))]);
    // 내용이 같고 이름만 다른 파일은 한 폴더에 모인다.
    if (objectName(found) !== name && !found.every(f => objectName([f]) === name)) bad.add(`v/${OBJECTS}/${name}: 내용이 보관한 때와 다릅니다`);
  }
  for (const file of filesIn(folder)) {
    if (!file.endsWith('.html') || file.startsWith(OBJECTS + '/')) continue;
    for (const [, , url] of readFileSync(path(folder, file), 'utf8').matchAll(ATTR)) {
      const p = resolveUrl(join('v', file, '..'), url);
      if (p?.startsWith(`v/${OBJECTS}/`) && !there.has(p)) bad.add(`${p}: 파일이 없습니다(v/${file}에서 씁니다)`);
    }
  }
  if (bad.size) throw new Problem(`보관한 판의 파일이 잘못되었습니다. 보관 ZIP을 올린 Release를 확인하세요.\n${[...bad].map(b => `  ${b}`).join('\n')}`);
}

/** 보관 폴더를 사이트의 v/에 넣는다. */
export function copyArchive(folder, out) {
  verify(folder);
  cpSync(folder, path(out, 'v'), { recursive: true, preserveTimestamps: true, filter: f => basename(f) !== '.git' });
}
