(function () {
  var library = window.rsKit.library, fetched = window.rsKit.fetched, drawing = window.rsKit.drawing, currentTheme = window.rsKit.currentTheme, modules = window.rsKit.modules;
  var PDB = [['3dmol@3.0.0/build/3Dmol-min.js', 'sha384-im1q6KeE/I9CzisqKyDaaKEOraUbZkj2RCRtmq8lpMuZJTjPhLB1xXd8ZzMhxX3R']];
  var SMILES = [['smiles-drawer@2.4.2/dist/smiles-drawer.min.js', 'sha384-LRC4uaF5O8kDk4KFwnk94mk+AeK6RoE29vlm6X+xyfdW59ImqvrHZRWy89CgUcSs']];

  // 3D. STL과 GLB는 three.js가, 분자 구조(.pdb)는 3Dmol.js가 그린다. 끌어서 돌리고, 한 번 누른 뒤에만 휠로 키운다.
  // 휴대폰에서 위아래로 미는 것은 화면을 내리는 데 쓴다. 바탕은 비워 두므로 테마가 바뀌어도 다시 그리지 않는다.
  window.rsModel = function (url, out, title, height) {
    var div = document.createElement('div'), type = new URL(url).pathname.toLowerCase().split('.').pop();
    div.className = 'rs-3d';
    div.style.height = height + 'px';
    div.tabIndex = 0;
    div.setAttribute('role', 'application');
    div.setAttribute('aria-label', rsT('model.title', { title: title }));
    div.setAttribute('aria-description', rsT('model.keys'));
    out.appendChild(div);
    var wheel = false;
    div.addEventListener('wheel', function (e) { if (!wheel) e.stopPropagation(); }, true);
    div.addEventListener('pointerdown', function () { wheel = true; });
    div.addEventListener('pointerleave', function () { wheel = false; });
    return (type === 'pdb' ? molecule() : solid()).then(function (view) {
      div.addEventListener('keydown', function (e) {
        var turn = { ArrowLeft: [-15, 'y'], ArrowRight: [15, 'y'], ArrowUp: [-15, 'x'], ArrowDown: [15, 'x'] }[e.key];
        var zoom = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 }[e.key];
        if (e.ctrlKey || e.metaKey || e.altKey || !turn && !zoom) return;
        e.preventDefault();
        if (turn) view.turn(turn[0], turn[1]); else view.zoom(zoom);
      });
      var watch = new ResizeObserver(function () { if (div.clientWidth) view.resize(); });
      watch.observe(div);
      return function () { watch.disconnect(); view.clear(); };
    });

    function molecule() {
      return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(PDB, '3D')]).then(function (got) {
        var viewer = window.$3Dmol.createViewer(div, { backgroundAlpha: 0, antialias: true });
        if (!viewer) throw new Error(rsT('model.unsupported'));
        var model = viewer.addModel(got[0], 'pdb');
        // 단백질과 핵산은 띠로, 나머지(약, 이온)는 막대로 보인다. 물은 뺀다.
        var chain = model.selectedAtoms({ atom: ['CA', 'P'], hetflag: false }).length > 3;
        viewer.setStyle({}, chain ? { cartoon: { color: 'spectrum' } } : { stick: {}, sphere: { scale: .25 } });
        if (chain) viewer.setStyle({ hetflag: true }, { stick: {} });
        viewer.setStyle({ resn: ['HOH', 'WAT'] }, {});
        viewer.zoomTo();
        if (div.clientWidth && div.clientWidth < height) viewer.zoom(div.clientWidth / height); // 높이에 맞춰 키우므로 좁은 화면에서는 줄인다
        viewer.render();
        return {
          turn: function (deg, axis) { viewer.rotate(deg, axis); viewer.render(); },
          zoom: function (by) { viewer.zoom(by); viewer.render(); },
          resize: function () { viewer.resize(); viewer.render(); },
          clear: function () { viewer.clear(); lose(div.querySelector('canvas')); },
        };
      });
    }
    // 화면에서 사라진 3D의 그래픽 메모리를 바로 돌려준다. 브라우저는 한 번에 열여섯 개쯤만 연다.
    function lose(canvas) {
      var gl = canvas && canvas.getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
    }

    function solid() {
      return Promise.all([fetched(url).then(function (r) { return r.arrayBuffer(); }), modules(['three', 'orbit', 'room', type], '3D')]).then(function (got) {
        var T = got[1][0], file = got[0], Loader = got[1][3][type === 'stl' ? 'STLLoader' : 'GLTFLoader'];
        if (type === 'stl') {
          var shape = new Loader().parse(file);
          shape.computeVertexNormals(); // 면의 방향을 0으로 비워 둔 파일이 많다
          var part = new T.Mesh(shape, new T.MeshStandardMaterial({ color: '#aeb6c2', roughness: .6, metalness: .1, side: T.DoubleSide, vertexColors: !!shape.hasColors }));
          part.rotation.x = -Math.PI / 2; // STL은 위가 z축이다
          return [T, got[1], part];
        }
        return new Loader().parseAsync(file, new URL('.', url).href).then(function (g) { return [T, got[1], g.scene]; });
      }).then(function (got) {
        var T = got[0], renderer;
        try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
        catch (e) { throw new Error(rsT('model.unsupported')); }
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        div.appendChild(renderer.domElement);
        var scene = new T.Scene(), room = new T.PMREMGenerator(renderer), pivot = new T.Group();
        // 고르게 비추는 빛은 줄이고, 보는 쪽 왼쪽 위에서 비추는 빛을 더해 면을 구별하게 한다.
        scene.environmentIntensity = .35;
        scene.environment = room.fromScene(new got[1][2].RoomEnvironment(), .04).texture;
        pivot.add(got[2]);
        scene.add(pivot);
        var ball = new T.Box3().setFromObject(pivot).getBoundingSphere(new T.Sphere()), r = ball.radius;
        if (!(r > 0) || !isFinite(r)) { renderer.dispose(); renderer.forceContextLoss(); throw new Error(rsT('model.empty')); }
        got[2].position.sub(ball.center);
        var camera = new T.PerspectiveCamera(35, 1, r / 100, r * 100), far = 0;
        var lamp = new T.DirectionalLight('#ffffff', 1.6);
        lamp.position.set(-1, 1.5, 1);
        camera.add(lamp);
        scene.add(camera);
        var controls = new got[1][1].OrbitControls(camera, renderer.domElement);
        controls.enablePan = false;
        controls.minDistance = r / 5; controls.maxDistance = r * 20;
        var draw = function () { renderer.render(scene, camera); };
        var resize = function () {
          var w = div.clientWidth || 680, h = div.clientHeight || height;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          // 좁은 쪽에 맞춰 전체가 보이게 물러난다. 폭이 바뀌어도 읽는 사람이 키운 정도는 지킨다.
          var half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect)), next = r / Math.sin(half) * 1.05;
          if (far) camera.position.multiplyScalar(next / far); else camera.position.set(.8, .5, 1).setLength(next);
          far = next;
          controls.update();
          draw();
        };
        controls.addEventListener('change', draw);
        resize();
        return {
          turn: function (deg, axis) { pivot.rotation[axis] += deg * Math.PI / 180; draw(); },
          zoom: function (by) { camera.position.divideScalar(by); controls.update(); draw(); },
          resize: resize,
          clear: function () { controls.dispose(); room.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
        };
      });
    }
  };

  // 분자 구조식(.smi). 한 줄에 분자 하나, SMILES 뒤에 빈칸을 두고 이름을 적는다.
  window.rsMol = function (url, out) {
    var div = drawing(out);
    div.classList.add('rs-mol');
    return Promise.all([fetched(url).then(function (r) { return r.text(); }), library(SMILES, rsT('file.structure'))]).then(function (got) {
      var t = currentTheme(), p = t.palette;
      var colors = { C: t.fg, H: t.fg, FOREGROUND: t.fg, BACKGROUND: 'transparent', O: p[7], N: p[0], S: p[3], P: p[1], F: p[5], CL: p[5], BR: p[1], I: p[6], B: p[2], SI: p[3] };
      // 라이브러리가 그림 안의 이름을 무작위로 지으므로 파일 주소와 순서로 바꾼다. 같은 파일이면 결과도 같아야 새 판이 생기지 않는다.
      var key = 0, path = new URL(url).pathname;
      for (var i = 0; i < path.length; i++) key = (key * 31 + path.charCodeAt(i)) >>> 0;
      return Promise.all(got[0].replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (line, n) {
        var smiles = line.trim().split(/\s+/)[0], name = line.trim().slice(smiles.length).trim();
        var figure = div.appendChild(document.createElement('div'));
        return new Promise(function (done, fail) {
          var wrong = function (e) { fail(new Error((name || smiles) + ': ' + (e && e.message || e))); };
          window.SmilesDrawer.parse(smiles, function (tree) {
            try {
              var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
              figure.appendChild(svg);
              new window.SmilesDrawer.SvgDrawer({ width: 300, height: 300, padding: 10, themes: { site: colors } }).draw(tree, svg, 'site');
              var id = (svg.querySelector('[id]') || { id: '' }).id.split('-')[0];
              if (id) svg.innerHTML = svg.innerHTML.split(id + '-').join('mol' + key.toString(36) + n + '-');
              svg.setAttribute('role', 'img');
              svg.setAttribute('aria-label', name || smiles);
              svg.style.width = Math.round(Math.min(svg.viewBox.baseVal.width * 1.1, 480)) + 'px';
              if (name) figure.appendChild(document.createElement('span')).textContent = name;
              done();
            } catch (e) { wrong(e); }
          }, wrong);
        });
      }));
    }).then(function () {});
  };
})();
