// Git 기록에서 파일의 지난 내용을 읽는다.
import { execFileSync } from 'node:child_process';
import { loose } from './text.js';

// ---------------------------------------------------------------- Git 기록

/** git의 출력. git이 없거나 실패하면 null. 첫 인자로 {input}을 적으면 git에 넘긴다. */
export function git(docs, ...args) {
  const input = typeof args[0] === 'object' ? args.shift().input : undefined;
  try {
    return execFileSync('git', ['-C', docs, '-c', 'core.quotepath=off', ...args], { input, maxBuffer: 2 ** 30, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

export const show = (docs, sha, file) => git(docs, 'show', `${sha}:./${file}`);

const titleOf = subject => subject.replace(/^[a-z]+(\([^)]*\))?!?:\s*/, '');

/** 파일이 바뀐 커밋을 최신부터: {sha, date, title, path, how}. how는 'added', 'renamed'(내용은 그대로), 'changed'다. 이름이 바뀌기 전까지 따라간다. */
export function revisions(docs, file) {
  const log = git(docs, 'log', '--follow', '--relative', '--name-status', '--format=%x01%H%x1f%cI%x1f%s', '--', file);
  const out = [];
  for (const part of log ? loose(log).split('\x01').slice(1) : []) {
    const [head, ...rest] = part.split('\n');
    const [sha, date, ...subject] = head.split('\x1f');
    const status = rest.find(r => r.includes('\t'));
    if (!status || status.startsWith('D')) continue;
    out.push({ sha, date, title: titleOf(subject.join('\x1f')), path: status.split('\t').at(-1), how: status[0] === 'A' ? 'added' : /^[RC]100/.test(status) ? 'renamed' : 'changed' });
  }
  return out;
}
