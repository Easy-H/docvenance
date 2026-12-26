# python run

코드 블록에 ```` ```python run ````이라고 적으면 빌드할 때 실행해 결과를 그 자리에 넣는다. 그냥 ```` ```python ````은 실행하지 않는다.

````markdown
```python run
import pandas as pd
import matplotlib.pyplot as plt

d = pd.read_csv('../data/bunt-by-ops.csv')
for env, g in d.groupby('env'):
    plt.plot(g['ops'], g['actual_d_re'], marker='o', label=env)
plt.axhline(0, linewidth=1)
plt.legend()
display(d.head())
```
````

- 작업 폴더는 그 문서가 있는 폴더라서 저장소 안의 CSV를 상대 경로로 읽는다.
- 한 문서의 블록은 차례로 같은 이름 공간에서 돈다. 앞 블록에서 만든 변수를 뒤 블록에서 쓸 수 있다.
- `print`는 글로, `display(값)`은 표(DataFrame·Series)나 글로 넣는다. matplotlib 그림은 `plt.show()` 자리나 블록 끝에서 SVG로 저장한다. 글자는 SVG의 글자로 남아 본문 글꼴로 보인다.
- 같은 코드를 밝은·어두운 테마로 두 번 그려(색, 글자색, 격자) 테마를 바꾸면 그림도 바뀐다. 계열 색은 Mermaid와 같은 8색 순서다.
- 지도는 `draw_map(데이터)`로 그린다([지도](map.md)).
- 결과 아래 「코드 보기」를 누르면 코드가 보인다.
- 오류가 나면 빌드가 실패하고 어느 문서 몇 행의 블록인지와 오류 내용을 보여 준다.
- 워크플로는 문서에 이 블록이 있을 때만 matplotlib·pandas·numpy와 한글 글꼴(Noto Sans CJK)을 설치한다. 다른 패키지가 필요하면 `configure.yaml`의 `python_requirements`에 requirements 파일 경로를 적는다. 로컬에서는 같은 패키지를 직접 설치한다.
- 코드는 GitHub Actions에서 push할 때마다 저장소 권한으로 실행된다. 저장소에 쓸 수 있는 사람만 넣을 수 있지만, 남이 보낸 PR의 코드를 합치기 전에 읽어 본다.

---

[← 기능 차례](../README.md#문서)
