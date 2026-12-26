"""```python run 블록을 실행하는 별도 프로세스. build.py가 문서마다, 테마(light, dark)마다 한 번씩 부른다.

입력(JSON 파일): {"blocks": [코드...], "cwd": 문서가 있는 폴더, "theme": "light"|"dark", "out": 그림 폴더, "prefix": 파일 이름 앞부분}
출력(표준 출력 JSON): 블록마다 결과 목록 [{"type": "text"|"html"|"img", ...}] 와, 오류가 난 블록의 번호와 traceback

- 블록은 문서 순서대로 같은 이름공간에서 실행한다(앞 블록의 변수를 뒤 블록이 쓴다). 작업 폴더는 문서가 있는 폴더다.
- print 출력은 글로, display(값)은 표(DataFrame)나 글로, 그림(matplotlib)은 plt.show() 자리나 블록 끝에서 SVG로 남긴다.
- 그림은 테마 색(글자, 격자, 계열 8색)을 미리 맞춰 두고 배경은 투명하게 저장한다."""
import contextlib
import html
import io
import json
import os
import sys
import traceback

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402
from cycler import cycler  # noqa: E402

# 계열 색: 색각 이상에서도 이웃한 계열이 구분되도록 고른 순서의 8색. 어두운 테마는 같은 색상을 어두운 배경에 맞춘 값이다.
THEMES = {
    'light': {'fg': '#1f2328', 'soft': '#59636e', 'grid': '#d8dee4',
              'palette': ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']},
    'dark': {'fg': '#e6e8ee', 'soft': '#9aa3b2', 'grid': '#2b313c',
             'palette': ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']},
}
FONTS = ['Noto Sans CJK KR', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'NanumGothic', 'DejaVu Sans']


def style(theme: str) -> dict:
    t = THEMES[theme]
    return {
        'font.family': 'sans-serif', 'font.sans-serif': FONTS, 'font.size': 10, 'axes.unicode_minus': False,
        'svg.fonttype': 'none',
        'text.color': t['fg'], 'axes.labelcolor': t['fg'], 'axes.titlecolor': t['fg'],
        'xtick.color': t['soft'], 'ytick.color': t['soft'], 'axes.edgecolor': t['soft'],
        'axes.grid': True, 'grid.color': t['grid'], 'grid.linewidth': 0.8, 'axes.axisbelow': True,
        'axes.spines.top': False, 'axes.spines.right': False,
        'axes.prop_cycle': cycler(color=t['palette']),
        'lines.linewidth': 2, 'lines.markersize': 5,
        'legend.frameon': False, 'legend.labelcolor': t['fg'],
        'figure.facecolor': 'none', 'axes.facecolor': 'none', 'savefig.transparent': True,
        'figure.figsize': (7, 4), 'figure.dpi': 100, 'savefig.bbox': 'tight',
    }


def main() -> None:
    job = json.load(open(sys.argv[1], encoding='utf-8'))
    os.chdir(job['cwd'])
    sys.path.insert(0, job['cwd'])
    plt.rcParams.update(style(job['theme']))
    results: list[list[dict]] = []
    state = {'n': 0}
    current: list[dict] = []
    buf = io.StringIO()

    def flush_text():
        text = buf.getvalue()
        if text:
            current.append({'type': 'text', 'text': text})
            buf.seek(0)
            buf.truncate()

    def save_figures(figs=None):
        flush_text()
        for num in (figs if figs is not None else plt.get_fignums()):
            fig = plt.figure(num) if not hasattr(num, 'savefig') else num
            state['n'] += 1
            name = f'{job["prefix"]}{state["n"]}-{job["theme"]}.svg'
            fig.savefig(os.path.join(job['out'], name), format='svg')
            current.append({'type': 'img', 'file': name, 'n': state['n']})
            plt.close(fig)

    def display(*values):
        flush_text()
        for v in values:
            if hasattr(v, 'savefig'):
                save_figures([v])
            elif hasattr(v, 'to_frame') and not hasattr(v, 'columns'):
                display(v.to_frame())
            elif hasattr(v, 'to_html') and hasattr(v, 'columns'):
                # 이름 붙은 인덱스(groupby 결과 등)는 열로 펴서 머리글이 한 줄이 되게 한다.
                plain = type(v.index).__name__ == 'RangeIndex' and v.index.name is None
                frame = v if plain else v.reset_index()
                current.append({'type': 'html', 'html': frame.to_html(border=0, classes='run-table', na_rep='', index=False)})
            else:
                current.append({'type': 'text', 'text': str(v) + '\n'})

    plt.show = lambda *a, **k: save_figures()
    ns = {'__name__': '__main__', 'display': display}
    error = None
    for i, code in enumerate(job['blocks']):
        current = []
        try:
            with contextlib.redirect_stdout(buf):
                exec(compile(code, f'<python run {i + 1}>', 'exec'), ns)
            save_figures()
        except Exception:
            flush_text()
            tb = traceback.format_exc()
            error = {'block': i, 'traceback': tb}
            current.append({'type': 'error', 'text': tb})
            results.append(current)
            break
        results.append(current)
    plt.close('all')
    json.dump({'results': results, 'error': error}, sys.__stdout__, ensure_ascii=False)


if __name__ == '__main__':
    main()
