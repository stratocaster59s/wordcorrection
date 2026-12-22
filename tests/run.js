/*
 * 測試進入點。可在 Node.js（node tests/run.js）或 macOS 內建的 JavaScriptCore
 * （jsc tests/run.js，於 repo 根目錄執行）下執行，兩者都不需要安裝任何套件。
 */
(function () {
  var root = typeof globalThis !== 'undefined' ? globalThis : this;
  var files = [
    'js/charset.js', 'js/homophones.js', 'js/exam-pairs.js', 'js/game.js',
    'js/questions/1b.js',
    'js/questions/2a.js', 'js/questions/2b.js',
    'js/questions/3a.js', 'js/questions/3b.js',
    'js/questions/4a.js', 'js/questions/4b.js',
    'js/questions/5a.js', 'js/questions/5b.js',
    'js/questions/6a.js', 'js/questions/6b.js'
  ];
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

  /* 每個範圍至少 50 題。 */
  var MIN_QUESTIONS = { '一下': 50 };
  var DEFAULT_MIN_QUESTIONS = 50;
  var RANGES = G.ranges(WC.LESSONS);

  /* ---------- 範圍 ---------- */

  test('ranges：一下到六下，每學期分成期中、期末兩個範圍', function () {
    eq(RANGES.length, 22);
    eq(RANGES[0].id, '一下-期中');
    eq(RANGES[RANGES.length - 1].id, '六下-期末');
    ok(!RANGES.some(function (r) { return r.book === '一上'; }), '一上不出題');
  });

  test('ranges：依課數對半分；課數是單數時期中多一課', function () {
    var byId = {};
    RANGES.forEach(function (r) { byId[r.id] = r; });
    eq([byId['二上-期中'].from, byId['二上-期中'].to], [1, 6]);
    eq([byId['二上-期末'].from, byId['二上-期末'].to], [7, 12]);
    eq([byId['六下-期中'].from, byId['六下-期中'].to], [1, 5]);
    eq([byId['六下-期末'].from, byId['六下-期末'].to], [6, 9]);
    eq(byId['二上-期末'].label, '二上 期末考');
  });

  /* ---------- 學過的字 ---------- */

  test('learnedBefore：二上第七課以前的習寫字包含一年級與二上 1–6 課', function () {
    var s = G.learnedBefore(WC.LESSONS, '二上', 7);
    ok(s.has('拍'), '一上第一課的「拍」');
    ok(s.has('慢'), '一下第十二課的「慢」');
    ok(s.has('意'), '二上第六課的「意」');
  });

  test('learnedBefore：不含該課以後的字，也不含只列為認讀字的字', function () {
    var s = G.learnedBefore(WC.LESSONS, '二上', 7);
    ok(!s.has('衣'), '二上第七課的「衣」');
    ok(!s.has('妙'), '二上第十二課的「妙」');
    ok(!s.has('柿'), '認讀字「柿」');
  });

  test('charSets：對字是到該範圍為止學過的習寫字，句子其他字不超出該範圍', function () {
    var sets = G.charSets(WC.LESSONS, { book: '二上', from: 7, to: 12 });
    ok(sets.right.has('衣') && sets.right.has('妙') && sets.right.has('意'), '對字：到二上第十二課為止');
    ok(!sets.right.has('裳'), '認讀字不能當對字');
    ok(sets.known.has('裳'), '認讀字可以出現在句子裡');
  });

  test('knownThrough：含該課為止的生字與認讀字，以及數字', function () {
    var s = G.knownThrough(WC.LESSONS, '二上', 8);
    ok(s.has('裳') && s.has('熊') && s.has('渴') && s.has('拍') && s.has('三'));
    ok(!s.has('象'), '二上第九課的「象」');
  });

  /* ---------- 同音字 ---------- */

  test('areHomophones：注音與聲調都相同才算，順序不拘', function () {
    ok(G.areHomophones('在', '再', WC.HOMOPHONES), '在／再');
    ok(G.areHomophones('再', '在', WC.HOMOPHONES), '順序對調');
    ok(G.areHomophones('的', '得', WC.HOMOPHONES), '助詞 的／得');
    ok(!G.areHomophones('多', '都', WC.HOMOPHONES), '多／都 讀音不同');
    ok(!G.areHomophones('船', '穿', WC.HOMOPHONES), '船／穿 聲調不同');
    ok(!G.areHomophones('大', '太', WC.HOMOPHONES), '大／太 只是形近');
    ok(!G.areHomophones('在', '在', WC.HOMOPHONES), '同一個字不算');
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

  test('shuffle：不改動原陣列，內容相同、順序由亂數決定', function () {
    var src = [1, 2, 3, 4, 5];
    var seq = [0.9, 0.1, 0.5, 0.3];
    var i = 0;
    var result = G.shuffle(src, function () { return seq[i++ % seq.length]; });
    eq(src, [1, 2, 3, 4, 5], '原陣列');
    eq(result.slice().sort(), [1, 2, 3, 4, 5], '內容');
    eq(result, [3, 4, 2, 1, 5], '固定亂數下的順序');
  });

  /* ---------- 考卷 ---------- */

  test('sheetItem：考卷上印出含錯字的句子，每個錯字一個作答括號', function () {
    var item = G.sheetItem('我{再|在}家{理|裡}。');
    eq(item.text, '我再家理。');
    eq(item.blanks, 2);
    eq(Object.keys(item), ['text', 'blanks'], '考卷不印解答');
  });

  test('pickQuestions：題數不足時全部都出，否則取指定題數，可選擇是否打亂', function () {
    var src = ['a', 'b', 'c', 'd'];
    eq(G.pickQuestions(src, 0, false), ['a', 'b', 'c', 'd'], '0 代表全部');
    eq(G.pickQuestions(src, 2, false), ['a', 'b']);
    eq(G.pickQuestions(src, 9, false), ['a', 'b', 'c', 'd']);
    var shuffled = G.pickQuestions(src, 3, true, function () { return 0; });
    eq(shuffled.length, 3);
    eq(src, ['a', 'b', 'c', 'd'], '不改動原陣列');
  });

  /* ---------- 題庫檢核 ---------- */

  test('validateQuestion：能抓出不合規定的題目', function () {
    var sets = G.charSets(WC.LESSONS, { book: '二上', from: 7, to: 12 });
    var check = function (m) { return G.validateQuestion(m, sets, WC.HOMOPHONES, WC.EXAM_PAIRS); };
    eq(check('國王的新衣{福|服}。'), [], '對字「服」是這個範圍新學的字，可以考');
    eq(check('大家一起運{洞|動}。'), [], '錯字「洞」二下才學，但只要同音就可以當錯字');
    ok(check('大象在山{動|洞}裡。').length > 0, '對字「洞」二下才學，不能考');
    ok(check('小熊{再|在}{挖}洞。').length > 0, '格式錯誤');
    ok(check('國王{再|在}{加|家}{理|裡}{完|玩}。').length > 0, '超過三個錯字');
    ok(check('國王在家。').length > 0, '沒有錯字');
    ok(check('恐龍{再|在}家。').length > 0, '「恐龍」到這個範圍為止還沒學');
    ok(check('國王很{太|大}。').length > 0, '「太」「大」不同音，考卷也沒這樣考');
    eq(check('黑皮{生|伸}出翅膀。'), [], '「生／伸」不同音，但考卷考過，列在考卷組合表');
    ok(check('先{伸|生}走了。').length > 0, '考卷組合表有方向：考過「伸」寫成「生」，不代表「生」可以寫成「伸」');
    eq(check('國王{再|在}家。'), []);
  });

  test('題庫：每個範圍都有足夠的題目，而且沒有不存在的範圍', function () {
    var ids = RANGES.map(function (r) { return r.id; });
    var short = RANGES.filter(function (r) {
      return !WC.QUESTIONS[r.id] || WC.QUESTIONS[r.id].length < (MIN_QUESTIONS[r.book] || DEFAULT_MIN_QUESTIONS);
    }).map(function (r) { return r.id + '（' + (WC.QUESTIONS[r.id] || []).length + ' 題）'; });
    eq(short, [], '題數不足的範圍');
    eq(Object.keys(WC.QUESTIONS).filter(function (k) { return ids.indexOf(k) === -1; }), [], '多出來的範圍');
  });

  test('題庫：每題 1–3 個錯字；對字是到該範圍為止學過的字，錯字和對字同音', function () {
    var problems = [];
    RANGES.forEach(function (r) {
      var sets = G.charSets(WC.LESSONS, r);
      (WC.QUESTIONS[r.id] || []).forEach(function (markup, i) {
        G.validateQuestion(markup, sets, WC.HOMOPHONES, WC.EXAM_PAIRS).forEach(function (p) {
          problems.push(r.id + ' 第 ' + (i + 1) + ' 題「' + markup + '」：' + p);
        });
      });
    });
    ok(problems.length === 0, problems.length + ' 個問題\n    ' + problems.join('\n    '));
  });

  test('同音字表：採用臺灣讀音（署、曙讀ㄕㄨˋ，誼讀ㄧˋ，咳讀ㄎㄜˊ，蔭讀ㄧㄣˋ）', function () {
    ok(!G.areHomophones('署', '暑', WC.HOMOPHONES), '署和暑不同音');
    ok(!G.areHomophones('曙', '鼠', WC.HOMOPHONES), '曙和鼠不同音');
    ok(G.areHomophones('署', '樹', WC.HOMOPHONES), '署和樹同音');
    ok(!G.areHomophones('誼', '移', WC.HOMOPHONES), '誼和移不同音');
    ok(G.areHomophones('誼', '意', WC.HOMOPHONES), '誼和意同音');
    ok(G.areHomophones('咳', '殼', WC.HOMOPHONES), '咳和殼同音');
    ok(!G.areHomophones('蔭', '音', WC.HOMOPHONES), '蔭和音不同音');
  });

  function rangeNewChars(range) {
    var set = {};
    WC.LESSONS.forEach(function (l) {
      if (l.book === range.book && l.lesson >= range.from && l.lesson <= range.to) {
        Array.from(l.chars).forEach(function (c) { set[c] = true; });
      }
    });
    return set;
  }

  function errorAnswers(markup) {
    return G.parseQuestion(markup).cells
      .filter(function (c) { return c.isError; })
      .map(function (c) { return c.answer; });
  }

  test('題庫：每題至少考一個當次範圍的生字，考舊字的錯字最多一個', function () {
    var problems = [];
    G.ranges(WC.LESSONS).forEach(function (r) {
      var fresh = rangeNewChars(r);
      (WC.QUESTIONS[r.id] || []).forEach(function (m) {
        var answers = errorAnswers(m);
        var hits = answers.filter(function (a) { return fresh[a]; }).length;
        if (hits === 0) problems.push(r.id + '「' + m + '」沒有考當次生字');
        if (answers.length - hits > 1) problems.push(r.id + '「' + m + '」考舊字的錯字超過一個');
      });
    });
    ok(problems.length === 0, problems.length + ' 個問題，例如\n    ' + problems.slice(0, 5).join('\n    '));
  });

  test('題庫：每個範圍至少七成的當次生字出過題，全部範圍合計至少八成五', function () {
    var low = [], all = 0, covered = 0;
    G.ranges(WC.LESSONS).forEach(function (r) {
      var fresh = rangeNewChars(r), tested = {};
      (WC.QUESTIONS[r.id] || []).forEach(function (m) {
        errorAnswers(m).forEach(function (a) { if (fresh[a]) tested[a] = true; });
      });
      var total = Object.keys(fresh).length, hit = Object.keys(tested).length;
      all += total;
      covered += hit;
      if (hit / total < 0.7) low.push(r.id + ' ' + Math.round(hit * 100 / total) + '%');
    });
    ok(low.length === 0, low.join('、'));
    ok(covered / all >= 0.85, '合計只有 ' + Math.round(covered * 100 / all) + '%');
  });

  test('題庫：只有一個錯字的題目，句子至少八個字', function () {
    var short = [];
    Object.keys(WC.QUESTIONS).forEach(function (id) {
      WC.QUESTIONS[id].forEach(function (m) {
        var q = G.parseQuestion(m);
        var length = q.cells.filter(function (c) { return !G.isPunctuation(c.answer); }).length;
        if (q.errorCount === 1 && length < 8) short.push(id + '「' + m + '」');
      });
    });
    ok(short.length === 0, short.length + ' 題太短，例如 ' + short.slice(0, 3).join('、'));
  });

  test('題庫：兩個以上錯字的題目至少占八成', function () {
    var total = 0, multi = 0;
    Object.keys(WC.QUESTIONS).forEach(function (id) {
      WC.QUESTIONS[id].forEach(function (m) {
        total++;
        if (G.parseQuestion(m).errorCount >= 2) multi++;
      });
    });
    ok(multi / total >= 0.8, '目前只有 ' + Math.round(multi * 100 / total) + '%');
  });

  test('題庫：沒有重複的題目', function () {
    var seen = {};
    Object.keys(WC.QUESTIONS).forEach(function (id) {
      WC.QUESTIONS[id].forEach(function (m) {
        ok(!seen[m], '重複：' + m);
        seen[m] = true;
      });
    });
  });

  test('考卷組合表：每一筆是「對字＋錯字」兩個字，而且不和同音字表重複', function () {
    var bad = WC.EXAM_PAIRS.filter(function (p) {
      var c = Array.from(p);
      return c.length !== 2 || c[0] === c[1] || G.areHomophones(c[0], c[1], WC.HOMOPHONES);
    });
    eq(bad, []);
  });

  test('同音字表：每組至少有一個課本生字，同一個字只出現在一組', function () {
    var textbook = new Set(), seen = {}, bad = [];
    WC.LESSONS.forEach(function (l) { Array.from(l.chars).forEach(function (c) { textbook.add(c); }); });
    Object.keys(WC.HOMOPHONES).forEach(function (k) {
      var group = Array.from(WC.HOMOPHONES[k]);
      if (group.length < 2) bad.push(k + ' 只有一個字');
      if (!group.some(function (c) { return textbook.has(c); })) bad.push(k + ' 沒有課本生字');
      if (k === '˙ㄉㄜ') return; // 助詞「的、得、地」另成一組，得、地本來的讀音各有一組
      group.forEach(function (c) {
        if (seen[c]) bad.push(c + ' 同時在 ' + seen[c] + ' 和 ' + k);
        seen[c] = k;
      });
    });
    eq(bad, []);
  });

  test('同音字表：收了課本以外的字，讓「很、菜、夢」這類生字也能出題', function () {
    ok(G.areHomophones('狠', '很', WC.HOMOPHONES), '狠／很');
    ok(G.areHomophones('蔡', '菜', WC.HOMOPHONES), '蔡／菜');
    ok(G.areHomophones('孟', '夢', WC.HOMOPHONES), '孟／夢');
  });

  out('Tests: ' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) {
    failures.forEach(function (f) { out('FAIL ' + f); });
    throw new Error(failures.length + ' test(s) failed');
  }
})();
