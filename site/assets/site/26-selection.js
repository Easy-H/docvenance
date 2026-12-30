(function () {
  var $ = window.rsUi.$, body = window.rsUi.body, addToMenu = window.rsUi.addToMenu, modal = window.rsUi.modal, setupCopy = window.rsUi.setupCopy, setupRows = window.rsUi.setupRows;

  // ------------------------------------------------------------ 고른 글
  // 본문에서 글을 고르면 그 아래에 버튼을 띄운다. 버튼은 쓰는 기능(인용, 제안하기)이 addPick으로 더한다.
  var article = $('article.markdown');
  var QUOTE_MAX = 1000;
  var picked = null;
  var picker = document.createElement('div');
  picker.className = 'picks'; picker.hidden = true;
  body.append(picker);
  function addPick(label, run) {
    var button = document.createElement('button');
    button.type = 'button'; button.className = 'pick'; button.textContent = label;
    button.addEventListener('click', function () { picker.hidden = true; run(picked); });
    picker.append(button);
  }

  // 고른 글. 각주 번호, 제목의 # 링크, 그림, 비교 화면에서 뺀 글은 넣지 않고 수식은 TeX로 적는다.
  function plain(node, pre) {
    if (node.nodeType === 3) return pre ? node.data : node.data.replace(/\s+/g, ' ');
    if (node.nodeType === 1) {
      if (node.matches('.anchor, .cited-by, .cite-figure, .fig-menu, .footnote-ref, .footnote-backref, .byline, .page-meta, .tm-bar, .old-version, .beta-note, dialog, del, script, style, svg, input:not(.task input), select, textarea')) return '';
      if (node.matches('.task input')) return node.checked ? '[x] ' : '[ ] ';
      if (node.matches('br')) return '\n';
      if (node.matches('.katex')) {
        var tex = $('annotation', node);
        return tex ? '$' + tex.textContent + '$' : ($('.katex-html', node) || node).textContent;
      }
      pre = pre || node.matches('pre');
    }
    var text = Array.prototype.map.call(node.childNodes, function (n) { return plain(n, pre); }).join('');
    if (node.nodeType !== 1) return text;
    if (node.matches('td, th')) return text.trim() + (node.nextElementSibling ? ' | ' : '');
    return node.matches('p, li, tr, h1, h2, h3, h4, h5, h6, div, pre, blockquote, figcaption, ul, ol, table, section') ? '\n' + text + '\n' : text;
  }

  function pick() {
    var sel = getSelection();
    if (!article || !picker.firstChild || !sel.rangeCount || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0), box = range.commonAncestorContainer;
    if (box.nodeType !== 1) box = box.parentElement;
    if (!box || !article.contains(box) || box.closest('dialog, .byline, .page-meta, .tm-bar, .old-version, .beta-note')) return null;
    var text = plain(range.cloneContents(), !!box.closest('pre')).split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join('\n');
    if (!text) return null;
    if (text.length > QUOTE_MAX) text = text.slice(0, QUOTE_MAX).trim() + '…';
    // 고른 글을 담은 절의 제목. 비교 화면에서 지워진 제목은 id가 없어 걸리지 않는다.
    var heading = null;
    article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]').forEach(function (h) {
      if (range.comparePoint(h, 0) <= 0) heading = h;
    });
    var meta = $('.page-meta', article);
    var page = location.origin + location.pathname;
    return {
      range: range.cloneRange(),
      text: text,
      heading: heading ? plain(heading).trim() : document.title.split(' · ')[0],
      hash: heading ? '#' + encodeURIComponent(heading.id) : '',
      page: page,
      version: meta && meta.dataset.version,
      versionUrl: meta && meta.dataset.versionUrl
    };
  }

  function place() {
    var rects = picked.range.getClientRects(), r = rects[rects.length - 1];
    if (!r) { picker.hidden = true; return; }
    picker.hidden = false;
    // 손가락으로 고르면 글 아래에 손잡이가 나오므로 더 띄운다.
    var gap = matchMedia('(pointer: coarse)').matches ? 32 : 8;
    var top = Math.min(r.bottom + gap, innerHeight - picker.offsetHeight - 8);
    var left = Math.min(Math.max(r.right - picker.offsetWidth / 2, 8), document.documentElement.clientWidth - picker.offsetWidth - 8);
    picker.style.top = top + scrollY + 'px';
    picker.style.left = left + scrollX + 'px';
  }
  var dragging = false, pickTimer = 0;
  function refresh() {
    clearTimeout(pickTimer);
    pickTimer = setTimeout(function () {
      if (dragging || $('dialog[open]')) return;
      picked = pick();
      if (picked) place(); else picker.hidden = true;
    }, 200);
  }
  document.addEventListener('selectionchange', refresh);
  document.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && !picker.contains(e.target)) dragging = true; });
  ['pointerup', 'pointercancel', 'dragend'].forEach(function (name) {
    document.addEventListener(name, function () { if (dragging) { dragging = false; refresh(); } });
  });
  addEventListener('resize', function () { if (!picker.hidden) place(); });
  picker.addEventListener('mousedown', function (e) { e.preventDefault(); }); // 누르는 동안 선택이 풀리지 않게
  // 버튼은 문서 맨 끝에 있으므로, 글을 고른 뒤 Tab을 누르면 바로 그리로 보낸다.
  document.addEventListener('keydown', function (e) {
    if (picker.hidden || $('dialog[open]')) return;
    if (e.key === 'Escape') picker.hidden = true;
    if (e.key === 'Tab' && !e.shiftKey && !picker.contains(document.activeElement)) { e.preventDefault(); picker.firstChild.focus({ preventScroll: true }); }
  });

  // 고른 글을 가리키는 텍스트 조각. 조각의 한 토막은 한 덩어리의 글 안에 있어야 하고 낱말 단위로만 찾으므로,
  // 블록과 화면의 글이 다른 것(각주 번호, 수식)에서 끊고, 고른 자리를 낱말 끝까지 넓힌다.
  function textFragment(range) {
    var runs = [''], first = null, last = null;
    var cut = function () { if (runs[runs.length - 1]) runs.push(''); };
    (function walk(node) {
      if (node.nodeType === 3) {
        var at = runs.length - 1, base = runs[at].length;
        runs[at] += node.data;
        if (!range.intersectsNode(node)) return;
        var from = node === range.startContainer ? range.startOffset : 0, to = node === range.endContainer ? range.endOffset : node.length;
        if (to <= from) return;
        first = first || [at, base + from];
        last = [at, base + to];
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.matches('.anchor, .cited-by, .cite-figure, .fig-menu, .row-cite, .footnote-ref, .footnote-backref, .katex, .katex-display, del, script, style, svg, button, select, textarea, br')) return cut();
      var block = node.matches('p, li, tr, td, th, h1, h2, h3, h4, h5, h6, div, pre, blockquote, figure, figcaption, ul, ol, table, section, details, summary, dt, dd');
      if (block) cut();
      Array.prototype.forEach.call(node.childNodes, walk);
      if (block) cut();
    })(article);
    if (!first) return '';
    var squeeze = function (s) { return s.replace(/\s+/g, ' ').trim(); };
    var i = first[1], j = last[1];
    while (i > 0 && !/\s/.test(runs[first[0]][i - 1])) i--;
    while (j < runs[last[0]].length && !/\s/.test(runs[last[0]][j])) j++;
    var pieces = runs.slice(first[0], last[0] + 1);
    pieces[pieces.length - 1] = pieces[pieces.length - 1].slice(0, j);
    pieces[0] = pieces[0].slice(i);
    pieces = pieces.map(squeeze).filter(Boolean);
    if (!pieces.length) return '';
    var words = pieces[0].split(' '), start = pieces[0], end = '';
    if (pieces.length > 1 || words.length > 10) {
      start = words.slice(0, 5).join(' ');
      var tail = pieces[pieces.length - 1].split(' ');
      end = (pieces.length > 1 ? tail : tail.slice(5)).slice(-5).join(' ');
    }
    // 같은 말이 앞에도 있으면 바로 앞의 낱말을 함께 적어 가린다.
    var before = squeeze(runs.slice(0, first[0]).join(' ') + ' ' + runs[first[0]].slice(0, i)), prefix = '';
    if (before.toLowerCase().indexOf(start.toLowerCase()) >= 0) {
      var near = runs.slice(0, first[0]).concat(runs[first[0]].slice(0, i)).map(squeeze).filter(Boolean).pop();
      prefix = near ? near.split(' ').slice(-3).join(' ') : '';
    }
    // -, 쉼표, &는 조각의 문법이라 반드시 바꾼다. 한글은 인용문의 주소처럼 그대로 둔다.
    var encode = function (s) { return s.replace(/[^\w.~\u0080-\uffff]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }); };
    return (prefix ? encode(prefix) + '-,' : '') + encode(start) + (end ? ',' + encode(end) : '');
  }

  // 그림이나 표 하나의 인용. 단추는 여기서 붙인다(본문의 HTML이 바뀌면 보관하는 문서마다 새 판이 생긴다). 창은 문서의 인용 창을 본떠 처음 누를 때 만든다.
  (function () {
    if (!$('#cite')) return;
    var box = null, parts = JSON.parse($('#cite').dataset.parts);
    function build() {
      var dialog = $('#cite').cloneNode(true), at = document.createElement('div'), name = document.createElement('strong'), url = document.createElement('p');
      dialog.id = 'cite-figure';
      dialog.setAttribute('aria-labelledby', 'cite-figure-title');
      $('#cite-title', dialog).id = 'cite-figure-title';
      var copy = $('[data-copy]', dialog).cloneNode(true), hint = document.createElement('p');
      copy.removeAttribute('autofocus');
      name.textContent = rsT('cite.address');
      var note = document.createElement('p');
      note.className = 'note';
      at.append(name, copy, url, note);
      dialog.children[1].after(at);
      $('pre', dialog).parentNode.firstChild.textContent = rsT('cite.bibtexDocument');
      $('pre', dialog).after(hint);
      $('#cite').after(dialog);
      setupCopy(dialog);
      return { title: $('#cite-figure-title', dialog), text: $('p', dialog.children[1]), url: url, name: name, note: note, hint: hint, modal: modal(dialog, $('[data-close]', dialog)) };
    }
    // 고른 문장의 인용. 주소에 텍스트 조각(#:~:text=)을 붙여, 여는 브라우저가 그 문장을 칠한다.
    addPick(rsT('cite.selection'), function (q) {
      box = box || build();
      var fragment = (q.hash || '#') + ':~:text=' + textFragment(q.range);
      // GitHub의 원문에는 조각을 붙이지 않는다. 판이 없으면 칠할 수 있는 곳은 지금 페이지뿐이다.
      var github = /^https:\/\/github\.com\//.test(parts.version);
      var version = parts.version && parts.version + (github ? '' : fragment);
      var section = q.heading === document.title.split(' · ')[0] ? '' : ', ' + rsT('cite.title', { title: q.heading });
      box.title.textContent = rsT('cite.thisSelection');
      box.name.textContent = rsT('cite.address');
      box.note.hidden = box.hint.hidden = true;
      box.text.textContent = rsT('cite.quoted', { text: q.text }) + '\n' + [parts.head + section, parts.rest, parts.url + q.hash].filter(Boolean).join('. ') + (version ? ' ' + rsT('cite.version', { version: version }) : '');
      box.url.textContent = version && !github ? version : parts.url + fragment;
      box.modal.open();
    });
    document.querySelectorAll('.markdown figure[id] > figcaption').forEach(function (caption) {
      var number = $('.cap-n', caption), label = number ? number.textContent.replace(/:$/, '') : '';
      var name = plain(caption).trim().slice(number ? number.textContent.length : 0).trim();
      var button = document.createElement('button'), called = label || rsT('cite.title', { title: name });
      button.type = 'button'; button.className = 'cite-figure'; button.textContent = rsT('cite.button');
      button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-label', rsT('cite.named', { name: called }));
      // row를 적으면 그 행을 인용한다: {hash, name}
      var cite = function (row) {
        box = box || build();
        var hash = row ? row.hash : '#' + caption.parentNode.id, said = row ? ', ' + rsT('row.named', { row: row.name }) : '';
        // GitHub의 원문에는 그림의 자리가 없으므로 파일의 주소만 적는다.
        var lost = row && !parts.rows; // 인용한 판에서는 행을 찾을 수 없다
        var version = parts.version && parts.version + (/^https:\/\/github\.com\//.test(parts.version) || lost ? '' : hash);
        box.title.textContent = rsT('cite.thisNamed', { name: row ? rsT('row.ofFigure', { name: called, row: row.name }) : called });
        box.name.textContent = rsT(lost ? 'row.latestLink' : 'cite.address');
        box.note.hidden = !lost;
        box.note.textContent = rsT('row.latestNote');
        box.text.textContent = [parts.head + ', ' + (label ? label + ' ' : '') + rsT('cite.title', { title: name }) + said, parts.rest, parts.url + hash].filter(Boolean).join('. ') + (version ? ' ' + rsT('cite.version', { version: version }) : '');
        box.url.textContent = version && version.slice(-hash.length) === hash ? version : parts.url + hash;
        box.hint.hidden = !label;
        box.hint.textContent = rsT('cite.inText', { command: '\\cite[' + label + ']{' + parts.key + '}' });
        box.modal.open();
      };
      button.addEventListener('click', function () { cite(); });
      addToMenu(caption.parentNode, button, 2);
      setupRows(caption.parentNode, called, cite);
    });
  })();

  window.rsUi.addPick = addPick;
})();
