const $ = (id) => document.getElementById(id);
const money = (n) => `$${n.toFixed(2)}`;

// group, name, what it is, price, heat 0-3, and whether it has no meat or fish
const MENU = [
  ['mains', 'Jerk chicken', 'Quarter, leg or breast, smoked and chopped, with jerk sauce on the side.', 17.5, 3, false],
  ['mains', 'Oxtail', 'Braised for hours with butter beans in a dark, glossy gravy.', 26, 1, false],
  ['mains', 'Curry goat', 'Bone-in goat, Jamaican curry powder, potato, thyme.', 21, 2, false],
  ['mains', 'Ackee and saltfish', 'The national dish: ackee sautéed with salt cod, onion, tomato and sweet pepper.', 19, 1, false],
  ['mains', 'Escovitch fish', 'Whole fried snapper under hot pickled carrot, onion and Scotch bonnet.', 25, 2, false],
  ['mains', 'Ital stew', 'Pumpkin, red peas, cho cho and spinners in coconut milk.', 16, 1, true],
  ['sides', 'Rice and peas', 'Kidney beans, coconut milk, thyme, a whole Scotch bonnet for scent.', 6, 0, true],
  ['sides', 'Festival', 'Three sweet cornmeal dumplings, fried to order.', 5, 0, true],
  ['sides', 'Fried plantain', 'Ripe, sliced thick, crisp at the edges.', 5.5, 0, true],
  ['sides', 'Bammy', 'Cassava flatbread soaked in coconut milk, then fried.', 6, 0, true],
  ['sides', 'Callaloo', 'Leafy greens steamed down with onion, garlic and tomato.', 6.5, 0, true],
  ['sides', 'Beef patty', 'Flaky turmeric crust. Good inside coco bread.', 4.5, 1, false],
  ['sweet', 'Sorrel', 'Hibiscus steeped with ginger and pimento, served cold. No rum.', 5, 0, true],
  ['sweet', 'Ginger beer', 'Made here, and it bites.', 5, 1, true],
  ['sweet', 'Rum cake', 'Dark, soaked, and stronger than it looks.', 8, 0, true],
  ['sweet', 'Gizzada', 'Pinched pastry shell with spiced coconut.', 4.5, 0, true],
].map(([group, name, about, price, heat, plant], id) => ({ id, group, name, about, price, heat, plant }));

const HEAT = ['', 'Mild', 'Medium heat', 'Hot'];
const TAX = 0.13; // Ontario HST

// ---------- Rice and slaw on the plate are scattered in code ----------
function garnish() {
  const make = (parent, tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    $(parent).append(el);
  };
  make('rice', 'circle', { cx: 168, cy: 208, r: 92, fill: '#c99b7c' });
  for (let i = 0; i < 190; i++) {
    const a = i * 2.39996, r = 6.6 * Math.sqrt(i); // golden angle spreads the grains evenly
    const x = 168 + r * Math.cos(a), y = 208 + r * Math.sin(a);
    const pea = i % 11 === 4;
    make('rice', 'ellipse', { cx: x, cy: y, rx: pea ? 10 : 7.5, ry: pea ? 7 : 3.2, fill: pea ? '#7a1f25' : ['#f0d9c3', '#e6c6ab', '#f7e8d8'][i % 3], transform: `rotate(${i * 47} ${x} ${y})` });
  }
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, r = 7 * Math.sqrt(i), x = 290 + r * Math.cos(a) * 1.3, y = 132 + r * Math.sin(a) * 0.8;
    make('slaw', 'path', { d: `M${x - 16} ${y}q16 ${i % 2 ? 14 : -14} 32 0`, stroke: ['#e9f2d2', '#a9cf7c', '#f2802e', '#8b2f6b'][i % 4], 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round', transform: `rotate(${i * 61} ${x} ${y})` });
  }
}

// ---------- Hours. Index 0 is Sunday; null means closed. ----------
const HOURS = [[12, 20], null, [11, 21], [11, 21], [11, 21], [11, 23], [11, 23]];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

function openStatus(now) {
  const hour = now.getHours() + now.getMinutes() / 60;
  const today = HOURS[now.getDay()];
  if (today && hour >= today[0] && hour < today[1]) return `Open now, until ${clock(today[1])}.`;
  if (today && hour < today[0]) return `Opens today at ${clock(today[0])}.`;
  let ahead = 1;
  while (!HOURS[(now.getDay() + ahead) % 7]) ahead++;
  const day = (now.getDay() + ahead) % 7;
  return `Closed right now. Opens ${ahead === 1 ? 'tomorrow' : DAYS[day]} at ${clock(HOURS[day][0])}.`;
}

function drawHours() {
  const today = new Date().getDay();
  $('hours').tBodies[0].innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) =>
    `<tr class="${d === today ? 'today' : ''}"><th scope="row">${DAYS[d]}</th><td>${HOURS[d] ? `${clock(HOURS[d][0])} to ${clock(HOURS[d][1])}` : 'Closed'}</td></tr>`).join('');
}

// ---------- Menu and order ----------
const order = new Map(); // dish id -> how many

function drawMenu(show = 'all') {
  const dishes = MENU.filter((d) => show === 'all' || (show === 'plant' ? d.plant : d.group === show));
  $('dishes').innerHTML = dishes.map((d) => `
    <article class="dish">
      <h3>${d.name}</h3><span class="price">${money(d.price)}</span>
      <p>${d.about}${d.heat ? ` <span class="heat">${HEAT[d.heat]}</span>` : ''}</p>
      <button data-add="${d.id}" aria-label="Add ${d.name}">Add</button>
    </article>`).join('');
}

function totals() {
  let subtotal = 0, count = 0;
  for (const [id, n] of order) { subtotal += MENU[id].price * n; count += n; }
  const tax = Math.round(subtotal * TAX * 100) / 100;
  return { subtotal, tax, total: subtotal + tax, count };
}

function drawTray() {
  const { subtotal, tax, total, count } = totals();
  $('tray-button').hidden = count === 0;
  $('tray-button').textContent = `See order: ${count} ${count === 1 ? 'item' : 'items'}, ${money(subtotal)}`;
  $('tray-items').innerHTML = [...order].map(([id, n]) => `
    <li><span>${MENU[id].name}</span>
      <button data-change="-1" data-id="${id}" aria-label="One less ${MENU[id].name}">−</button><b>${n}</b>
      <button data-change="1" data-id="${id}" aria-label="One more ${MENU[id].name}">+</button>
      <span class="line">${money(MENU[id].price * n)}</span></li>`).join('');
  $('totals').innerHTML = count ? `<div><dt>Subtotal</dt><dd>${money(subtotal)}</dd></div><div><dt>HST (13%)</dt><dd>${money(tax)}</dd></div><div><dt>Total</dt><dd>${money(total)}</dd></div>` : '';
  $('place').hidden = count === 0;
}

function change(id, by) {
  const n = (order.get(id) || 0) + by;
  if (n > 0) order.set(id, n); else order.delete(id);
  drawTray();
}

document.querySelector('.filters').addEventListener('click', (e) => {
  if (!e.target.dataset.show) return;
  document.querySelectorAll('[data-show]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
  drawMenu(e.target.dataset.show);
});
$('dishes').addEventListener('click', (e) => {
  if (e.target.dataset.add === undefined) return;
  change(Number(e.target.dataset.add), 1);
  e.target.textContent = 'Added';
  setTimeout(() => { e.target.textContent = 'Add'; }, 900);
});
$('tray-items').addEventListener('click', (e) => {
  const { id, change: by } = e.target.dataset;
  if (!by) return;
  change(Number(id), Number(by));
  // The list was redrawn, so put keyboard focus back where it was.
  ($('tray-items').querySelector(`[data-id="${id}"][data-change="${by}"]`) || $('tray-title')).focus();
  if (!order.size) $('tray-note').textContent = 'Your order is empty. Add something from the menu.';
});
$('tray-button').addEventListener('click', () => { $('tray-note').textContent = ''; $('tray').showModal(); });
$('tray-close').addEventListener('click', () => $('tray').close());
$('place').addEventListener('click', () => {
  const { total } = totals();
  order.clear();
  drawTray();
  $('tray-note').textContent = `Thanks! This is a demo, so no order was sent. It would have been ${money(total)}, paid at pickup.`;
  if (window.SC) $('tray-note').insertAdjacentHTML('afterbegin', SC.check());
});

// ---------- Booking ----------
const form = $('booking');
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function drawTimes() {
  const [y, m, d] = form.elements.date.value.split('-').map(Number);
  const hours = y ? HOURS[new Date(y, m - 1, d).getDay()] : [11, 21];
  const slots = [];
  if (hours) for (let h = hours[0]; h <= hours[1] - 1; h += 0.5) slots.push(h);
  form.elements.time.innerHTML = slots.length ? slots.map((h) => `<option>${Math.floor(h) % 12 || 12}:${h % 1 ? '30' : '00'} ${h < 12 ? 'am' : 'pm'}</option>`).join('') : '<option value="">Closed</option>';
  $('booked').textContent = hours ? '' : 'We’re closed on Mondays. Pick another day.';
}
form.elements.date.min = isoDate(new Date());
form.elements.date.addEventListener('change', drawTimes);
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const { name, phone, date, time, people } = form.elements;
  const problem = !name.value.trim() ? [name, 'Enter a name for the booking.']
    : phone.value.replace(/\D/g, '').length < 10 ? [phone, 'Enter a phone number with area code.']
      : !date.value || date.value < date.min ? [date, 'Pick a date from today on.']
        : !time.value ? [date, 'We’re closed on Mondays. Pick another day.'] : null;
  if (problem) { $('booked').textContent = problem[1]; problem[0].focus(); return; }
  const when = new Date(`${date.value}T12:00`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  $('booked').textContent = `Table for ${people.value} on ${when} at ${time.value}, under ${name.value.trim()}. This is a demo, so nothing was booked.`;
  if (window.SC) $('booked').insertAdjacentHTML('afterbegin', SC.check());
});

garnish(); drawMenu(); drawTray(); drawHours(); drawTimes();
$('open-now').textContent = openStatus(new Date());
