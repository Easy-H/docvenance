(function () {
  var $ = window.rsUi.$, body = window.rsUi.body, REPO = window.rsUi.REPO, DOC = window.rsUi.DOC, modal = window.rsUi.modal, addPick = window.rsUi.addPick;
  var ENDPOINT = body.dataset.endpoint;
  // 접수처(relay/src/index.js)가 돌려주는 말 → 키. 접수처는 언어를 모르고 한국어로 답한다.
  var RELAY_MESSAGES = {
    '잘못된 요청입니다.': 'relay.badRequest',
    '접수하지 않는 저장소입니다.': 'relay.notAccepted',
    '이 사이트의 페이지가 아닙니다.': 'relay.wrongPage',
    '허용되지 않은 출처입니다.': 'relay.origin',
    '잠시 뒤에 다시 보내 주세요.': 'relay.tryLater',
    '내용이 너무 깁니다.': 'relay.tooLong',
    '접수처를 준비하고 있습니다.': 'relay.notReady',
    '이 저장소에는 접수용 GitHub App이 설치되어 있지 않습니다.': 'relay.appMissing',
    '접수하지 못했습니다. 잠시 뒤에 다시 보내 주세요.': 'feedback.failed',
  };
  var VIA_GITHUB = body.dataset.fbVia === 'github-url'; // 접수처 없이 GitHub의 새 이슈 화면을 연다

  // ------------------------------------------------------------ 제안하기
  var dialog = $('[data-fb]');
  if (!dialog) return; // 제안하기가 없는 사이트
  var form = $('[data-fb-form]');
  var countBadges = document.querySelectorAll('[data-fb-count]'); // 제안하기 버튼과 접힌 버튼
  var issuesBox = $('[data-fb-issues]');
  var list = $('[data-fb-list]');
  var CACHE_KEY = 'rs-open-issues:' + (VIA_GITHUB ? 'all:' : '') + REPO;
  var CACHE_MS = 5 * 60 * 1000;


  var box = modal(dialog, $('[data-fb-close]'));
  function openDialog() {
    box.open();
    if (!form.hidden) form.elements.body.focus();
  }

  // 문장을 골라 제안하기: 고른 글을 폼의 인용 칸에 넣는다.
  // 인용문, 가까운 제목, 보고 있던 판은 보낼 때 제안 내용 앞에 붙이므로 접수처는 달라지지 않는다.
  var quoteBox = $('[data-fb-quote]');
  var BODY_MAX = 10000; // 접수처의 한도(relay의 LIMITS.body)
  var quote = null;

  // GitHub에서 서식, 태그, 목록으로 읽히지 않게 한다.
  function escapeMd(text) {
    return text.replace(/[\\`*_{}\[\]<>#|~$&]/g, '\\$&').replace(/^([-+=])/gm, '\\$1').replace(/^(\d+)([.)])/gm, '$1\\$2');
  }
  function mdLink(text, url) {
    return '[' + escapeMd(text) + '](' + url.replace(/[()@]/g, function (c) { return '%' + c.charCodeAt(0).toString(16); }) + ')';
  }
  function quoted() {
    if (!quote) return '';
    return escapeMd(quote.text).split('\n').map(function (l) { return '> ' + l; }).join('\n>\n')
      + '\n\n' + rsT('feedback.location') + ' ' + mdLink(quote.heading, quote.page + quote.hash)
      + (quote.version ? ' · ' + rsT('feedback.version') + ' ' + mdLink(quote.version, quote.versionUrl + (/^https:\/\/github\.com\//.test(quote.versionUrl) ? '' : quote.hash)) : '') + '\n\n';
  }
  function setQuote(q) {
    quote = q;
    quoteBox.hidden = !q;
    form.elements.body.maxLength = BODY_MAX - quoted().length;
    if (!q) return;
    $('blockquote', quoteBox).textContent = q.text;
    $('.note', quoteBox).textContent = rsT('cite.title', { title: q.heading }) + (q.version ? ' · ' + rsT('feedback.version') + ' ' + q.version : '');
  }
  $('[data-fb-unquote]').addEventListener('click', function () { setQuote(null); form.elements.body.focus(); });
  addPick(rsT('feedback.suggestHere'), function (q) {
    setQuote(q);
    status.textContent = '';
    openDialog();
  });

  $('[data-fb-open]').addEventListener('click', openDialog);

  // 이 문서에 들어온 제안: 공개 저장소의 「제안」 이슈를 읽어 이 문서 것만 고른다.
  function pageUrls() {
    var here = location.origin + location.pathname;
    var decoded = here;
    try { decoded = decodeURI(here); } catch (e) { /* 그대로 */ }
    return [here, decoded];
  }

  function belongsHere(issue) {
    var text = issue.body || '';
    if (text.indexOf('<!-- doc: ' + DOC + ' -->') >= 0) return true;
    var decodedText = text;
    try { decodedText = decodeURI(text); } catch (e) { /* 그대로 */ }
    return pageUrls().some(function (u) {
      return text.indexOf('(' + u + ')') >= 0 || decodedText.indexOf('(' + u + ')') >= 0;
    });
  }

  function fetchIssues() {
    try {
      var c = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (c && Date.now() - c.at < CACHE_MS) return Promise.resolve(c.issues);
    } catch (e) { /* 캐시 무시 */ }
    // 주소로 연 이슈에는 외부 사람이 라벨을 붙일 수 없어, 라벨 없이 읽고 본문의 표시로 고른다.
    var url = 'https://api.github.com/repos/' + REPO + '/issues?state=open&per_page=100' + (VIA_GITHUB ? '' : '&labels=' + encodeURIComponent('제안'));
    return fetch(url, { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (all) {
        var issues = all.filter(function (i) { return !i.pull_request; }).map(function (i) {
          return { n: i.number, t: i.title, s: i.state, u: i.html_url, d: i.created_at, b: i.body };
        });
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), issues: issues })); } catch (e) { /* 무시 */ }
        return issues;
      });
  }

  function renderIssues() {
    fetchIssues().then(function (issues) {
      var mine = issues.filter(function (i) { return belongsHere({ body: i.b }); });
      list.innerHTML = '';
      countBadges.forEach(function (b) { b.hidden = mine.length === 0; b.textContent = mine.length; });
      $('[data-fb-open]').classList.toggle('has-issues', mine.length > 0);
      issuesBox.hidden = mine.length === 0;
      mine.forEach(function (i) {
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = i.u; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = i.t.replace(/^\[(?:제안|지적|Suggestion)\]\s*/, '') + ' #' + i.n;
        var date = document.createElement('time');
        date.textContent = i.d.slice(0, 10);
        li.append(a, date);
        list.append(li);
      });
    }).catch(function () { /* 목록을 못 읽어도 폼은 그대로 쓴다 */ });
  }
  renderIssues();

  var consent = form.elements.consent;
  var contactBox = $('[data-fb-contact]');
  var noContact = $('[data-fb-no-contact]');
  var status = $('[data-fb-status]');
  var submit = $('button[type=submit]', form);

  if (consent) consent.addEventListener('change', function () {
    contactBox.hidden = !consent.checked;
    noContact.hidden = consent.checked;
    if (!consent.checked) form.elements.contact.value = '';
  });

  // 이보다 긴 주소는 GitHub이 거절한다(로그인하기 전에는 7,000자 안팎부터).
  var URL_MAX = 6000;
  function openIssue() {
    var title = document.title.split(' · ')[0];
    var evidence = form.elements.evidence.value.trim();
    var head = '**' + rsT('feedback.document') + '**: [' + title.replace(/[\[\]]/g, '') + '](' + location.origin + location.pathname + ')\n\n';
    var content = '### ' + rsT('feedback.body') + '\n\n' + quoted() + form.elements.body.value.trim() + (evidence ? '\n\n### ' + rsT('feedback.evidence') + '\n\n' + evidence : '');
    var mark = DOC ? '\n\n<!-- doc: ' + DOC + ' -->' : '';
    function address(text) {
      return 'https://github.com/' + REPO + '/issues/new?title=' + encodeURIComponent(('[' + rsT('feedback.prefix') + '] ' + title).slice(0, 200).toWellFormed())
        + '&body=' + encodeURIComponent((head + text + mark).toWellFormed());
    }
    function show(url, message) {
      status.textContent = message + ' ';
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = rsT('feedback.openIssuePage');
      status.append(a);
      sessionStorage.removeItem(CACHE_KEY);
    }
    var url = address(content);
    if (url.length <= URL_MAX) {
      window.open(url, '_blank', 'noopener');
      show(url, rsT('feedback.submitOnPage'));
      return;
    }
    // 긴 글은 주소에 담지 못하므로 복사해 두고 붙여 넣게 한다. 복사가 끝난 뒤에 창을 열면 팝업 차단에 걸리므로 링크로 보인다.
    var short = address(rsT('feedback.pasteHere'));
    Promise.resolve().then(function () { return navigator.clipboard.writeText(content); }).then(function () {
      show(short, rsT('feedback.copied'));
    }, function () {
      show(short, rsT('feedback.tooLong'));
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    // 인용문만 있는 제안이 되지 않게 한다.
    if (!form.elements.body.value.trim()) { status.textContent = rsT('feedback.writeBody'); form.elements.body.focus(); return; }
    if (VIA_GITHUB) { openIssue(); return; } // 등록했는지 알 수 없으므로 적은 글은 남겨 둔다
    var payload = {
      repo: REPO,
      doc_path: DOC,
      page_url: location.origin + location.pathname,
      page_title: document.title.split(' · ')[0],
      body: quoted() + form.elements.body.value.trim(),
      evidence: form.elements.evidence.value,
      consent: consent.checked,
      contact: consent.checked ? form.elements.contact.value : '',
      website: form.elements.website.value
    };
    submit.disabled = true;
    status.textContent = rsT('feedback.sending');
    fetch(ENDPOINT + '/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; });
    }).then(function (r) {
      if (!r.ok) {
        status.textContent = rsT(r.data.error ? RELAY_MESSAGES[r.data.error] || r.data.error : 'feedback.failed');
        return;
      }
      form.reset();
      setQuote(null);
      contactBox.hidden = true; noContact.hidden = false;
      status.textContent = rsT('feedback.thanks') + ' ';
      if (r.data.url) {
        var a = document.createElement('a');
        a.href = r.data.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = rsT('feedback.viewIssue');
        status.append(a);
      }
      sessionStorage.removeItem(CACHE_KEY);
      setTimeout(renderIssues, 1500);
    }).catch(function () {
      status.textContent = rsT('feedback.unreachable');
    }).finally(function () {
      submit.disabled = false;
    });
  });
})();
