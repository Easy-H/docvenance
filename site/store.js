// 발행한 판을 연구 저장소의 GitHub Release에 저장하고 되살린다. 워크플로가 저장소 폴더에서 부른다.
//
//   node store.js restore <보관 폴더>   가장 최근의 site-archive-<판 수>.zip을 푼다
//   node store.js save <보관 폴더>      새 판이 있으면 보관 폴더 전체를 묶어 그 판의 Release에 붙인다
//
// - ZIP 하나에 지금까지의 모든 판이 담긴다. 그래서 가장 최근의 것만 받으면 된다.
// - Release가 아직 없으면 전에 쓰던 site-archive 브랜치에서 가져온다. 브랜치에는 더 쓰지 않는다.
// - 판마다 edition/<폴더> 태그를 붙인다. 태그는 있는데 ZIP에 그 판이 없으면, Release가 지워진 것으로 보고 멈춘다.
//
// GH_REPO(주인/저장소)와 GH_TOKEN이 필요하다. 워크플로가 builder를 설치하지 않고도 부를 수 있게 node의 것만 쓴다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ASSET = /^site-archive-(\d+)\.zip$/;
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, ...options });
const gh = (...args) => run('gh', args);
const git = (...args) => run('git', args);
const succeeds = (...args) => {
  try {
    run('git', args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

/** Release 목록을 끝까지 읽는다. 읽지 못하면 던진다. 빈 목록으로 여기면 지난 판이 사라진 채 배포된다. */
const releases = () => JSON.parse(gh('api', '--paginate', '--slurp', `repos/${process.env.GH_REPO}/releases?per_page=100`)).flat();

/** 공개한 Release의 보관 ZIP 가운데 판이 가장 많은 것. {release, asset, count} 또는 null */
function latestStored(list) {
  const found = list.filter(r => !r.draft && r.tag_name.startsWith('edition/'))
    .flatMap(release => release.assets.map(asset => ({ release, asset, count: Number(asset.name.match(ASSET)?.[1]) })).filter(x => x.count));
  return found.sort((a, b) => b.count - a.count)[0] ?? null;
}

const editionsIn = folder => existsSync(join(folder, 'editions.json')) ? JSON.parse(readFileSync(join(folder, 'editions.json'), 'utf8')).editions ?? [] : [];
const digestOf = file => 'sha256:' + createHash('sha256').update(readFileSync(file)).digest('hex');

export function restore(folder) {
  mkdirSync(folder, { recursive: true });
  const stored = latestStored(releases());
  if (stored) {
    const temp = mkdtempSync(join(tmpdir(), 'rs-store-'));
    try {
      gh('release', 'download', stored.release.tag_name, '--pattern', stored.asset.name, '--dir', temp);
      const zip = join(temp, stored.asset.name);
      if (stored.asset.digest && stored.asset.digest !== digestOf(zip)) throw new Error(`${stored.asset.name}: 내려받은 파일이 Release의 것과 다릅니다`);
      run('unzip', ['-q', zip, '-d', folder]);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
    console.log(`${stored.release.tag_name} Release의 ${stored.asset.name}에서 판을 가져왔습니다`);
  } else if (succeeds('rev-parse', '-q', '--verify', 'refs/remotes/origin/site-archive')) {
    const temp = mkdtempSync(join(tmpdir(), 'rs-store-'));
    try {
      git('archive', '--format=tar', `--output=${join(temp, 'branch.tar')}`, 'refs/remotes/origin/site-archive');
      run('tar', ['-xf', join(temp, 'branch.tar'), '-C', folder]);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
    console.log('site-archive 브랜치에서 판을 가져왔습니다');
  }
  const have = new Set(editionsIn(folder).map(e => `edition/${e.dir}`));
  const missing = git('tag', '-l', 'edition/*').split('\n').filter(t => t && !have.has(t));
  if (missing.length) throw new Error(`발행한 판을 찾을 수 없습니다: ${missing.join(', ')}. Release나 첨부파일이 지워졌는지 확인하세요. 그 판을 버리려면 태그도 지웁니다`);
}

export function save(folder) {
  const editions = editionsIn(folder);
  if (!editions.length) return;
  const latest = editions.at(-1), count = editions.length, tag = `edition/${latest.dir}`, list = releases();
  if ((latestStored(list)?.count ?? 0) < count) {
    if (list.some(r => !r.draft && r.tag_name === tag)) throw new Error(`${tag} Release가 이미 있는데 보관 ZIP이 없습니다. 그 Release를 지우고 다시 배포하세요`);
    // 전에 끊긴 실행이 남긴 초안
    for (const r of list.filter(r => r.draft && r.tag_name === tag)) gh('api', '--method', 'DELETE', `repos/${process.env.GH_REPO}/releases/${r.id}`);
    const temp = mkdtempSync(join(tmpdir(), 'rs-store-'));
    try {
      const zip = join(temp, `site-archive-${count}.zip`);
      run('zip', ['-q', '-r', '-X', zip, '.', '-x', '.git/*'], { cwd: folder });
      // 초안에 다 올린 뒤 공개한다. 공개한 Release의 파일을 바꿀 수 없게 설정한 저장소에서도 된다.
      gh('release', 'create', tag, zip, '--draft', '--target', latest.commit, '--latest=false', '--title', `${latest.version} 판`,
        '--notes', `사이트의 정식 판 ${count}개를 담은 보관 파일입니다. 지우면 인용한 주소가 열리지 않습니다.`);
      const draft = releases().find(r => r.draft && r.tag_name === tag), asset = draft?.assets.find(a => ASSET.test(a.name));
      if (!asset || asset.digest && asset.digest !== digestOf(zip)) throw new Error(`${tag}: 올린 보관 파일이 만든 것과 다릅니다`);
      gh('release', 'edit', tag, '--draft=false', '--latest=false');
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
    console.log(`${tag} Release에 판 ${count}개를 저장했습니다`);
  }
  // 태그는 저장에 성공한 뒤에 붙인다. 태그만 남으면 다음 배포가 지워진 Release로 여긴다.
  git('fetch', '-q', '--tags', 'origin');
  for (const e of editions) {
    const name = `edition/${e.dir}`;
    if (succeeds('rev-parse', '-q', '--verify', `refs/tags/${name}`)) continue;
    git('tag', name, e.commit);
    git('push', '-q', 'origin', `refs/tags/${name}`);
  }
}

const [command, folder] = process.argv.slice(2);
try {
  if (command === 'restore') restore(resolve(folder));
  else if (command === 'save') save(resolve(folder));
  else throw new Error('node store.js restore|save <보관 폴더>');
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
