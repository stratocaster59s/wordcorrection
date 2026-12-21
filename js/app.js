/*
 * 畫面與互動。作答規則都在 js/game.js，這裡只負責把狀態畫出來。
 */
(function () {
  var WC = window.WC;
  var G = WC.game;

  var QUESTIONS_PER_ROUND = 10;
  var NEXT_DELAY_MS = 1400;
  var WRONG_FLASH_MS = 700;
  var OPENING_PUNCTUATION = '「『（';

  var $ = function (id) { return document.getElementById(id); };
  var screens = { home: $('screen-home'), play: $('screen-play'), end: $('screen-end'), sheet: $('screen-sheet') };

  /* 首頁的模式：'play' 線上練習，'sheet' 下載考卷。 */
  var mode = 'play';

  /* 目前這一輪練習的狀態。 */
  var session = null;
  var nextTimer = null;

  function show(name) {
    Object.keys(screens).forEach(function (k) { screens[k].hidden = k !== name; });
    window.scrollTo(0, 0);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* ---------- 選範圍 ---------- */

  /* 一個學期一列，列內是期中考、期末考兩個按鈕。 */
  function renderHome() {
    var list = $('range-list');
    list.textContent = '';
    var rowByBook = {};
    G.ranges(WC.LESSONS).forEach(function (range) {
      if (!(WC.QUESTIONS[range.id] || []).length) return;
      var row = rowByBook[range.book];
      if (!row) {
        row = rowByBook[range.book] = el('li', 'book-row');
        row.appendChild(el('span', 'book-name', range.book));
        list.appendChild(row);
      }
      var btn = el('button', 'range-btn', range.part + '考');
      btn.type = 'button';
      btn.setAttribute('aria-label', range.label);
      btn.appendChild(el('span', 'range-lessons', '第 ' + range.from + '–' + range.to + ' 課'));
      btn.addEventListener('click', function () {
        if (mode === 'sheet') openSheet(range);
        else startRange(range);
      });
      row.appendChild(btn);
    });
  }

  /* ---------- 作答 ---------- */

  function startRange(range) {
    var questions = G.shuffle(WC.QUESTIONS[range.id]).slice(0, QUESTIONS_PER_ROUND);
    session = { range: range, questions: questions, index: 0, misses: 0, round: null };
    $('play-title').textContent = range.label;
    show('play');
    startQuestion();
  }

  function startQuestion() {
    clearTimeout(nextTimer);
    session.round = G.newRound(G.parseQuestion(session.questions[session.index]));
    $('play-progress').textContent = '第 ' + (session.index + 1) + ' / ' + session.questions.length + ' 題';
    setFeedback('', '');
    renderSentence();
    renderHint();
  }

  function renderHint() {
    var hint = $('hint');
    var left = G.remaining(session.round);
    hint.textContent = '';
    if (left === 0) {
      hint.textContent = '錯字都找到了！';
      return;
    }
    hint.appendChild(document.createTextNode(left === session.round.total ? '這一句有 ' : '還有 '));
    hint.appendChild(el('strong', '', String(left)));
    hint.appendChild(document.createTextNode(' 個錯字，點點看是哪個字？'));
  }

  /* justFound：剛剛找到的那個字的位置，只有它播放出現動畫。 */
  function renderSentence(justFound) {
    var box = $('sentence');
    var round = session.round;
    box.textContent = '';
    box.classList.toggle('is-done', round.done);

    var unit = null;
    var unitHasChar = false;
    round.cells.forEach(function (cell, i) {
      var isPunct = G.isPunctuation(cell.shown);
      var isOpening = isPunct && OPENING_PUNCTUATION.indexOf(cell.shown) !== -1;
      if (!unit || (unitHasChar && (!isPunct || isOpening))) {
        unit = el('span', 'unit');
        unitHasChar = false;
        box.appendChild(unit);
      }
      if (isPunct) {
        unit.appendChild(el('span', 'punct', cell.shown));
        return;
      }
      var found = round.found[i];
      var btn = el('button', 'char' + (found ? ' is-right' : '') + (i === justFound ? ' is-new' : ''), found ? cell.answer : cell.shown);
      btn.type = 'button';
      btn.disabled = found || round.done;
      btn.addEventListener('click', function () { onPick(i, btn); });
      unit.appendChild(btn);
      unitHasChar = true;
    });
  }

  function setFeedback(text, kind) {
    var fb = $('feedback');
    fb.textContent = text;
    fb.className = 'feedback' + (kind ? ' is-' + kind : '');
  }

  function onPick(index, btn) {
    var result = G.pick(session.round, index);
    if (result === 'ignored') return;

    if (result === 'miss') {
      session.misses++;
      setFeedback('✗ 錯誤', 'wrong');
      btn.classList.remove('is-wrong');
      void btn.offsetWidth; /* 讓連續點同一個字時動畫能重播 */
      btn.classList.add('is-wrong');
      setTimeout(function () { btn.classList.remove('is-wrong'); }, WRONG_FLASH_MS);
      return;
    }

    renderSentence(index);
    renderHint();
    if (session.round.done) {
      setFeedback('○ 答對了！', 'right');
      nextTimer = setTimeout(nextQuestion, NEXT_DELAY_MS);
    } else {
      setFeedback('○ 找到了！', 'right');
    }
  }

  function nextQuestion() {
    session.index++;
    if (session.index < session.questions.length) {
      startQuestion();
      return;
    }
    $('end-summary').textContent = session.misses === 0
      ? '太厲害了，一次都沒有點錯！'
      : '這一回共點錯 ' + session.misses + ' 次，再練一次會更好。';
    show('end');
  }

  function goHome() {
    clearTimeout(nextTimer);
    session = null;
    show('home');
  }

  /* ---------- 下載考卷 ---------- */

  var sheetRange = null;
  var ANSWERS_PER_BLOCK = 10;

  function setMode(next) {
    mode = next;
    [['play', $('mode-play')], ['sheet', $('mode-sheet')]].forEach(function (pair) {
      pair[1].classList.toggle('is-active', pair[0] === mode);
      pair[1].setAttribute('aria-pressed', String(pair[0] === mode));
    });
    $('mode-hint').textContent = mode === 'sheet'
      ? '選一個範圍，產生可以列印或存成 PDF 的考卷。'
      : '選一個範圍開始練習。';
  }

  /* 直排時把連續的數字併成一格橫排（縱中橫），其餘文字照原樣。 */
  function appendVertical(parent, text) {
    String(text).split(/(\d+)/).forEach(function (part) {
      if (!part) return;
      if (/^\d+$/.test(part)) parent.appendChild(el('span', 'tcy', part));
      else parent.appendChild(document.createTextNode(part));
    });
  }

  function sheetBlock(className, text) {
    var node = el('div', className);
    if (text != null) appendVertical(node, text);
    return node;
  }

  function nameField(label, size) {
    var wrap = el('span', 'sheet-field', label + '：');
    var line = el('span', 'sheet-fill');
    line.style.inlineSize = size + 'em';
    wrap.appendChild(line);
    return wrap;
  }

  function sheetHeader(range, count) {
    var head = el('div', 'sheet-head');
    head.appendChild(sheetBlock('sheet-h1', '康軒國語　' + range.label));
    head.appendChild(sheetBlock('sheet-h1', '改錯字練習'));
    head.appendChild(sheetBlock('sheet-sub', '範圍：第' + range.from + '至' + range.to + '課　共' + count + '題'));
    var names = el('div', 'sheet-names');
    names.appendChild(nameField('班級', 4));
    names.appendChild(nameField('座號', 3));
    names.appendChild(nameField('姓名', 6));
    head.appendChild(names);
    head.appendChild(sheetBlock('sheet-note', '每個句子裡有一到三個同音的錯字。請把錯字圈起來，再把正確的字由上到下寫在句子左邊的（　）裡。'));
    return head;
  }

  function sheetQuestion(number, item) {
    /* 句子在右，作答括號另起一行排在句子左邊，由上到下一個錯字一個括號。 */
    var node = el('div', 'sheet-item');
    var sentence = el('div', 'sheet-q');
    sentence.appendChild(el('span', 'sheet-no tcy', String(number)));
    sentence.appendChild(document.createTextNode(item.text));
    node.appendChild(sentence);
    var blanks = el('div', 'sheet-blanks');
    for (var i = 0; i < item.blanks; i++) blanks.appendChild(el('span', 'sheet-blank', '（　　）'));
    node.appendChild(blanks);
    return node;
  }

  function sheetAnswer(number, item) {
    var node = el('span', 'sheet-answer');
    node.appendChild(el('span', 'sheet-no tcy', String(number)));
    node.appendChild(document.createTextNode(G.answerLine(item)));
    return node;
  }

  /*
   * 把區塊依序排進各頁的上半、下半；放不下就換到下一半或下一頁。
   * 以實際版面量測是否溢出，所以畫面必須已經顯示。
   */
  function sheetFlow(box) {
    var page = null;
    var half = null;
    function nextHalf() {
      if (page && half === page.upper) {
        half = page.lower;
        return;
      }
      var node = el('div', 'sheet-page');
      page = { upper: el('div', 'sheet-half'), lower: el('div', 'sheet-half') };
      node.appendChild(page.upper);
      node.appendChild(page.lower);
      box.appendChild(node);
      half = page.upper;
    }
    return {
      add: function (node) {
        if (!half) nextHalf();
        half.appendChild(node);
        if (half.scrollWidth > half.clientWidth + 1 && half.childNodes.length > 1) {
          half.removeChild(node);
          nextHalf();
          half.appendChild(node);
        }
      },
      newPage: function () {
        page = null;
        half = null;
      }
    };
  }

  function renderSheet() {
    var box = $('sheet-pages');
    box.textContent = '';
    box.style.zoom = '1';
    var count = Number($('sheet-count').value);
    var questions = G.pickQuestions(WC.QUESTIONS[sheetRange.id], count, $('sheet-shuffle').checked);
    var items = questions.map(G.sheetItem);

    var flow = sheetFlow(box);
    flow.add(sheetHeader(sheetRange, items.length));
    items.forEach(function (item, i) { flow.add(sheetQuestion(i + 1, item)); });
    if ($('sheet-answers').checked) {
      flow.newPage();
      flow.add(sheetBlock('sheet-h1', sheetRange.label + '　解答'));
      /* 解答接續排成一段一段，每段數題，節省版面。 */
      for (var start = 0; start < items.length; start += ANSWERS_PER_BLOCK) {
        var block = el('div', 'sheet-answers');
        items.slice(start, start + ANSWERS_PER_BLOCK).forEach(function (item, offset) {
          block.appendChild(sheetAnswer(start + offset + 1, item));
        });
        flow.add(block);
      }
    }
    fitSheetPreview();
  }

  /* 螢幕預覽時把整頁縮到畫面寬度；列印時由樣式表還原成實際大小。 */
  function fitSheetPreview() {
    var box = $('sheet-pages');
    var page = box.firstChild;
    if (!page) return;
    box.style.zoom = '1';
    var available = box.parentNode.clientWidth;
    box.style.zoom = String(Math.min(1, available / page.offsetWidth));
  }

  function openSheet(range) {
    sheetRange = range;
    $('sheet-title').textContent = range.label + '　改錯字考卷';
    show('sheet');
    renderSheet();
  }

  function printSheet() {
    var original = document.title;
    document.title = '康軒國語 ' + sheetRange.label + ' 改錯字練習';
    window.print();
    document.title = original;
  }

  /* 網址加上 #sheet=二上-期末 可以直接打開該範圍的考卷。 */
  function openFromHash() {
    var match = /^#sheet=(.+)$/.exec(decodeURIComponent(location.hash));
    if (!match) return;
    var range = G.ranges(WC.LESSONS).filter(function (r) { return r.id === match[1]; })[0];
    if (!range || !WC.QUESTIONS[range.id]) return;
    setMode('sheet');
    openSheet(range);
  }

  $('mode-play').addEventListener('click', function () { setMode('play'); });
  $('mode-sheet').addEventListener('click', function () { setMode('sheet'); });
  $('btn-sheet-home').addEventListener('click', goHome);
  $('btn-print').addEventListener('click', printSheet);
  ['sheet-count', 'sheet-shuffle', 'sheet-answers'].forEach(function (id) {
    $(id).addEventListener('change', renderSheet);
  });
  window.addEventListener('resize', function () {
    if (!screens.sheet.hidden) fitSheetPreview();
  });

  $('btn-home').addEventListener('click', goHome);
  $('btn-other').addEventListener('click', goHome);
  $('btn-again').addEventListener('click', function () { startRange(session.range); });

  renderHome();
  openFromHash();
})();
