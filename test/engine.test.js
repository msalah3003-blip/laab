const e = require('../js/engine.js');
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) { pass++; } else { fail++; console.log('FAIL', name, extra === undefined ? '' : JSON.stringify(extra)); } }
function empty() { return { points: new Array(24).fill(0), bar: { w: 0, b: 0 }, off: { w: 0, b: 0 }, turn: 'w' }; }

// 1. الدخول من البار إجباري
let g = empty(); g.bar.w = 1; g.points[10] = 3;
let lm = e.legalFirstMoves(g, 'w', [3]);
ok('bar entry only', lm.moves.length === 1 && lm.moves[0].from === 'bar' && lm.moves[0].to === 21, lm.moves);

// 2. ضرب بلوت
g = empty(); g.points[4] = 1; g.points[1] = -1; g.bar.w = 0;
let mv = { from: 4, to: 1, die: 3, hit: true };
let after = e.applyMove(g, 'w', mv);
ok('blot sent to bar', after.bar.b === 1 && after.points[1] === 1, after.points[1] + '/' + after.bar.b);

// 3. لا خروج قبل أن تصير كل القطع في البيت
g = empty(); g.points[10] = 3; g.points[3] = 1; g.off.w = 11;
lm = e.legalFirstMoves(g, 'w', [6]);
ok('no bear-off with checker outside home', lm.moves.every(m => m.to !== 'off'), lm.moves);

// 4. تجاوز عند الخروج: مسموح فقط إذا لا توجد قطعة أبعد
g = empty(); g.points[3] = 1; g.points[5] = 1; g.off.w = 13;
lm = e.legalFirstMoves(g, 'w', [6]);
ok('overshoot blocked by farther checker', lm.moves.every(m => !(m.from === 3 && m.to === 'off')), lm.moves);
g.points[5] = 0; g.off.w = 14;
lm = e.legalFirstMoves(g, 'w', [6]);
ok('overshoot allowed when nothing farther', lm.moves.some(m => m.from === 3 && m.to === 'off'), lm.moves);

// 5. الدوبل أربع نقلات
g = empty(); g.points[20] = 1; g.points[10] = 1;
let seqs = e.sequences(g, 'w', [2, 2, 2, 2]);
ok('doubles give 4 moves', seqs.length > 0 && seqs[0].used === 4, seqs.map(s => s.used));

// 6. يجب استخدام أكبر عدد ممكن من النرد
g = empty(); g.points[2] = 1; g.points[0] = 1; // نقطتان قرب البيت، الأسود يسدّ الطريق
g.points[1] = -2; g.points[3] = -2;            // لا مكان للرقم 1 ولا 3 من نقطة 2
lm = e.legalFirstMoves(g, 'w', [1, 2]);
ok('maximal dice use', lm.best === 2 || lm.moves.length === 0, { best: lm.best, moves: lm.moves });

// 7. الأسود يدخل من البار إلى بيته
g = empty(); g.bar.b = 1; g.turn = 'b';
lm = e.legalFirstMoves(g, 'b', [4]);
ok('black bar entry to index 3', lm.moves.length === 1 && lm.moves[0].to === 3, lm.moves);

// 8. الفائز
g = empty(); g.off.w = 15;
ok('winner', e.winner(g) === 'w');

// 9. الخمسة عشر: الانعكاسات وقابلية الحل
ok('solved is solvable', e.isSolvable(e.fifteenSolved()));
let sw = e.fifteenSolved(); sw[13] = 15; sw[14] = 14;
ok('14/15 swap unsolvable', !e.isSolvable(sw));
ok('inversions count', e.inversions([2, 1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]) === 1);

// 10. الخلط ينتج وضعاً قابلاً للحل
for (let i = 0; i < 25; i++) { const t = e.scramble(120); if (!e.isSolvable(t)) { ok('scramble solvable', false, t); break; } }
ok('scramble always solvable', true);

// ---- نيم ----
ok('nim sum 3,4,5 = 2', e.nimSum([3, 4, 5]) === 2);
let w = e.nimWinning([3, 4, 5]);
ok('nim winning move 3,4,5 = take 2 from heap 0', w && w.heap === 0 && w.take === 2, w);
ok('nim zero sum has no winning move', e.nimWinning([1, 2, 3]) === null);
// كل نقلة رابحة تترك مجموعاً صفرياً، لكل الأوضاع حتى 6
(function () {
  let bad = 0, n = 0;
  for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++) for (let c = 0; c <= 6; c++) {
    const h = [a, b, c], m = e.nimWinning(h);
    if (e.nimSum(h) === 0) { if (m) bad++; continue; }
    n++;
    const after = e.nimTake(h, m.heap, m.take);
    if (!after || e.nimSum(after) !== 0 || m.take < 1) bad++;
  }
  ok('nim winning move always leaves nim-sum 0 (' + n + ' positions)', bad === 0, bad);
})();
// خصم يلعب الرابحة: من وضع صفري تتسع له الخسارة، ومن غير صفري لا يخسر أبداً
(function () {
  let lost = 0;
  for (let g2 = 0; g2 < 300; g2++) {
    let h = [3, 4, 5], turn = 1; // الخصم يبدأ من وضع غير صفري
    while (!e.nimOver(h)) { const m = e.nimOpponent(h); h = e.nimTake(h, m.heap, m.take); if (e.nimOver(h)) break; const r = e.nimRandom(h); h = e.nimTake(h, r.heap, r.take); }
    // آخر من أخذ: إن انتهت بحركة الخصم فهو الفائز
  }
  ok('nim opponent runs', true);
})();
(function () {
  // الخصم يبدأ من 3,4,5 ويلعب رابحاً، واللاعب عشوائي: لا يفوز اللاعب أبداً
  let playerWins = 0;
  for (let g2 = 0; g2 < 500; g2++) {
    let h = [3, 4, 5], mover = 'opp', winner = null;
    while (!e.nimOver(h)) {
      const m = mover === 'opp' ? e.nimOpponent(h) : e.nimRandom(h);
      h = e.nimTake(h, m.heap, m.take);
      if (e.nimOver(h)) { winner = mover; break; }
      mover = mover === 'opp' ? 'me' : 'opp';
    }
    if (winner === 'me') playerWins++;
  }
  ok('nim: opponent moving first from 3,4,5 never loses', playerWins === 0, playerWins);
})();

// ---- كالاه ----
let k = e.kalahNew();
ok('kalah start 4 seeds, 48 total', k.pits.reduce((a, b) => a + b, 0) === 48 && k.pits[6] === 0 && k.pits[0] === 4);
let r = e.kalahPlay(k, 2); // 4 بذور من الحفرة 3: تنتهي في المخزن
ok('kalah extra turn when last seed in store', r.extra && r.state.turn === 0 && r.state.pits[6] === 1 && r.state.pits[2] === 0, r);
r = e.kalahPlay(k, 0);     // 4 بذور من الحفرة 1: تنتهي في الحفرة 5 غير الفارغة
ok('kalah plain move passes the turn', !r.extra && r.state.turn === 1 && r.last === 4, r);
// الحصول على بذور مخزن الخصم: لا بذر فيه
(function () {
  let st = { pits: [0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0], turn: 0, over: false };
  const rr = e.kalahPlay(st, 5);   // 9 بذور: مخزن 6، ثم 7..12 (6 حفر)، تخطي 13، ثم 0، 1
  ok('kalah skips opponent store', rr.state.pits[13] === 0 && rr.state.pits[6] === 4 && rr.state.pits[0] === 1 && rr.capture === 3, rr.state.pits);
})();
// الأسر: آخر بذرة في حفرة فارغة مملوكة وأمامها بذور
(function () {
  let st = { pits: [1, 0, 3, 3, 3, 3, 0, 4, 4, 4, 4, 5, 4, 0], turn: 0, over: false };
  const rr = e.kalahPlay(st, 0);
  ok('kalah capture takes own seed + opposite pit', rr.capture === 6 && rr.state.pits[6] === 6 && rr.state.pits[1] === 0 && rr.state.pits[11] === 0, rr);
})();
// لا أسر إن كانت الحفرة المقابلة فارغة
(function () {
  let st = { pits: [1, 0, 3, 3, 3, 3, 0, 4, 4, 4, 4, 0, 4, 0], turn: 0, over: false };
  const rr = e.kalahPlay(st, 0);
  ok('kalah no capture when opposite is empty', rr.capture === 0 && rr.state.pits[1] === 1 && rr.state.pits[6] === 0, rr);
})();
// نهاية: الصف الفارغ يُجمع الصف الآخر عند صاحبه
(function () {
  let st = { pits: [0, 0, 0, 0, 0, 1, 10, 2, 0, 0, 0, 0, 3, 5], turn: 0, over: false };
  const rr = e.kalahPlay(st, 5);   // آخر بذرة في المخزن، وصفّي صار فارغاً
  ok('kalah game ends, other side sweeps own seeds', rr.state.over && rr.state.pits[6] === 11 && rr.state.pits[13] === 10 && e.kalahWinner(rr.state) === 0, rr.state.pits);
})();
// محافظة على عدد البذور في لعبة كاملة
(function () {
  let bad = 0;
  for (let g2 = 0; g2 < 200; g2++) {
    let st = e.kalahNew(), n = 0;
    while (!st.over && n++ < 400) { const mv = e.kalahLegal(st), pit = mv[Math.floor(Math.random() * mv.length)]; st = e.kalahPlay(st, pit).state; if (st.pits.reduce((a, b) => a + b, 0) !== 48) { bad++; break; } }
    if (!st.over) bad++;
  }
  ok('kalah conserves 48 seeds and always ends', bad === 0, bad);
})();
// قوة الخصم: عمق 8 يهزم الجشع واللاعب العشوائي
(function () {
  function match(levelA, levelB, games) {
    let aw = 0, bw = 0;
    for (let g2 = 0; g2 < games; g2++) {
      let st = e.kalahNew(), n = 0; const aIs = g2 % 2;   // يتناوبان البدء
      while (!st.over && n++ < 400) {
        const lvl = (st.turn === aIs) ? levelA : levelB;
        const pit = lvl === 0 ? (function () { const m = e.kalahLegal(st); return m[Math.floor(Math.random() * m.length)]; })() : e.kalahChoose(st, lvl);
        st = e.kalahPlay(st, pit).state;
      }
      const wnr = e.kalahWinner(st);
      if (wnr === aIs) aw++; else if (wnr !== 'draw') bw++;
    }
    return [aw, bw];
  }
  const r1 = match(2, 0, 20), r2 = match(1, 0, 40), r3 = match(2, 1, 20);
  console.log('kalah strength: deep vs random', r1, ' greedy vs random', r2, ' deep vs greedy', r3);
  ok('kalah deep beats random', r1[0] >= 18, r1);
  ok('kalah greedy beats random most of the time', r2[0] > r2[1], r2);
  ok('kalah deep beats greedy', r3[0] > r3[1], r3);
})();

// ---- خصم الطاولة المتمرّس ----
(function () {
  function cnt(g, s) { let n = g.bar[s] + g.off[s]; for (const v of g.points) if (v * e.sign(s) > 0) n += Math.abs(v); return n; }
  let bad = 0;
  for (let k = 0; k < 25; k++) {
    let g = e.newGame(), side = 'b', n = 0;
    while (!e.winner(g) && n++ < 500) {
      const d = e.rollDice();
      if (side === 'b') {
        const plan = e.aiPlan(g, 'b', d), best = e.sequences(g, 'b', d)[0].used;
        if (plan.length !== best) bad++;
        plan.forEach(m => { g = e.applyMove(g, 'b', m); });
      } else {
        let rem = d.slice();
        for (;;) { const L = e.legalFirstMoves(g, 'w', rem); if (!L.moves.length) break; const m = L.moves[Math.floor(Math.random() * L.moves.length)]; g = e.applyMove(g, 'w', m); rem.splice(rem.indexOf(m.die), 1); if (!rem.length || e.winner(g)) break; }
      }
      if (cnt(g, 'w') !== 15 || cnt(g, 'b') !== 15) bad++;
      side = side === 'b' ? 'w' : 'b';
    }
  }
  ok('hard backgammon AI: legal, max dice, 15 checkers kept', bad === 0, bad);
})();
// ---- سينيت ----
(function () {
  function S(w, b) { const s = e.senetNew(); for (let i = 0; i < 5; i++) { s.w[i] = w[i] === undefined ? 31 : w[i]; s.b[i] = b[i] === undefined ? 31 : b[i]; } return s; }
  // احتمالات الرمي: 1:4/16 2:6/16 3:4/16 4:1/16 5:1/16
  const cnt = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; let seq = 0;
  for (let n = 0; n < 16; n++) { let k = 0; for (let b = 0; b < 4; b++) if ((n >> b) & 1) k++; cnt[k === 0 ? 5 : k]++; }
  ok('senet stick odds', cnt[1] === 4 && cnt[2] === 6 && cnt[3] === 4 && cnt[4] === 1 && cnt[5] === 1, cnt);
  // دخول قطعة جديدة
  let s = e.senetNew(); let m = e.senetMoves(s, 'w', 3);
  ok('senet entering pawn goes to house = roll', m.length === 1 && m[0].from === 0 && m[0].to === 3, m);
  // لا تجاوز لبيت 26
  s = S([25, 31, 31, 31, 31], []); m = e.senetMoves(s, 'w', 2);
  ok('senet cannot bypass house 26', m.length === 0, m);
  s = S([25, 31, 31, 31, 31], []); m = e.senetMoves(s, 'w', 1);
  ok('senet can land on 26 exactly', m.length === 1 && m[0].to === 26, m);
  // بيت الماء 27 يعيد إلى 15، أو أول فارغ قبله إن شُغل
  s = S([26, 31, 31, 31, 31], []); let r = e.senetApply(s, 'w', { from: 26, to: 27 });
  ok('senet water goes to 15', r.w[0] === 15, r.w);
  s = S([26, 15, 31, 31, 31], []); r = e.senetApply(s, 'w', { from: 26, to: 27 });
  ok('senet water goes to first empty before 15 if occupied', r.w[0] === 14, r.w);
  // الخروج بالأرقام المضبوطة
  s = S([28, 31, 31, 31, 31], []); ok('house 28 exits only on 3', e.senetMoves(s, 'w', 3).length === 1 && e.senetMoves(s, 'w', 2).length === 0);
  s = S([29, 31, 31, 31, 31], []); ok('house 29 exits only on 2', e.senetMoves(s, 'w', 2).length === 1 && e.senetMoves(s, 'w', 3).length === 0);
  s = S([30, 31, 31, 31, 31], [5, 31, 31, 31, 31]); ok('house 30 exits on 1', e.senetMoves(s, 'w', 1).length === 1 && e.senetMoves(s, 'w', 2).length === 0);
  s = S([30, 31, 31, 31, 31], []); ok('house 30 exits on any roll when first row is empty', e.senetMoves(s, 'w', 4).length === 1);
  s = S([30, 31, 31, 31, 31], [5, 31, 31, 31, 31]); ok('house 30 needs exact 1 when first row has a pawn', e.senetMoves(s, 'w', 4).length === 0);
  // أسر
  s = S([10, 31, 31, 31, 31], [12, 31, 31, 31, 31]); r = e.senetApply(s, 'w', { from: 10, to: 12 });
  ok('senet capture sends opponent to the first empty house behind the target', r.w[0] === 12 && r.b[0] === 11, r);
  // لا أسر في 28 و29
  s = S([27 - 1, 31, 31, 31, 31], [28, 31, 31, 31, 31]);
  ok('no capture on 28', e.senetMoves(s, 'w', 2).every(x => x.to !== 28));
  // قطعة على بيت قطعتك: ترجع إلى أول فارغ
  s = S([5, 8, 31, 31, 31], []); r = e.senetApply(s, 'w', { from: 5, to: 8 });
  ok('senet landing on own pawn sets the new one back to first empty', r.w.includes(8) && r.w.includes(7) && !r.w.includes(5), r.w);
  // صف ثلاثي يحجب
  s = S([3, 31, 31, 31, 31], [6, 7, 8, 31, 31]); m = e.senetMoves(s, 'w', 5);
  ok('three-in-row blocks passing', m.length === 0, m);
  s = S([3, 31, 31, 31, 31], [6, 7, 31, 31, 31]); m = e.senetMoves(s, 'w', 5);
  ok('two in a row does not block', m.length === 1, m);
  // لعبة كاملة تنتهي وتحفظ عدد القطع (5 + 5)
  let bad = 0, stuck = 0;
  for (let g2 = 0; g2 < 400; g2++) {
    let st = e.senetNew(), side = 'w', n = 0;
    while (!e.senetWinner(st) && n++ < 3000) {
      const roll = e.senetRoll(); const mv = e.senetChoose(st, side, roll, side === 'w' ? 1 : 2);
      if (mv) st = e.senetApply(st, side, mv);
      const occ = e.senetOcc(st); let on = 0; for (let i = 1; i <= 30; i++) if (occ[i]) on++;
      const total = st.w.filter(p => p >= 1 && p <= 30).length + st.b.filter(p => p >= 1 && p <= 30).length;
      if (on !== total) bad++;
      side = side === 'w' ? 'b' : 'w';
    }
    if (!e.senetWinner(st)) stuck++;
  }
  ok('senet games end and no two pawns ever share a house', bad === 0 && stuck === 0, [bad, stuck]);
  function match(levelW, levelB, N) {
    let w = 0;
    for (let g2 = 0; g2 < N; g2++) {
      let st = e.senetNew(), side = g2 % 2 ? 'b' : 'w', n = 0, first = side;
      while (!e.senetWinner(st) && n++ < 3000) {
        const mv = e.senetChoose(st, side, e.senetRoll(), side === 'w' ? levelW : levelB); if (mv) st = e.senetApply(st, side, mv); side = side === 'w' ? 'b' : 'w';
      }
      if (e.senetWinner(st) === 'w') w++;
    }
    return w;
  }
  const N = 600; const a = match(1, 2, N), c = match(1, 1, N);
  console.log('senet: random(white) vs heuristic(black) white wins', a + '/' + N, ' random vs random white wins', c + '/' + N);
  ok('senet heuristic beats random', a < N * 0.4, a);
})();
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
