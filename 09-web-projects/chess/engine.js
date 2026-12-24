// Chess rules and a small computer player. No page code in here, so it can be tested on its own.
//
// A position is { board, turn, castle, ep, half, full }.
//   board  64 squares, a8 first and h1 last. Capital letters are white, lower case black, '' is empty.
//   castle which castling moves are still allowed, such as 'KQkq'
//   ep     the square a pawn just skipped over (for en passant), or -1
//   half   moves since a capture or pawn move (for the fifty-move rule)
const Chess = (() => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const colourOf = (piece) => (piece === '' ? '' : piece < 'a' ? 'w' : 'b');
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const squareName = (i) => 'abcdefgh'[i % 8] + (8 - (i >> 3));
  const squareIndex = (name) => 'abcdefgh'.indexOf(name[0]) + (8 - name[1]) * 8;

  function fromFen(fen) {
    const [rows, turn, castle, ep, half, full] = fen.split(' ');
    const board = [];
    for (const ch of rows.replaceAll('/', '')) {
      if (ch >= '1' && ch <= '8') for (let i = 0; i < Number(ch); i++) board.push('');
      else board.push(ch);
    }
    return { board, turn, castle: castle === '-' ? '' : castle, ep: ep === '-' ? -1 : squareIndex(ep), half: Number(half || 0), full: Number(full || 1) };
  }

  const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ALL = [...STRAIGHT, ...DIAGONAL];
  const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  const SLIDES = { r: STRAIGHT, b: DIAGONAL, q: ALL };
  const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  function attacked(board, square, by) {
    const r = square >> 3, c = square & 7;
    const is = (rr, cc, type) => inside(rr, cc) && board[rr * 8 + cc] === (by === 'w' ? type.toUpperCase() : type);
    const pawnRow = by === 'w' ? r + 1 : r - 1;
    if (is(pawnRow, c - 1, 'p') || is(pawnRow, c + 1, 'p')) return true;
    for (const [dr, dc] of JUMPS) if (is(r + dr, c + dc, 'n')) return true;
    for (const [dr, dc] of ALL) if (is(r + dr, c + dc, 'k')) return true;
    for (const [dr, dc] of ALL) {
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc) && board[rr * 8 + cc] === '') { rr += dr; cc += dc; }
      if (is(rr, cc, 'q') || is(rr, cc, dr && dc ? 'b' : 'r')) return true;
    }
    return false;
  }

  const inCheck = (pos, colour = pos.turn) => attacked(pos.board, pos.board.indexOf(colour === 'w' ? 'K' : 'k'), other(colour));

  // Moves that follow how each piece travels, before asking whether they leave the king in check.
  function roughMoves(pos) {
    const { board, turn, castle, ep } = pos;
    const moves = [];
    for (let from = 0; from < 64; from++) {
      const piece = board[from];
      if (colourOf(piece) !== turn) continue;
      const type = piece.toLowerCase(), r = from >> 3, c = from & 7;
      const add = (to, extra) => moves.push({ from, to, piece, captured: board[to], ...extra });
      if (type === 'p') {
        const step = turn === 'w' ? -1 : 1, last = turn === 'w' ? 0 : 7, home = turn === 'w' ? 6 : 1;
        const push = (to, extra) => {
          if (to >> 3 === last) for (const promotion of ['q', 'r', 'b', 'n']) add(to, { ...extra, promotion });
          else add(to, extra);
        };
        const one = from + step * 8;
        if (board[one] === '') {
          push(one);
          if (r === home && board[one + step * 8] === '') add(one + step * 8, { double: true });
        }
        for (const dc of [-1, 1]) {
          if (!inside(r + step, c + dc)) continue;
          const to = one + dc;
          if (board[to] !== '' && colourOf(board[to]) !== turn) push(to);
          else if (to === ep) add(to, { enPassant: true, captured: board[from + dc] });
        }
      } else if (SLIDES[type]) {
        for (const [dr, dc] of SLIDES[type]) {
          let rr = r + dr, cc = c + dc;
          while (inside(rr, cc)) {
            const to = rr * 8 + cc;
            if (colourOf(board[to]) !== turn) add(to);
            if (board[to] !== '') break;
            rr += dr; cc += dc;
          }
        }
      } else {
        for (const [dr, dc] of type === 'n' ? JUMPS : ALL) {
          if (inside(r + dr, c + dc) && colourOf(board[(r + dr) * 8 + c + dc]) !== turn) add((r + dr) * 8 + c + dc);
        }
        if (type === 'k' && !inCheck(pos)) {
          const [kingSide, queenSide] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
          const safe = (sq) => !attacked(board, sq, other(turn));
          if (castle.includes(kingSide) && !board[from + 1] && !board[from + 2] && safe(from + 1) && safe(from + 2)) add(from + 2, { castle: 'king' });
          if (castle.includes(queenSide) && !board[from - 1] && !board[from - 2] && !board[from - 3] && safe(from - 1) && safe(from - 2)) add(from - 2, { castle: 'queen' });
        }
      }
    }
    return moves;
  }

  const CORNERS = { 0: 'q', 7: 'k', 56: 'Q', 63: 'K', 4: 'kq', 60: 'KQ' };

  function play(pos, move) { // returns a new position and leaves the old one alone
    const board = pos.board.slice();
    board[move.to] = move.promotion ? (pos.turn === 'w' ? move.promotion.toUpperCase() : move.promotion) : move.piece;
    board[move.from] = '';
    if (move.enPassant) board[move.to + (pos.turn === 'w' ? 8 : -8)] = '';
    if (move.castle === 'king') { board[move.to - 1] = board[move.to + 1]; board[move.to + 1] = ''; }
    if (move.castle === 'queen') { board[move.to + 1] = board[move.to - 2]; board[move.to - 2] = ''; }
    let castle = pos.castle;
    for (const sq of [move.from, move.to]) for (const right of CORNERS[sq] || '') castle = castle.replace(right, '');
    return {
      board, castle, turn: other(pos.turn),
      ep: move.double ? (move.from + move.to) / 2 : -1,
      half: move.captured || move.piece.toLowerCase() === 'p' ? 0 : pos.half + 1,
      full: pos.full + (pos.turn === 'b' ? 1 : 0),
    };
  }

  const legalMoves = (pos) => roughMoves(pos).filter((m) => !inCheck(play(pos, m), pos.turn));

  // Two positions count as the same for the repetition rule when all of this matches.
  // En passant only matters if a pawn can really take that way.
  function key(pos) {
    const ep = pos.ep >= 0 && legalMoves(pos).some((m) => m.enPassant) ? pos.ep : -1;
    return `${pos.board.map((p) => p || '.').join('')}${pos.turn}${pos.castle}${ep}`;
  }

  function tooFewPieces(board) {
    const rest = board.map((p, i) => [p.toLowerCase(), i]).filter(([p]) => p && p !== 'k');
    if (rest.length === 0) return true;
    if (rest.length === 1) return 'bn'.includes(rest[0][0]);
    const shade = ([, i]) => ((i >> 3) + i) & 1; // bishops all on one colour can never mate
    return rest.every(([p]) => p === 'b') && rest.every((x) => shade(x) === shade(rest[0]));
  }

  function result(pos, history = []) { // null while the game is still going
    if (legalMoves(pos).length === 0) return inCheck(pos) ? { winner: other(pos.turn), reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
    if (tooFewPieces(pos.board)) return { winner: null, reason: 'not enough pieces to win' };
    if (pos.half >= 100) return { winner: null, reason: 'fifty moves without a capture or pawn move' };
    const now = key(pos);
    if (history.filter((k) => k === now).length >= 3) return { winner: null, reason: 'the same position three times' };
    return null;
  }

  function notation(pos, move) { // standard notation, such as Nf3, exd5 or O-O
    const next = play(pos, move);
    const suffix = inCheck(next) ? (legalMoves(next).length ? '+' : '#') : '';
    if (move.castle) return (move.castle === 'king' ? 'O-O' : 'O-O-O') + suffix;
    const type = move.piece.toUpperCase(), to = squareName(move.to);
    if (type === 'P') return `${move.captured ? `${squareName(move.from)[0]}x` : ''}${to}${move.promotion ? `=${move.promotion.toUpperCase()}` : ''}${suffix}`;
    const twins = legalMoves(pos).filter((m) => m.to === move.to && m.piece === move.piece && m.from !== move.from);
    let which = '';
    if (twins.length) {
      const [file, rank] = squareName(move.from);
      which = twins.every((m) => m.from % 8 !== move.from % 8) ? file : twins.every((m) => m.from >> 3 !== move.from >> 3) ? rank : file + rank;
    }
    return `${type}${which}${move.captured ? 'x' : ''}${to}${suffix}`;
  }

  // ---------- Computer player: looks ahead, assuming both sides pick their best move ----------
  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

  function score(pos) { // positive is good for whoever is about to move
    let total = 0, heavy = 0;
    for (const p of pos.board) if (p && !'pPkK'.includes(p)) heavy += VALUE[p.toLowerCase()];
    for (let i = 0; i < 64; i++) {
      const piece = pos.board[i];
      if (!piece) continue;
      const white = piece < 'a', type = piece.toLowerCase();
      const row = white ? 7 - (i >> 3) : i >> 3, col = i & 7; // row counts forward from that side's home
      const centre = 3.5 - Math.max(Math.abs(row - 3.5), Math.abs(col - 3.5));
      let v = VALUE[type];
      if (type === 'p') v += row * 5 + (col > 1 && col < 6 ? row * 3 : 0) + (heavy < 2600 ? row * 6 : 0);
      else if (type === 'n') v += centre * 13;
      else if (type === 'b') v += centre * 7 + (row === 0 ? -12 : 0);
      else if (type === 'q') v += centre * 2;
      else if (type === 'r') v += row === 6 ? 20 : 0;
      else v += heavy > 2600 ? (row === 0 && (col < 3 || col > 5) ? 32 : -14 * row) : centre * 12; // hide the king early, use it late
      total += white === (pos.turn === 'w') ? v : -v;
    }
    return total;
  }

  const byPromise = (a, b) => rank(b) - rank(a);
  const rank = (m) => (m.captured ? 10 * VALUE[m.captured.toLowerCase()] - VALUE[m.piece.toLowerCase()] + 1000 : 0) + (m.promotion === 'q' ? 9000 : 0);

  class OutOfTime extends Error {}

  function search(pos, depth, alpha, beta, ply, deadline) {
    if (Date.now() > deadline) throw new OutOfTime();
    const check = inCheck(pos);
    const quiet = depth <= 0 && !(check && ply < 8);
    if (quiet) { // at the end of the look-ahead, only follow captures, so it never stops mid-trade
      const standing = score(pos);
      if (standing >= beta) return standing;
      alpha = Math.max(alpha, standing);
    }
    let any = false;
    for (const move of roughMoves(pos).filter((m) => !quiet || m.captured || m.promotion).sort(byPromise)) {
      const next = play(pos, move);
      if (inCheck(next, pos.turn)) continue;
      any = true;
      const value = -search(next, depth - 1, -beta, -alpha, ply + 1, deadline);
      if (value >= beta) return value;
      alpha = Math.max(alpha, value);
    }
    if (!any && !quiet) return check ? -100000 + ply : 0; // sooner mates score higher
    return alpha;
  }

  function bestMove(pos, level = 2, random = Math.random) {
    const moves = legalMoves(pos).sort(byPromise);
    if (!moves.length) return null;
    const deadline = Date.now() + (level === 3 ? 1500 : 700);
    const wobble = level === 1 ? 120 : level === 2 ? 25 : 6; // a little luck keeps games different
    let best = moves[0];
    for (let depth = 0; depth < level; depth++) {
      try {
        const ranked = moves.map((move) => ({ move, value: -search(play(pos, move), depth, -Infinity, Infinity, 1, deadline) }));
        ranked.forEach((x) => { x.value += Math.abs(x.value) > 90000 ? 0 : (random() - 0.5) * wobble; });
        ranked.sort((a, b) => b.value - a.value);
        best = ranked[0].move;
        moves.splice(0, moves.length, ...ranked.map((x) => x.move));
      } catch (e) {
        if (!(e instanceof OutOfTime)) throw e;
        break; // keep the best move from the last finished depth
      }
    }
    return best;
  }

  return { START, fromFen, legalMoves, play, inCheck, result, key, notation, bestMove, squareName, squareIndex, colourOf };
})();

if (typeof module !== 'undefined') module.exports = Chess;
