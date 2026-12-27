#!/usr/bin/env node
// 명령: research-site preview, research-site build
import { existsSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Problem } from './text.js';
import { git } from './timemachine.js';

const HELP = `쓰는 법
  research-site preview [문서 폴더]   사이트를 만들어 브라우저에 띄우고, 저장할 때마다 새로고침한다
  research-site build [문서 폴더]     배포할 사이트를 만든다
  research-site bundle [문서 폴더]    Release에 붙일 자료 묶음과 설명을 만든다. datapackage.json에 적은 파일을 담는다

문서 폴더를 적지 않으면 지금 폴더를 쓴다. 저장소 안의 폴더 하나만 적어도 된다(예: docs).

옵션
  --repo 주인/이름    GitHub 저장소. 적지 않으면 git의 origin 주소에서 알아낸다
  --endpoint 주소     제안 접수처. 적지 않으면 제안하기 버튼을 넣지 않는다

preview의 옵션
  --port 번호         기본값 8000. 쓰고 있으면 다음 번호를 쓴다
  --no-open           브라우저를 열지 않는다

build의 옵션
  --out 폴더          기본값 _build/site. 만들기 전에 비운다
  --archive 폴더      지난 판을 모아 둔 폴더. 바뀐 문서의 판을 더하고 사이트의 v/에 넣는다
  --base 커밋         그 커밋(브랜치 이름도 된다)에서 갈라진 뒤로 바뀐 데이터를 쓴 절을 알린다
  --no-stills         인쇄용 정적 그림을 만들지 않는다(Chrome이 필요 없다)

bundle의 옵션
  --version 이름      묶음의 버전. 기본값은 지금 커밋의 태그이고, 없으면 커밋 해시
  --out 폴더          기본값 _build/release
`;

const OPTIONS = {
  preview: { port: { type: 'string', default: '8000' }, 'no-open': { type: 'boolean' } },
  build: { out: { type: 'string' }, archive: { type: 'string' }, base: { type: 'string' }, 'no-stills': { type: 'boolean' }, quiet: { type: 'boolean' } },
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
  // 미리보기에서는 저장소 이름을 몰라도 볼 수 있게 한다. 원문 보기 같은 GitHub 링크만 맞지 않는다.
  const repo = values.repo ?? originOf(docs) ?? (command === 'preview' ? `local/${basename(docs)}` : '');
  if (!/^[^/]+\/[^/]+$/.test(repo)) throw new Problem('--repo에 GitHub 저장소를 주인/이름으로 적으세요');
  if (command === 'build') {
    const { build } = await import('./build.js');
    const good = await build({ docs, repo, endpoint, out: values.out ?? '_build/site', archive: values.archive, base: values.base, stills: !values['no-stills'], quiet: values.quiet });
    // 만든 사이트를 실수로 커밋하지 않게 한다. 직접 고른 폴더에는 넣지 않는다.
    if (!values.out && !existsSync('_build/.gitignore')) writeFileSync('_build/.gitignore', '*\n');
    return good;
  }
  if (command === 'bundle') {
    const { bundle } = await import('./bundle.js'), version = values.version ?? git(docs, 'describe', '--tags', '--always', '--abbrev=10')?.toString().trim() ?? '';
    const made = bundle({ docs, repo, version, out: values.out ?? '_build/release' });
    if (!values.out && !existsSync('_build/.gitignore')) writeFileSync('_build/.gitignore', '*\n');
    if (made.zip) console.log(`${made.files.length}개 파일 → ${made.zip}`);
    return true;
  }
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Problem(`--port의 값이 잘못되었습니다: ${values.port}`);
  const { preview } = await import('./preview.js');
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
