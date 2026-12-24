const test = require('node:test');
const assert = require('node:assert/strict');
const Chess = require('../chess/engine.js');

const count = (pos, depth) => (depth === 0 ? 1 : Chess.legalMoves(pos).reduce((n, m) => n + count(Chess.play(pos, m), depth - 1), 0));
const go = (pos, from, to) => Chess.play(pos, Chess.legalMoves(pos).find((m) => m.from === Chess.squareIndex(from) && m.to === Chess.squareIndex(to)));

// "Perft": the number of possible games to a depth. These totals are published on the
// Chess Programming Wiki, and one wrong rule (castling, en passant, promotion) changes them.
for (const [name, fen, totals] of [
  ['the opening', Chess.START, [20, 400, 8902]],
  ['a busy middle game', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['an endgame with en passant pins', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['promotions and castling', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
]) {
  test(`counts every legal move from ${name}`, () => totals.forEach((n, i) => assert.equal(count(Chess.fromFen(fen), i + 1), n)));
}

test('sees checkmate, stalemate and dead draws', () => {
  let pos = Chess.fromFen(Chess.START);
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) pos = go(pos, a, b);
  assert.deepEqual(Chess.result(pos), { winner: 'b', reason: 'checkmate' });
  assert.equal(Chess.result(Chess.fromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).reason, 'stalemate');
  assert.match(Chess.result(Chess.fromFen('7k/8/6K1/8/8/8/8/2B5 w - - 0 1')).reason, /not enough/);
  assert.equal(Chess.result(Chess.fromFen('7k/8/6K1/8/8/8/8/2R5 w - - 0 1')), null);
});

test('calls a draw when a position comes up three times', () => {
  let pos = Chess.fromFen(Chess.START);
  const keys = [Chess.key(pos)];
  for (let i = 0; i < 2; i++) for (const [a, b] of [['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8']]) { pos = go(pos, a, b); keys.push(Chess.key(pos)); }
  assert.match(Chess.result(pos, keys).reason, /three times/);
});

test('writes moves in standard notation', () => {
  const find = (fen, from, to) => { const p = Chess.fromFen(fen); return Chess.notation(p, Chess.legalMoves(p).find((m) => m.from === Chess.squareIndex(from) && m.to === Chess.squareIndex(to))); };
  assert.equal(find(Chess.START, 'g1', 'f3'), 'Nf3');
  assert.equal(find('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1', 'g1'), 'O-O');
  assert.equal(find('4k3/8/8/8/8/8/8/R4R1K w - - 0 1', 'a1', 'd1'), 'Rad1');
  assert.equal(find('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8'), 'a8=Q+');
});

test('the computer takes a mate in one at every level, and wins a free queen', () => {
  const mate = Chess.fromFen('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1');
  for (const level of [1, 2, 3]) assert.equal(Chess.notation(mate, Chess.bestMove(mate, level)), 'Rd8#');
  const free = Chess.fromFen('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1');
  assert.equal(Chess.notation(free, Chess.bestMove(free, 2)), 'exd5');
});
