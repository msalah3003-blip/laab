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
      (function step() {
        if (E.winner(g)) { busy = false; draw(); return; }
        var L = E.legalFirstMoves(g, 'b', remaining);
        if (!L.moves.length) { busy = false; endTurn(); return; }
        // اختيار جشع: النقلة التي تُنقص أكبر عدد من النقاط
        var bestMv = null, bestPip = Infinity;
        L.moves.forEach(function (m) {
          var n = E.applyMove(g, 'b', m), p = E.pipCount(n, 'b');
          if (p < bestPip) { bestPip = p; bestMv = m; }
        });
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

    function draw() {
      grid.textContent = '';
      t.forEach(function (v, i) {
        var b = el('button', 'tile' + (v ? '' : ' empty'), v ? String(v) : '');
        b.type = 'button';
        b.disabled = !v;
        b.setAttribute('aria-label', v ? 'مربع ' + v : 'الفراغ');
        b.addEventListener('click', function () {
          if (!E.canSlide(t, i)) return;
          var blankWas = t.indexOf(0);
          t = E.slide(t, i); moves++;
          draw();
          var moved = grid.children[blankWas];
          if (moved && !moved.disabled) moved.focus();
        });
        grid.appendChild(b);
      });
      movesEl.textContent = 'النقلات: ' + iso(String(moves));
      var done = t.every(function (v, i) { return v === (i + 1) % 16; });
      statusEl.textContent = done ? 'رتّبتها. أحسنت.' : 'حرّك أي مربع ملاصق للفراغ.';
    }
    newBtn.addEventListener('click', function () { t = E.scramble(200); moves = 0; draw(); });
    draw();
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
      else out.appendChild(renderTaawla(f));
      var extra = '';
      if (kind === 'fifteen' && f.pos) {
        var inv = E.inversions(f.pos), blank = f.pos.indexOf(0), rowFromBottom = 4 - Math.floor(blank / 4);
        extra = ' الانعكاسات هنا ' + iso(String(inv)) + ' وصف الفراغ من الأسفل ' + iso(String(rowFromBottom)) + '، والمجموع ' + iso(String(inv + rowFromBottom)) + '، وهو ' + ((inv + rowFromBottom) % 2 ? 'فردي، أي أن الوضع قابل للحل.' : 'زوجي، أي أن الوضع غير قابل للحل.');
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
    var x = document.querySelector('[data-example]'); if (x) initExample(x);
  });
})();
