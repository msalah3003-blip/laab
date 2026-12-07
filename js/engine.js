/* محركات الألعاب: منطق خالص بلا DOM. يعمل في المتصفح وفي node للاختبار. */
(function (root) {
  'use strict';

  /* ---------- الطاولة (backgammon) ---------- */
  // اللوحة: 24 نقطة. الموجب أبيض، السالب أسود.
  // الأبيض يتحرك من 24 نحو 1، بيته 1..6. الأسود يتحرك من 1 نحو 24، بيته 19..24.
  function newGame() {
    var p = new Array(24).fill(0);
    p[0] = 2; p[11] = 5; p[16] = 3; p[18] = 5;      // أبيض: نقطة1=2، 12=5، 17=3، 19=5
    p[23] = -2; p[12] = -5; p[7] = -3; p[5] = -5;   // أسود
    return { points: p, bar: { w: 0, b: 0 }, off: { w: 0, b: 0 }, turn: 'w' };
  }

  function clone(g) {
    return { points: g.points.slice(), bar: { w: g.bar.w, b: g.bar.b }, off: { w: g.off.w, b: g.off.b }, turn: g.turn };
  }

  function sign(side) { return side === 'w' ? 1 : -1; }
  function homeStart(side) { return side === 'w' ? 0 : 18; }      // فهرس أول نقطة في البيت
  function homeEnd(side) { return side === 'w' ? 5 : 23; }
  function inHome(idx, side) { return side === 'w' ? idx <= 5 : idx >= 18; }
  function allHome(g, side) {
    var s = sign(side), i;
    if (g.bar[side] > 0) return false;
    for (i = 0; i < 24; i++) {
      if (g.points[i] * s > 0 && !inHome(i, side)) return false;
    }
    return true;
  }
  function dirFor(side) { return side === 'w' ? -1 : 1; }        // اتجاه الحركة في الفهارس
  function target(idx, side, die) { return idx + dirFor(side) * die; }

  // وجهة مسموحة؟ (بدون النظر إلى قاعدة الاستخدام الأقصى للنرد)
  function canLand(g, to, side) {
    if (to < 0 || to > 23) return null;
    var v = g.points[to];
    if (v * sign(side) < 0 && Math.abs(v) >= 2) return false; // نقطة مصنوعة للخصم
    return true;
  }

  // كل النقلات المفردة الممكنة الآن (من موضع معيّن للنرد)
  function singleMoves(g, side, die) {
    var out = [], s = sign(side), i, from, to;
    if (g.bar[side] > 0) {
      // الدخول من البار: الأبيض يدخل 25-die (فهرس 24-die)، الأسود يدخل die-1
      to = side === 'w' ? 24 - die : die - 1;
      if (to >= 0 && to <= 23 && canLand(g, to, side)) out.push({ from: 'bar', to: to, die: die, hit: g.points[to] * s < 0 });
      return out;
    }
    for (i = 0; i < 24; i++) {
      if (g.points[i] * s <= 0) continue;
      to = target(i, side, die);
      if (to >= 0 && to <= 23) {
        if (canLand(g, to, side)) out.push({ from: i, to: to, die: die, hit: g.points[to] * s < 0 });
      } else if (allHome(g, side)) {
        // الخروج: يجب أن يكون الرقم كافياً للوصول إلى ما بعد الحافة
        var need = side === 'w' ? i + 1 : 24 - i;
        if (die === need) out.push({ from: i, to: 'off', die: die, hit: false });
        else if (die > need) {
          // يُسمح بالتجاوز فقط إذا لم يكن هناك قطعة أبعد
          var farther = false, j;
          if (side === 'w') { for (j = i + 1; j <= 5; j++) if (g.points[j] > 0) farther = true; }
          else { for (j = 18; j < i; j++) if (g.points[j] < 0) farther = true; }
          if (!farther) out.push({ from: i, to: 'off', die: die, hit: false });
        }
      }
    }
    return out;
  }

  function applyMove(g, side, mv) {
    var n = clone(g), s = sign(side);
    if (mv.from === 'bar') n.bar[side] -= 1;
    else n.points[mv.from] -= s;
    if (mv.to === 'off') { n.off[side] += 1; return n; }
    if (n.points[mv.to] * s < 0) { n.points[mv.to] += s; n.bar[side === 'w' ? 'b' : 'w'] += 1; }
    n.points[mv.to] += s;
    return n;
  }

  // كل متتاليات النقلات الممكنة (أقصاها 4 مع الدوبل)، مع الاحتفاظ بالأطول فقط
  function sequences(g, side, dice) {
    var results = [];
    function walk(state, remaining, acc) {
      var any = false, i, mvs;
      for (i = 0; i < remaining.length; i++) {
        mvs = singleMoves(state, side, remaining[i]);
        if (mvs.length) {
          any = true;
          mvs.forEach(function (mv) {
            var rest = remaining.slice(0, i).concat(remaining.slice(i + 1));
            walk(applyMove(state, side, mv), rest, acc.concat([mv]));
          });
        }
      }
      if (!any) results.push({ moves: acc, used: acc.length, state: state });
    }
    walk(clone(g), dice.slice(), []);
    var max = results.reduce(function (a, r) { return Math.max(a, r.used); }, 0);
    return results.filter(function (r) { return r.used === max; });
  }

  // النقلات المفردة التي تظهر كخطوة أولى في متتالية مثلى
  function legalFirstMoves(g, side, dice) {
    var seqs = sequences(g, side, dice), seen = {}, out = [];
    seqs.forEach(function (sq) {
      if (!sq.moves.length) return;
      var m = sq.moves[0], key = m.from + '>' + m.to + ':' + m.die;
      if (!seen[key]) { seen[key] = 1; out.push(m); }
    });
    return { moves: out, best: seqs.length ? seqs[0].used : 0, any: seqs.some(function (s) { return s.used > 0; }) };
  }

  function rollDice(rnd) {
    var r = rnd || Math.random;
    var a = 1 + Math.floor(r() * 6), b = 1 + Math.floor(r() * 6);
    return a === b ? [a, a, a, a] : [a, b];
  }

  function pipCount(g, side) {
    var s = sign(side), n = 0, i;
    n += g.bar[side] * 25;
    for (i = 0; i < 24; i++) {
      var v = g.points[i] * s;
      if (v > 0) n += v * (side === 'w' ? i + 1 : 24 - i);
    }
    return n;
  }

  function winner(g) { if (g.off.w >= 15) return 'w'; if (g.off.b >= 15) return 'b'; return null; }

  /* ---------- الخمسة عشر (15-puzzle) ---------- */
  function fifteenSolved() { var a = [], i; for (i = 1; i <= 15; i++) a.push(i); a.push(0); return a; }

  function inversions(t) {
    var n = 0, i, j;
    for (i = 0; i < t.length; i++) {
      if (!t[i]) continue;
      for (j = i + 1; j < t.length; j++) { if (t[j] && t[j] < t[i]) n++; }
    }
    return n;
  }

  // قابلية الحل: عرض 4 زوجي، فالشرط أن يكون عدد الانعكاسات + رقم صف الفراغ (من الأسفل) فردياً
  function isSolvable(t) {
    var blank = t.indexOf(0), rowFromBottom = 4 - Math.floor(blank / 4);
    return (inversions(t) + rowFromBottom) % 2 === 1;
  }

  function canSlide(t, idx) {
    var b = t.indexOf(0), r1 = Math.floor(b / 4), c1 = b % 4, r2 = Math.floor(idx / 4), c2 = idx % 4;
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  function slide(t, idx) {
    if (!canSlide(t, idx)) return t;
    var n = t.slice(), b = t.indexOf(0);
    n[b] = n[idx]; n[idx] = 0;
    return n;
  }

  function scramble(steps, rnd) {
    var r = rnd || Math.random, t = fifteenSolved(), i, opts, k;
    for (k = 0; k < (steps || 200); k++) {
      opts = [];
      for (i = 0; i < 16; i++) if (canSlide(t, i)) opts.push(i);
      t = slide(t, opts[Math.floor(r() * opts.length)]);
    }
    if (inversions(t) === 0 && t[15] === 0) return scramble(steps, rnd); // لا تخرج بحلّ
    return t;
  }

  var api = {
    newGame: newGame, clone: clone, sign: sign, allHome: allHome, inHome: inHome,
    singleMoves: singleMoves, applyMove: applyMove, sequences: sequences,
    legalFirstMoves: legalFirstMoves, rollDice: rollDice, pipCount: pipCount, winner: winner,
    fifteenSolved: fifteenSolved, inversions: inversions, isSolvable: isSolvable,
    canSlide: canSlide, slide: slide, scramble: scramble
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LaabEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
