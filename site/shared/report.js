// 고칠 곳을 알리는 글: 「파일: 3행: 무엇이 잘못됐는지」와 그 아래의 「고치기: 예」.
import YAML, { LineCounter } from 'yaml';

/** 알림 뒤에 고치는 법을 붙인다. */
export const withFix = (message, fix) => fix ? `${message}\n  고치기: ${fix}` : message;

/** needle이 nth(0부터)번째로 나오는 행의 「3행: 」. 찾지 못하면 ''. */
export function lineIn(text, needles, nth = 0) {
  let seen = 0;
  for (const [i, line] of text.split('\n').entries()) {
    if (needles.some(n => line.includes(n)) && seen++ === nth) return `${i + 1}행: `;
  }
  return '';
}

/** YAML에서 keys 자리의 행(「3행: 」). 그 키가 없으면 가장 가까운 위의 키, 읽지 못하면 ''. */
export function yamlLine(text, keys) {
  const lineCounter = new LineCounter();
  let node;
  try {
    node = YAML.parseDocument(text, { version: '1.1', uniqueKeys: false, lineCounter }).contents;
  } catch {
    return '';
  }
  let at = null;
  for (const key of keys) {
    const pair = YAML.isMap(node) ? node.items.find(p => String(p.key?.value ?? p.key) === String(key)) : null;
    const next = pair ? pair.value : YAML.isSeq(node) ? node.items[key] : null;
    const found = pair?.key ?? next;
    if (!found?.range) break;
    at = found.range[0];
    node = next;
  }
  return at === null ? '' : `${lineCounter.linePos(at).line}행: `;
}

const YAML_SAYS = {
  TAB_AS_INDENT: ['들여쓰기에 탭을 썼습니다', '탭을 지우고 빈칸 두 개로 들여씁니다'],
  BAD_INDENT: ['들여쓰기가 맞지 않거나 괄호가 닫히지 않았습니다', '같은 단계는 같은 칸에서 시작하고, [ ]와 { }를 닫습니다'],
  BLOCK_AS_IMPLICIT_KEY: ['한 줄에 「이름: 값」이 두 번 있습니다', '값에 「: 」가 있으면 따옴표로 감쌉니다. 예: title: "만주: 형성"'],
  MULTILINE_IMPLICIT_KEY: ['이름 뒤에 「:」이 없거나 들여쓰기가 맞지 않습니다', '「이름: 값」으로 적습니다. 예: title: 사이트 이름'],
  MISSING_CHAR: ['따옴표나 괄호가 닫히지 않았거나 「:」 뒤에 빈칸이 없습니다', '"…", […]를 닫고 「이름: 값」처럼 빈칸을 둡니다'],
  BAD_SCALAR_START: ['값을 쓸 수 없는 글자로 시작했습니다', '따옴표로 감쌉니다. 예: title: "@연구실"'],
};

/** YAML 오류를 [「3행: 설명」, 고치는 법]으로 */
export function yamlError(e) {
  const [says, fix] = YAML_SAYS[e.code] ?? [e.message.split('\n')[0], '표시한 행과 바로 윗줄의 들여쓰기, 따옴표, 괄호를 확인합니다'];
  return [`${e.linePos ? `${e.linePos[0].line}행: ` : ''}${says}`, fix];
}

/** 적은 이름과 가장 비슷한 것. 두 글자 넘게 다르면 null. */
export function closest(word, names) {
  const distance = (a, b) => {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const [best] = names.map(n => [distance(word, n), n]).sort((a, b) => a[0] - b[0]);
  return best && best[0] <= 2 ? best[1] : null;
}

const escapeData = s => s.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

/** GitHub Actions의 오류 줄. 「파일: 3행: …」이면 PR의 그 줄에 표시되게 파일과 행을 적는다. prefix는 저장소 맨 위에서 본 문서 폴더다. */
export function annotation(message, prefix = '') {
  const m = message.match(/^([^\n:]+\.(?:md|yaml|yml|bib|cff)): (?:(\d+)행: )?/);
  const file = m && (prefix + m[1]).replaceAll('%', '%25').replaceAll(',', '%2C');
  return `::error${m ? ` file=${file}${m[2] ? `,line=${m[2]}` : ''}` : ''}::${escapeData(message)}`;
}
