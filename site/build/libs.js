// 페이지에 붙이는 외부 라이브러리(CDN)의 태그. 그런 것이 있는 페이지에만 넣는다.

const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.19.2/dist';
export const MATH_CSS = `<link rel="stylesheet" href="${KATEX}/katex.min.css" `
  + 'integrity="sha384-pHXqrv3W6LFGpC4ffQEL90CJmTBI3rdcCWFOTfFiHrD3lMEY5zC3v4hYBhS2YGIi" crossorigin="anonymous">';
export const MATH_JS = `<script src="${KATEX}/katex.min.js" `
  + 'integrity="sha384-e3vlPAvhDRdkx+oYeJja1PD+npQ2/+zdMck4nH0/fqHOCK2iDt9S3/RYjeuZwKFJ" crossorigin="anonymous"></script>\n'
  + '<script>window.rsRenderMath && window.rsRenderMath();</script>';
export const MERMAID_JS = '<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js" '
  + 'integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>\n'
  + '<script>window.rsRenderMermaid && window.rsRenderMermaid();</script>\n';
export const EMBED_START = '<script>window.rsRenderEmbeds && window.rsRenderEmbeds();</script>';

/** <link>, <script> 태그의 주소 → 무결성 해시. 비교 화면에서 수식과 다이어그램을 그때 불러온다. */
export const tagUrls = tags => Object.fromEntries([...tags.matchAll(/(?:href|src)="([^"]+)"\s+integrity="([^"]+)"/g)].map(m => [m[1], m[2]]));
