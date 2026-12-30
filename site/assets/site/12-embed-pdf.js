(function () {
  var modules = window.rsKit.modules, moduleUrl = window.rsKit.moduleUrl, PDFJS = window.rsKit.PDFJS;

  // PDF. pages가 있으면 그 안에 쪽을 넘기는 단추를 둔다. 주소 끝의 #page=3은 처음 보일 쪽이다.
  // 브라우저의 PDF 보기는 휴대폰에서 틀 안에 나오지 않으므로 PDF.js로 그린다. 보이는 쪽에 필요한 부분만 내려받는다.
  window.rsPdf = function (url, out, title, pages) {
    var div = document.createElement('div'), nav = document.createElement('span'), task = null, stopped = false;
    div.className = 'rs-pdf';
    out.appendChild(div);
    return Promise.all([modules(['pdf'], 'PDF'), moduleUrl('pdfWorker')]).then(function (got) {
      var lib = got[0][0], cdn = 'https://cdn.jsdelivr.net/npm/' + PDFJS;
      lib.GlobalWorkerOptions.workerSrc = got[1];
      task = lib.getDocument({ url: url.split('#')[0], cMapUrl: cdn + 'cmaps/', cMapPacked: true, standardFontDataUrl: cdn + 'standard_fonts/', wasmUrl: cdn + 'wasm/',
        disableAutoFetch: true, disableStream: true, isEvalSupported: false });
      return task.promise;
    }).then(function (pdf) {
      var now = Math.min(Math.max(Number((/[#&]page=(\d+)/.exec(url) || [])[1]) || 1, 1), pdf.numPages), turn = 0;
      function draw(n) {
        var mine = ++turn;
        return pdf.getPage(n).then(function (page) {
          var canvas = document.createElement('canvas'), size = page.getViewport({ scale: 1 });
          var view = page.getViewport({ scale: (div.clientWidth || 680) / size.width * Math.min(devicePixelRatio || 1, 2) });
          canvas.width = Math.round(view.width); canvas.height = Math.round(view.height);
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', rsT('pdf.pageTitle', { title: title, n: n }));
          return page.render({ canvas: canvas, viewport: view }).promise.then(function () {
            if (mine !== turn || stopped) return;
            div.replaceChildren(canvas);
            now = n;
            if (pages && pdf.numPages > 1) show();
          });
        });
      }
      function show() {
        if (!nav.firstChild) {
          [[rsT('pager.previous'), -1, rsT('pdf.previousPage')], ['', 0], [rsT('pager.next'), 1, rsT('pdf.nextPage')]].forEach(function (b) {
            var el = nav.appendChild(document.createElement(b[1] ? 'button' : 'span'));
            if (!b[1]) { el.setAttribute('aria-live', 'polite'); return; }
            el.type = 'button'; el.textContent = b[0]; el.setAttribute('aria-label', b[2]);
            el.addEventListener('click', function () {
              var to = now + b[1];
              if (to >= 1 && to <= pdf.numPages) draw(to).catch(function (e) { nav.children[1].textContent = ' ' + rsT('pdf.drawFailed', { n: to }) + ' '; console.error(e); });
            });
          });
          pages.prepend(nav);
        }
        nav.children[0].disabled = now === 1;
        nav.children[1].textContent = ' ' + now + ' / ' + pdf.numPages + ' ';
        nav.children[2].disabled = now === pdf.numPages;
      }
      return draw(now);
    }).then(function () {
      return function () { stopped = true; nav.remove(); task.destroy(); };
    }, function (e) {
      if (task) task.destroy();
      throw e && e.name === 'PasswordException' ? new Error(rsT('pdf.password')) : e;
    });
  };
})();
