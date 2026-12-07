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

  /* ---------- نيم (Nim): لعب عادي، آخر من يأخذ يفوز ---------- */
  function nimSum(h) { return h.reduce(function (a, b) { return a ^ b; }, 0); }
  function nimTake(h, heap, n) {
    if (heap < 0 || heap >= h.length || n < 1 || n > h[heap]) return null;
    var o = h.slice(); o[heap] -= n; return o;
  }
  // النقلة الرابحة إن وُجدت: خفّض كومة إلى (حجمها XOR المجموع) حين يكون ذلك أصغر منها
  function nimWinning(h) {
    var x = nimSum(h), i;
    if (x === 0) return null;
    for (i = 0; i < h.length; i++) {
      if ((h[i] ^ x) < h[i]) return { heap: i, take: h[i] - (h[i] ^ x) };
    }
    return null;
  }
  function nimRandom(h, rnd) {
    var r = rnd || Math.random, opts = [], i;
    for (i = 0; i < h.length; i++) if (h[i] > 0) opts.push(i);
    var heap = opts[Math.floor(r() * opts.length)];
    return { heap: heap, take: 1 + Math.floor(r() * h[heap]) };
  }
  // الخصم: يلعب الرابحة حين تكون موجودة، وإلا نقلة عشوائية (لا مفرّ له إن لم تخطئ أنت)
  function nimOpponent(h, rnd) { return nimWinning(h) || nimRandom(h, rnd); }
  function nimOver(h) { return h.every(function (v) { return v === 0; }); }

  /* ---------- كالاه (مانكالا الحديثة): ست حفر لكل لاعب وأربع بذور في كل حفرة ---------- */
  // المصفوفة: 0..5 حفر اللاعب 0، 6 مخزنه، 7..12 حفر اللاعب 1، 13 مخزنه. البذر عكس عقارب الساعة (فهرس يزيد).
  function kalahNew(seeds) {
    var s = seeds || 4, p = [], i;
    for (i = 0; i < 14; i++) p.push((i === 6 || i === 13) ? 0 : s);
    return { pits: p, turn: 0, over: false };
  }
  function kalahStore(player) { return player === 0 ? 6 : 13; }
  function kalahPitsOf(player) { return player === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]; }
  function kalahLegal(st) {
    if (st.over) return [];
    return kalahPitsOf(st.turn).filter(function (i) { return st.pits[i] > 0; });
  }
  // يعيد حالة جديدة ووصفاً للنقلة: {state, last, extra, capture, sown}
  function kalahPlay(st, pit) {
    var s = { pits: st.pits.slice(), turn: st.turn, over: st.over }, me = st.turn, store = kalahStore(me), opp = kalahStore(1 - me);
    if (st.over || kalahPitsOf(me).indexOf(pit) < 0 || s.pits[pit] === 0) return null;
    var n = s.pits[pit], i = pit, sown = n;
    s.pits[pit] = 0;
    while (n > 0) {
      i = (i + 1) % 14;
      if (i === opp) continue;           // لا يُبذر في مخزن الخصم
      s.pits[i]++; n--;
    }
    var extra = false, capture = 0;
    if (i === store) extra = true;
    else if (kalahPitsOf(me).indexOf(i) >= 0 && s.pits[i] === 1 && s.pits[12 - i] > 0) {
      capture = s.pits[i] + s.pits[12 - i];
      s.pits[store] += capture; s.pits[i] = 0; s.pits[12 - i] = 0;
    }
    // نهاية اللعبة: صفّ فارغ، فيذهب ما بقي في الصف الآخر إلى مخزن صاحبه
    var mine = kalahPitsOf(0).every(function (k) { return s.pits[k] === 0; });
    var theirs = kalahPitsOf(1).every(function (k) { return s.pits[k] === 0; });
    if (mine || theirs) {
      kalahPitsOf(0).forEach(function (k) { s.pits[6] += s.pits[k]; s.pits[k] = 0; });
      kalahPitsOf(1).forEach(function (k) { s.pits[13] += s.pits[k]; s.pits[k] = 0; });
      s.over = true;
    } else {
      s.turn = extra ? me : 1 - me;
    }
    return { state: s, last: i, extra: extra, capture: capture, sown: sown };
  }
  function kalahScore(st, player) { return st.pits[kalahStore(player)] - st.pits[kalahStore(1 - player)]; }
  function kalahWinner(st) {
    if (!st.over) return null;
    var d = st.pits[6] - st.pits[13];
    return d > 0 ? 0 : (d < 0 ? 1 : 'draw');
  }
  // بحث ألفا-بيتا بعمق محدود، التقييم فرق المخزنين
  function kalahSearch(st, depth, a, b, me) {
    if (depth === 0 || st.over) return kalahScore(st, me);
    var moves = kalahLegal(st), best, i, v;
    if (st.turn === me) {
      best = -Infinity;
      for (i = 0; i < moves.length; i++) {
        v = kalahSearch(kalahPlay(st, moves[i]).state, depth - 1, a, b, me);
        if (v > best) best = v; if (best > a) a = best; if (a >= b) break;
      }
    } else {
      best = Infinity;
      for (i = 0; i < moves.length; i++) {
        v = kalahSearch(kalahPlay(st, moves[i]).state, depth - 1, a, b, me);
        if (v < best) best = v; if (best < b) b = best; if (a >= b) break;
      }
    }
    return best;
  }
  // level 1: جشع (أكبر مكسب الآن)، level 2: يفكر بعمق
  function kalahChoose(st, level, rnd) {
    var moves = kalahLegal(st), me = st.turn, best = null, bv = -Infinity, i, v, r = rnd || Math.random;
    if (!moves.length) return null;
    for (i = 0; i < moves.length; i++) {
      var res = kalahPlay(st, moves[i]);
      v = level >= 2 ? kalahSearch(res.state, 8, -Infinity, Infinity, me) : kalahScore(res.state, me) + (res.extra ? 0.5 : 0);
      v += r() * 0.01;
      if (v > bv) { bv = v; best = moves[i]; }
    }
    return best;
  }

  /* ---------- خصم الطاولة المتمرّس: يقيّم كل متتالية نقلات ممكنة للدور ---------- */
  // أوزان الخصم المتمرّس: تُضبط بالقياس (انظر test) لا بالتخمين
  var AIW = { blot: 1, made: 1, hit: 1, eps: 0.6 };   // eps: حصة الأدوار التي يلعب فيها بالطريقة الجشعة. قيست: بشري عشوائي 3.6%، بشري جشع 18.8% (250 لعبة)
  function aiTune(o) { for (var k in o) AIW[k] = o[k]; }
  // قيمة الوضع من وجهة نظر side: أعلى أفضل
  function evalState(g, side) {
    var me = side, op = side === 'w' ? 'b' : 'w', s = sign(me), so = sign(op), i, j, v = 0;
    v += pipCount(g, op) - pipCount(g, me);        // السباق
    v -= g.bar[me] * 6;                           // قطعتي على البار
    var homeMade = 0, made = 0, blotsLoss = 0;
    for (i = 0; i < 24; i++) {
      var c = g.points[i] * s;
      if (c >= 2) { made++; if (inHome(i, me)) homeMade++; }
      else if (c === 1) {
        // قطعة وحيدة: كم احتمال أن تُضرب، وكم تخسر إن ضُربت
        var shooters = 0, indirect = 0;
        for (j = 0; j < 24; j++) {
          if (g.points[j] * so <= 0) continue;
          var dist = (i - j) * dirFor(op);
          if (dist >= 1 && dist <= 6) shooters += 1;
          else if (dist >= 7 && dist <= 12) indirect += 1;
        }
        if (g.bar[op] > 0) { var db = side === 'w' ? i + 1 : 24 - i; /* دخول الخصم من البار */ if (db >= 1 && db <= 6) shooters += 1; }
        var prob = Math.min(0.7, shooters * 0.28 + indirect * 0.06);
        var cost = 25 - (side === 'w' ? i + 1 : 24 - i);   // ما قطعته القطعة وتخسره
        blotsLoss += prob * (cost + 8);
      }
    }
    v += (made * 2.2 + homeMade * 1.6) * AIW.made;
    v -= blotsLoss * AIW.blot;
    v += g.bar[op] * 5 * AIW.hit;                           // قطعة الخصم على البار تفقده دوراً
    v += (g.off[me] - g.off[op]) * 3;
    return v;
  }
  // يعيد قائمة نقلات الدور كاملة (بالترتيب) للخصم المتمرّس
  function aiPlan(g, side, dice) {
    var seqs = sequences(g, side, dice), best = null, bv = -Infinity, k, v, greedy = Math.random() < AIW.eps;
    for (k = 0; k < seqs.length; k++) {
      v = (greedy ? -pipCount(seqs[k].state, side) : evalState(seqs[k].state, side)) + Math.random() * 0.01;
      if (v > bv) { bv = v; best = seqs[k]; }
    }
    return best ? best.moves : [];
  }

  /* ---------- سينيت: قواعد تيموثي كيندال المُعاد بناؤها (خمس قطع لكل لاعب) ---------- */
  // قطعة: 0 = خارج اللوحة تنتظر، 1..30 = بيت، 31 = خرجت وسُجّلت.
  function senetNew() { return { w: [0, 0, 0, 0, 0], b: [0, 0, 0, 0, 0], turn: 'w' }; }
  function senetRoll(rnd) {
    var r = rnd || Math.random, white = 0, i;
    for (i = 0; i < 4; i++) if (r() < 0.5) white++;
    return white === 0 ? 5 : white;
  }
  function senetOdds() {
    var c = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, n, b, k;
    for (n = 0; n < 16; n++) { k = 0; for (b = 0; b < 4; b++) if ((n >> b) & 1) k++; c[k === 0 ? 5 : k]++; }
    return c;
  }
  function senetCopy(s) { return { w: s.w.slice(), b: s.b.slice(), turn: s.turn }; }
  function senetOcc(s) {
    var o = new Array(31).fill(null), i;
    for (i = 0; i < 5; i++) { if (s.w[i] >= 1 && s.w[i] <= 30) o[s.w[i]] = 'w'; if (s.b[i] >= 1 && s.b[i] <= 30) o[s.b[i]] = 'b'; }
    return o;
  }
  function senetOther(side) { return side === 'w' ? 'b' : 'w'; }
  // أول بيت فارغ خلف البيت h (من h-1 نزولاً)، أو 0 إن لم يوجد
  function senetBehind(occ, h) { var i; for (i = h - 1; i >= 1; i--) if (!occ[i]) return i; return 0; }
  // هل في (from, to] بيت يملكه الخصم ضمن صف من ثلاث قطع متتالية فأكثر؟
  function senetBlocked(occ, from, to, side) {
    var opp = senetOther(side), i, j, run;
    for (i = from + 1; i <= to; i++) {
      if (occ[i] !== opp) continue;
      run = 1; j = i - 1; while (j >= 1 && occ[j] === opp) { run++; j--; }
      j = i + 1; while (j <= 30 && occ[j] === opp) { run++; j++; }
      if (run >= 3) return true;
    }
    return false;
  }
  function senetRowEmpty(occ) { var i; for (i = 1; i <= 10; i++) if (occ[i]) return false; return true; }

  // النقلات الممكنة لجولة (roll): كل نقلة {from, to: رقم أو 'off'}
  function senetMoves(s, side, roll) {
    var occ = senetOcc(s), mine = s[side], seen = {}, out = [], i, pos, to;
    for (i = 0; i < 5; i++) {
      pos = mine[i];
      if (pos === 31 || seen[pos]) continue;
      seen[pos] = 1;
      if (pos === 28) { if (roll === 3) out.push({ from: pos, to: 'off' }); continue; }
      if (pos === 29) { if (roll === 2) out.push({ from: pos, to: 'off' }); continue; }
      if (pos === 30) { if (roll === 1 || senetRowEmpty(occ)) out.push({ from: pos, to: 'off' }); continue; }
      to = pos + roll;
      if (to > 30) continue;
      if (pos < 26 && to > 26) continue;                  // لا يُتجاوز بيت السعادة
      if (senetBlocked(occ, pos, to, side)) continue;    // صف ثلاثي للخصم لا يُمرّ عليه
      if (occ[to] === senetOther(side) && (to === 28 || to === 29)) continue; // لا أسر هناك
      if (occ[to] === senetOther(side) && senetBlocked(occ, to - 1, to, side)) continue;
      out.push({ from: pos, to: to });
    }
    return out;
  }
  function senetApply(s, side, mv) {
    var n = senetCopy(s), mine = n[side], opp = senetOther(side), i, occ, to, idx = mine.indexOf(mv.from);
    if (mv.to === 'off') { mine[idx] = 31; return n; }
    mine[idx] = 0;                                        // نرفعها أولاً فيفرغ بيتها
    occ = senetOcc(n);
    to = mv.to;
    if (to === 27) {                                      // بيت الماء: إلى 15 أو أول فارغ قبله
      var h = occ[15] ? senetBehind(occ, 15) : 15;
      mine[idx] = h; return n;
    }
    if (occ[to] === opp) {                                // أسر: الخصم يرجع إلى أول فارغ خلفه
      var oi = n[opp].indexOf(to);
      mine[idx] = to;
      occ = senetOcc(n); n[opp][oi] = 0; occ[to] = side;
      n[opp][oi] = senetBehind(occ, to);
      return n;
    }
    if (occ[to] === side) {                               // بيت يملكه لاعبه: الجديدة ترجع إلى أول فارغ خلفها
      mine[idx] = senetBehind(occ, to); return n;
    }
    mine[idx] = to; return n;
  }
  function senetWinner(s) {
    if (s.w.every(function (p) { return p === 31; })) return 'w';
    if (s.b.every(function (p) { return p === 31; })) return 'b';
    return null;
  }
  function senetScore(s, side) {
    var opp = senetOther(side), v = 0;
    s[side].forEach(function (p) { v += p === 31 ? 45 : p; });
    s[opp].forEach(function (p) { v -= p === 31 ? 45 : p; });
    // صف ثلاثي يحجب الخصم
    var occ = senetOcc(s), i, run = 0;
    for (i = 1; i <= 30; i++) { if (occ[i] === side) { run++; if (run === 3) v += 4; } else run = 0; }
    return v;
  }
  // level 1: عشوائي. level 2: أفضل وضع تالٍ بالتقييم
  function senetChoose(s, side, roll, level, rnd) {
    var mv = senetMoves(s, side, roll), r = rnd || Math.random, best = null, bv = -Infinity, i, v;
    if (!mv.length) return null;
    if (level === 1) return mv[Math.floor(r() * mv.length)];
    for (i = 0; i < mv.length; i++) {
      v = senetScore(senetApply(s, side, mv[i]), side) + r() * 0.01;
      if (v > bv) { bv = v; best = mv[i]; }
    }
    return best;
  }

  /* ---------- الضامة: لوحة 8×8، اثنتا عشرة قطعة، أسر إجباري متسلسل ---------- */
  // القيمة: 1 قطعة بيضاء، 2 ملك أبيض، -1 قطعة سوداء، -2 ملك أسود. الصف 0 أعلى اللوحة.
  // الأبيض يتحرك نحو الصف 0، والأسود نحو الصف 7. المربعات الداكنة حيث (r+c) فردي.
  var DAM_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  function damaNew() {
    var b = new Array(64).fill(0), r, c;
    for (r = 0; r < 3; r++) for (c = 0; c < 8; c++) if ((r + c) % 2 === 1) b[r * 8 + c] = -1;
    for (r = 5; r < 8; r++) for (c = 0; c < 8; c++) if ((r + c) % 2 === 1) b[r * 8 + c] = 1;
    return { b: b, turn: 1, quiet: 0 };
  }
  function damaCopy(s) { return { b: s.b.slice(), turn: s.turn, quiet: s.quiet }; }
  function damaOwner(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
  function damaIsKing(v) { return Math.abs(v) === 2; }
  function damaForward(side) { return side > 0 ? -1 : 1; }
  function damaLastRow(side) { return side > 0 ? 0 : 7; }
  function damaIn(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

  // كل مسارات الأسر للقطعة في idx، وكل مسار قائمة {to, caps, path}
  function damaCapturesFrom(b, side, idx, king) {
    var out = [], r0 = Math.floor(idx / 8), c0 = idx % 8;
    function walk(r, c, taken, caps, path) {
      var moved = false, i, dr, dc, r1, c1, r2, c2, v;
      for (i = 0; i < 4; i++) {
        dr = DAM_DIRS[i][0]; dc = DAM_DIRS[i][1];
        if (!king && dr !== damaForward(side)) continue;   // القطعة البسيطة لا تأسر للخلف أبداً
        r1 = r + dr; c1 = c + dc; r2 = r + 2 * dr; c2 = c + 2 * dc;
        if (!damaIn(r2, c2)) continue;
        v = b[r1 * 8 + c1];
        if (damaOwner(v) !== -side || taken.indexOf(r1 * 8 + c1) >= 0) continue;
        if (b[r2 * 8 + c2] !== 0 && !(r2 * 8 + c2 === idx)) continue;
        moved = true;
        var nk = !king && r2 === damaLastRow(side);        // الترقية تنهي السلسلة
        if (nk) out.push({ to: r2 * 8 + c2, caps: caps.concat([r1 * 8 + c1]), path: path.concat([r2 * 8 + c2]) });
        else walk(r2, c2, taken.concat([r1 * 8 + c1]), caps.concat([r1 * 8 + c1]), path.concat([r2 * 8 + c2]));
      }
      if (!moved && caps.length) out.push({ to: r * 8 + c, caps: caps.slice(), path: path.slice() });
    }
    walk(r0, c0, [], [], []);
    return out;
  }
  // النقلات القانونية: إن وُجد أسر فهو إجباري، ويختار اللاعب أي مسار شاء
  function damaMoves(s, side) {
    var caps = [], plain = [], i, r, c, v, k, dr, dc, r1, c1;
    for (i = 0; i < 64; i++) {
      v = s.b[i];
      if (damaOwner(v) !== side) continue;
      var seqs = damaCapturesFrom(s.b, side, i, damaIsKing(v));
      for (k = 0; k < seqs.length; k++) { seqs[k].from = i; caps.push(seqs[k]); }
    }
    if (caps.length) return caps;
    for (i = 0; i < 64; i++) {
      v = s.b[i];
      if (damaOwner(v) !== side) continue;
      r = Math.floor(i / 8); c = i % 8;
      for (k = 0; k < 4; k++) {
        dr = DAM_DIRS[k][0]; dc = DAM_DIRS[k][1];
        if (!damaIsKing(v) && dr !== damaForward(side)) continue;
        r1 = r + dr; c1 = c + dc;
        if (!damaIn(r1, c1) || s.b[r1 * 8 + c1] !== 0) continue;
        plain.push({ from: i, to: r1 * 8 + c1, caps: [], path: [r1 * 8 + c1] });
      }
    }
    return plain;
  }
  function damaApply(s, mv) {
    var n = damaCopy(s), v = n.b[mv.from], side = damaOwner(v), i;
    n.b[mv.from] = 0;
    for (i = 0; i < mv.caps.length; i++) n.b[mv.caps[i]] = 0;
    var king = damaIsKing(v) || Math.floor(mv.to / 8) === damaLastRow(side);
    n.b[mv.to] = king ? 2 * side : side;
    n.quiet = mv.caps.length ? 0 : n.quiet + 1;
    n.turn = -side;
    return n;
  }
  function damaWinner(s) {
    var a = damaMoves(s, 1), b = damaMoves(s, -1);
    if (s.quiet >= 100) return 'draw';                     // اختيارنا: 50 دوراً بلا أسر ولا ترقية
    if (!a.length && !b.length) return 'draw';
    if (!a.length) return 'b';
    if (!b.length) return 'w';
    return null;
  }
  function damaScore(s, side) {
    var v = 0, i, p;
    for (i = 0; i < 64; i++) {
      p = s.b[i];
      if (!p) continue;
      var own = damaOwner(p) === side;
      var val = Math.abs(p) === 2 ? 5 : 1;
      if (own) {
        v += val;
        if (Math.abs(p) === 1) v += (side > 0 ? (7 - Math.floor(i / 8)) : Math.floor(i / 8)) * 0.05;
      } else v -= val;
    }
    return v;
  }
  // بحث بالسلب الأقصى مع تقليم ألفا-بيتا. العمق 1 هو التقييم المباشر.
  function damaSearch(s, side, depth, alpha, beta) {
    var mv = damaMoves(s, side), i, v, best = -Infinity, nx;
    if (!mv.length) return -1000 + depth;                 // من لا نقلة له خسر
    if (depth <= 0) return damaScore(s, side);
    for (i = 0; i < mv.length; i++) {
      nx = damaApply(s, mv[i]);
      v = -damaSearch(nx, -side, depth - 1, -beta, -alpha);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  function damaChoose(s, side, level, rnd) {
    var mv = damaMoves(s, side), r = rnd || Math.random, best = null, bv = -Infinity, i, v, depth;
    if (!mv.length) return null;
    if (level === 1) return mv[Math.floor(r() * mv.length)];
    depth = level >= 2 ? 6 : 4;
    for (i = 0; i < mv.length; i++) {
      v = -damaSearch(damaApply(s, mv[i]), -side, depth - 1, -Infinity, Infinity) + r() * 0.001;
      if (v > bv) { bv = v; best = mv[i]; }
    }
    return best;
  }

  var api = {
    newGame: newGame, clone: clone, sign: sign, allHome: allHome, inHome: inHome,
    singleMoves: singleMoves, applyMove: applyMove, sequences: sequences,
    legalFirstMoves: legalFirstMoves, aiPlan: aiPlan,
    damaNew: damaNew, damaMoves: damaMoves, damaApply: damaApply, damaWinner: damaWinner, damaChoose: damaChoose, damaScore: damaScore, senetNew: senetNew, senetOdds: senetOdds, senetRoll: senetRoll, senetMoves: senetMoves, senetApply: senetApply, senetWinner: senetWinner, senetChoose: senetChoose, senetOcc: senetOcc, aiTune: aiTune, evalState: evalState, rollDice: rollDice, pipCount: pipCount, winner: winner,
    fifteenSolved: fifteenSolved, inversions: inversions, isSolvable: isSolvable,
    canSlide: canSlide, slide: slide, scramble: scramble,
    nimSum: nimSum, nimTake: nimTake, nimWinning: nimWinning, nimRandom: nimRandom, nimOpponent: nimOpponent, nimOver: nimOver,
    kalahNew: kalahNew, kalahStore: kalahStore, kalahPitsOf: kalahPitsOf, kalahLegal: kalahLegal, kalahPlay: kalahPlay,
    kalahWinner: kalahWinner, kalahChoose: kalahChoose
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LaabEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
