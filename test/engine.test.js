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

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
