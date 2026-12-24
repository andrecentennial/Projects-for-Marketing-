const $ = (id) => document.getElementById(id);
const money = (n) => n.toLocaleString('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 });
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DISHES = [['Jerk chicken', 17.5, 30], ['Oxtail', 26, 20], ['Curry goat', 21, 14], ['Rice and peas', 6, 34], ['Beef patty', 4.5, 26], ['Festival', 5, 18], ['Escovitch fish', 25, 6], ['Sorrel', 5, 17]];

// ---------- Made-up data. The seed keeps it the same on every visit. ----------
let seed = 20;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const today = new Date(); today.setHours(12, 0, 0, 0);
const WEEKDAY = [0.85, 0, 0.7, 0.8, 0.95, 1.45, 1.5];
const HOURLY = [3, 7, 6, 3, 2, 3, 7, 10, 9, 5, 2, 1]; // 11 am to 10 pm

const history = Array.from({ length: 180 }, (_, i) => { // twice the longest period, so "before" always exists
  const date = new Date(today); date.setDate(date.getDate() - (180 - i));
  const day = date.getDay();
  const channels = [0.42, 0.36, 0.22].map((share) => {
    const orders = Math.round(120 * WEEKDAY[day] * share * (0.85 + i / 600) * (0.8 + random() * 0.4));
    const dishes = DISHES.map(([, , weight]) => Math.round(orders * weight / 100 * (0.8 + random() * 0.4) * 1.5));
    return { orders, dishes, sales: dishes.reduce((sum, n, d) => sum + n * DISHES[d][1], 0) };
  });
  return { date, day, channels };
});

function pick(from, to, channel) { // adds up the chosen order types for each day
  return history.slice(from, to).map(({ date, day, channels }) => {
    const chosen = channel === 'all' ? channels : [channels[channel]];
    return { date, day, orders: chosen.reduce((s, c) => s + c.orders, 0), sales: chosen.reduce((s, c) => s + c.sales, 0), dishes: DISHES.map((_, d) => chosen.reduce((s, c) => s + c.dishes[d], 0)) };
  });
}
const sum = (rows, field) => rows.reduce((s, r) => s + r[field], 0);
const shortDate = (d) => d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });

// ---------- Tooltip ----------
function tip(x, y, value, text) {
  const el = $('tip');
  el.hidden = false;
  el.innerHTML = `<strong>${value}</strong>${text}`;
  const box = el.getBoundingClientRect();
  el.style.left = `${Math.max(8, Math.min(innerWidth - box.width - 8, x - box.width / 2))}px`;
  el.style.top = `${y - box.height - 14 < 8 ? y + 18 : y - box.height - 14}px`;
}
const hideTip = () => { $('tip').hidden = true; };

// ---------- Summary numbers ----------
function drawTiles(now, before) {
  const average = (rows) => sum(rows, 'sales') / sum(rows, 'orders');
  const best = now.reduce((a, b) => (b.sales > a.sales ? b : a));
  const change = (a, b) => {
    const p = Math.round((a / b - 1) * 100);
    return p === 0 ? '<dd>Same as the period before</dd>' : `<dd class="${p > 0 ? 'up' : 'down'}">${p > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(p)}% on the period before</dd>`;
  };
  $('tiles').innerHTML = [
    ['Sales', money(sum(now, 'sales')), change(sum(now, 'sales'), sum(before, 'sales'))],
    ['Orders', sum(now, 'orders').toLocaleString(), change(sum(now, 'orders'), sum(before, 'orders'))],
    ['Average order', average(now).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' }), change(average(now), average(before))],
    ['Best day', shortDate(best.date), `<dd>${money(best.sales)} in sales</dd>`],
  ].map(([label, value, note]) => `<div><dt>${label}</dt><dd class="value">${value}</dd>${note}</div>`).join('');
}

// ---------- Line chart ----------
let points = [], focused = -1;
function niceMax(n) { const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((k) => k >= n); }

function drawLine(rows) {
  const W = $('line').clientWidth, H = 250, left = 50, right = 14, top = 14, bottom = 28;
  const max = niceMax(Math.max(...rows.map((r) => r.sales)));
  const x = (i) => left + (i / (rows.length - 1)) * (W - left - right);
  const y = (v) => top + (1 - v / max) * (H - top - bottom);
  points = rows.map((r, i) => ({ ...r, x: x(i), y: y(r.sales) }));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const every = Math.ceil(rows.length / Math.max(2, Math.floor(W / 95)));
  $('line').innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${ticks.map((t) => `<path d="M${left} ${y(t)}H${W - right}" stroke="var(--${t ? 'grid' : 'axis'})"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end">${t >= 1000 ? `$${+(t / 1000).toFixed(2)}k` : `$${t}`}</text>`).join('')}
    ${points.map((p, i) => (i % every === 0 && p.x < W - 40 ? `<text x="${p.x}" y="${H - 6}" text-anchor="${i ? 'middle' : 'start'}">${shortDate(p.date)}</text>` : '')).join('')}
    <path d="M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}" fill="none" stroke="var(--series)" stroke-width="2" stroke-linejoin="round"/>
    <g id="cross" visibility="hidden"><path d="M0 ${top}V${H - bottom}" stroke="var(--axis)"/><circle r="5" fill="var(--series)" stroke="var(--panel)" stroke-width="2"/></g></svg>`;
  $('line').setAttribute('aria-label', `Line chart of daily sales from ${shortDate(rows[0].date)} to ${shortDate(rows.at(-1).date)}. Use the left and right arrow keys to read each day.`);
}

function focusPoint(i) {
  focused = Math.max(0, Math.min(points.length - 1, i));
  const p = points[focused], cross = $('cross'), box = $('line').getBoundingClientRect();
  cross.setAttribute('visibility', 'visible');
  cross.querySelector('path').setAttribute('transform', `translate(${p.x})`);
  cross.querySelector('circle').setAttribute('cx', p.x);
  cross.querySelector('circle').setAttribute('cy', p.y);
  tip(box.left + p.x, box.top + p.y, p.day === 1 ? 'Closed' : money(p.sales), `${DAYS[p.day]}, ${shortDate(p.date)}. ${p.orders} orders`);
}
const leaveLine = () => { $('cross')?.setAttribute('visibility', 'hidden'); hideTip(); };
for (const type of ['pointermove', 'pointerdown']) {
  $('line').addEventListener(type, (e) => {
    const x = e.clientX - $('line').getBoundingClientRect().left;
    focusPoint(points.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(points[best].x - x) ? i : best), 0));
  });
}
$('line').addEventListener('pointerleave', leaveLine);
$('line').addEventListener('blur', leaveLine);
$('line').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (step) { e.preventDefault(); focusPoint(focused < 0 ? points.length - 1 : focused + step); }
});

// ---------- Bars and heatmap ----------
function drawBars(rows) {
  const dishes = DISHES.map(([name, price], d) => { const sold = rows.reduce((s, r) => s + r.dishes[d], 0); return { name, sold, sales: sold * price }; }).sort((a, b) => b.sales - a.sales);
  $('bars').innerHTML = dishes.map((d) => `<div class="bar" data-tip="${money(d.sales)}|${d.name}, ${d.sold.toLocaleString()} sold"><span>${d.name}</span><div><i style="width:calc((100% - 74px) * ${d.sales / dishes[0].sales})"></i>${money(d.sales)}</div></div>`).join('');
}

function drawHeat(rows) {
  const total = HOURLY.reduce((a, b) => a + b);
  const cells = [2, 3, 4, 5, 6, 0].map((day) => {
    const days = rows.filter((r) => r.day === day);
    const orders = days.length ? sum(days, 'orders') / days.length : 0;
    return { day, hours: HOURLY.map((h, i) => (day === 0 ? (i === 0 || i > 8 ? 0 : h) : day < 5 && i > 9 ? 0 : h)).map((h, _, all) => orders * h / (all.reduce((a, b) => a + b) || total)) };
  });
  const max = Math.max(...cells.flatMap((c) => c.hours)) || 1;
  const hour = (i) => `${(i + 11) % 12 || 12} ${i < 1 ? 'am' : 'pm'}`;
  const colour = (v) => (v ? `var(--h${Math.min(5, Math.floor((v / max) * 5) + 1)})` : 'var(--empty)');
  $('heat').innerHTML = `<span></span>${HOURLY.map((_, i) => `<span>${i % 3 === 0 ? (i + 11) % 12 || 12 : ''}</span>`).join('')}
    ${cells.map((c) => `<span class="day">${DAYS[c.day]}</span>${c.hours.map((v, i) => `<b style="--c:${colour(v)}" data-tip="${v ? `${v.toFixed(1)} orders` : 'Closed'}|${DAYS[c.day]} at ${hour(i)}"></b>`).join('')}`).join('')}
    <div class="key"><span>Fewer</span>${[1, 2, 3, 4, 5].map((n) => `<b style="--c:var(--h${n})"></b>`).join('')}<span>More</span></div>`;
}
for (const id of ['bars', 'heat']) {
  for (const type of ['pointermove', 'pointerdown']) {
    $(id).addEventListener(type, (e) => {
      const el = e.target.closest('[data-tip]');
      if (!el) return hideTip();
      const [value, text] = el.dataset.tip.split('|');
      tip(e.clientX, e.clientY, value, text);
    });
  }
  $(id).addEventListener('pointerleave', hideTip);
}

// ---------- Table and download ----------
let current = [];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function drawTable(rows) {
  $('table').innerHTML = `<thead><tr><th scope="col">Day</th><th scope="col">Orders</th><th scope="col">Sales</th></tr></thead><tbody>${[...rows].reverse().map((r) => `<tr><td>${DAYS[r.day]}, ${shortDate(r.date)}</td><td>${r.orders}</td><td>${money(r.sales)}</td></tr>`).join('')}</tbody>`;
}
$('csv').addEventListener('click', () => {
  const csv = ['date,orders,sales', ...current.map((r) => `${iso(r.date)},${r.orders},${r.sales.toFixed(2)}`)].join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.download = 'sample-sales.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

function render() {
  const n = Number($('period').value), channel = $('channel').value;
  current = pick(180 - n, 180, channel);
  $('line-title').textContent = `Sales each day, last ${n} days`;
  focused = -1;
  hideTip();
  drawTiles(current, pick(180 - 2 * n, 180 - n, channel));
  drawLine(current); drawBars(current); drawHeat(current); drawTable(current);
}
document.querySelector('.filters').addEventListener('change', render);
new ResizeObserver(() => { if (current.length) drawLine(current); }).observe($('line'));
render();
