/*
 * 改錯字練習的核心邏輯：不碰 DOM，瀏覽器與測試共用同一份。
 *
 * 題目寫法：在句子裡用 {錯|對} 標出錯字，例如「我{再|在}家。」
 * 畫面上顯示「我再家。」，點到「再」就換成「在」。
 */
(function (root) {
  var WC = (root.WC = root.WC || {});

  var PUNCTUATION = '，。！？：；、「」『』（）…—';

  /* 「一」在教育百科各課語詞中出現（一個、一起），但沒有列為生字，視為已學。 */
  var ALWAYS_KNOWN = '一';

  var BOOK_ORDER = ['一上', '一下', '二上'];

  function isPunctuation(ch) {
    return PUNCTUATION.indexOf(ch) !== -1;
  }

  /* 課次在整套課本裡的先後順序，用來比較「在某一課以前」。 */
  function position(book, lesson) {
    var b = BOOK_ORDER.indexOf(book);
    if (b === -1) throw new Error('不認得的冊別：' + book);
    return b * 100 + lesson;
  }

  function collect(lessons, limit, inclusive, withReadOnly) {
    var set = new Set();
    lessons.forEach(function (l) {
      var p = position(l.book, l.lesson);
      if (p < limit || (inclusive && p === limit)) {
        Array.from(l.chars).forEach(function (c) { set.add(c); });
        if (withReadOnly) Array.from(l.readOnly).forEach(function (c) { set.add(c); });
      }
    });
    return set;
  }

  /* 在指定課次「以前」學過的習寫字（不含該課，也不含認讀字）。 */
  function learnedBefore(lessons, book, lesson) {
    return collect(lessons, position(book, lesson), false, false);
  }

  /* 到指定課次「為止」看過的字（含該課，含認讀字）。 */
  function knownThrough(lessons, book, lesson) {
    var set = collect(lessons, position(book, lesson), true, true);
    Array.from(ALWAYS_KNOWN).forEach(function (c) { set.add(c); });
    return set;
  }

  function parseQuestion(markup) {
    var chars = Array.from(markup);
    var cells = [];
    var errorCount = 0;
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (ch === '}' || ch === '|') throw new Error('題目格式錯誤：多出「' + ch + '」');
      if (ch !== '{') {
        cells.push({ shown: ch, answer: ch, isError: false });
        continue;
      }
      var wrong = chars[i + 1], bar = chars[i + 2], right = chars[i + 3], close = chars[i + 4];
      if (bar !== '|' || close !== '}' || !wrong || !right || '{|}'.indexOf(wrong) !== -1 || '{|}'.indexOf(right) !== -1) {
        throw new Error('題目格式錯誤：錯字要寫成 {錯|對}，一次一個字');
      }
      if (wrong === right) throw new Error('題目格式錯誤：錯字和對字相同「' + wrong + '」');
      cells.push({ shown: wrong, answer: right, isError: true });
      errorCount++;
      i += 4;
    }
    return { cells: cells, errorCount: errorCount };
  }

  function newRound(question) {
    return {
      cells: question.cells,
      found: question.cells.map(function () { return false; }),
      total: question.errorCount,
      misses: 0,
      done: question.errorCount === 0
    };
  }

  function remaining(round) {
    return round.total - round.found.filter(Boolean).length;
  }

  /*
   * 點第 index 個字。回傳：
   *   'hit'     點到錯字（之後顯示正確的字）
   *   'miss'    點到不是錯字的字
   *   'ignored' 標點、已找到的字，或這一題已經完成
   */
  function pick(round, index) {
    var cell = round.cells[index];
    if (!cell || round.done || round.found[index] || isPunctuation(cell.shown)) return 'ignored';
    if (!cell.isError) {
      round.misses++;
      return 'miss';
    }
    round.found[index] = true;
    if (remaining(round) === 0) round.done = true;
    return 'hit';
  }

  /* 目前畫面上的句子：找到的錯字顯示正確的字，其餘照原樣。 */
  function display(round) {
    return round.cells.map(function (c, i) { return round.found[i] ? c.answer : c.shown; }).join('');
  }

  /* 兩個字是否在易混字表的同一組裡（同音或形近）。 */
  function areConfusable(a, b, table) {
    if (a === b) return false;
    return table.sameSound.concat(table.lookAlike).some(function (group) {
      return group.indexOf(a) !== -1 && group.indexOf(b) !== -1;
    });
  }

  /*
   * 檢查一題是否符合出題規定，回傳問題清單（空陣列代表沒問題）。
   * 有傳易混字表 table 時，另外檢查錯字和對字是否同音或形近。
   */
  function validateQuestion(markup, allowed, known, table) {
    var q;
    try { q = parseQuestion(markup); } catch (e) { return [e.message]; }
    var problems = [];
    if (q.errorCount < 1) problems.push('沒有錯字');
    if (q.errorCount > 3) problems.push('錯字超過三個（' + q.errorCount + ' 個）');
    q.cells.forEach(function (c) {
      if (c.isError) {
        if (!allowed.has(c.shown)) problems.push('錯字「' + c.shown + '」不是第七課以前學過的字');
        if (!allowed.has(c.answer)) problems.push('對字「' + c.answer + '」不是第七課以前學過的字');
        if (table && !areConfusable(c.shown, c.answer, table)) {
          problems.push('「' + c.shown + '」和「' + c.answer + '」不同音也不形近（不在易混字表裡）');
        }
      } else if (!isPunctuation(c.answer) && !known.has(c.answer)) {
        problems.push('「' + c.answer + '」到這一課為止還沒學過');
      }
    });
    return problems;
  }

  WC.game = {
    isPunctuation: isPunctuation,
    learnedBefore: learnedBefore,
    knownThrough: knownThrough,
    parseQuestion: parseQuestion,
    newRound: newRound,
    remaining: remaining,
    pick: pick,
    display: display,
    areConfusable: areConfusable,
    validateQuestion: validateQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
