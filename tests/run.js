/*
 * 測試進入點。可在 Node.js（node tests/run.js）或 macOS 內建的 JavaScriptCore
 * （jsc tests/run.js，於 repo 根目錄執行）下執行，兩者都不需要安裝任何套件。
 */
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : this;
  var files = ['js/charset.js', 'js/confusables.js', 'js/game.js', 'js/questions.js'];
  var isNode = typeof require === 'function' && typeof module !== 'undefined';
  var out = typeof console !== 'undefined' ? function (s) { console.log(s); } : print;

  files.forEach(function (f) {
    if (isNode) require(require('path').join(__dirname, '..', f));
    else load(f);
  });

  var WC = root.WC;
  var G = WC.game;
  var passed = 0;
  var failures = [];

  function test(name, fn) {
    try { fn(); passed++; } catch (e) { failures.push(name + '\n    ' + (e && e.message ? e.message : e)); }
  }
  function eq(actual, expected, label) {
    var a = JSON.stringify(actual), b = JSON.stringify(expected);
    if (a !== b) throw new Error((label ? label + ': ' : '') + 'expected ' + b + ' but got ' + a);
  }
  function ok(cond, label) { if (!cond) throw new Error(label || 'assertion failed'); }
  function throws(fn, label) {
    var threw = false;
    try { fn(); } catch (e) { threw = true; }
    if (!threw) throw new Error((label || 'expected') + ' to throw');
  }

  var TARGET = [7, 8, 9, 10, 11, 12];
  var BOOK = '二上';

  /* ---------- 學過的字 ---------- */

  test('learnedBefore：第七課以前的習寫字包含一年級與二上 1–6 課', function () {
    var s = G.learnedBefore(WC.LESSONS, BOOK, 7);
    ok(s.has('拍'), '一上第一課的「拍」');
    ok(s.has('慢'), '一下第十二課的「慢」');
    ok(s.has('意'), '二上第六課的「意」');
    ok(s.has('聲'), '二上第四課的「聲」');
  });

  test('learnedBefore：不含第七課以後的字，也不含只列為認讀字的字', function () {
    var s = G.learnedBefore(WC.LESSONS, BOOK, 7);
    ok(!s.has('衣'), '第七課的「衣」');
    ok(!s.has('妙'), '第十二課的「妙」');
    ok(!s.has('矮'), '認讀字「矮」');
    ok(!s.has('柿'), '認讀字「柿」');
  });

  test('knownThrough：含該課為止的生字與認讀字', function () {
    var s = G.knownThrough(WC.LESSONS, BOOK, 8);
    ok(s.has('裳') && s.has('熊') && s.has('渴') && s.has('拍'));
    ok(!s.has('象'), '第九課的「象」');
  });

  /* ---------- 題目解析 ---------- */

  test('parseQuestion：把 {錯|對} 轉成逐字資料', function () {
    var q = G.parseQuestion('我{再|在}家。');
    eq(q.cells.map(function (c) { return c.shown; }).join(''), '我再家。');
    eq(q.cells.map(function (c) { return c.answer; }).join(''), '我在家。');
    eq(q.cells.map(function (c) { return c.isError; }), [false, true, false, false]);
    eq(q.errorCount, 1);
  });

  test('parseQuestion：格式錯誤時丟出例外', function () {
    throws(function () { G.parseQuestion('我{在|在}家'); }, '錯字與對字相同');
    throws(function () { G.parseQuestion('我{再在|在}家'); }, '一次多個字');
    throws(function () { G.parseQuestion('我{再|在家'); }, '缺少右括號');
    throws(function () { G.parseQuestion('我{再}家'); }, '缺少對字');
  });

  /* ---------- 作答 ---------- */

  test('pick：點到錯字會顯示正確的字', function () {
    var r = G.newRound(G.parseQuestion('我{再|在}家{理|裡}。'));
    eq(G.pick(r, 1), 'hit');
    eq(G.display(r), '我在家理。');
    eq(r.done, false);
    eq(G.remaining(r), 1);
  });

  test('pick：點到不是錯字的字只算答錯，畫面不變', function () {
    var r = G.newRound(G.parseQuestion('我{再|在}家。'));
    eq(G.pick(r, 0), 'miss');
    eq(G.display(r), '我再家。');
    eq(r.misses, 1);
    eq(r.done, false);
  });

  test('pick：標點符號不能點，已找到的字再點一次也不計分', function () {
    var r = G.newRound(G.parseQuestion('我{再|在}家{理|裡}。'));
    eq(G.pick(r, 4), 'ignored');
    eq(G.pick(r, 1), 'hit');
    eq(G.pick(r, 1), 'ignored');
    eq(r.misses, 0);
  });

  test('pick：所有錯字都找到後，這一題完成', function () {
    var r = G.newRound(G.parseQuestion('我{再|在}家{理|裡}。'));
    G.pick(r, 1);
    eq(r.done, false);
    G.pick(r, 3);
    eq(r.done, true);
    eq(G.display(r), '我在家裡。');
    eq(G.pick(r, 0), 'ignored', '完成後不再接受點選');
  });

  /* ---------- 題庫檢核 ---------- */

  test('題庫：第 7–12 課每課至少 8 題', function () {
    TARGET.forEach(function (n) {
      var list = WC.QUESTIONS[n];
      ok(list && list.length >= 8, '第 ' + n + ' 課題數不足');
    });
  });

  test('題庫：每題 1–3 個錯字；對字與錯字都是第七課以前學過的習寫字，而且同音或形近', function () {
    var allowed = G.learnedBefore(WC.LESSONS, BOOK, 7);
    var problems = [];
    TARGET.forEach(function (n) {
      var known = G.knownThrough(WC.LESSONS, BOOK, n);
      WC.QUESTIONS[n].forEach(function (markup, i) {
        G.validateQuestion(markup, allowed, known, WC.CONFUSABLE).forEach(function (p) {
          problems.push('第 ' + n + ' 課第 ' + (i + 1) + ' 題「' + markup + '」：' + p);
        });
      });
    });
    ok(problems.length === 0, '\n    ' + problems.join('\n    '));
  });

  test('validateQuestion：能抓出不合規定的題目', function () {
    var allowed = G.learnedBefore(WC.LESSONS, BOOK, 7);
    var known = G.knownThrough(WC.LESSONS, BOOK, 7);
    ok(G.validateQuestion('國王的新{依|衣}裳。', allowed, known).length > 0, '對字「衣」是第七課的字');
    ok(G.validateQuestion('國王{再|在}{加|家}{理|裡}{完|玩}。', allowed, known).length > 0, '超過三個錯字');
    ok(G.validateQuestion('國王在家。', allowed, known).length > 0, '沒有錯字');
    ok(G.validateQuestion('國王{都|多}。', allowed, known, WC.CONFUSABLE).length > 0, '「都」「多」不同音也不形近');
    eq(G.validateQuestion('國王{再|在}家。', allowed, known, WC.CONFUSABLE), []);
    ok(G.validateQuestion('大象{再|在}家。', allowed, known).length > 0, '「象」第七課還沒學');
    eq(G.validateQuestion('國王{再|在}家。', allowed, known), []);
  });

  test('areConfusable：同音（含聲調）或形近才算，順序不拘', function () {
    ok(G.areConfusable('在', '再', WC.CONFUSABLE), '在／再 同音');
    ok(G.areConfusable('再', '在', WC.CONFUSABLE), '順序對調');
    ok(G.areConfusable('大', '太', WC.CONFUSABLE), '大／太 形近');
    ok(G.areConfusable('弟', '地', WC.CONFUSABLE), '同一組裡的任兩個字');
    ok(!G.areConfusable('多', '都', WC.CONFUSABLE), '多／都 讀音不同');
    ok(!G.areConfusable('船', '穿', WC.CONFUSABLE), '船／穿 聲調不同');
    ok(!G.areConfusable('在', '在', WC.CONFUSABLE), '同一個字不算');
  });

  test('易混字表：只收第七課以前學過的習寫字', function () {
    var allowed = G.learnedBefore(WC.LESSONS, BOOK, 7);
    var strays = [];
    WC.CONFUSABLE.sameSound.concat(WC.CONFUSABLE.lookAlike).forEach(function (group) {
      Array.from(group).forEach(function (c) { if (!allowed.has(c)) strays.push(group + ' 的「' + c + '」'); });
    });
    eq(strays, []);
  });

  test('題庫：沒有重複的題目', function () {
    var seen = {};
    TARGET.forEach(function (n) {
      WC.QUESTIONS[n].forEach(function (m) {
        ok(!seen[m], '重複：' + m);
        seen[m] = true;
      });
    });
  });

  out('Tests: ' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) {
    failures.forEach(function (f) { out('FAIL ' + f); });
    throw new Error(failures.length + ' test(s) failed');
  }
})();
