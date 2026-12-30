// outpost init: 문서 저장소에 사이트를 붙이는 파일을 만든다. 이미 있는 파일은 고치지 않는다.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { git } from './shared/gitlog.js';

const scalar = s => /^[\p{L}\p{N}_./-]+$/u.test(s) ? s : JSON.stringify(s);

const siteWorkflow = (branch, dir) => `name: 문서 사이트
on:
  push:
    branches: [${scalar(branch)}]
  workflow_dispatch:
permissions:
  contents: write       # 발행한 판을 저장한다
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
  queue: max
jobs:
  site:
    uses: chess-freak/outpost/.github/workflows/build.yml@v2
${dir ? `    with:\n      docs_dir: ${scalar(dir)}\n` : ''}`;

const checkWorkflow = dir => `name: 문서 검증
on:
  pull_request:
permissions:
  contents: read
concurrency:
  group: check-\${{ github.ref }}
  cancel-in-progress: true
jobs:
  check:
    uses: chess-freak/outpost/.github/workflows/build.yml@v2
    with:
      deploy: false
${dir ? `      docs_dir: ${scalar(dir)}\n` : ''}`;

const CONFIG = `# 사이트 설정. 더 쓰려는 줄은 앞의 #을 지운다. 모든 항목: https://github.com/chess-freak/outpost/blob/main/docs/setup/configuration.md

# title: 사이트 이름            # 없으면 README.md의 첫 제목
# language: en                  # 화면의 언어. ko, en, ja. 적지 않으면 한국어(ko)
# version: 1.0                  # 새 값으로 올리면 정식 판을 낸다
# authors: [홍길동]
# license: CC-BY-4.0

# 사이트에 넣지 않을 파일이나 폴더. 없는 것을 적어도 된다. 저장소가 공개라면 GitHub에서는 보인다.
exclude: [AGENTS.md, CLAUDE.md]   # AI 에이전트의 지침 파일

# 제안하기(「!」 버튼). 둘 중 하나를 쓴다.
# feedback:
#   mode: github-url            # 독자가 GitHub 계정으로 등록한다. 준비할 것이 없다
#   endpoint: https://research-site-relay.revulet.workers.dev   # 로그인 없이 받는다. GitHub App 설치가 필요하다
`;

const home = name => `# ${name}

이 문서가 사이트의 첫 화면이다. 고쳐서 쓴다.
`;

/** docs 폴더를 문서 폴더로 하는 파일을 만들고 {made, kept, dir}를 돌려준다. */
export function init(docs) {
  docs = resolve(docs);
  mkdirSync(docs, { recursive: true });
  const say = (...args) => git(docs, ...args)?.toString().trim();
  const root = say('rev-parse', '--show-toplevel') || docs, dir = (say('rev-parse', '--show-prefix') ?? '').replace(/\/$/, '');
  const branch = say('symbolic-ref', '--short', 'refs/remotes/origin/HEAD')?.replace(/^origin\//, '')
    ?? (say('symbolic-ref', '--short', 'HEAD') === 'master' ? 'master' : 'main');
  const made = [], kept = [];
  const put = (base, name, text) => {
    const file = join(base, name), shown = base === root || !dir ? name : `${dir}/${name}`;
    if (existsSync(file)) return kept.push(shown);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text, { flag: 'wx' });
    made.push(shown);
  };
  put(root, '.github/workflows/site.yml', siteWorkflow(branch, dir));
  put(root, '.github/workflows/check.yml', checkWorkflow(dir));
  put(docs, 'configure.yaml', CONFIG);
  put(docs, 'README.md', home(basename(docs)));
  return { made, kept, dir };
}
