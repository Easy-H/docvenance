"""연구 저장소의 Markdown 문서로 MkDocs Material 사이트를 만든다.

연구 저장소에는 문서만 둔다. 설정, 목차, 지적하기 폼은 모두 여기서 만든다.

    python site/build.py --docs <연구 저장소 경로> --repo Easy-H/manchurian-expansion \
        [--endpoint https://research-site-relay.<서브도메인>.workers.dev] [--out site] [--serve]

목차
- 폴더 구조를 그대로 따른다. 각 폴더의 README.md가 그 폴더의 첫 페이지이고, README의 H1이 절 이름이 된다.
- README가 없는 폴더는 FOLDER_NAMES의 이름을, 거기에도 없으면 폴더 이름을 쓴다.
- 페이지 이름은 문서의 H1이다. 저장소 맨 위 README는 「소개」로 둔다.
"""

from __future__ import annotations

import argparse
import copy
import re
import shutil
import subprocess
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent

FOLDER_NAMES = {
    'cases': '사례',
    'sources': '자료',
    'primary': '1차 사료',
    'literature': '연구 문헌',
    'data': '데이터',
    'analysis': '분석',
    'fetch': '수집',
}

BASE = {
    'theme': {
        'name': 'material',
        'language': 'ko',
        'features': [
            'navigation.indexes',
            'navigation.sections',
            'navigation.top',
            'search.highlight',
            'content.action.view',
        ],
    },
    'plugins': [{'search': {'separator': r'[\s\-,:!=\[\]()"/·「」『』]+'}}],
    'validation': {'nav': {'omitted_files': 'warn', 'not_found': 'warn'}},
}

# YAML 태그(!!python)가 필요해 문자열로 붙인다.
MARKDOWN_EXTENSIONS = '''
markdown_extensions:
  - tables
  - toc:
      permalink: true
      # 한글 제목의 앵커를 GitHub와 같게 만든다.
      slugify: !!python/object/apply:pymdownx.slugs.slugify
        kwds:
          case: lower
  # 본문은 GitHub에서 취소선이 되지 않도록 물결표를 \\~로 적는다. escapeall이 물결표 하나로 보여 준다.
  - pymdownx.escapeall
'''

SKIP = {'.git', '.github', 'site', 'node_modules', '__pycache__', '.venv'}


def h1(path: Path) -> str | None:
    for line in path.read_text(encoding='utf-8').splitlines():
        if line.startswith('# '):
            return line[2:].strip()
    return None


def nav_for(dir_: Path, root: Path, top: bool = False) -> list:
    items: list = []
    readme = dir_ / 'README.md'
    if readme.exists():
        rel = readme.relative_to(root).as_posix()
        items.append({'소개': rel} if top else rel)
    files = sorted(p for p in dir_.iterdir() if p.is_file() and p.suffix == '.md' and p.name != 'README.md')
    for p in files:
        items.append({h1(p) or p.stem: p.relative_to(root).as_posix()})
    dirs = sorted(p for p in dir_.iterdir() if p.is_dir() and p.name not in SKIP and not p.name.startswith(('.', '_')))
    sections = []
    for d in dirs:
        children = nav_for(d, root)
        if not children:
            continue
        name = (h1(d / 'README.md') if (d / 'README.md').exists() else None) or FOLDER_NAMES.get(d.name, d.name)
        sections.append((name, children))
    # 절은 보이는 이름 순서로 둔다(예: 1차 사료, 연구 문헌).
    items.extend({name: children} for name, children in sorted(sections, key=lambda x: x[0]))
    return items


def stage(docs: Path, dst: Path) -> None:
    if dst.exists():
        shutil.rmtree(dst)

    def ignore(_dir, names):
        return [n for n in names if n in SKIP or (n.startswith('.') and n != '.nojekyll')]

    shutil.copytree(docs, dst, ignore=ignore)


def config(docs: Path, src: Path, out: Path, repo: str, endpoint: str) -> dict:
    owner, name = repo.split('/')
    cfg = copy.deepcopy(BASE)
    title = h1(docs / 'README.md') if (docs / 'README.md').exists() else None
    cfg.update({
        'site_name': title or name,
        'site_url': f'https://{owner.lower()}.github.io/{name}/',
        'repo_url': f'https://github.com/{repo}',
        'repo_name': repo,
        'edit_uri': 'blob/main/',
        'docs_dir': str(src),
        'site_dir': str(out),
        'nav': nav_for(src, src, top=True),
    })
    cfg['theme']['custom_dir'] = str(HERE / 'overrides')
    cfg.setdefault('extra', {})['feedback'] = {'endpoint': endpoint.rstrip('/'), 'repo': repo}
    return cfg


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--docs', required=True, type=Path)
    ap.add_argument('--repo', required=True, help='owner/name')
    ap.add_argument('--endpoint', default='', help='접수처 주소. 비우면 폼이 「준비 중」으로 보인다')
    ap.add_argument('--out', default='_build/site', type=Path)
    ap.add_argument('--work', default='_build', type=Path)
    ap.add_argument('--serve', action='store_true')
    a = ap.parse_args()

    work = a.work.resolve()
    src = work / 'docs'
    stage(a.docs.resolve(), src)
    cfg = config(a.docs.resolve(), src, a.out.resolve(), a.repo, a.endpoint)
    cfg_path = work / 'mkdocs.yml'
    cfg_path.write_text(yaml.safe_dump(cfg, allow_unicode=True, sort_keys=False) + MARKDOWN_EXTENSIONS, encoding='utf-8')
    cmd = ['mkdocs', 'serve' if a.serve else 'build', '-f', str(cfg_path)]
    if not a.serve:
        cmd.append('--strict')
    return subprocess.call(cmd)


if __name__ == '__main__':
    sys.exit(main())
