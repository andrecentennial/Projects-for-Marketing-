const $ = (id) => document.getElementById(id);
const safe = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let healed = false;

// Marks each problem on its own line, last line first so earlier positions stay right.
function draw() {
  const lines = DEMO.before.split('\n').map(safe);
  const inPage = DEMO.problems.filter((p) => p.kind !== 'generated block');
  for (const p of inPage) {
    const kind = p.fix ? (healed ? 'healed' : '') : healed ? 'person' : '';
    const shown = healed && p.fix ? p.fix : p.says;
    lines[p.line - 1] = lines[p.line - 1].replace(safe(p.says), `<mark class="${kind}">${safe(shown)}</mark>`);
  }
  const table = DEMO.problems.find((p) => p.kind === 'generated block');
  const start = table.line - 1, size = table.says.split('\n').length;
  const body = safe(healed ? table.fix : table.says).split('\n');
  lines.splice(start, size, body[0], `<mark class="${healed ? 'healed' : ''}">${body.slice(1, -1).join('\n')}</mark>`, body.at(-1));
  $('doc').innerHTML = lines.join('\n');

  const left = DEMO.left.length, all = DEMO.problems.length;
  $('state').innerHTML = healed ? `<b class="good">${all - left} repaired.</b> ${left} need a person, marked in yellow, because only you know the right answer.` : `<b class="bad">${all} places are out of date</b>, underlined below.`;
  $('heal').textContent = healed ? 'Undo and look again' : 'Heal the docs';
  $('found-title').textContent = healed ? 'What it did' : 'What it found';
  $('found').innerHTML = DEMO.problems.map((p) => `<li>${healed ? (p.fix ? '<b class="good">✓ Repaired.</b> ' : '<b>Over to you.</b> ') : ''}Line ${p.line}: ${safe(p.message)}</li>`).join('');
}
$('heal').addEventListener('click', () => { healed = !healed; draw(); });
draw();
