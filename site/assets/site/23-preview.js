(function () {
  var $ = window.rsUi.$, body = window.rsUi.body;

  // ------------------------------------------------------------ 미리보기
  // 각주 번호, [@이름] 참조, 저장소 안의 문서나 파일을 가리키는 링크에 마우스를 올리거나 키보드로 옮겨 가면 가리키는 내용을 그 자리에 보인다.
  // 다른 문서와 파일은 그때 받아 온다. 링크의 종류(data-preview)는 빌더가 붙인다(markdown.js의 resolveLinks).
  // 터치 화면에서는 한 번 누르면 미리보기, 미리보기의 「본문에서 보기」나 한 번 더 누르면 그 자리로 간다. 문서 링크는 바로 그 문서로 간다.
  (function () {
    var cleanup = null; // 미리보기에 그린 것을 치우는 함수
    var LINKS = '.markdown .footnote-ref a, .markdown a.xref, .markdown a.ref-cite, .markdown a[data-preview]';
    var pop = null, owner = null, timer = 0, touch = false;
    var waiting = null, pages = {}; // 받는 중인 링크, 받아 둔 다른 문서

    function copyOf(el) {
      var copy = el.cloneNode(true);
      var from = el.querySelectorAll('*'), to = copy.querySelectorAll('*');
      Array.prototype.forEach.call(from, function (a, i) {
        var b = to[i];
        if (a.tagName === 'CANVAS') { try { b.getContext('2d').drawImage(a, 0, 0); } catch (e) { /* 옮기지 못하면 빈 칸으로 둔다 */ } }
        if (b.matches('input, select, textarea, button')) {
          b.removeAttribute('name'); // 이름이 같은 라디오 단추가 본문의 선택을 풀지 않게 한다
          if (a.tagName === 'SELECT') b.value = a.value;
          b.disabled = true;
        }
        if (a.tagName === 'svg' && !a.hasAttribute('viewBox') && !a.closest('.katex')) {
          var box = a.getBoundingClientRect();
          if (box.width) b.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
        }
      });
      // 지도와 웹 페이지, 3D 모델은 복사해서 쓸 수 없으므로 정적 그림을 보인다.
      copy.querySelectorAll('.js-run:is(:has(.rs-map), [data-preview="page"], [data-preview="model"]):has(> .run-fallback)').forEach(function (x) { x.classList.remove('ready'); x.querySelector('.run-out').remove(); });
      copy.querySelectorAll('.graph-data, .fig-menu, .cite-figure, .row-cite, .footnote-backref, .anchor, iframe, script, .run-note, .cited-by').forEach(function (x) { x.remove(); });
      return copy;
    }

    // 이름(id)은 그대로 둔다. 그림 안의 스타일과 url(#…)이 이름을 쓰고, 문서에서 앞에 있는 본문의 것이 먼저 잡힌다.
    function content(target) {
      var div = document.createElement('div');
      var add = function (el) { if (el) div.appendChild(copyOf(el)); };
      if (/^H[1-6]$/.test(target.tagName)) {
        var title = document.createElement('strong');
        title.append.apply(title, copyOf(target).childNodes);
        div.appendChild(title);
        var whole = target.tagName === 'H1'; // 문서 전체면 소제목을 지나서라도 첫 문단을 찾는다
        for (var el = target.nextElementSibling; el && (whole || !/^H[1-6]$/.test(el.tagName)); el = el.nextElementSibling) {
          if (el.matches('p, ul, ol, blockquote')) { add(el); break; }
        }
      } else if (target.tagName === 'LI') {
        div.append.apply(div, copyOf(target).childNodes);
      } else add(target);
      return div;
    }

    function hide() {
      clearTimeout(timer);
      waiting = null;
      if (!pop) return;
      pop.remove();
      if (cleanup) { cleanup(); cleanup = null; }
      owner.removeAttribute('aria-describedby');
      pop = owner = null;
    }

    function load(url) {
      return pages[url] = pages[url] || fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (text) {
        var doc = new DOMParser().parseFromString(text, 'text/html');
        // 그 문서를 기준으로 적은 주소를 여기서도 통하게 한다.
        doc.querySelectorAll('article.markdown a[href], article.markdown [src]').forEach(function (el) {
          var name = el.hasAttribute('src') ? 'src' : 'href';
          el.setAttribute(name, new URL(el.getAttribute(name), url).href);
        });
        return doc;
      }).catch(function (e) { delete pages[url]; throw e; });
    }

    // 파일의 앞부분만 받는다. 뒤가 잘렸으면 온전하지 않은 마지막 줄을 버린다.
    var HEAD = 65536;
    function head(url) {
      return fetch(url, { headers: { Range: 'bytes=0-' + (HEAD - 1) } }).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.arrayBuffer();
      }).then(function (bytes) {
        var cut = bytes.byteLength >= HEAD, text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.slice(0, HEAD), { stream: cut }); }
        catch (e) { text = new TextDecoder('euc-kr').decode(bytes.slice(0, HEAD)); } // 한국어 엑셀이 저장한 CSV
        return { text: cut ? text.slice(0, text.lastIndexOf('\n') + 1) || text : text, cut: cut };
      });
    }
    function note(text) {
      var p = document.createElement('p');
      p.className = 'preview-note'; p.textContent = text;
      return p;
    }
    // 화면에 붙은 뒤에 그려야 크기를 잴 수 있는 미리보기
    function drawn(draw) {
      var div = document.createElement('div');
      div.className = 'preview-embed';
      setTimeout(function () {
        draw(div).then(function (clear) {
          if (typeof clear !== 'function') return;
          if (div.isConnected) cleanup = clear; else clear();
        }).catch(function (e) { div.replaceChildren(note(rsT('preview.failed', { error: e.message }))); }).then(function () { if (div.isConnected) place(); });
        place();
      });
      return [div];
    }
    function player(kind, url) {
      var el = document.createElement(kind);
      el.controls = true; el.preload = 'metadata'; el.playsInline = true; el.src = url;
      el.onloadedmetadata = function () { place(); };
      return Promise.resolve([el]);
    }
    // 파일 종류(data-preview) → 주소를 받아 보일 요소들을 돌려주는 함수
    var FILES = {
      csv: function (url) {
        return head(url).then(function (file) {
          var rows = window.rsCsvRows(file.text, /\.tsv$/i.test(new URL(url).pathname) ? '\t' : ',');
          if (!rows.length) throw new Error('empty');
          var t = document.createElement('table'), SHOWN = 8;
          t.className = 'preview-table';
          rows.slice(0, SHOWN + 1).forEach(function (r, i) {
            var tr = i ? (t.tBodies[0] || t.createTBody()).insertRow() : t.createTHead().insertRow();
            rows[0].forEach(function (_, k) {
              var cell = document.createElement(i ? 'td' : 'th');
              cell.textContent = r[k] === undefined ? '' : r[k];
              tr.append(cell);
            });
          });
          var more = rows.length - 1 > SHOWN;
          return more ? [t, note(file.cut ? rsT('preview.firstRows', { n: SHOWN }) : rsT('csv.truncated', { total: (rows.length - 1).toLocaleString(), shown: SHOWN }))] : [t];
        });
      },
      text: function (url) {
        return head(url).then(function (file) {
          var lines = file.text.replace(/\s+$/, '').split(/\r?\n/), pre = document.createElement('pre'), SHOWN = 15;
          pre.textContent = lines.slice(0, SHOWN).map(function (l) { return l.length > 300 ? l.slice(0, 300) + '…' : l; }).join('\n');
          return lines.length > SHOWN || file.cut ? [pre, note(rsT('preview.firstLines', { n: Math.min(SHOWN, lines.length) }))] : [pre];
        });
      },
      map: function (url) {
        return window.rsGeo(url).then(function (data) { return drawn(function (div) { return window.rsMap(data, div, 240); }); });
      },
      graph: function (url) { return Promise.resolve(drawn(function (div) { return window.rsGraph(url, div); })); },
      score: function (url) { return Promise.resolve(drawn(function (div) { return window.rsScore(url, div); })); },
      mol: function (url) { return Promise.resolve(drawn(function (div) { return window.rsMol(url, div); })); },
      dot: function (url) { return Promise.resolve(drawn(function (div) { return window.rsDot(url, div); })); },
      pdf: function (url) { return Promise.resolve(drawn(function (div) { return window.rsPdf(url, div, 'PDF'); })); },
      model: function (url) {
        return fetch(url, { method: 'HEAD' }).then(function (r) {
          var size = Number(r.headers.get('content-length'));
          if (size > 5e6) return [note(rsT('preview.tooLarge', { size: Math.round(size / 1e6) }))]; // markdown.js의 WAIT와 같은 값
          return drawn(function (div) { return window.rsModel(url, div, rsT('preview.title'), 240); });
        });
      },
      audio: function (url) { return player('audio', url); },
      video: function (url) { return player('video', url); },
      page: function (url) { return Promise.resolve(drawn(function (div) { return window.rsPage(url, div, rsT('preview.title'), 300); })); },
      image: function (url) {
        return new Promise(function (done, fail) {
          var img = new Image();
          img.alt = '';
          img.onload = function () { done([img]); };
          img.onerror = fail;
          img.src = url;
        });
      },
    };
    var fileKind = function (link) { return Object.prototype.hasOwnProperty.call(FILES, link.dataset.preview) ? link.dataset.preview : ''; };
    var plain = function (url) { return url.split('#')[0]; };
    var elsewhere = function (link) { return link.dataset.preview === 'doc' && plain(link.href) !== plain(location.href); };

    function show(link) {
      clearTimeout(timer);
      if (owner === link || waiting === link) return;
      hide();
      var id = decodeURIComponent(link.hash.slice(1)), kind = fileKind(link);
      if (!kind && !elsewhere(link)) {
        var here = document.getElementById(id);
        if (here) open(link, [content(here)]);
        return;
      }
      if (new URL(link.href).origin !== location.origin) return; // 이전 판에서 GitHub의 파일로 이은 링크
      waiting = link;
      var ready = kind ? FILES[kind](link.href) : load(plain(link.href)).then(function (doc) {
        var target = id ? doc.getElementById(id) : doc.querySelector('article.markdown h1') || doc.querySelector('article.markdown p');
        if (!target) throw new Error('missing');
        return [content(target), doc];
      });
      ready.then(function (got) {
        if (waiting !== link) return;
        waiting = null;
        if (kind) open(link, got); else open(link, [got[0]], got[1]);
      }).catch(function () {
        if (waiting !== link) return;
        waiting = null;
        if (touch) location.href = link.href; // 터치 화면에서 미리보기를 띄우지 못하면 그 파일로 간다
      });
    }

    // 다른 문서의 수식을 그리는 데 필요한 KaTeX는 그 문서가 쓰는 것을 그대로 불러온다.
    function renderMath(doc) {
      if (!pop.querySelector('.math:not(.rendered)')) return;
      if (window.katex) { window.rsRenderMath(); return; }
      doc.querySelectorAll('link[href*="/katex"], script[src*="/katex"]').forEach(function (from) {
        var el = document.createElement(from.tagName), name = from.tagName === 'LINK' ? 'href' : 'src';
        if (document.querySelector(from.tagName + '[' + name + '="' + from.getAttribute(name) + '"]')) return;
        ['rel', 'integrity', 'crossorigin', name].forEach(function (a) { if (from.hasAttribute(a)) el.setAttribute(a, from.getAttribute(a)); });
        el.onload = function () { window.rsRenderMath(); place(); };
        document.head.appendChild(el);
      });
    }

    // 아래에 자리가 없고 위가 더 넓으면 위에 놓는다.
    function place() {
      if (!pop) return;
      var r = owner.getClientRects()[0] || owner.getBoundingClientRect();
      var w = pop.offsetWidth, h = pop.offsetHeight, gap = 6;
      var up = innerHeight - r.bottom < h + gap && r.top > innerHeight - r.bottom;
      pop.style.left = scrollX + Math.max(16, Math.min(r.left, document.documentElement.clientWidth - w - 16)) + 'px';
      pop.style.top = scrollY + (up ? r.top - h - gap : r.bottom + gap) + 'px';
    }

    // doc은 내용을 가져온 다른 문서다.
    function open(link, parts, doc) {
      pop = document.createElement('div');
      pop.className = 'preview markdown';
      pop.id = 'preview';
      pop.setAttribute('role', 'tooltip');
      pop.append.apply(pop, parts);
      if (touch) {
        var go = document.createElement('a');
        go.className = 'preview-go'; go.href = fileKind(link) ? link.href : link.hash; go.textContent = rsT(fileKind(link) ? 'preview.openFile' : 'preview.goThere');
        go.addEventListener('click', function () { setTimeout(hide); });
        pop.appendChild(go);
      }
      owner = link;
      link.setAttribute('aria-describedby', 'preview');
      if (doc) pop.querySelectorAll('pre.mermaid').forEach(function (el) { el.replaceWith(note(rsT('preview.diagram'))); });
      body.appendChild(pop);
      if (doc) renderMath(doc);
      place();
    }

    var linkOf = function (e) { return e.target.closest ? e.target.closest(LINKS) : null; };
    var inside = function (el) { return !!(el && el.closest && el.closest('.preview')); };
    var later = function (f, ms) { clearTimeout(timer); timer = setTimeout(f, ms); };

    document.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      touch = false;
      if (inside(e.target)) { clearTimeout(timer); return; }
      var link = linkOf(e);
      if (link) later(function () { show(link); }, 200);
      else if (pop) later(hide, 250); // 미리보기로 마우스를 옮길 틈을 둔다
      else { clearTimeout(timer); waiting = null; }
    });
    document.addEventListener('focusin', function (e) {
      var link = linkOf(e);
      if (link && !inside(link) && link.matches(':focus-visible')) { touch = false; show(link); }
      else if (pop && !inside(e.target)) hide();
    });
    document.addEventListener('pointerdown', function (e) {
      touch = e.pointerType === 'touch';
      if (pop && !inside(e.target) && linkOf(e) !== owner) hide();
    });
    document.addEventListener('click', function (e) {
      var link = linkOf(e);
      if (!link || inside(link)) return;
      var follow = link.dataset.preview === 'doc' && !link.matches('.xref');
      if (touch && owner !== link && !follow) { e.preventDefault(); show(link); } else hide();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    addEventListener('resize', hide);
    $('[data-theme-toggle]').addEventListener('click', hide);
  })();
})();
