"""문서 타임머신: Git 기록에서 문서의 이전 판을 꺼내 사이트에서 보고 비교하게 한다.

- 판마다 <페이지>/_history/<커밋>.json에 본문과 「바로 앞 판과 비교」를 담고, 목록은 _history/index.json에 둔다.
  독자가 버튼을 누르거나 ?v=<커밋> 주소로 들어왔을 때만 내려받는다.
- 비교는 HTML을 나무로 읽어 문단, 목록 항목, 표의 행끼리 짝을 짓고, 짝끼리는 낱말로 견준다."""
from __future__ import annotations

import hashlib
import html
import json
import re
import subprocess
from collections import Counter
from difflib import SequenceMatcher
from html.parser import HTMLParser
from pathlib import Path

MAJOR = 0.5  # 낱말의 절반 넘게 바뀌면 「크게 재구성됨」
MINOR = 30   # 더하고 뺀 글자가 이만큼 이하면 「작은 수정」


# ---------------------------------------------------------------- Git 기록

def git(docs: Path, *args: str) -> bytes:
    return subprocess.run(['git', '-C', str(docs), '-c', 'core.quotepath=off', *args], capture_output=True, check=True).stdout


def show(docs: Path, sha: str, path: str) -> bytes | None:
    try:
        return git(docs, 'show', f'{sha}:./{path}')
    except (OSError, subprocess.CalledProcessError):
        return None


def history(docs: Path, path: str) -> list[dict]:
    """문서의 판을 최신부터. 이름이 바뀌기 전까지 따라간다. 내용이 그대로인 커밋(이름만 바꿈)은 뺀다."""
    try:
        log = git(docs, 'log', '--follow', '--relative', '--name-status', '--format=%x01%H%x1f%cI%x1f%s', '--', path).decode('utf-8', 'replace')
    except (OSError, subprocess.CalledProcessError):
        return []
    out: list[dict] = []
    for part in log.split('\x01')[1:]:
        head, *rest = part.splitlines()
        sha, date, subject = head.split('\x1f', 2)
        status = next((r for r in rest if '\t' in r), '')
        if not status or status.startswith('D'):
            continue
        where = status.split('\t')[-1]
        data = show(docs, sha, where)
        if data is None:
            continue
        version = {'sha': sha, 'date': date, 'title': re.sub(r'^[a-z]+(\([^)]*\))?!?:\s*', '', subject), 'path': where,
                   'source': data.decode('utf-8', 'replace').replace('\r\n', '\n')}
        if out and out[-1]['source'] == version['source']:
            out.pop()
        out.append(version)
    return out


# ---------------------------------------------------------------- 비교

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
BLOCK = {'p', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'figure', 'figcaption', 'section', 'blockquote',
         'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'hr', 'details', 'summary', 'dl', 'dt', 'dd'}
SPLIT = {'ul', 'ol', 'table', 'thead', 'tbody', 'tr'}  # 안에 <del>을 바로 둘 수 없어 자식마다 표시한다


class Node:
    def __init__(self, tag: str, start: str = ''):
        self.tag, self.start, self.kids = tag, start, []
        self._key = self._words = None

    def raw(self) -> str:
        inner = ''.join(k if isinstance(k, str) else k.raw() for k in self.kids)
        return self.start + inner + ('' if self.tag in VOID or self.tag.startswith('#') else f'</{self.tag}>')

    def key(self) -> str:
        """견줄 때 쓰는 글. 번호와 이름, 커밋이 든 주소처럼 내용이 아닌 것은 지운다."""
        if self._key is None:
            s = re.sub(r'<(div|span) class="tm-gone".*?</\1>', '<gone>', self.raw(), flags=re.S)
            s = re.sub(r'<sup class="footnote-ref">.*?</sup>', '<fn>', s, flags=re.S)
            s = re.sub(r' <a [^>]*class="footnote-backref".*?</a>|<a class="anchor".*?</a>', '', s, flags=re.S)
            s = re.sub(r' (id|aria-label|data-id)="[^"]*"', '', s)
            s = re.sub(r'href="#[^"]*"', 'href="#"', s)
            s = re.sub(r'/(blob|raw|tree)/[0-9a-f]{40}/', '/', s)
            self._key = ' '.join(s.split())
        return self._key

    def words(self) -> Counter:
        if self._words is None:
            self._words = Counter(html.unescape(re.sub(r'<[^>]+>', ' ', self.key())).split())
        return self._words

    def atomic(self) -> bool:
        return self.tag in ('pre', 'hr') or bool(re.search(r'class="(math|tm-gone|eq)\b', self.start))


class Reader(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.root = Node('#root')
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        node = Node(tag, self.get_starttag_text())
        self.stack[-1].kids.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        node = Node(tag, self.get_starttag_text())
        self.stack[-1].kids.append(node)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def text(self, s):
        self.stack[-1].kids.append(s)

    def handle_data(self, data):
        self.text(data)

    def handle_entityref(self, name):
        self.text(f'&{name};')

    def handle_charref(self, name):
        self.text(f'&#{name};')


def read(text: str) -> Node:
    r = Reader()
    r.feed(text)
    r.close()
    return r.root


def gone_text(text: str) -> list[str]:
    """그림과 코드 자리에 보이는 글. key()는 이 자리를 견주지 않는다."""
    return [re.sub(r'<[^>]+>', '', m[0]) for m in re.finditer(r'<(div|span) class="tm-gone".*?</\1>', text, flags=re.S)]


class Diff:
    def __init__(self, old: str, new: str):
        self.count = {'ins': [0, 0], 'del': [0, 0]}  # [낱말, 글자]
        a, b = read(old), read(new)
        self.same = a.key() == b.key() and gone_text(old) == gone_text(new)  # 화면에 보이는 글이 같다
        self.html = self.kids(a, b)
        total = sum(a.words().values()) + sum(b.words().values())
        self.ratio = (self.count['ins'][0] + self.count['del'][0]) / total if total else 0
        self.chars = self.count['ins'][1] + self.count['del'][1]

    def tally(self, how: str, words: Counter) -> None:
        self.count[how][0] += sum(words.values())
        self.count[how][1] += sum(len(w) * n for w, n in words.items())

    def mark(self, node: Node, how: str, counted: bool = False) -> str:
        """더하거나 뺀 덩어리. 뺀 것은 이름(id)이 겹치지 않게 지운다."""
        if not counted:
            self.tally(how, node.words())
        clean = (lambda s: re.sub(r' id="[^"]*"', '', s)) if how == 'del' else (lambda s: s)
        if node.tag in SPLIT:
            inner = ''.join(k if isinstance(k, str) else self.mark(k, how, True) for k in node.kids)
        elif node.tag in BLOCK and node.tag != 'figure' and not node.atomic():
            body = clean(''.join(k if isinstance(k, str) else k.raw() for k in node.kids))
            inner = f'<{how}>{body}</{how}>' if body.strip() else body
        else:
            return f'<{how}>{clean(node.raw())}</{how}>'
        return clean(node.start) + inner + f'</{node.tag}>'

    @staticmethod
    def group(node: Node) -> list[Node]:
        """블록 자식은 그대로, 그 사이의 글은 한 덩어리(#inline)로 묶는다."""
        out: list[Node] = []
        for k in node.kids:
            if isinstance(k, Node) and k.tag in BLOCK:
                out.append(k)
                continue
            if not out or out[-1].tag != '#inline':
                out.append(Node('#inline'))
            out[-1].kids.append(k)
        return [n for n in out if n.tag != '#inline' or n.raw().strip()]

    def kids(self, a: Node, b: Node) -> str:
        has_block = lambda n: any(isinstance(k, Node) and k.tag in BLOCK for k in n.kids)
        if not has_block(a) and not has_block(b):
            return self.inline(a, b)
        old, new, out = self.group(a), self.group(b), []
        for op, i1, i2, j1, j2 in SequenceMatcher(None, [n.key() for n in old], [n.key() for n in new], autojunk=False).get_opcodes():
            if op == 'equal':
                out += [n.raw() for n in new[j1:j2]]
                continue
            at = i1
            for n in new[j1:j2]:
                mate = self.mate(old, at, i2, n) if (i2 - i1) * (j2 - j1) <= 40_000 else None
                if mate is None:
                    out.append(self.mark(n, 'ins'))
                    continue
                out += [self.mark(o, 'del') for o in old[at:mate]]
                out.append(n.start + self.kids(old[mate], n) + ('' if n.tag.startswith('#') else f'</{n.tag}>'))
                at = mate + 1
            out += [self.mark(o, 'del') for o in old[at:i2]]
        return '\n'.join(out)

    @staticmethod
    def mate(old: list[Node], start: int, end: int, n: Node) -> int | None:
        """n과 가장 비슷한 옛 덩어리. 충분히 비슷하지 않으면 None."""
        best, score = None, 0.05 if n.tag in SPLIT and n.tag != 'tr' else 0.35  # 표와 목록은 틀을 맞추고 안에서 견준다
        size = sum(n.words().values())
        for i in range(start, end):
            o = old[i]
            if o.tag != n.tag or n.atomic() or o.atomic():
                continue
            total = size + sum(o.words().values())
            same = 2 * sum((o.words() & n.words()).values()) / total if total else 1
            if same > score:
                best, score = i, same
        return best

    def inline(self, a: Node, b: Node) -> str:
        """글을 낱말로 견준다. 링크나 굵은 글씨 같은 것은 통째로 하나로 본다."""
        def split(n: Node) -> list[tuple[str, str, str]]:
            out, text = [], ''
            for k in n.kids + [None]:
                if isinstance(k, str):
                    text += k
                    continue
                out += [(w.strip(), w, w) for w in re.findall(r'\s*\S+\s*', text)] or ([(' ', text, text)] if text else [])
                text = ''
                if k is not None:
                    out.append((k.key(), k.raw(), re.sub(r' id="[^"]*"', '', k.raw())))
            return out

        old, new, out = split(a), split(b), []
        for op, i1, i2, j1, j2 in SequenceMatcher(None, [t[0] for t in old], [t[0] for t in new], autojunk=False).get_opcodes():
            if op == 'equal':
                out += [t[1] for t in new[j1:j2]]
                continue
            for how, part in (('del', [(t[0], t[2]) for t in old[i1:i2]]), ('ins', [(t[0], t[1]) for t in new[j1:j2]])):
                if part:
                    plain = html.unescape(re.sub(r'<[^>]+>', ' ', ' '.join(t[0] for t in part)))
                    self.tally(how, Counter(plain.split()))
                    out.append(f'<{how}>{"".join(t[1] for t in part)}</{how}>')
        return ''.join(out)


# ---------------------------------------------------------------- 판 데이터

def write(folder: Path, versions: list[dict], libs: dict) -> str:
    """versions: 최신부터 {'sha', 'date', 'title', 'html', 'codes'}. 목록 파일의 해시를 돌려준다."""
    folder.mkdir(parents=True, exist_ok=True)
    index = []
    for i, v in enumerate(versions):
        data, label = {'html': v['html']}, 'first'
        if i + 1 < len(versions):
            before = versions[i + 1]
            d = Diff(before['html'], v['html'])
            label = 'major' if d.ratio > MAJOR else 'minor' if d.chars <= MINOR and before['codes'] == v['codes'] else ''
            if label != 'major':
                data['diff'] = d.html
            if d.same and before['codes'] == v['codes']:
                data['same'] = True
        text = json.dumps(data, ensure_ascii=False)
        (folder / f'{v["sha"][:10]}.json').write_text(text, encoding='utf-8')
        index.append({'v': v['sha'][:10], 'date': v['date'], 'title': v['title'], 'label': label,
                      'h': hashlib.sha256(text.encode()).hexdigest()[:8]})
    text = json.dumps({'versions': index, 'libs': libs}, ensure_ascii=False)
    (folder / 'index.json').write_text(text, encoding='utf-8')
    return hashlib.sha256(text.encode()).hexdigest()[:8]
