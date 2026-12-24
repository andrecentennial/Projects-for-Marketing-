const $ = (id) => document.getElementById(id);
const money = (cents) => `$${(cents / 100).toFixed(2)}`; // whole cents avoid rounding surprises

const COLOURS = {
  Poppy: ['#d92b20', '#ffb8a8', '#7d0f12'], Lemon: ['#ffce1f', '#fff3b0', '#e07a00'], Pine: ['#0f7a55', '#9fe3c1', '#07442f'],
  Violet: ['#6b45d8', '#cdbcff', '#331a86'], Coral: ['#ff7a59', '#ffd9c7', '#b52f4a'], Lagoon: ['#1391a8', '#a8ecf0', '#0a4a66'],
};
const PRODUCTS = [
  ['first', 'First Flight', 'diamond', 2400, 'light', 'Beginner', 'The classic diamond. Goes up on a schoolyard breeze and forgives a clumsy launch.', ['Poppy', 'Lemon', 'Lagoon']],
  ['heron', 'Heron Delta', 'delta', 4800, 'light', 'Beginner', 'A wide delta that floats when other kites give up. Folds down to a one-metre tube.', ['Lagoon', 'Coral', 'Violet']],
  ['crate', 'Crate', 'box', 6200, 'strong', 'Some practice', 'A box kite with no tail. The harder it blows, the steadier it sits.', ['Lemon', 'Pine', 'Poppy']],
  ['swift', 'Swift Stunt', 'stunt', 8900, 'medium', 'Some practice', 'Two lines and quick hands. Loops, dives and snaps to a stop.', ['Violet', 'Poppy', 'Pine']],
  ['ribbon', 'Ribbon Snake', 'snake', 3200, 'light', 'Beginner', 'Nine metres of tail with a small head. Made for beaches.', ['Coral', 'Violet', 'Pine']],
  ['chime', 'Barn Door', 'barn', 5400, 'medium', 'Beginner', 'A flat three-stick kite with a big face, good for painting your own design.', ['Pine', 'Lemon', 'Coral']],
  ['gale', 'Gale Parafoil', 'foil', 11500, 'strong', 'Experienced', 'No sticks at all: the wind inflates it. It pulls hard, so wear gloves.', ['Poppy', 'Lagoon', 'Lemon']],
  ['moth', 'Night Moth', 'moth', 7600, 'medium', 'Some practice', 'Rounded wings and a slow, rocking flight that suits an evening field.', ['Violet', 'Coral', 'Lagoon']],
].map(([id, name, shape, price, wind, level, about, colours]) => ({ id, name, shape, price, wind, level, about, colours }));
const WIND = { light: 'Light, 8 to 15 km/h', medium: 'Medium, 15 to 25 km/h', strong: 'Strong, 25 to 40 km/h' };

// Every kite is drawn from its shape and colour, so there are no product photos to load.
function kite(shape, colour) {
  const [a, b, c] = COLOURS[colour];
  const tail = (x, y) => `<path d="M${x} ${y}q26 26 0 52t0 52t0 52" fill="none" stroke="${c}" stroke-width="3"/>${[30, 78, 128].map((d) => `<path d="M${x + 4} ${y + d}l-13-8v16zM${x + 4} ${y + d}l13-8v16z" fill="${a}"/>`).join('')}`;
  const art = {
    diamond: `<path d="M100 40v75H40z" fill="${a}"/><path d="M100 40v75h60z" fill="${b}"/><path d="M40 115h60v75z" fill="${b}"/><path d="M160 115h-60v75z" fill="${c}"/>${tail(100, 190)}`,
    delta: `<path d="M100 50L10 150l90-14z" fill="${a}"/><path d="M100 50l90 100-90-14z" fill="${b}"/><path d="M100 50L72 141l28 29 28-29z" fill="${c}"/>`,
    box: `<g transform="translate(16 20) scale(.8) rotate(18 100 125)"><path d="M50 50h64v46H50zM50 150h64v46H50z" fill="${a}"/><path d="M114 50l34-16v46l-34 16zM114 150l34-16v46l-34 16z" fill="${c}"/><path d="M50 50l34-16h64l-34 16zM50 150l34-16h64l-34 16z" fill="${b}"/><path d="M50 96v54M114 96v54M148 80v54" stroke="#1e1b4b" stroke-width="4"/></g>`,
    stunt: `<path d="M100 66L8 158l66-22z" fill="${a}"/><path d="M100 66l92 92-66-22z" fill="${a}"/><path d="M100 66l-26 70 26 16z" fill="${b}"/><path d="M100 66l26 70-26 16z" fill="${c}"/>`,
    snake: `<path d="M100 40c34 0 44 30 34 56H66c-10-26 0-56 34-56z" fill="${a}"/><circle cx="86" cy="70" r="7" fill="#fff"/><circle cx="114" cy="70" r="7" fill="#fff"/><path d="M66 96h68c10 40-60 44-50 80 8 26 40 20 34 60h-18c4-26-36-20-44-54-10-42 24-50 10-86z" fill="${b}"/><path d="M84 96h32c8 40-50 46-42 80 4 18 34 22 36 60" stroke="${c}" stroke-width="9" fill="none"/>`,
    barn: `<path d="M62 44h76l42 62-42 62H62l-42-62z" fill="${b}"/><path d="M100 106L62 44h76zM100 106l80 0-42 62zM100 106H20l42 62z" fill="${a}"/><circle cx="100" cy="106" r="18" fill="${c}"/>${tail(100, 168)}`,
    foil: `<path d="M20 74q80-50 160 0v56q-80-34-160 0z" fill="${a}"/><path d="M52 58q14-6 28-9v64q-14 2-28 7zM120 49q16 4 28 10v62q-14-6-28-8z" fill="${b}"/><path d="M22 130l76 100M60 118l40 112M140 118l-40 112M178 130l-76 100" stroke="${c}" stroke-width="2.5"/>`,
    moth: `<path d="M100 84C70 20 6 50 14 104c6 34 50 40 86 22z" fill="${a}"/><path d="M100 84c30-64 94-34 86 20-6 34-50 40-86 22z" fill="${a}"/><path d="M100 120c-40 6-62 40-40 62 18 14 40-14 40-34zM100 120c40 6 62 40 40 62-18 14-40-14-40-34z" fill="${c}"/><circle cx="52" cy="88" r="15" fill="${b}"/><circle cx="148" cy="88" r="15" fill="${b}"/>`,
  }[shape];
  return `<svg viewBox="0 -10 200 260" aria-hidden="true"><g class="kite">${art}</g></svg>`;
}

// ---------- Product list ----------
function visible() {
  const words = $('search').value.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const list = PRODUCTS.filter((p) => {
    const text = `${p.name} ${p.shape} ${p.level} ${p.about} ${p.colours.join(' ')} ${p.colours.includes('Poppy') ? 'red' : ''} ${p.colours.includes('Lemon') ? 'yellow' : ''} ${p.colours.includes('Pine') ? 'green' : ''} ${p.colours.includes('Violet') ? 'purple' : ''} ${p.colours.includes('Lagoon') ? 'blue' : ''} ${p.colours.includes('Coral') ? 'orange' : ''}`.toLowerCase();
    return words.every((w) => text.includes(w)) && (!$('wind').value || p.wind === $('wind').value);
  });
  if ($('sort').value === 'low') list.sort((x, y) => x.price - y.price);
  if ($('sort').value === 'high') list.sort((x, y) => y.price - x.price);
  return list;
}

function drawProducts() {
  const list = visible();
  $('found').textContent = list.length ? `${list.length} ${list.length === 1 ? 'kite' : 'kites'}` : 'No kites match. Try fewer words or a different wind.';
  $('products').innerHTML = list.map((p) => `<button class="card" data-open="${p.id}"><span class="sky">${kite(p.shape, p.colours[0])}</span><strong>${p.name}</strong><span>${money(p.price)}</span></button>`).join('');
}

// ---------- One product ----------
function openProduct(id) {
  const p = PRODUCTS.find((x) => x.id === id);
  $('product-body').innerHTML = `
    <div class="detail">
      <div class="sky" id="preview">${kite(p.shape, p.colours[0])}</div>
      <form>
        <h2 id="p-name" tabindex="-1">${p.name}</h2>
        <p>${p.about}</p>
        <dl><div><dt>Price</dt><dd>${money(p.price)}</dd></div><div><dt>Best wind</dt><dd>${WIND[p.wind]}</dd></div><div><dt>Skill</dt><dd>${p.level}</dd></div></dl>
        <fieldset><legend>Colour: <b id="colour-name">${p.colours[0]}</b></legend><div class="swatches">
          ${p.colours.map((c, i) => `<label style="background:${COLOURS[c][0]}"><input type="radio" name="colour" value="${c}" aria-label="${c}" ${i ? '' : 'checked'}></label>`).join('')}
        </div></fieldset>
        <button class="buy">Add to cart</button>
        <button type="button" class="plain" data-close>Back to kites</button>
      </form>
    </div>`;
  const form = $('product-body').querySelector('form');
  form.addEventListener('change', () => {
    $('preview').innerHTML = kite(p.shape, form.elements.colour.value);
    $('colour-name').textContent = form.elements.colour.value;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    change(`${p.id}|${form.elements.colour.value}`, 1);
    $('product').close();
    openCart();
  });
  $('product').showModal();
  $('p-name').focus();
}

// ---------- Cart, saved on this device as { "id|colour": quantity } ----------
let cart = {};
try {
  const stored = JSON.parse(localStorage.getItem('kite-cart')) || {};
  for (const [key, n] of Object.entries(stored)) { // ignore anything that no longer exists
    const [id, colour] = key.split('|');
    if (PRODUCTS.some((p) => p.id === id && p.colours.includes(colour)) && Number.isInteger(n) && n > 0) cart[key] = n;
  }
} catch { /* storage is off */ }

const SHIPPING = 995, FREE_OVER = 10000;
function sums() {
  let count = 0, subtotal = 0;
  for (const [key, n] of Object.entries(cart)) { count += n; subtotal += n * PRODUCTS.find((p) => p.id === key.split('|')[0]).price; }
  const shipping = subtotal >= FREE_OVER || !count ? 0 : SHIPPING;
  return { count, subtotal, shipping, total: subtotal + shipping };
}

function change(key, by) {
  const n = Math.min(20, (cart[key] || 0) + by);
  if (n > 0) cart[key] = n; else delete cart[key];
  try { localStorage.setItem('kite-cart', JSON.stringify(cart)); } catch { /* storage is off */ }
  drawCart();
}

function drawCart() {
  const { count, subtotal, shipping, total } = sums();
  if (window.SC) SC.tick($('cart-button'), `Cart (${count})`, 300); else $('cart-button').textContent = `Cart (${count})`;
  if (!count) { $('cart-body').innerHTML = '<p>Nothing in here yet. Pick a kite and it will show up.</p>'; return; }
  $('cart-body').innerHTML = `${Object.entries(cart).map(([key, n]) => {
    const [id, colour] = key.split('|');
    const p = PRODUCTS.find((x) => x.id === id);
    return `<div class="row"><div class="sky">${kite(p.shape, colour)}</div><span>${p.name}, ${colour}</span><span>${money(p.price * n)}</span>
      <div class="qty"><button data-key="${key}" data-by="-1" aria-label="One less ${p.name}">−</button><b>${n}</b><button data-key="${key}" data-by="1" aria-label="One more ${p.name}">+</button></div></div>`;
  }).join('')}
    <dl class="sum"><div><dt>Subtotal</dt><dd>${money(subtotal)}</dd></div><div><dt>Shipping</dt><dd>${shipping ? money(shipping) : 'Free'}</dd></div><div><dt>Total</dt><dd>${money(total)}</dd></div></dl>
    ${shipping ? `<p>Add ${money(FREE_OVER - subtotal)} more for free shipping.</p>` : ''}
    <button class="buy" data-checkout>Check out</button>`;
}

function openCart() { drawCart(); $('cart-title').textContent = 'Cart'; if (!$('cart').open) $('cart').showModal(); $('cart-title').focus(); }

function checkout() {
  $('cart-title').textContent = 'Where should it go?';
  $('cart-body').innerHTML = `<form id="checkout" novalidate>
    <label>Name<input name="name" autocomplete="name"></label>
    <label>Email<input name="email" type="email" autocomplete="email"></label>
    <label>Address<input name="address" autocomplete="street-address"></label>
    <p class="error" role="alert"></p>
    <p>This demo stops before payment, so it never asks for a card.</p>
    <button class="buy">Finish demo order, ${money(sums().total)}</button></form>`;
  $('checkout').elements.name.focus();
  $('checkout').addEventListener('submit', (e) => {
    e.preventDefault();
    const { name, email, address } = e.target.elements;
    const problem = !name.value.trim() ? [name, 'Enter your name.'] : !/^\S+@\S+\.\S+$/.test(email.value.trim()) ? [email, 'Enter an email like sam@example.com.'] : !address.value.trim() ? [address, 'Enter an address.'] : null;
    if (problem) { e.target.querySelector('.error').textContent = problem[1]; problem[0].focus(); return; }
    cart = {};
    change('', 0);
    $('cart-title').innerHTML = `${window.SC ? SC.check() : ''}Demo order finished`;
    $('cart-body').innerHTML = '<p>The whole flow works. No order was placed and your details weren’t kept.</p>';
    $('cart-title').focus();
  });
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  if (button.dataset.open) openProduct(button.dataset.open);
  if ('close' in button.dataset) button.closest('dialog').close();
  if ('checkout' in button.dataset) checkout();
  if (button.dataset.key) {
    const { key, by } = button.dataset;
    change(key, Number(by));
    ($('cart-body').querySelector(`[data-key="${key}"][data-by="${by}"]`) || $('cart-title')).focus();
  }
});
$('cart-button').addEventListener('click', openCart);
document.querySelector('.tools').addEventListener('input', drawProducts);
document.querySelector('.tools').addEventListener('submit', (e) => e.preventDefault());
drawProducts(); drawCart();
