(() => {
  // The password is kept only in this tab's memory: closing the tab signs you out.
  let token = '';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };

  async function call(path, opts = {}) {
    const res = await fetch(`/api/admin${path}`, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  }

  function productRow(p) {
    const f = {
      id: el('input', { value: p._id || '', disabled: !!p._id, 'aria-label': 'Product id', size: 8 }),
      name: el('input', { value: p.name || '', 'aria-label': 'Name' }),
      price: el('input', { value: p.priceCents ? (p.priceCents / 100).toFixed(2) : '', inputMode: 'decimal', 'aria-label': 'Price in dollars', size: 6 }),
      rides: el('input', { value: p.rides ?? '', inputMode: 'numeric', 'aria-label': 'Rides', size: 3 }),
      days: el('input', { value: p.days ?? '', inputMode: 'numeric', 'aria-label': 'Days', size: 3 }),
      sort: el('input', { value: p.sort ?? 99, inputMode: 'numeric', 'aria-label': 'Order', size: 3 }),
      active: el('input', { type: 'checkbox', checked: p.active !== false, 'aria-label': 'On sale' }),
    };
    const save = el('button', { type: 'button', textContent: 'Save' });
    save.onclick = async () => {
      $('fare-err').textContent = '';
      try {
        await call(`/products/${encodeURIComponent(f.id.value.trim())}`, { method: 'PUT', body: JSON.stringify({
          name: f.name.value, priceCents: Math.round(parseFloat(f.price.value) * 100), rides: f.rides.value, days: f.days.value, sort: f.sort.value, active: f.active.checked,
        }) });
        await refresh();
      } catch (e) { $('fare-err').textContent = e.message; }
    };
    return el('tr', {}, ...Object.values(f).map((input) => el('td', {}, input)), el('td', {}, save));
  }

  async function refresh() {
    const [summary, products, notices, audit] = await Promise.all([call('/summary'), call('/products'), call('/notices'), call('/audit')]);
    $('kpis').replaceChildren(
      el('div', {}, el('b', { textContent: summary.riders }), 'riders'),
      el('div', {}, el('b', { textContent: summary.passes }), 'passes sold'),
      el('div', {}, el('b', { textContent: summary.payments === 'demo' ? 'Demo' : 'Stripe test' }), 'payments'));
    $('products').replaceChildren(...products.map(productRow));
    const now = Date.now();
    $('notices').replaceChildren(...notices.map((n) => {
      const live = n.active && (!n.endsAt || new Date(n.endsAt) > now) && new Date(n.startsAt) <= now;
      const end = n.active ? el('button', { type: 'button', className: 'ghost', textContent: 'End now' }) : null;
      if (end) end.onclick = async () => { await call(`/notices/${n._id}/end`, { method: 'POST' }); refresh(); };
      return el('tr', {}, el('td', {}, el('b', { textContent: n.title }), el('br'), el('span', { className: 'muted', textContent: n.body })),
        el('td', { textContent: n.level }), el('td', { textContent: live ? 'Live' : n.active ? 'Scheduled' : 'Ended' }), el('td', {}, end));
    }));
    $('audit').replaceChildren(...audit.map((a) => el('tr', {}, el('td', { textContent: new Date(a.at).toLocaleString() }), el('td', { textContent: a.action }), el('td', { className: 'muted', textContent: a.detail?.title || a.detail?.name || a.detail?.id || '' }))));
  }

  $('login-form').onsubmit = async (e) => {
    e.preventDefault();
    token = $('token').value;
    try {
      await refresh();
      $('login').hidden = true; $('app').hidden = false;
    } catch (err) { $('login-err').textContent = err.message; token = ''; }
  };
  $('add-product').onclick = () => $('products').append(productRow({}));
  $('notice-form').onsubmit = async (e) => {
    e.preventDefault();
    $('notice-err').textContent = '';
    try {
      await call('/notices', { method: 'POST', body: JSON.stringify({
        title: $('n-title').value, body: $('n-body').value, level: $('n-level').value,
        startsAt: $('n-start').value ? new Date($('n-start').value).toISOString() : undefined,
        endsAt: $('n-end').value ? new Date($('n-end').value).toISOString() : undefined,
      }) });
      e.target.reset(); refresh();
    } catch (err) { $('notice-err').textContent = err.message; }
  };
})();
