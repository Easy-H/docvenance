#!/usr/bin/env node
// 명령: docvenance init, docvenance preview, docvenance build
import { existsSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pagesUrl, Problem } from './shared/text.js';
import { git } from './shared/gitlog.js';

const HELP = `쓰는 법
  docvenance init [문서 폴더]      사이트를 붙이는 워크플로와 설정 파일을 만든다. 이미 있는 파일은 그대로 둔다
  docvenance preview [문서 폴더]   사이트를 만들어 브라우저에 띄우고, 저장할 때마다 새로고침한다
  docvenance build [문서 폴더]     배포할 사이트를 만든다
  docvenance bundle [문서 폴더]    Release에 붙일 자료 묶음과 설명을 만든다. datapackage.json에 적은 파일을 담는다

문서 폴더를 적지 않으면 지금 폴더를 쓴다. 저장소 안의 폴더 하나만 적어도 된다(예: docs).

옵션
  --repo 주인/이름    GitHub 저장소. 적지 않으면 git의 origin 주소에서 알아낸다
  --endpoint 주소     제안 접수처. 적지 않으면 configure.yaml의 feedback을 따른다

preview의 옵션
  --port 번호         기본값 8000. 쓰고 있으면 다음 번호를 쓴다
  --no-open           브라우저를 열지 않는다

build의 옵션
  --out 폴더          기본값 _build/site. 만들기 전에 비운다
  --archive 폴더      발행한 판을 모아 둔 폴더. configure.yaml의 version으로 판을 발행하고, 그 뒤의 수정은 /beta/에 둔다
  --local             --archive와 함께. edition/ 태그의 판부터 다시 만든다(preview가 쓴다)
  --no-publish        새 판을 발행하지 않는다(저장할 권한이 없을 때)
  --notices-only      베타는 마지막으로 성공한 커밋으로 두고 정정과 철회만 반영한다
  --base 커밋         그 커밋(브랜치 이름도 된다)에서 갈라진 뒤로 바뀐 데이터를 쓴 절을 알린다
  --no-stills         인쇄용 정적 그림을 만들지 않는다(Chrome이 필요 없다)

bundle의 옵션
  --version 이름      묶음의 버전. 기본값은 지금 커밋의 태그이고, 없으면 커밋 해시
  --out 폴더          기본값 _build/release
`;

const OPTIONS = {
  init: {},
  preview: { port: { type: 'string', default: '8000' }, 'no-open': { type: 'boolean' } },
  build: { out: { type: 'string' }, archive: { type: 'string' }, base: { type: 'string' }, 'no-stills': { type: 'boolean' }, 'no-publish': { type: 'boolean' }, 'notices-only': { type: 'boolean' }, local: { type: 'boolean' }, quiet: { type: 'boolean' } },
  bundle: { out: { type: 'string' }, version: { type: 'string' } },
};

/** git의 origin 주소에서 「주인/이름」을 알아낸다. */
const originOf = docs => git(docs, 'remote', 'get-url', 'origin')?.toString().trim().match(/[/:]([^/:]+\/[^/]+?)(?:\.git)?\/?$/)?.[1];

async function main([command, ...args]) {
  if (['help', '--help', '-h', undefined].includes(command) || args.includes('--help') || args.includes('-h')) {
    console.log(HELP);
    return !!command;
  }
  if (!Object.hasOwn(OPTIONS, command)) throw new Problem(`모르는 명령 ${command}\n\n${HELP}`);
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({ args, allowPositionals: true, options: { repo: { type: 'string' }, endpoint: { type: 'string', default: '' }, ...OPTIONS[command] } }));
  } catch (e) {
    throw new Problem(`${e.message}\n\n${HELP}`);
  }
  if (positionals.length > 1) throw new Problem(`문서 폴더는 하나만 적습니다: ${positionals.join(' ')}`);
  const docs = resolve(positionals[0] ?? '.'), { endpoint } = values;
  if (command === 'init') {
    const { init } = await import('./init.js');
    const { made, kept, dir } = init(docs), name = values.repo ?? originOf(docs);
    for (const f of made) console.log(`만듦     ${f}`);
    for (const f of kept) console.log(`이미 있음 ${f} (고치지 않았습니다)`);
    console.log(`
다음에 할 일
  1. 미리 보기: npx github:Easy-H/docvenance#v2 preview${dir ? ` ${dir}` : ''}
  2. ${name ? `https://github.com/${name}/settings/pages` : 'GitHub 저장소의 Settings → Pages'}에서 Source를 「GitHub Actions」로 고릅니다(무료 계정은 공개 저장소에서만 됩니다)
  3. 만든 파일을 커밋하고 push합니다

배포가 끝나면 볼 수 있는 주소: ${name ? pagesUrl(name) : 'https://<주인>.github.io/<저장소>/'}`);
    return true;
  }
  // 미리보기에서는 저장소 이름을 몰라도 볼 수 있게 한다. 원문 보기 같은 GitHub 링크만 맞지 않는다.
  const repo = values.repo ?? originOf(docs) ?? (command === 'preview' ? `local/${basename(docs)}` : '');
  if (!/^[^/]+\/[^/]+$/.test(repo)) throw new Problem('--repo에 GitHub 저장소를 주인/이름으로 적으세요');
  if (command === 'build') {
    const { build } = await import('./build/index.js');
    const options = { docs, repo, endpoint, out: values.out ?? '_build/site', base: values.base, stills: !values['no-stills'], quiet: values.quiet };
    let good;
    if (values.archive) {
      const { deploy } = await import('./editions/index.js');
      good = await deploy({ ...options, archive: values.archive, publish: !values['no-publish'], noticesOnly: values['notices-only'], local: values.local });
    } else {
      // 로컬과 PR 검증은 판을 발행하지 않고 상태만 알린다.
      const { versionAt, versionNote } = await import('./editions/index.js'), now = versionAt(docs, 'HEAD');
      if (now.file && !now.off && !options.quiet) console.log(`${versionNote(now)}. 발행은 배포할 때 합니다`);
      good = await build(options);
    }
    // 만든 사이트를 실수로 커밋하지 않게 한다. 직접 고른 폴더에는 넣지 않는다.
    if (!values.out && !existsSync('_build/.gitignore')) writeFileSync('_build/.gitignore', '*\n');
    return good;
  }
  if (command === 'bundle') {
    const { bundle } = await import('./output/bundle.js'), version = values.version ?? git(docs, 'describe', '--tags', '--always', '--abbrev=10', '--exclude=edition/*')?.toString().trim() ?? '';
    const made = bundle({ docs, repo, version, out: values.out ?? '_build/release' });
    if (!values.out && !existsSync('_build/.gitignore')) writeFileSync('_build/.gitignore', '*\n');
    if (made.zip) console.log(`${made.files.length}개 파일 → ${made.zip}`);
    return true;
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Problem(`--port의 값이 잘못되었습니다: ${values.port}`);
  const { preview } = await import('./preview/preview.js');
  await preview({ docs, repo, endpoint, port, open: !values['no-open'] });
  return null;  // Ctrl+C를 누를 때까지 돌아간다
}

const [major] = process.versions.node.split('.').map(Number);
try {
  if (major < 22) throw new Problem(`Node.js 22 이상이 필요합니다(지금 ${process.versions.node})`);
  const good = await main(process.argv.slice(2));
  // 정적 그림을 만든 Chrome의 뒷정리를 기다리지 않고, 글을 다 내보낸 뒤 끝낸다.
  if (good !== null) process.stdout.write('', () => process.stderr.write('', () => process.exit(good ? 0 : 1)));
} catch (e) {
  console.error(e instanceof Problem ? e.message : e);
  if (process.env.GITHUB_ACTIONS && e instanceof Problem) console.log(`::error::${e.message.split('\n\n')[0].replaceAll('%', '%25').replaceAll('\n', '%0A')}`);  // 빈 줄 뒤는 사용법이다
  process.exitCode = 1;
}
