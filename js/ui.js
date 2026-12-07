/* واجهة اللعب: تعمل على اللمس ولوحة المفاتيح، بلا مكتبات خارجية. */
(function () {
  'use strict';
  var E = window.LaabEngine;
  var iso = function (s) { return '\u2068' + s + '\u2069'; };   // عزل الأرقام واللاتيني داخل العربية

  function el(tag, cls, txt) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  /* ================= الطاولة ================= */
  var ROWS = [[12, 13, 14, 15, 16, 17], [18, 19, 20, 21, 22, 23], [6, 7, 8, 9, 10, 11], [0, 1, 2, 3, 4, 5]];

  function initTaawla(root) {
    var board = root.querySelector('[data-board]');
    var diceBox = root.querySelector('[data-dice]');
    var movesBox = root.querySelector('[data-moves]');
    var statusBox = root.querySelector('[data-status]');
    var offBox = root.querySelector('[data-off]');
    var rollBtn = root.querySelector('[data-roll]');
    var newBtn = root.querySelector('[data-new]');
    var flipBtn = root.querySelector('[data-flip]');

    var levelBtn = root.querySelector('[data-level]');
    var level = 1;
    var g = E.newGame(), dice = [], remaining = [], selected = null, busy = false;

    function label(m) {
      if (m.from === 'bar') return 'من البار إلى ' + iso(m.to + 1);
      if (m.to === 'off') return 'خروج من ' + iso(m.from + 1);
      return 'من ' + iso(m.from + 1) + ' إلى ' + iso(m.to + 1);
    }

    function legal() {
      if (!remaining.length) return { moves: [], best: 0, any: false };
      return E.legalFirstMoves(g, g.turn, remaining);
    }

    function draw() {
      board.textContent = '';
      ROWS.forEach(function (row) {
        row.forEach(function (idx) {
          var v = g.points[idx], side = v > 0 ? 'w' : (v < 0 ? 'b' : null);
          var b = el('button', 'point' + (side ? ' has-' + side : ''));
          b.type = 'button';
          b.setAttribute('data-idx', idx);
          b.setAttribute('aria-label', 'نقطة ' + (idx + 1) + (v ? '، ' + Math.abs(v) + (side === 'w' ? ' أبيض' : ' أسود') : '، فارغة'));
          var num = el('span', 'pnum', String(idx + 1));
          b.appendChild(num);
          var stack = el('span', 'stack');
          var n = Math.min(Math.abs(v), 5);
          for (var i = 0; i < n; i++) stack.appendChild(el('span', 'chk'));
          if (Math.abs(v) > 5) stack.appendChild(el('span', 'more', iso('+' + (Math.abs(v) - 5))));
          b.appendChild(stack);
          if (selected != null && selected === idx) b.classList.add('sel');
          board.appendChild(b);
        });
      });
      var L = legal();
      board.querySelectorAll('.point').forEach(function (b) {
        var idx = +b.getAttribute('data-idx');
        var isDest = L.moves.some(function (m) { return m.to === idx; });
        if (isDest) b.classList.add('dest');
        if (selected != null && selected === idx) b.classList.add('sel');
      });

      diceBox.textContent = '';
      if (!dice.length) diceBox.appendChild(el('span', 'hint', 'ارمِ النرد لتبدأ'));
      dice.forEach(function (d) { diceBox.appendChild(el('span', 'die', String(d))); });
      if (remaining.length && dice.length > remaining.length) {
        diceBox.appendChild(el('span', 'hint', 'متبقٍ ' + iso(String(remaining.length))));
      }

      movesBox.textContent = '';
      L.moves.forEach(function (m) {
        var b = el('button', 'movebtn', label(m));
        b.type = 'button';
        b.addEventListener('click', function () { play(m); });
        movesBox.appendChild(b);
      });

      offBox.textContent = 'خارج اللوحة: أنت ' + iso(String(g.off.w)) + '، الخصم ' + iso(String(g.off.b)) + '. على البار: أنت ' + iso(String(g.bar.w)) + '، الخصم ' + iso(String(g.bar.b)) + '.';
      var w = E.winner(g);
      if (w) statusBox.textContent = w === 'w' ? 'فزت. كل قطعك خارج اللوحة.' : 'فاز الخصم.';
      else if (!dice.length) statusBox.textContent = g.turn === 'w' ? 'دورك: ارمِ النرد.' : 'دور الخصم.';
      else statusBox.textContent = g.turn === 'w' ? 'اختر نقلة من الأزرار أو من اللوحة.' : 'الخصم يلعب.';
      rollBtn.disabled = !!w || g.turn !== 'w' || dice.length > 0 || busy;
      newBtn.disabled = false;
    }

    function play(m) {
      if (!m) return;
      g = E.applyMove(g, g.turn, m);
      remaining.splice(remaining.indexOf(m.die), 1);
      selected = null;
      if (E.winner(g)) { dice = []; remaining = []; draw(); newBtn.focus(); return; }
      if (!remaining.length) { endTurn(); return; }
      if (!legal().moves.length) { endTurn(); return; }
      draw();
      focusFirstMove();
    }

    function focusFirstMove() {
      var f = movesBox.querySelector('button');
      if (f) f.focus();
    }

    function endTurn() {
      dice = []; remaining = []; selected = null;
      g.turn = g.turn === 'w' ? 'b' : 'w';
      draw();
      if (g.turn === 'w' && rollBtn && !rollBtn.disabled && !E.winner(g)) rollBtn.focus();
      if (g.turn === 'b' && !E.winner(g)) setTimeout(aiTurn, 500);
    }

    function aiTurn() {
      busy = true;
      var d = E.rollDice();
      dice = d; remaining = d.slice();
      draw();
      var plan = level === 2 ? E.aiPlan(g, 'b', d) : null, pi = 0;
      (function step() {
        if (E.winner(g)) { busy = false; draw(); return; }
        var bestMv = null;
        if (plan) {
          bestMv = plan[pi++] || null;
        } else {
          var L = E.legalFirstMoves(g, 'b', remaining);
          // اختيار جشع: النقلة التي تُنقص أكبر عدد من النقاط
          var bestPip = Infinity;
          L.moves.forEach(function (m) {
            var n = E.applyMove(g, 'b', m), p = E.pipCount(n, 'b');
            if (p < bestPip) { bestPip = p; bestMv = m; }
          });
        }
        if (!bestMv) { busy = false; endTurn(); return; }
        g = E.applyMove(g, 'b', bestMv);
        remaining.splice(remaining.indexOf(bestMv.die), 1);
        draw();
        if (!remaining.length) { busy = false; endTurn(); return; }
        setTimeout(step, 550);
      })();
    }

    rollBtn.addEventListener('click', function () {
      if (g.turn !== 'w' || dice.length) return;
      dice = E.rollDice(); remaining = dice.slice();
      if (!E.legalFirstMoves(g, 'w', remaining).moves.length) {
        draw();
        statusBox.textContent = 'لا نقلة ممكنة بهذا النرد. الدور ينتقل.';
        setTimeout(endTurn, 900);
        return;
      }
      draw();
      focusFirstMove();
    });

    board.addEventListener('click', function (ev) {
      var b = ev.target.closest('.point');
      if (!b) return;
      var idx = +b.getAttribute('data-idx');
      var L = legal();
      var asDest = L.moves.filter(function (m) { return m.to === idx && (selected == null || m.from === selected); });
      if (asDest.length) { play(asDest[0]); return; }
      selected = (selected === idx) ? null : idx;
      draw();
      var again = board.querySelector('.point[data-idx="' + idx + '"]');
      if (again) again.focus();
    });

    newBtn.addEventListener('click', function () {
      g = E.newGame(); dice = []; remaining = []; selected = null; busy = false; draw();
    });
    function showLevel() { if (levelBtn) levelBtn.textContent = 'الخصم: ' + (level === 1 ? 'مبتدئ' : 'متمرّس'); }
    if (levelBtn) levelBtn.addEventListener('click', function () {
      level = level === 1 ? 2 : 1; showLevel();
      g = E.newGame(); dice = []; remaining = []; selected = null; busy = false; draw();
    });
    showLevel();
    if (flipBtn) flipBtn.addEventListener('click', function () {
      var on = board.getAttribute('data-flip') === '1';
      board.setAttribute('data-flip', on ? '0' : '1');
      flipBtn.textContent = on ? 'اتجاه اللوحة: من اليمين' : 'اتجاه اللوحة: من اليسار';
    });

    draw();
  }

  /* ================= الخمسة عشر ================= */
  function initFifteen(root) {
    var grid = root.querySelector('[data-grid]');
    var movesEl = root.querySelector('[data-moves]');
    var statusEl = root.querySelector('[data-status]');
    var newBtn = root.querySelector('[data-new]');
    var t = E.scramble(200), moves = 0;

    function slideAt(i) {
      if (!E.canSlide(t, i)) return false;
      var blankWas = t.indexOf(0);
      t = E.slide(t, i); moves++;
      draw();
      var moved = grid.children[blankWas];
      if (moved && !moved.disabled) moved.focus();
      return true;
    }

    function draw() {
      grid.textContent = '';
      t.forEach(function (v, i) {
        var b = el('button', 'tile' + (v ? '' : ' empty'), v ? String(v) : '');
        b.type = 'button';
        b.disabled = !v;
        b.setAttribute('aria-label', v ? 'مربع ' + v : 'الفراغ');
        b.addEventListener('click', function () { slideAt(i); });
        grid.appendChild(b);
      });
      movesEl.textContent = 'النقلات: ' + iso(String(moves));
      var done = t.every(function (v, i) { return v === (i + 1) % 16; });
      statusEl.textContent = done ? 'رتّبتها. أحسنت.' : 'حرّك أي مربع ملاصق للفراغ.';
    }

    // الأسهم: المربع يتحرك في اتجاه السهم (حسب ما تراه على الشاشة، يمين أو يسار)
    document.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!(root.contains(ev.target) || ev.target === document.body)) return;
      ev.preventDefault();
      var b = t.indexOf(0), row = Math.floor(b / 4), col = b % 4;
      var rtl = getComputedStyle(grid).direction === 'rtl';
      var from = -1;
      // المربع الذي يتحرك إلى الفراغ يأتي من الجهة المعاكسة للسهم
      if (k === 'ArrowUp' && row < 3) from = b + 4;
      else if (k === 'ArrowDown' && row > 0) from = b - 4;
      else if (k === 'ArrowLeft') { var c1 = rtl ? col - 1 : col + 1; if (c1 >= 0 && c1 < 4) from = row * 4 + c1; }
      else if (k === 'ArrowRight') { var c2 = rtl ? col + 1 : col - 1; if (c2 >= 0 && c2 < 4) from = row * 4 + c2; }
      if (from >= 0) slideAt(from);
    });
    newBtn.addEventListener('click', function () { t = E.scramble(200); moves = 0; draw(); });
    draw();
  }

  /* ================= نيم ================= */
  var HEAP_NAMES = ['الأولى', 'الثانية', 'الثالثة'];
  function bin3(n) { var s = n.toString(2); while (s.length < 3) s = '0' + s; return s; }

  function initNim(root) {
    var heapsBox = root.querySelector('[data-heaps]');
    var statusBox = root.querySelector('[data-status]');
    var logBox = root.querySelector('[data-log]');
    var hintBox = root.querySelector('[data-hintbox]');
    var newBtn = root.querySelector('[data-new]');
    var whoBtn = root.querySelector('[data-who]');
    var hintBtn = root.querySelector('[data-hint]');
    var h, turn, hintMove, over, busy, oppStarts = false;

    function reset(initial) {
      h = [3, 4, 5]; over = false; busy = false; hintMove = null;
      hintBox.textContent = ''; logBox.textContent = '';
      turn = oppStarts ? 'opp' : 'me';
      draw();
      if (turn === 'opp') { busy = true; setTimeout(oppMove, 700); }
      else if (initial !== true) focusFirst();
    }

    function focusFirst() {
      var b = heapsBox.querySelector('.stone');
      if (b) b.focus();
    }

    function describe(heap, take) { return 'أخذ ' + iso(String(take)) + ' من الكومة ' + HEAP_NAMES[heap]; }

    function draw() {
      heapsBox.textContent = '';
      h.forEach(function (n, hi) {
        var row = el('div', 'heap');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', 'الكومة ' + HEAP_NAMES[hi] + '، فيها ' + n);
        row.appendChild(el('span', 'heapname', 'الكومة ' + HEAP_NAMES[hi]));
        var stones = el('div', 'stones');
        for (var k = 1; k <= n; k++) {
          (function (k) {
            var b = el('button', 'stone', String(k));
            b.type = 'button';
            b.setAttribute('aria-label', 'خذ ' + k + ' من الكومة ' + HEAP_NAMES[hi]);
            b.disabled = over || turn !== 'me' || busy;
            if (hintMove && hintMove.heap === hi && k === hintMove.take) b.classList.add('hint');
            function pre(on) {
              [].forEach.call(stones.children, function (s) { s.classList.toggle('pre', on && +s.textContent <= k); });
            }
            b.addEventListener('mouseenter', function () { pre(true); });
            b.addEventListener('mouseleave', function () { pre(false); });
            b.addEventListener('focus', function () { pre(true); });
            b.addEventListener('blur', function () { pre(false); });
            b.addEventListener('click', function () { mine(hi, k); });
            stones.appendChild(b);
          })(k);
        }
        row.appendChild(stones);
        heapsBox.appendChild(row);
      });
      var left = h.reduce(function (a, b) { return a + b; }, 0);
      if (over) statusBox.textContent = turn === 'me' ? 'أخذتَ الحجر الأخير وفزت.' : 'أخذ الخصم الحجر الأخير. فاز الخصم.';
      else statusBox.textContent = turn === 'me' ? 'دورك: المس الحجر الذي رقمه عدد ما تريد أخذه. المتبقي ' + iso(String(left)) + '.' : 'الخصم يفكر.';
      whoBtn.textContent = 'يبدأ: ' + (oppStarts ? 'الخصم' : 'أنت');
      hintBtn.disabled = over || turn !== 'me' || busy;
    }

    function mine(heap, take) {
      if (over || turn !== 'me' || busy) return;
      h = E.nimTake(h, heap, take); hintMove = null; hintBox.textContent = '';
      logBox.textContent = 'أنت ' + describe(heap, take) + '.';
      if (E.nimOver(h)) { over = true; draw(); newBtn.focus(); return; }
      turn = 'opp'; busy = true; draw();
      setTimeout(oppMove, 700);
    }

    function oppMove() {
      var m = E.nimOpponent(h);
      h = E.nimTake(h, m.heap, m.take);
      logBox.textContent = 'الخصم ' + describe(m.heap, m.take) + '.';
      busy = false;
      if (E.nimOver(h)) { over = true; draw(); newBtn.focus(); return; }
      turn = 'me'; draw(); focusFirst();
    }

    hintBtn.addEventListener('click', function () {
      var x = E.nimSum(h), w = E.nimWinning(h);
      var calc = 'بالثنائي: ' + h.map(function (n) { return iso(bin3(n)); }).join(' و') + '. مجموع نيم ' + iso(bin3(x)) + ' أي ' + iso(String(x)) + '.';
      if (!w) hintBox.textContent = calc + ' المجموع صفر: لا نقلة رابحة لك الآن إلا أن يخطئ الخصم. خذ حجراً واحداً وانتظر.';
      else {
        hintBox.textContent = calc + ' الرابحة: خذ ' + iso(String(w.take)) + ' من الكومة ' + HEAP_NAMES[w.heap] + ' لتترك المجموع صفراً.';
        hintMove = w; draw();
      }
    });

    newBtn.addEventListener('click', function () { reset(); });
    whoBtn.addEventListener('click', function () { oppStarts = !oppStarts; reset(); });

    // الأسهم: يمين ويسار داخل الكومة، وفوق وتحت بين الأكوام
    heapsBox.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
      var cur = ev.target.closest('.stone'); if (!cur) return;
      ev.preventDefault();
      var row = cur.closest('.heap'), rows = [].slice.call(heapsBox.querySelectorAll('.heap'));
      var stonesHere = [].slice.call(row.querySelectorAll('.stone'));
      var idx = stonesHere.indexOf(cur), target = null;
      var rtl = getComputedStyle(row.querySelector('.stones')).direction === 'rtl';
      var step = (k === 'ArrowRight') ? (rtl ? -1 : 1) : (k === 'ArrowLeft') ? (rtl ? 1 : -1) : 0;
      if (step) target = stonesHere[idx + step];
      else {
        var r2 = rows[rows.indexOf(row) + (k === 'ArrowDown' ? 1 : -1)];
        if (r2) { var s2 = r2.querySelectorAll('.stone'); target = s2[Math.min(idx, s2.length - 1)]; }
      }
      if (target) target.focus();
    });
    reset(true);
  }

  /* ================= مانكالا (كالاه) ================= */
  function initKalah(root) {
    var board = root.querySelector('[data-board]');
    var statusBox = root.querySelector('[data-status]');
    var logBox = root.querySelector('[data-log]');
    var newBtn = root.querySelector('[data-new]');
    var levelBtn = root.querySelector('[data-level]');
    var flipBtn = root.querySelector('[data-flip]');
    var st, level = 1, busy = false, flipped = false;

    function reset(initial) { st = E.kalahNew(); busy = false; logBox.textContent = ''; draw(); if (initial !== true) focusPit(); }

    function pitEl(i, mine) {
      var n = st.pits[i], b = el(mine ? 'button' : 'div', 'kpit' + (mine ? ' mine' : ' theirs'));
      var num = el('span', 'kcount', String(n));
      b.appendChild(num);
      b.appendChild(el('span', 'klabel', mine ? 'حفرة ' + (i + 1) : 'حفرة ' + (i - 6)));
      if (mine) {
        b.type = 'button';
        b.setAttribute('data-pit', i);
        b.disabled = st.over || st.turn !== 0 || busy || n === 0;
        b.setAttribute('aria-label', 'حفرتك ' + (i + 1) + '، فيها ' + n + ' بذور');
        b.addEventListener('click', function () { playMine(i); });
      } else {
        b.setAttribute('aria-label', 'حفرة الخصم ' + (i - 6) + '، فيها ' + n + ' بذور');
      }
      return b;
    }

    function draw() {
      board.textContent = '';
      board.setAttribute('dir', flipped ? 'rtl' : 'ltr');
      var oppStore = el('div', 'kstore opp', 'مخزن الخصم: ' + iso(String(st.pits[13])));
      oppStore.setAttribute('aria-label', 'مخزن الخصم فيه ' + st.pits[13]);
      board.appendChild(oppStore);
      var top = el('div', 'krow');
      // الصف العلوي يُقرأ من اليمين إلى اليسار عندما يكون اتجاه اللوحة الافتراضي: حفر الخصم 1 إلى 6
      for (var i = 12; i >= 7; i--) top.appendChild(pitEl(i, false));
      board.appendChild(top);
      var bottom = el('div', 'krow');
      for (var j = 0; j <= 5; j++) bottom.appendChild(pitEl(j, true));
      board.appendChild(bottom);
      var myStore = el('div', 'kstore mine', 'مخزنك: ' + iso(String(st.pits[6])));
      myStore.setAttribute('aria-label', 'مخزنك فيه ' + st.pits[6]);
      board.appendChild(myStore);
      flipBtn.textContent = 'اتجاه اللوحة: ' + (flipped ? 'مع الساعة' : 'عكس الساعة');
      levelBtn.textContent = 'الخصم: ' + (level === 1 ? 'مبتدئ' : 'متمرّس');
      if (st.over) {
        var w = E.kalahWinner(st), a = st.pits[6], b = st.pits[13];
        statusBox.textContent = (w === 0 ? 'فزت ' : w === 1 ? 'فاز الخصم ' : 'تعادلتما ') + iso(a + ' - ' + b) + '.';
      } else if (st.turn === 0) statusBox.textContent = 'دورك: اختر إحدى حفرك في الصف السفلي.';
      else statusBox.textContent = 'الخصم يلعب.';
    }

    function focusPit(prefer) {
      var want = prefer != null ? board.querySelector('.kpit.mine[data-pit="' + prefer + '"]:not([disabled])') : null;
      var f = want || board.querySelector('.kpit.mine:not([disabled])');
      if (f) f.focus();
    }

    function describe(who, pit, res) {
      var s = (who === 0 ? 'أنت لعبت الحفرة ' + (pit + 1) : 'الخصم لعب الحفرة ' + (pit - 6)) + ' (' + iso(String(res.sown)) + ' بذور)';
      if (res.extra) s += '، وسقطت آخر بذرة في المخزن: دور إضافي';
      else if (res.capture) s += '، وأسر ' + iso(String(res.capture)) + ' بذور';
      return s + '.';
    }

    function playMine(pit) {
      if (st.over || st.turn !== 0 || busy) return;
      var res = E.kalahPlay(st, pit);
      if (!res) return;
      st = res.state; logBox.textContent = describe(0, pit, res);
      draw();
      if (st.over) { newBtn.focus(); return; }
      if (st.turn === 0) { focusPit(pit); return; }
      busy = true; setTimeout(oppTurn, 800);
    }

    function oppTurn() {
      var pit = E.kalahChoose(st, level);
      var res = E.kalahPlay(st, pit);
      st = res.state;
      logBox.textContent = describe(1, pit, res);
      draw();
      if (st.over) { busy = false; newBtn.focus(); return; }
      if (st.turn === 1) { setTimeout(oppTurn, 800); return; }
      busy = false; draw(); focusPit();
    }

    newBtn.addEventListener('click', function () { reset(); });
    levelBtn.addEventListener('click', function () { level = level === 1 ? 2 : 1; reset(); });
    flipBtn.addEventListener('click', function () { flipped = !flipped; draw(); });

    board.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight') return;
      var cur = ev.target.closest('.kpit.mine'); if (!cur) return;
      var pits = [].slice.call(board.querySelectorAll('.kpit.mine:not([disabled])'));
      pits.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
      var i = pits.indexOf(cur), n = pits[i + (k === 'ArrowRight' ? 1 : -1)];
      ev.preventDefault();
      if (n) n.focus();
    });
    reset(true);
  }

  /* ================= سينيت ================= */
  var SEN_NAMES = { 15: 'عنخ', 26: 'بيت السعادة', 27: 'بيت الماء', 28: 'بيت الحقائق الثلاث', 29: 'بيت رع أتوم', 30: 'بيت حورس' };

  function initSenet(root) {
    var board = root.querySelector('[data-board]');
    var movesBox = root.querySelector('[data-moves]');
    var statusBox = root.querySelector('[data-status]');
    var logBox = root.querySelector('[data-log]');
    var scoreBox = root.querySelector('[data-score]');
    var sticksBox = root.querySelector('[data-sticks]');
    var rollBtn = root.querySelector('[data-roll]');
    var newBtn = root.querySelector('[data-new]');
    var flipBtn = root.querySelector('[data-flip]');
    var levelBtn = root.querySelector('[data-level]');

    var level = 1, flipped = false, busy = false;
    var g = E.senetNew(), roll = 0, moves = [], sticks = [];

    function offCount(side) { return g[side].filter(function (p) { return p === 31; }).length; }

    function drawSticks() {
      sticksBox.textContent = '';
      sticks.forEach(function (w) { sticksBox.appendChild(el('span', 'stick ' + (w ? 'white' : 'black'))); });
    }

    function drawBoard() {
      board.textContent = '';
      board.setAttribute('dir', 'ltr');
      var rows = [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20], [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]];
      var occ = E.senetOcc(g);
      rows.forEach(function (row, ri) {
        var cells = row.slice();
        if (ri % 2 === 1) cells.reverse();                 // المسار متعرّج
        if (flipped) cells.reverse();
        var line = el('div', 'srow');
        cells.forEach(function (h) {
          var c = el('div', 'sh' + (SEN_NAMES[h] ? ' shx' : '') + (occ[h] ? ' has-' + occ[h] : ''));
          c.setAttribute('data-h', String(h));
          c.setAttribute('role', 'img');
          c.appendChild(el('span', 'hnum', String(h)));
          var who = occ[h] === 'w' ? 'قطعتك' : occ[h] === 'b' ? 'قطعة الخصم' : 'فارغ';
          c.setAttribute('aria-label', 'البيت ' + h + (SEN_NAMES[h] ? '، ' + SEN_NAMES[h] : '') + '، ' + who);
          if (occ[h]) c.appendChild(el('span', 'spawn ' + occ[h]));
          line.appendChild(c);
        });
        board.appendChild(line);
      });
    }

    function drawMoves() {
      movesBox.textContent = '';
      if (!moves.length) return;
      moves.forEach(function (m, i) {
        var b = el('button', 'btn move');
        b.type = 'button';
        var txt = m.from === 0 ? 'دخول إلى البيت ' + iso(String(m.to))
          : m.to === 'off' ? 'إخراج من البيت ' + iso(String(m.from))
            : 'من ' + iso(String(m.from)) + ' إلى ' + iso(String(m.to));
        var occ = E.senetOcc(g);
        if (m.to !== 'off' && occ[m.to] === 'b') txt += ' (أسر)';
        b.textContent = txt;
        b.setAttribute('data-i', String(i));
        b.addEventListener('click', function () { play(m); });
        movesBox.appendChild(b);
      });
    }

    function draw() {
      drawSticks();
      drawBoard();
      drawMoves();
      scoreBox.textContent = 'أخرجت ' + iso(String(offCount('w'))) + ' من ' + iso('5') + '، وأخرج الخصم ' + iso(String(offCount('b'))) + ' من ' + iso('5') + '.';
      flipBtn.textContent = 'اتجاه اللوحة: ' + (flipped ? 'من اليمين' : 'من اليسار');
      levelBtn.textContent = 'الخصم: ' + (level === 1 ? 'مبتدئ' : 'متمرّس');
      rollBtn.disabled = busy || g.turn !== 'w' || E.senetWinner(g) !== null || moves.length > 0;
      var w = E.senetWinner(g);
      if (w === 'w') statusBox.textContent = 'فزت. أخرجت قطعك الخمس كلها.';
      else if (w === 'b') statusBox.textContent = 'فاز الخصم. أخرج قطعه الخمس.';
      else if (busy) statusBox.textContent = 'الخصم يلعب.';
      else if (moves.length) statusBox.textContent = 'الرمية ' + iso(String(roll)) + ': اختر نقلة.';
      else statusBox.textContent = 'دورك: ارمِ العصي.';
    }

    function rollSticks() {
      roll = E.senetRoll();
      sticks = [];
      var left = roll;
      for (var i = 0; i < 4; i++) { var w = left > 0 && (roll !== 5); sticks.push(w); if (w) left--; }
      if (roll === 5) sticks = [false, false, false, false];
      return roll;
    }

    function passText(who, r) {
      return (who === 'w' ? 'رميت ' : 'الخصم رمى ') + iso(String(r)) + ' ولا نقلة ممكنة، فتمرّ الدور.';
    }

    function play(m) {
      if (g.turn !== 'w' || busy) return;
      var occ = E.senetOcc(g), cap = m.to !== 'off' && occ[m.to] === 'b';
      g = E.senetApply(g, 'w', m);
      moves = [];
      logBox.textContent = (m.to === 'off' ? 'أخرجت قطعة من البيت ' + iso(String(m.from)) + '.'
        : m.from === 0 ? 'أدخلت قطعة إلى البيت ' + iso(String(m.to)) + '.'
          : 'نقلت قطعة من ' + iso(String(m.from)) + ' إلى ' + iso(String(m.to)) + '.') + (cap ? ' وأسرت قطعة للخصم.' : '');
      if (E.senetWinner(g)) { draw(); newBtn.focus(); return; }
      busy = true; g.turn = 'b'; draw(); setTimeout(oppTurn, 700);
    }

    function oppTurn() {
      var r = E.senetRoll(), mv = E.senetMoves(g, 'b', r);
      sticks = null;
      if (!mv.length) {
        logBox.textContent = passText('b', r);
        busy = false; g.turn = 'w'; moves = []; roll = 0; sticks = []; draw(); rollBtn.focus(); return;
      }
      var choice = E.senetChoose(g, 'b', r, level);
      var occ = E.senetOcc(g), cap = choice.to !== 'off' && occ[choice.to] === 'w';
      g = E.senetApply(g, 'b', choice);
      logBox.textContent = 'الخصم رمى ' + iso(String(r)) + ': '
        + (choice.to === 'off' ? 'أخرج قطعة من البيت ' + iso(String(choice.from)) + '.'
          : choice.from === 0 ? 'أدخل قطعة إلى البيت ' + iso(String(choice.to)) + '.'
            : 'نقل قطعة من ' + iso(String(choice.from)) + ' إلى ' + iso(String(choice.to)) + '.')
        + (cap ? ' وأسر قطعة لك.' : '');
      if (E.senetWinner(g)) { busy = false; draw(); newBtn.focus(); return; }
      busy = false; g.turn = 'w'; moves = []; roll = 0; sticks = []; draw();
      rollBtn.focus();
    }

    function onRoll() {
      if (busy || g.turn !== 'w' || E.senetWinner(g)) return;
      rollSticks();
      moves = E.senetMoves(g, 'w', roll);
      if (!moves.length) {
        draw();
        logBox.textContent = passText('w', roll);
        moves = []; busy = true; g.turn = 'b'; draw(); setTimeout(oppTurn, 700);
        return;
      }
      draw();
      var first = movesBox.querySelector('button'); if (first) first.focus();
    }

    function reset() {
      g = E.senetNew(); roll = 0; moves = []; sticks = []; busy = false;
      logBox.textContent = 'لعبة جديدة: القطع خارج اللوحة، وأنت تبدأ.';
      draw(); rollBtn.focus();
    }

    rollBtn.addEventListener('click', onRoll);
    newBtn.addEventListener('click', reset);
    levelBtn.addEventListener('click', function () { level = level === 1 ? 2 : 1; reset(); });
    flipBtn.addEventListener('click', function () { flipped = !flipped; draw(); });

    movesBox.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight') return;
      var cur = ev.target.closest('button'); if (!cur) return;
      var all = [].slice.call(movesBox.querySelectorAll('button'));
      var i = all.indexOf(cur), n = all[i + (k === 'ArrowRight' ? 1 : -1)];
      ev.preventDefault(); if (n) n.focus();
    });

    reset();
  }

  /* ================= الضامة ================= */
  function initDama(root) {
    var board = root.querySelector('[data-board]');
    var movesBox = root.querySelector('[data-moves]');
    var statusBox = root.querySelector('[data-status]');
    var logBox = root.querySelector('[data-log]');
    var scoreBox = root.querySelector('[data-score]');
    var newBtn = root.querySelector('[data-new]');
    var flipBtn = root.querySelector('[data-flip]');
    var levelBtn = root.querySelector('[data-level]');

    var level = 1, flipped = false, busy = false, lastMove = null;
    var st = E.damaNew(), moves = [];

    function counts(side) {
      var men = 0, kings = 0, i, v;
      for (i = 0; i < 64; i++) { v = st.b[i]; if (v === side) men++; else if (v === 2 * side) kings++; }
      return { men: men, kings: kings };
    }

    function cellLabel(i, v) {
      var who = v === 0 ? 'فارغة' : (v > 0 ? 'قطعتك' : 'قطعة الخصم') + (Math.abs(v) === 2 ? ' ملك' : '');
      return 'الخانة ' + (i + 1) + '، ' + who;
    }

    function drawBoard() {
      board.textContent = '';
      board.setAttribute('dir', 'ltr');
      var rows = [], r, c, line, i, v;
      for (r = 0; r < 8; r++) rows.push(r);
      if (flipped) rows.reverse();
      rows.forEach(function (r) {
        var cols = []; for (c = 0; c < 8; c++) cols.push(c);
        if (flipped) cols.reverse();
        line = el('div', 'drow');
        cols.forEach(function (c) {
          i = r * 8 + c; v = st.b[i];
          var dark = (r + c) % 2 === 1;
          var cell = el('div', 'dc' + (dark ? ' dark' : ' light') + (v ? (v > 0 ? ' has-w' : ' has-b') : ''));
          cell.setAttribute('data-i', String(i));
          cell.setAttribute('role', 'img');
          cell.setAttribute('aria-label', cellLabel(i, v));
          cell.appendChild(el('span', 'dnum', String(i + 1)));
          if (v) cell.appendChild(el('span', 'dpc' + (Math.abs(v) === 2 ? ' king' : '')));
          if (lastMove && (lastMove.from === i || lastMove.to === i)) cell.classList.add('last');
          line.appendChild(cell);
        });
        board.appendChild(line);
      });
    }

    function moveLabel(m) {
      var s = 'من ' + iso(String(m.from + 1)) + ' إلى ' + iso(String(m.to + 1));
      if (m.caps.length > 1) s += ' (أسر ' + iso(String(m.caps.length)) + ')';
      else if (m.caps.length === 1) s += ' (أسر)';
      return s;
    }

    function drawMoves() {
      movesBox.textContent = '';
      moves.forEach(function (m, i) {
        var b = el('button', 'btn move');
        b.type = 'button';
        b.setAttribute('data-i', String(i));
        b.textContent = moveLabel(m);
        b.addEventListener('click', function () { play(m); });
        movesBox.appendChild(b);
      });
    }

    function draw() {
      drawBoard();
      drawMoves();
      var mine = counts(1), theirs = counts(-1), w = E.damaWinner(st);
      scoreBox.textContent = 'قطعك ' + iso(String(mine.men + mine.kings)) + ' منها ' + iso(String(mine.kings)) + ' ملوك، وقطع الخصم ' + iso(String(theirs.men + theirs.kings)) + ' منها ' + iso(String(theirs.kings)) + ' ملوك.';
      flipBtn.textContent = 'اتجاه اللوحة: ' + (flipped ? 'من الأعلى' : 'من الأسفل');
      levelBtn.textContent = 'الخصم: ' + (level === 1 ? 'مبتدئ' : 'متمرّس');
      if (w === 'w') statusBox.textContent = 'فزت. لم يبق للخصم قطع ولا نقلة.';
      else if (w === 'b') statusBox.textContent = 'فاز الخصم.';
      else if (w === 'draw') statusBox.textContent = 'تعادل: خمسون دوراً بلا أسر ولا ترقية.';
      else if (busy) statusBox.textContent = 'الخصم يلعب.';
      else if (moves.length) statusBox.textContent = 'دورك: اختر نقلة. الأسر إجباري.';
      else statusBox.textContent = 'دورك.';
    }

    function play(m) {
      if (st.turn !== 1 || busy) return;
      st = E.damaApply(st, m);
      lastMove = m;
      moves = [];
      logBox.textContent = 'لعبت ' + moveLabel(m) + '.';
      if (E.damaWinner(st)) { draw(); newBtn.focus(); return; }
      busy = true; draw(); setTimeout(oppTurn, 600);
    }

    function oppTurn() {
      var m = E.damaChoose(st, -1, level);
      if (!m) { busy = false; draw(); return; }
      st = E.damaApply(st, m);
      lastMove = m;
      logBox.textContent = 'الخصم لعب ' + moveLabel(m) + '.';
      if (E.damaWinner(st)) { busy = false; draw(); newBtn.focus(); return; }
      busy = false; moves = E.damaMoves(st, 1); draw();
      var f = movesBox.querySelector('button'); if (f) f.focus(); else newBtn.focus();
    }

    function reset() {
      st = E.damaNew(); moves = E.damaMoves(st, 1); busy = false; lastMove = null;
      logBox.textContent = 'لعبة جديدة: أنت تبدأ من الأسفل، وقطعك تتحرك نحو الأعلى.';
      draw();
      var f = movesBox.querySelector('button'); if (f) f.focus();
    }

    newBtn.addEventListener('click', reset);
    levelBtn.addEventListener('click', function () { level = level === 1 ? 2 : 1; reset(); });
    flipBtn.addEventListener('click', function () { flipped = !flipped; draw(); });
    movesBox.addEventListener('keydown', function (ev) {
      var k = ev.key;
      if (k !== 'ArrowLeft' && k !== 'ArrowRight') return;
      var cur = ev.target.closest('button'); if (!cur) return;
      var all = [].slice.call(movesBox.querySelectorAll('button'));
      var i = all.indexOf(cur), n = all[i + (k === 'ArrowRight' ? 1 : -1)];
      ev.preventDefault(); if (n) n.focus();
    });
    reset();
  }

  /* ================= مثال محسوب ================= */
  function initExample(root) {
    var frames = JSON.parse(root.getAttribute('data-frames') || '[]');
    var kind = root.getAttribute('data-kind');
    var out = root.querySelector('[data-frame]');
    var txt = root.querySelector('[data-example-text]');
    var next = root.querySelector('[data-next]');
    var prev = root.querySelector('[data-prev]');
    var i = 0;

    function renderFifteen(pos) {
      var box = el('div', 'exgrid');
      pos.forEach(function (v) { box.appendChild(el('span', 'tile' + (v ? '' : ' empty'), v ? String(v) : '')); });
      return box;
    }
    function renderNim(frame) {
      var box = el('div', 'heaps ex');
      frame.heaps.forEach(function (n, hi) {
        var row = el('div', 'heap');
        row.appendChild(el('span', 'heapname', 'الكومة ' + HEAP_NAMES[hi]));
        var stones = el('div', 'stones');
        for (var k = 0; k < n; k++) stones.appendChild(el('span', 'stone static'));
        row.appendChild(stones);
        box.appendChild(row);
      });
      return box;
    }
    function renderKalah(frame) {
      var box = el('div', 'kalah ex'), p = frame.pits;
      box.setAttribute('dir', 'ltr');
      box.appendChild(el('div', 'kstore opp', 'مخزن الخصم: ' + iso(String(p[13]))));
      var top = el('div', 'krow'), bot = el('div', 'krow'), i;
      for (i = 12; i >= 7; i--) top.appendChild(el('div', 'kpit theirs', null)).appendChild(el('span', 'kcount', String(p[i])));
      for (i = 0; i <= 5; i++) bot.appendChild(el('div', 'kpit mine', null)).appendChild(el('span', 'kcount', String(p[i])));
      box.appendChild(top); box.appendChild(bot);
      box.appendChild(el('div', 'kstore mine', 'مخزنك: ' + iso(String(p[6]))));
      return box;
    }
    function renderDama(frame) {
      var box = el('div', 'dama ex'), occ = {}, r, c, i;
      (frame.w || []).forEach(function (x) { occ[x] = 1; });
      (frame.b || []).forEach(function (x) { occ[x] = -1; });
      for (r = 0; r < 8; r++) {
        var line = el('div', 'drow');
        for (c = 0; c < 8; c++) {
          i = r * 8 + c;
          var dark = (r + c) % 2 === 1;
          var cell = el('div', 'dc' + (dark ? ' dark' : ' light') + (occ[i] ? (occ[i] > 0 ? ' has-w' : ' has-b') : ''));
          if (occ[i]) cell.appendChild(el('span', 'dpc'));
          line.appendChild(cell);
        }
        box.appendChild(line);
      }
      return box;
    }
    function renderSenet(frame) {
      var box = el('div', 'senet ex'), occ = {}, i;
      (frame.w || []).forEach(function (h) { if (h >= 1 && h <= 30) occ[h] = 'w'; });
      (frame.b || []).forEach(function (h) { if (h >= 1 && h <= 30) occ[h] = 'b'; });
      [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], [11, 12, 13, 14, 15, 16, 17, 18, 19, 20], [21, 22, 23, 24, 25, 26, 27, 28, 29, 30]].forEach(function (row, ri) {
        var cells = row.slice(); if (ri % 2 === 1) cells.reverse();
        var line = el('div', 'srow');
        cells.forEach(function (h) {
          var c = el('div', 'sh' + (SEN_NAMES[h] ? ' shx' : '') + (occ[h] ? ' has-' + occ[h] : ''));
          c.appendChild(el('span', 'hnum', String(h)));
          if (occ[h]) c.appendChild(el('span', 'spawn ' + occ[h]));
          line.appendChild(c);
        });
        box.appendChild(line);
      });
      return box;
    }
    function renderTaawla(frame) {
      var pos = frame.pos, bar = frame.bar || { w: 0, b: 0 };
      var box = el('div', 'exboard');
      ROWS.forEach(function (row) {
        row.forEach(function (idx) {
          var v = pos[idx], b = el('span', 'point' + (v > 0 ? ' has-w' : v < 0 ? ' has-b' : ''));
          b.appendChild(el('span', 'pnum', String(idx + 1)));
          var st = el('span', 'stack'), n = Math.min(Math.abs(v), 5);
          for (var k = 0; k < n; k++) st.appendChild(el('span', 'chk'));
          if (Math.abs(v) > 5) st.appendChild(el('span', 'more', iso('+' + (Math.abs(v) - 5))));
          b.appendChild(st);
          box.appendChild(b);
        });
      });
      if (bar.w || bar.b) {
        var b2 = el('div', 'off', 'على البار: أبيض ' + iso(String(bar.w)) + '، أسود ' + iso(String(bar.b)));
        var w = el('div'); w.appendChild(box); w.appendChild(b2); return w;
      }
      return box;
    }

    function draw() {
      var f = frames[i] || {};
      out.textContent = '';
      if (kind === 'fifteen') out.appendChild(renderFifteen(f.pos));
      else if (kind === 'nim') out.appendChild(renderNim(f));
      else if (kind === 'kalah') out.appendChild(renderKalah(f));
      else if (kind === 'dama') out.appendChild(renderDama(f));
      else if (kind === 'senet') out.appendChild(renderSenet(f));
      else out.appendChild(renderTaawla(f));
      var extra = '';
      if (kind === 'fifteen' && f.pos) {
        var inv = E.inversions(f.pos), blank = f.pos.indexOf(0), rowFromBottom = 4 - Math.floor(blank / 4);
        extra = ' الانعكاسات هنا ' + iso(String(inv)) + ' وصف الفراغ من الأسفل ' + iso(String(rowFromBottom)) + '، والمجموع ' + iso(String(inv + rowFromBottom)) + '، وهو ' + ((inv + rowFromBottom) % 2 ? 'فردي، أي أن الوضع قابل للحل.' : 'زوجي، أي أن الوضع غير قابل للحل.');
      }
      if (kind === 'senet') {
        var od = E.senetOdds(), parts = [];
        [1, 2, 3, 4, 5].forEach(function (k) { parts.push(iso(String(k)) + ': ' + iso(String(od[k])) + ' من ' + iso('16')); });
        extra = ' احتمالات العصي ' + parts.join('، ') + '.';
      }
      if (kind === 'nim' && f.heaps) {
        var x = E.nimSum(f.heaps);
        extra = ' بالثنائي: ' + f.heaps.map(function (n) { return iso(bin3(n)); }).join(' و') + '. مجموع نيم ' + iso(bin3(x)) + (x === 0 ? '، أي صفر.' : '، أي ' + iso(String(x)) + '.');
      }
      txt.textContent = (f.text || '') + extra;
      prev.disabled = i === 0;
      next.disabled = i >= frames.length - 1;
      out.setAttribute('aria-live', 'polite');
    }
    next.addEventListener('click', function () { if (i < frames.length - 1) { i++; draw(); } });
    prev.addEventListener('click', function () { if (i > 0) { i--; draw(); } });
    draw();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var t = document.querySelector('[data-game="taawla"]'); if (t) initTaawla(t);
    var f = document.querySelector('[data-game="fifteen"]'); if (f) initFifteen(f);
    var n = document.querySelector('[data-game="nim"]'); if (n) initNim(n);
    var kk = document.querySelector('[data-game="kalah"]'); if (kk) initKalah(kk);
    var sn = document.querySelector('[data-game="senet"]'); if (sn) initSenet(sn);
    var dm = document.querySelector('[data-game="dama"]'); if (dm) initDama(dm);
    var x = document.querySelector('[data-example]'); if (x) initExample(x);
  });
})();
