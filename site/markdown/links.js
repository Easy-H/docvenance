// 문서 사이의 링크에 미리보기의 종류와 실제 번호를 넣는다.
import { join } from '../shared/text.js';
import { lineOf, noticeOf } from './core.js';
import { fileKind, linkTarget } from './files.js';
import { language } from '../shared/i18n.js';

// 링크: 저장소 안의 문서나 파일을 가리키는 보통 링크에 미리보기의 종류(data-preview)를 붙인다. 내용은 site.js가 띄운다.
// 글이 [그림 1](문서.md#fig-map)처럼 번호로 끝나고 번호 붙은 것을 가리키면 실제 번호로 바꾼다.
// 다른 문서의 번호를 알아야 하므로 모든 문서를 읽은 뒤(env의 docs)에 부른다.
// 번호를 적은 말은 화면의 언어를 따른다.
const NUMBERED = {
  ko: '(?:(?:그림|그래프|표) ?\\d+|식 ?\\(?\\d+\\)?|\\d+(?:\\.\\d+)*절)',
  en: '(?:(?:Figure|Chart|Table) ?\\d+|Eq\\. ?\\(?\\d+\\)?|Section \\d+(?:\\.\\d+)*)',
  ja: '(?:(?:図|グラフ|表) ?\\d+|式 ?\\(?\\d+\\)?|\\d+(?:\\.\\d+)*節)',
};

export function resolveLinks(tokens, env) {
  const numbered = NUMBERED[language()];
  const ENDS_NUMBERED = new RegExp(`${numbered}\\s*$`), IS_NUMBERED = new RegExp(`^${numbered}$`);
  for (const t of tokens) {
    const kids = t.type === 'inline' ? t.children : [];
    kids.forEach((c, k) => {
      const found = c.type === 'link_open' ? linkTarget(c.attrGet('href'), env.md) : null;
      if (!found) return;
      const { name } = found, path = env.canon?.(found.path) ?? found.path;
      const md = [path, join(path, 'README.md')].find(p => env.docs.has(p));
      if (!md) {
        if (fileKind(path) && fileKind(path) !== 'notebook' && !path.startsWith('..')) c.attrSet('data-preview', fileKind(path));
        return;
      }
      c.attrSet('data-preview', 'doc');
      if (!name) return;
      const where = `${env.md}: ${t.map ? `${lineOf(t)}행: ` : ''}`;
      (env.places ??= []).push({ md, name, where });
      const to = env.docs.get(md).xref.get(name), real = to?.text ?? '', word = kids[k + 1];
      const written = word.type === 'text' && kids[k + 2].type === 'link_close' ? word.content.match(ENDS_NUMBERED) : null;
      if (written && to?.off) {
        noticeOf(env)(`${where}${written[0].trim()}이라고 적은 링크가 번호를 끈 ${to.off}을(를) 가리킵니다: ${real}`);
        if (md === env.md) c.attrSet('class', 'xref xref-title');
        return;
      }
      if (!written || !IS_NUMBERED.test(real)) return;
      if (md === env.md) c.attrSet('class', 'xref');
      const bare = s => s.replace(/[\s()]/g, '');
      if (bare(written[0]) !== bare(real)) noticeOf(env)(`${where}${written[0].trim()}이라고 적은 링크를 실제 번호인 ${real}(으)로 바꿨습니다`);
      word.content = word.content.slice(0, written.index) + real;
    });
  }
}
