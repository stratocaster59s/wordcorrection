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
  var screens = { home: $('screen-home'), play: $('screen-play'), end: $('screen-end') };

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
      btn.addEventListener('click', function () { startRange(range); });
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

  $('btn-home').addEventListener('click', goHome);
  $('btn-other').addEventListener('click', goHome);
  $('btn-again').addEventListener('click', function () { startRange(session.range); });

  renderHome();
})();
