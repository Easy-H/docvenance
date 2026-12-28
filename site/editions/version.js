// 커밋에 적힌 판 번호를 읽는다.
import YAML from 'yaml';
import { metadataPath } from '../output/paper.js';
import { git } from '../shared/gitlog.js';
import { loose } from '../shared/text.js';

/** 저장소 안의 그 커밋에 적힌 판 번호. configure.yaml의 version을 읽고, metadata의 CITATION.cff에 version이 있으면 그것을 쓴다.
 *  legacy면 발행한 판을 다시 만드는 것이라, 두 설정이 없던 때의 커밋은 그때처럼 CITATION.cff를 읽는다.
 *  {version: 앞뒤 공백을 뺀 글 또는 null, file: 읽은 파일, why: 값이 없는 까닭, off: 판을 관리하지 않음, over: 덮어쓴 configure.yaml의 번호} */
export function versionAt(docs, sha, { legacy = false } = {}) {
  const prefix = git(docs, 'rev-parse', '--show-prefix')?.toString().trim() ?? '';
  const show = file => git(docs, 'show', `${sha}:${file}`);
  // failsafe: 1.10을 1.1로 읽지 않는다
  const read = data => YAML.parse(loose(data), { schema: 'failsafe', uniqueKeys: false, logLevel: 'error' });
  const failed = (file, e) => ({ version: null, file, why: `읽지 못했습니다: ${e.message.split('\n')[0]}` });
  const text = v => typeof v === 'string' && !['', '~', 'null'].includes(v.trim().toLowerCase()) ? v.trim() : '';
  const isOff = v => ['false', 'no', 'off'].includes(v.toLowerCase());

  let config;
  const data = show(`${prefix}configure.yaml`);
  try {
    config = (data && read(data)) || {};
  } catch (e) {
    return failed('configure.yaml', e);
  }
  const own = text(config.version);
  if (isOff(own)) return { version: null, file: 'configure.yaml', off: true };
  let ref = text(config.metadata);
  if (isOff(ref)) ref = '';

  let found = null;  // metadata의 {file, version}
  if (ref) {
    const at = metadataPath(prefix, ref), cff = at === null ? null : show(at);
    if (!cff) return { version: null, file: ref, why: '파일이 저장소에 없습니다' };
    try {
      found = { file: ref, version: text(read(cff)?.version) };
    } catch (e) {
      return failed(ref, e);
    }
  } else if (legacy && !Object.hasOwn(config, 'metadata') && !Object.hasOwn(config, 'version')) {
    const cff = show(`${prefix}CITATION.cff`) ?? show('CITATION.cff');
    try {
      if (cff) found = { file: 'CITATION.cff', version: text(read(cff)?.version) };
    } catch (e) {
      return failed('CITATION.cff', e);
    }
  }
  if (found?.version) return { version: found.version, file: found.file, ...(own && own !== found.version && { over: own }) };
  return own ? { version: own, file: 'configure.yaml' } : { version: null, file: null, off: true };
}

/** 판 번호를 읽은 곳. */
export const versionNote = ({ version, file, why, over }) => `판 번호: ${version ?? '없음'} (${file}${why ? `: ${why}` : ''}${over ? `, configure.yaml의 ${over} 대신` : ''})`;
