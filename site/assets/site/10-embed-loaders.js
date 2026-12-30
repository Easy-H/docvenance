// 펼친 파일(지도, 그래프, 악보, 구조식, 3D 모델, PDF, 웹 페이지): 빌더가 만든 div.js-run(data-preview="map|graph|dot|score|mol|model|pdf|page")에 옆의 링크가 가리키는 파일(지도는 data-geojson도)을 보인다.
// 테마를 바꾸면 다시 그린다. 대기 그림(.run-fallback)은 처음부터 보이고, 다 그려 ready가 붙으면 CSS가 숨긴다. 실패하면 그대로 남는다.
window.rsRenderEmbeds = (function () {
  var here = document.currentScript.src;
  var mapCode = null; // 지도(map.js)는 처음 그릴 때 불러온다
  function mapReady() {
    mapCode = mapCode || new Promise(function (done, fail) {
      var s = document.createElement('script');
      s.src = new URL('map.js' + new URL(here).search, here).href;
      s.onload = done;
      s.onerror = function () { s.remove(); mapCode = null; fail(new Error(rsT('map.codeFailed'))); };
      document.head.appendChild(s);
    });
    return mapCode;
  }
  function currentTheme() {
    var root = document.documentElement;
    var dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var css = getComputedStyle(document.body);
    var v = function (name) { return css.getPropertyValue(name).trim(); };
    return {
      dark: dark,
      palette: dark
        ? ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
        : ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
      fg: v('--fg'), soft: v('--fg-soft'), bg: v('--bg'), line: v('--line'), accent: v('--accent'),
    };
  }

  // 행마다 칸의 목록. 빈 줄은 뺀다.
  function csvRows(text, sep) {
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1 || r[0] !== ''; });
  }
  window.rsCsvRows = csvRows;

  // out에 지도를 그리고 Leaflet 지도를 돌려준다. data는 GeoJSON이나 그것을 돌려주는 Promise다. 미리보기도 이것을 쓴다.
  window.rsMap = function (data, out, height) {
    var div = document.createElement('div');
    div.className = 'rs-map';
    div.style.height = height + 'px';
    out.appendChild(div);
    return Promise.all([data, mapReady()]).then(function (got) { return window.rsDrawMap(got[0], currentTheme(), div); });
  };

  // Vega-Lite. 그래프가 있을 때만 불러온다. 뒤의 것이 앞의 것을 쓰므로 차례대로 실행한다(async = false).
  var VEGA = [
    ['vega@6.4.5/build/vega.min.js', 'sha384-B5kbCD1VEbxXpZhusTtGNhVR0cYATrEurkjqj9/nMW5pWJ4WznOAA5yioL/Aac+z'],
    ['vega-lite@6.5.0/build/vega-lite.min.js', 'sha384-pV2l7nzmyxZh02knvUH7N8zvtyCYsYiGt+SsE/emG/dFiBI6G0YJZFZ2FzEX72P3'],
    ['vega-embed@8.0.1/build/vega-embed.min.js', 'sha384-dMEwTVB5mQmqlvej+yVMb2DLjzVCip3MCQ5w5FL5XWeyzBMEXt0TZF2d2CNVmZBW'],
  ];
  var ABC = [['abcjs@6.7.3/dist/abcjs-basic-min.js', 'sha384-7FwdlK0Td0gOOtFTcUymgFHmpCKEObB1/99Ddjh7jBsLNTJJWVUqZ90IDtMBQtdm']];
  var OSMD = [['opensheetmusicdisplay@3.0.0/build/opensheetmusicdisplay.min.js', 'sha384-BvGELjnvuscwJK84Xwt8yzm5PQJJNINcqI9zCpdZAnNrd8L9OAJISKpw3Vtw5nf6']];
  var SMILES = [['smiles-drawer@2.4.2/dist/smiles-drawer.min.js', 'sha384-LRC4uaF5O8kDk4KFwnk94mk+AeK6RoE29vlm6X+xyfdW59ImqvrHZRWy89CgUcSs']];
  var DOT = [['@viz-js/viz@3.32.0/dist/viz-global.js', 'sha384-jEBQYD8dVT8bgi10SyP4TCqUsQLP9ZrVF6hEsMzSnB6juQYl/LerH0Zt4xb0bbHD']];
  var TOPO = [['topojson-client@3.1.0/dist/topojson-client.min.js', 'sha384-Ukv1p/xTma6P4/2bY5KzWBw+ydSpXmhCMtyciIQVDJ1RmOxtCYNMF1uXT9T63H67']];
  var KML = [['@tmcw/togeojson@7.1.4/dist/togeojson.umd.js', 'sha384-19gzTZb6yS6knptNA9h4CfAUWNJe2tycYj7DA0G4pfxBgZ/mjwAzS1BiJnnkuBft']];
  var PDB = [['3dmol@3.0.0/build/3Dmol-min.js', 'sha384-im1q6KeE/I9CzisqKyDaaKEOraUbZkj2RCRtmq8lpMuZJTjPhLB1xXd8ZzMhxX3R']];
  // import로만 쓸 수 있는 라이브러리: 이름 → [주소, 해시, {코드 안에서 부르는 이름: 여기의 이름}]
  var PDFJS = 'pdfjs-dist@6.5.438/', THREE = 'three@0.188.0/';
  var MODULES = {
    pdf: [PDFJS + 'legacy/build/pdf.min.mjs', 'sha384-8Nzt4NtLKsO5Ksqwrdc+JzLh0297H8590bi0lcBPKcMRxReio/DNZsRsiBMZydqe'],
    pdfWorker: [PDFJS + 'legacy/build/pdf.worker.min.mjs', 'sha384-h2OX4gf3I6e1sZFfB/7wpAKzqaygzUba1e7GWT5x1gZqWrNDRIrSERQHlEFPSfu+'],
    threeCore: [THREE + 'build/three.core.min.js', 'sha384-/G9KyhRndq5peZHkugkg7ilFZtpCWJ+pcSqJV3w6O25tUsZpFYX6tZVuEXKSKZGh'],
    three: [THREE + 'build/three.module.min.js', 'sha384-kpr3QEh3zBB1JNRR3Gw6ivsRaHFnU6x5SBj7N0Pu3WQQp2BBy+C6pUvpRFEmHj41', { './three.core.js': 'threeCore', './three.core.min.js': 'threeCore' }],
    orbit: [THREE + 'examples/jsm/controls/OrbitControls.js', 'sha384-SI/9FNp6Nsln63lGAFjkNogkYfVn0E6wkWnoxFT6ttNnAJIEZ3/vK3RWkRva1Pzi', { three: 'three' }],
    room: [THREE + 'examples/jsm/environments/RoomEnvironment.js', 'sha384-vBQfaHIRdSnkUJcsOCavG/3jpvBJ67UdYmJIR/i8o2plEQWhnpJTKvj3Iz3uRKUi', { three: 'three' }],
    stl: [THREE + 'examples/jsm/loaders/STLLoader.js', 'sha384-dL3KNNPSYMz2iyQuQHSMHkN19LA9SHb/8SIqpaglNsKwYudeUesKiy5hOasEGFQL', { three: 'three' }],
    geometry: [THREE + 'examples/jsm/utils/BufferGeometryUtils.js', 'sha384-65p+GPQcBt/f6G9qP+LWQ5IX0YnfcR8fYP/cmA/jfQZdLl4vyNHljgic0CpKDABy', { three: 'three' }],
    skeleton: [THREE + 'examples/jsm/utils/SkeletonUtils.js', 'sha384-Pozn8j5+YFr3ak8Pm90ayqDrGYn/DV7vVs/YIIqzJhzeJT0LQksoS1fZQ5lfsYlw', { three: 'three' }],
    glb: [THREE + 'examples/jsm/loaders/GLTFLoader.js', 'sha384-K9NJDXbqsc0eNF4aM7pRZbnfuDCdqFY2ks2a5S1xPVR/vz4n+EPRhOF4K4+V352r',
      { three: 'three', '../utils/BufferGeometryUtils.js': 'geometry', '../utils/SkeletonUtils.js': 'skeleton' }],
  };
  // import에는 무결성 해시를 적을 수 없으므로, 해시를 확인하며 받은 코드를 blob 주소로 만들어 쓴다. 안에서 부르는 다른 모듈도 그 주소로 바꾼다.
  var blobs = {};
  function moduleUrl(name) {
    var m = MODULES[name], uses = Object.keys(m[2] || {});
    return blobs[name] = blobs[name] || Promise.all([
      fetch('https://cdn.jsdelivr.net/npm/' + m[0], { integrity: m[1] }).then(function (r) { return r.text(); }),
      Promise.all(uses.map(function (u) { return moduleUrl(m[2][u]); })),
    ]).then(function (got) {
      var code = got[0].replace(/\bfrom\s*(['"])([^'"\n]+)\1/g, function (all, q, from) {
        var at = uses.indexOf(from);
        return at < 0 ? all : 'from "' + got[1][at] + '"';
      });
      return URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    }).catch(function (e) { delete blobs[name]; throw e; });
  }
  function modules(names, what) {
    return Promise.all(names.map(function (n) { return moduleUrl(n).then(function (u) { return import(u); }); }))
      .catch(function (e) { console.error(e); throw new Error(rsT('library.failed', { name: what })); });
  }
  function library(files, name) {
    files.ready = files.ready || Promise.all(files.map(function (f) {
      return new Promise(function (done, fail) {
        var s = document.createElement('script');
        s.async = false;
        s.src = 'https://cdn.jsdelivr.net/npm/' + f[0]; s.integrity = f[1]; s.crossOrigin = 'anonymous';
        s.onload = done;
        s.onerror = function () { s.remove(); files.ready = null; fail(new Error(rsT('library.failed', { name: name }))); };
        document.head.appendChild(s);
      });
    }));
    return files.ready;
  }
  function fetched(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(rsT('file.readFailed', { status: r.status }));
      return r;
    });
  }
  function drawing(out) {
    var div = document.createElement('div');
    div.className = 'rs-draw';
    out.appendChild(div);
    return div;
  }
