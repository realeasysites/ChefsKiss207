const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (dollars) => `$${dollars.toFixed(2)}`;
const cents = (c) => money(c / 100);

const cart = [];
let state = null;
const items = new Map();

function fromPrice(item) {
  const prices = (item.options || []).flatMap((g) => g.choices).map((c) => c.price).filter(Boolean);
  return prices.length ? `From ${money(Math.min(...prices))}` : money(item.price);
}

function linePrice(item, opts, fries) {
  let unit = item.price || 0;
  (item.options || []).forEach((g) => {
    const c = g.choices.find((x) => x.label === opts[g.key]);
    if (c && c.price) unit = c.price;
  });
  return unit + (fries ? item.fries : 0);
}

function renderMenu() {
  $('menuList').innerHTML = state.menu.map((c) => `
    <section class="order-cat">
      <h2>${esc(c.category)}</h2>
      <div class="order-items">
        ${c.items.map((i) => `
          <button type="button" class="order-item" data-item="${esc(i.id)}" ${i.soldOut ? 'disabled' : ''}>
            <strong>${esc(i.name)}</strong>
            ${i.desc ? `<small>${esc(i.desc)}</small>` : ''}
            <span class="price">${i.soldOut ? 'Sold out' : fromPrice(i)}</span>
          </button>`).join('')}
      </div>
    </section>`).join('');
}

function renderCart() {
  const taxRate = state.tax_percent / 100;
  const subtotal = cart.reduce((sum, l) => sum + l.unit * l.qty, 0);
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  const count = cart.reduce((sum, l) => sum + l.qty, 0);
  $('cartLines').innerHTML = cart.length
    ? cart.map((l, i) => `
      <div class="cart-line">
        <div>${l.qty} x ${esc(l.name)}<small>${esc(l.summary.join(', '))}</small></div>
        <div>${money(l.unit * l.qty)}</div>
        <button type="button" data-remove="${i}" aria-label="Remove ${esc(l.name)}">Remove</button>
      </div>`).join('')
    : '<p class="cart-empty">Tap an item to add it.</p>';
  $('cartTotals').innerHTML = cart.length
    ? `<div class="cart-totals">
        <div><span>Subtotal</span><span>${money(subtotal)}</span></div>
        <div><span>Tax</span><span>${money(tax)}</span></div>
        <div class="total"><span>Total</span><span>${money(subtotal + tax)}</span></div>
      </div>` : '';
  $('checkout').hidden = !cart.length;
  $('cartBar').hidden = !cart.length;
  $('cartBar').textContent = `View Order (${count}) · ${money(subtotal + tax)}`;
}

function openItem(item) {
  const form = $('itemForm');
  let qty = 1;
  form.innerHTML = `
    <h2>${esc(item.name)}</h2>
    ${item.desc ? `<p>${esc(item.desc)}</p>` : ''}
    ${(item.options || []).map((g) => `
      <fieldset>
        <legend>${esc(g.label)}</legend>
        ${g.choices.map((c, i) => `
          <label class="opt"><input type="radio" name="${esc(g.key)}" value="${esc(c.label)}" ${i === 0 ? 'checked' : ''}>
          <span>${esc(c.label)}${c.price ? ` (${money(c.price)})` : ''}</span></label>`).join('')}
      </fieldset>`).join('')}
    ${item.fries ? `<label class="opt"><input type="checkbox" name="fries"> <span>Add fries (+${money(item.fries)})</span></label>` : ''}
    <div class="qty-row">
      <span>Quantity</span>
      <button type="button" data-qty="-1" aria-label="Fewer">-</button>
      <span id="qtyVal">1</span>
      <button type="button" data-qty="1" aria-label="More">+</button>
    </div>
    <div class="dialog-actions">
      <button type="button" class="btn btn-light" data-close>Cancel</button>
      <button type="submit" class="btn btn-dark">Add to Order</button>
    </div>`;
  form.onclick = (e) => {
    if (e.target.dataset.qty) {
      qty = Math.min(20, Math.max(1, qty + Number(e.target.dataset.qty)));
      $('qtyVal').textContent = qty;
    }
    if ('close' in e.target.dataset) $('itemDialog').close();
  };
  form.onsubmit = () => {
    const data = new FormData(form);
    const opts = {};
    (item.options || []).forEach((g) => { opts[g.key] = data.get(g.key); });
    const fries = data.has('fries');
    cart.push({
      id: item.id, name: item.name, qty, opts, fries,
      unit: linePrice(item, opts, fries),
      summary: [...Object.values(opts), ...(fries ? ['Add fries'] : [])],
    });
    renderCart();
  };
  $('itemDialog').showModal();
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-item]');
  if (button) openItem(items.get(button.dataset.item));
  if (e.target.dataset.remove !== undefined) {
    cart.splice(Number(e.target.dataset.remove), 1);
    renderCart();
  }
});

const pageOpenedAt = Date.now();
$('checkout').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector('button');
  button.disabled = true;
  $('orderError').textContent = '';
  try {
    const data = Object.fromEntries(new FormData(form));
    const res = await fetch('/api/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, ck_t: Date.now() - pageOpenedAt, lines: cart.map(({ id, qty, opts, fries }) => ({ id, qty, opts, fries })) }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'That did not go through. Please try again.');
    location.href = `/order?o=${encodeURIComponent(body.token)}`;
  } catch (err) {
    $('orderError').textContent = err.message;
    button.disabled = false;
    loadSlots();
  }
});

async function loadSlots() {
  const res = await fetch('/api/ordering');
  state = await res.json();
  const current = $('slot').value;
  $('slot').innerHTML = state.slots.map((s) => `<option value="${esc(s.value)}">${esc(s.label)}</option>`).join('');
  if (current) $('slot').value = current;
  if (!$('slot').value && state.slots.length) $('slot').value = state.slots[0].value;
}

async function startShop() {
  await loadSlots();
  state.menu.forEach((c) => c.items.forEach((i) => items.set(i.id, i)));
  if (!state.open) {
    const heading = state.full ? 'All pickup times are taken' : 'Online ordering is closed right now';
    $('banner').innerHTML = `<h1>${heading}</h1><p>Come see us at the truck. <a href="/#find">See where we're serving next</a>.</p>`;
    return;
  }
  $('banner').innerHTML = `<h1>Order Ahead</h1><p>Pickup at <b>${esc(state.location)}</b> until ${esc(state.until)}. Pay at the truck.</p>`;
  $('shop').hidden = false;
  renderMenu();
  renderCart();
}

const GOOGLE_REVIEW = 'https://search.google.com/local/writereview?placeid=ChIJt4MHNrGjskwRSYoj72dTxCg';

const STATUS_TEXT = {
  new: 'We got your order.',
  making: 'We are making your food.',
  ready: 'Your order is ready at the window!',
  done: 'Picked up. Thank you!',
  cancelled: 'This order was cancelled. Please see us at the truck.',
};

async function showOrder(token) {
  const res = await fetch(`/api/order/${encodeURIComponent(token)}`);
  if (!res.ok) {
    $('banner').innerHTML = '<h1>Order not found</h1><p><a href="/order">Start a new order</a></p>';
    return;
  }
  const o = await res.json();
  const rank = { new: 0, making: 1, ready: 2, done: 2 }[o.status];
  $('banner').hidden = true;
  $('status').hidden = false;
  $('status').innerHTML = `
    <h1>Order #${o.id}</h1>
    <p><b>${esc(STATUS_TEXT[o.status])}</b></p>
    ${o.status === 'cancelled' ? '' : `<ol class="steps">
      ${['Received', 'Cooking', 'Ready'].map((t, i) => `<li class="${i <= rank ? 'on' : ''}">${t}</li>`).join('')}
    </ol>`}
    <p>Pickup around <b>${esc(o.pickup_label)}</b> at <b>${esc(o.location)}</b>. Pay at the truck.</p>
    ${o.items.map((l) => `<div class="cart-line"><div>${l.qty} x ${esc(l.name)}<small>${esc(l.choices.join(', '))}</small></div><div>${cents(l.unit_cents * l.qty)}</div></div>`).join('')}
    <div class="cart-totals">
      <div><span>Tax</span><span>${cents(o.tax_cents)}</span></div>
      <div class="total"><span>Total</span><span>${cents(o.total_cents)}</span></div>
    </div>
    ${o.status === 'ready' || o.status === 'done' ? `<div class="review-ask">
      <p><b>Enjoying your food?</b> A quick Google review helps us out a ton.</p>
      <a class="btn btn-dark" href="${GOOGLE_REVIEW}" target="_blank" rel="noopener">&#9733; Leave a Google review</a>
    </div>` : '<p style="margin-top:14px">Keep this page open. It updates by itself.</p>'}`;
  if (o.status !== 'done' && o.status !== 'cancelled') setTimeout(() => showOrder(token), 15000);
}

const token = new URLSearchParams(location.search).get('o');
if (token) showOrder(token);
else startShop().catch(() => { $('banner').textContent = 'Could not load the menu. Please try again.'; });
