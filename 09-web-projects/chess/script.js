const $ = (id) => document.getElementById(id);
const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE = { w: 'White', b: 'Black' };

// Piece shapes on a 45 × 45 grid.
const BASE = '<path d="M10 40h25l-2-5H12z"/>';
const SHAPES = {
  p: `<circle cx="22.5" cy="14" r="5.5"/><path d="M17 20h11l-2 3c1 5 3 8 6 12H13c3-4 5-7 6-12z"/>${BASE}`,
  r: `<path d="M12 8h5v4h3V8h5v4h3V8h5v9l-4 3 1 15H15l1-15-4-3z"/>${BASE}`,
  n: `<path d="M20 6l3 4c8 1 11 8 11 25H15c0-8 7-10 7-15-3 3-7 3-9 6-2 1-5-1-5-4 3-4 5-10 9-13z"/><circle cx="19" cy="15" r="1.3" class="eye"/>${BASE}`,
  b: `<circle cx="22.5" cy="7" r="2.5"/><path d="M22.5 10c6 4 9 9 8 14-1 3-3 4-3 5l3 6h-16l3-6c0-1-2-2-3-5-1-5 2-10 8-14z"/><path d="M22.5 15v8M19 19h7" class="line"/>${BASE}`,
  q: `<circle cx="7" cy="12" r="2.5"/><circle cx="17" cy="8" r="2.5"/><circle cx="28" cy="8" r="2.5"/><circle cx="38" cy="12" r="2.5"/><path d="M8 14l7 9 2-13 5.5 12L28 10l2 13 7-9-4 21H12z"/>${BASE}`,
  k: `<path d="M21 3h3v4h4v3h-4v4h-3v-4h-4V7h4z"/><path d="M22.5 18c3-6 15-6 15 2 0 6-5 9-6 15h-18c-1-6-6-9-6-15 0-8 12-8 15-2z"/><path d="M22.5 19v14" class="line"/>${BASE}`,
};
const draw = (piece) => {
  const white = piece < 'a';
  const [fill, edge] = white ? ['#fffaf0', '#2a1210'] : ['#2a1614', '#f3dfc1'];
  return `<svg viewBox="0 0 45 45" aria-hidden="true"><g fill="${fill}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round">${SHAPES[piece.toLowerCase()].replaceAll('class="eye"', `fill="${edge}" stroke="none"`).replaceAll('class="line"', 'fill="none"')}</g></svg>`;
};

let pos, past, keys, moves, picked, hinted, flipped, over, thinking, game = 0;
let cursor = 52;

function newGame() {
  game++; // a computer reply still being worked out for the old game is ignored
  pos = Chess.fromFen(Chess.START);
  past = []; moves = []; keys = [Chess.key(pos)];
  picked = null; hinted = null; over = null; thinking = false;
  flipped = rival() > 0 && $('colour').value === 'b';
  render();
  computerTurn();
}
const rival = () => Number($('rival').dataset.now ?? $('rival').value);
const mine = () => ($('colour').dataset.now ?? $('colour').value);
const myTurn = () => !over && !thinking && (rival() === 0 || pos.turn === mine());

// ---------- Drawing ----------
const squares = Array.from({ length: 64 }, (_, spot) => {
  const button = document.createElement('button');
  button.addEventListener('click', () => tap(at(spot)));
  button.addEventListener('focus', () => { cursor = at(spot); });
  $('board').append(button);
  return button;
});
const at = (spot) => (flipped ? 63 - spot : spot); // place on screen <-> square on the board

function render() {
  const targets = picked === null ? [] : Chess.legalMoves(pos).filter((m) => m.from === picked).map((m) => m.to);
  const last = moves.at(-1)?.move;
  const king = Chess.inCheck(pos) ? pos.board.indexOf(pos.turn === 'w' ? 'K' : 'k') : -1;
  squares.forEach((button, spot) => {
    const i = at(spot), piece = pos.board[i], row = i >> 3, col = i % 8;
    const file = spot >= 56 ? 'abcdefgh'[col] : '', rank = spot % 8 === 0 ? 8 - row : '';
    button.innerHTML = piece ? draw(piece) : '';
    button.dataset.mark = `${rank}${file}`; // shown by the stylesheet; the full name is in aria-label
    button.className = [
      (row + col) % 2 && 'dark', last && (i === last.from || i === last.to) && 'last', i === king && 'check', i === picked && 'picked',
      targets.includes(i) && 'can', targets.includes(i) && piece && 'full', hinted && (i === hinted.from || i === hinted.to) && 'hinted',
    ].filter(Boolean).join(' ');
    button.setAttribute('aria-label', `${Chess.squareName(i)}, ${piece ? `${SIDE[Chess.colourOf(piece)].toLowerCase()} ${NAMES[piece.toLowerCase()]}` : 'empty'}${targets.includes(i) ? ', can move here' : ''}${i === picked ? ', picked up' : ''}`);
    button.tabIndex = i === cursor ? 0 : -1;
  });

  const list = [];
  for (let i = 0; i < moves.length; i += 2) list.push(`<li>${i / 2 + 1}. ${moves[i].text} ${moves[i + 1]?.text ?? ''}</li>`);
  $('moves').innerHTML = list.join('') || '<li>No moves yet.</li>';
  $('moves').scrollTop = $('moves').scrollHeight;
  drawTaken();

  const check = Chess.inCheck(pos) ? ' Check!' : '';
  $('status').textContent = over
    ? (over.winner ? `Checkmate. ${SIDE[over.winner]} wins.` : `Draw: ${over.reason}.`)
    : thinking ? 'Computer is thinking…'
      : rival() ? `Your move.${check}` : `${SIDE[pos.turn]} to move.${check}`;
  $('undo').disabled = !past.length || thinking;
  $('hint').disabled = !myTurn();
}

function drawTaken() {
  const worth = { q: 9, r: 5, b: 3, n: 3, p: 1 };
  const taken = { w: [], b: [] }; // pieces taken by white, by black
  for (const { move } of moves) if (move.captured) taken[Chess.colourOf(move.piece)].push(move.captured);
  // Count what's on the board, so a promoted pawn counts as what it became.
  const lead = pos.board.reduce((sum, p) => sum + (worth[p.toLowerCase()] || 0) * (Chess.colourOf(p) === 'w' ? 1 : -1), 0);
  const show = (id, side) => {
    const ahead = side === 'w' ? lead : -lead;
    taken[side].sort((a, b) => worth[b.toLowerCase()] - worth[a.toLowerCase()]);
    $(id).innerHTML = taken[side].map(draw).join('') + (ahead > 0 ? `<span>+${ahead}</span>` : '');
  };
  show('taken-bottom', flipped ? 'b' : 'w');
  show('taken-top', flipped ? 'w' : 'b');
}

// ---------- Playing ----------
function commit(move) {
  moves.push({ move, text: Chess.notation(pos, move) });
  past.push(pos);
  pos = Chess.play(pos, move);
  keys.push(Chess.key(pos));
  picked = null; hinted = null;
  over = Chess.result(pos, keys);
  render();
  if (over?.winner && (rival() === 0 || over.winner === mine()) && window.SC) SC.confetti($('board'));
  computerTurn();
}

function computerTurn() {
  if (over || rival() === 0 || pos.turn === mine()) return;
  thinking = true;
  render();
  const started = game;
  setTimeout(() => { // lets the page show your move before the thinking starts
    if (started !== game) return;
    const move = Chess.bestMove(pos, rival());
    thinking = false;
    commit(move);
  }, 250);
}

function choosePromotion(options) {
  return new Promise((resolve) => {
    const dialog = $('promote');
    let choice = null;
    dialog.querySelector('div').replaceChildren(...options.map((move) => {
      const button = document.createElement('button');
      button.innerHTML = draw(pos.turn === 'w' ? move.promotion.toUpperCase() : move.promotion);
      button.setAttribute('aria-label', NAMES[move.promotion]);
      button.addEventListener('click', () => { choice = move; dialog.close(); });
      return button;
    }));
    dialog.addEventListener('close', () => resolve(choice), { once: true });
    dialog.showModal();
  });
}

async function tap(square) {
  if (!myTurn()) return;
  const options = picked === null ? [] : Chess.legalMoves(pos).filter((m) => m.from === picked && m.to === square);
  if (options.length) {
    const move = options.length > 1 ? await choosePromotion(options) : options[0];
    if (move) commit(move);
    return;
  }
  picked = square !== picked && Chess.colourOf(pos.board[square]) === pos.turn ? square : null;
  render();
}

$('board').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (!step) return;
  e.preventDefault();
  const spot = at(cursor);
  const row = Math.min(7, Math.max(0, (spot >> 3) + step[0])), col = Math.min(7, Math.max(0, (spot % 8) + step[1]));
  squares.forEach((b) => { b.tabIndex = -1; });
  squares[row * 8 + col].tabIndex = 0;
  squares[row * 8 + col].focus();
});

$('undo').addEventListener('click', () => {
  // Against the computer, step back to your own last turn.
  do { pos = past.pop(); moves.pop(); keys.pop(); } while (past.length && rival() && pos.turn !== mine());
  over = null; picked = null; hinted = null;
  render();
  computerTurn();
});
$('hint').addEventListener('click', () => { hinted = Chess.bestMove(pos, 2, () => 0.5); picked = null; render(); });
$('flip').addEventListener('click', () => { flipped = !flipped; render(); });
$('setup').addEventListener('submit', (e) => {
  e.preventDefault();
  // Changing the menus mid-game does nothing until New game is pressed.
  $('rival').dataset.now = $('rival').value;
  $('colour').dataset.now = $('colour').value;
  newGame();
  scrollTo({ top: 0 });
});
$('rival').dataset.now = $('rival').value;
$('colour').dataset.now = $('colour').value;
newGame();
