/*
 * 改錯字練習的核心邏輯：不碰 DOM，瀏覽器與測試共用同一份。
 *
 * 題目寫法：在句子裡用 {錯|對} 標出錯字，例如「我{再|在}家。」
 * 畫面上顯示「我再家。」，點到「再」就換成「在」。
 */
(function (root) {
  var WC = (root.WC = root.WC || {});

  var PUNCTUATION = '，。！？：；、「」『』（）…—‧';

  /* 數字在課本的語詞中出現（一個、一起），但沒有列為生字，視為已學。 */
  var ALWAYS_KNOWN = '一二三四五六七八九十';

  var BOOK_ORDER = ['一上', '一下', '二上', '二下', '三上', '三下', '四上', '四下', '五上', '五下', '六上', '六下'];

  /* 一上的字太少，湊不出同音字，從一下開始出題。 */
  var FIRST_BOOK_WITH_QUESTIONS = '一下';

  function isPunctuation(ch) {
    return PUNCTUATION.indexOf(ch) !== -1;
  }

  /* 課次在整套課本裡的先後順序，用來比較「在某一課以前」。 */
  function position(book, lesson) {
    var b = BOOK_ORDER.indexOf(book);
    if (b === -1) throw new Error('不認得的冊別：' + book);
    return b * 100 + lesson;
  }

  function collect(lessons, limit, inclusive, withUnwritten) {
    var set = new Set();
    lessons.forEach(function (l) {
      var p = position(l.book, l.lesson);
      if (p < limit || (inclusive && p === limit)) {
        Array.from(l.chars).forEach(function (c) { set.add(c); });
        if (withUnwritten) {
          Array.from(l.readOnly + l.words.join('')).forEach(function (c) { set.add(c); });
        }
      }
    });
    return set;
  }

  /* 在指定課次「以前」學過的習寫字（不含該課，也不含只認讀、不習寫的字）。 */
  function learnedBefore(lessons, book, lesson) {
    return collect(lessons, position(book, lesson), false, false);
  }

  /* 到指定課次「為止」看過的字：含該課，也含認讀字與課文語詞裡出現的字。 */
  function knownThrough(lessons, book, lesson) {
    var set = collect(lessons, position(book, lesson), true, true);
    Array.from(ALWAYS_KNOWN).forEach(function (c) { set.add(c); });
    return set;
  }

  /*
   * 出題範圍：每學期依課數對半分成期中、期末（課數是單數時期中多一課）。
   * 回傳 [{ id, book, part, label, from, to }]，from/to 是課次。
   */
  function ranges(lessons) {
    var counts = {};
    lessons.forEach(function (l) { counts[l.book] = Math.max(counts[l.book] || 0, l.lesson); });
    var list = [];
    BOOK_ORDER.slice(BOOK_ORDER.indexOf(FIRST_BOOK_WITH_QUESTIONS)).forEach(function (book) {
      var total = counts[book];
      if (!total) return;
      var half = Math.ceil(total / 2);
      [['期中', 1, half], ['期末', half + 1, total]].forEach(function (p) {
        list.push({ id: book + '-' + p[0], book: book, part: p[0], label: book + ' ' + p[0] + '考', from: p[1], to: p[2] });
      });
    });
    return list;
  }

  /* 洗牌（Fisher–Yates）。random 預設為 Math.random，測試時可換成固定的亂數。 */
  function shuffle(list, random) {
    var rand = random || Math.random;
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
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

  /* 兩個字是否同音：在同音字表的同一組裡（注音與聲調都相同）。 */
  function areHomophones(a, b, homophones) {
    if (a === b) return false;
    return Object.keys(homophones).some(function (zhuyin) {
      var group = homophones[zhuyin];
      return group.indexOf(a) !== -1 && group.indexOf(b) !== -1;
    });
  }

  /*
   * 一個範圍的兩組字：
   *   right  可以當對字的字：到這個範圍為止學過的習寫字（含這次新學的）
   *   known  可以出現在句子裡的字：到這個範圍為止看過的字
   * 錯字比照學校段考，只要和對字同音即可，不必是學過的字。
   */
  function charSets(lessons, range) {
    return {
      right: collect(lessons, position(range.book, range.to), true, false),
      known: knownThrough(lessons, range.book, range.to)
    };
  }

  /*
   * 檢查一題是否符合出題規定，回傳問題清單（空陣列代表沒問題）。
   *   sets        charSets() 的結果
   *   homophones  同音字表：錯字和對字要同音
   *   examPairs   考卷組合表（可省略）：不同音但學校考卷考過的「對字＋錯字」
   */
  function validateQuestion(markup, sets, homophones, examPairs) {
    var q;
    try { q = parseQuestion(markup); } catch (e) { return [e.message]; }
    var problems = [];
    if (q.errorCount < 1) problems.push('沒有錯字');
    if (q.errorCount > 3) problems.push('錯字超過三個（' + q.errorCount + ' 個）');
    q.cells.forEach(function (c) {
      if (c.isError) {
        if (!sets.right.has(c.answer)) problems.push('對字「' + c.answer + '」到這個範圍為止還沒學過');
        var attested = (examPairs || []).indexOf(c.answer + c.shown) !== -1;
        if (!attested && !areHomophones(c.shown, c.answer, homophones)) {
          problems.push('「' + c.shown + '」和「' + c.answer + '」不同音，也不在考卷組合表裡');
        }
      } else if (!isPunctuation(c.answer) && !sets.known.has(c.answer)) {
        problems.push('「' + c.answer + '」到這個範圍為止還沒學過');
      }
    });
    return problems;
  }

  /* ---------- 考卷（下載模式） ---------- */

  /* 一題印在考卷上的資料：含錯字的句子、作答括號數、解答。 */
  function sheetItem(markup) {
    var q = parseQuestion(markup);
    var errors = q.cells.filter(function (c) { return c.isError; });
    return {
      text: q.cells.map(function (c) { return c.shown; }).join(''),
      blanks: errors.length,
      answers: errors.map(function (c) { return { wrong: c.shown, right: c.answer }; })
    };
  }

  /* 解答的寫法：錯→對，多個錯字用頓號隔開。 */
  function answerLine(item) {
    return item.answers.map(function (a) { return a.wrong + '→' + a.right; }).join('、');
  }

  /* 從題庫取題：count 為 0 代表全部；randomize 為真時先打亂。 */
  function pickQuestions(list, count, randomize, random) {
    var pool = randomize ? shuffle(list, random) : list.slice();
    return count > 0 ? pool.slice(0, count) : pool;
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
    ranges: ranges,
    shuffle: shuffle,
    areHomophones: areHomophones,
    charSets: charSets,
    sheetItem: sheetItem,
    answerLine: answerLine,
    pickQuestions: pickQuestions,
    validateQuestion: validateQuestion
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
