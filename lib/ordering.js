const crypto = require('crypto');
const db = require('../db');
const menu = require('./menu');

const ORDER_STATUSES = ['new', 'making', 'ready', 'done', 'cancelled'];
const SLOT_MINUTES = 15;
const MAX_QTY = 20;
const MAX_LINES = 40;
const DEFAULTS = { prep_minutes: 15, slot_cap: 6, tax_percent: 8 };

const itemsById = new Map(menu.flatMap((c) => c.items).map((i) => [i.id, i]));
const seasonalIds = new Set(menu.filter((c) => c.seasonal).flatMap((c) => c.items).map((i) => i.id));
const itemExists = (id) => itemsById.has(id);

// The truck is in Maine, so "now" means Maine time, not the server's.
function maineNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date()).map((p) => [p.type, p.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const toHhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function label(hhmm) {
  const m = toMinutes(hhmm);
  const h = Math.floor(m / 60) % 12 || 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`;
}

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : undefined;
}
function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, JSON.stringify(value));
}
const settings = () => ({ ...DEFAULTS, ...(getSetting('order_settings') || {}) });

function saveSettings({ prep_minutes, slot_cap, tax_percent }) {
  const next = { prep_minutes: Number(prep_minutes), slot_cap: Number(slot_cap), tax_percent: Number(tax_percent) };
  if (!(next.prep_minutes >= 0 && next.prep_minutes <= 120) || !(next.slot_cap >= 1 && next.slot_cap <= 100) || !(next.tax_percent >= 0 && next.tax_percent <= 20)) {
    return { error: 'Check those numbers.' };
  }
  setSetting('order_settings', next);
  return { ok: true };
}

// Ordering is only open for the day and hours Sarah sets, so it closes by
// itself if she forgets to shut it off.
function currentWindow() {
  const w = getSetting('ordering');
  const now = maineNow();
  if (!w || w.date !== now.date || now.minutes >= toMinutes(w.until)) return null;
  return w;
}

function setOrdering({ closed, location, first, until }) {
  if (closed) { setSetting('ordering', null); return { ok: true }; }
  const place = String(location || '').trim().slice(0, 120);
  const time = /^\d{2}:\d{2}$/;
  if (!place) return { error: 'Add where you are serving.' };
  if (!time.test(first || '') || !time.test(until || '')) return { error: 'Add a start and end time.' };
  const now = maineNow();
  if (toMinutes(until) <= toMinutes(first) || toMinutes(until) <= now.minutes) return { error: 'The end time has to be later.' };
  setSetting('ordering', { date: now.date, location: place, first, until });
  return { ok: true };
}

function availableSlots(w) {
  const { prep_minutes, slot_cap } = settings();
  const now = maineNow();
  const earliest = Math.max(toMinutes(w.first), now.minutes + prep_minutes);
  const start = Math.ceil(earliest / SLOT_MINUTES) * SLOT_MINUTES;
  const count = db.prepare("SELECT COUNT(*) AS n FROM orders WHERE pickup_date = ? AND pickup_slot = ? AND status != 'cancelled'");
  const slots = [];
  for (let m = start; m <= toMinutes(w.until); m += SLOT_MINUTES) {
    const value = toHhmm(m);
    if (count.get(w.date, value).n < slot_cap) slots.push({ value, label: label(value) });
  }
  return slots;
}

const soldOutIds = () => db.prepare('SELECT item_id FROM sold_out').all().map((r) => r.item_id);

// Lobster season. Off by default; Sarah turns it on from the dashboard.
const seasonOn = () => getSetting('lobster_season') === true;
function setSeason(on) { setSetting('lobster_season', Boolean(on)); }

function publicState() {
  const w = currentWindow();
  const soldOut = new Set(soldOutIds());
  const slots = w ? availableSlots(w) : [];
  return {
    open: Boolean(w && slots.length),
    full: Boolean(w && !slots.length),
    location: w ? w.location : null,
    until: w ? label(w.until) : null,
    slots,
    tax_percent: settings().tax_percent,
    lobsterSeason: seasonOn(),
    menu: menu.filter((c) => !c.seasonal || seasonOn()).map((c) => ({
      category: c.category,
      items: c.items.map((i) => ({ ...i, soldOut: soldOut.has(i.id) })),
    })),
  };
}

// Prices always come from the server's menu, never from the browser.
function priceLines(lines) {
  if (!Array.isArray(lines) || !lines.length) return { error: 'Your order is empty.' };
  if (lines.length > MAX_LINES) return { error: 'That order is too large to place online.' };
  const soldOut = new Set(soldOutIds());
  const priced = [];
  for (const line of lines) {
    const item = itemsById.get(line && line.id);
    const qty = Number(line && line.qty);
    if (!item || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: 'Something in your order is not valid.' };
    if (soldOut.has(item.id)) return { error: `Sorry, ${item.name} just sold out.` };
    if (seasonalIds.has(item.id) && !seasonOn()) return { error: `Sorry, ${item.name} is out of season right now.` };
    let unit = item.price || 0;
    const choices = [];
    for (const group of item.options || []) {
      const choice = group.choices.find((c) => c.label === (line.opts || {})[group.key]);
      if (!choice) return { error: `Pick a ${group.label.toLowerCase()} for ${item.name}.` };
      if (choice.price) unit = choice.price;
      choices.push(choice.label);
    }
    const withFries = Boolean(line.fries && item.fries);
    if (withFries) { unit += item.fries; choices.push('Add fries'); }
    priced.push({ id: item.id, name: item.name, qty, choices, unit_cents: unit * 100 });
  }
  const subtotal = priced.reduce((sum, l) => sum + l.unit_cents * l.qty, 0);
  const tax = Math.round((subtotal * settings().tax_percent) / 100);
  return { lines: priced, subtotal, tax, total: subtotal + tax };
}

const placeOrder = db.transaction(({ name, phone, notes, slot, lines }) => {
  if (!name || !phone) return { error: 'Please add your name and phone number.' };
  const w = currentWindow();
  if (!w) return { error: 'Online ordering just closed. Please order at the truck.' };
  const priced = priceLines(lines);
  if (priced.error) return priced;
  if (!availableSlots(w).some((s) => s.value === slot)) {
    return { error: 'That pickup time just filled up. Please pick another.' };
  }
  const token = crypto.randomBytes(12).toString('hex');
  db.prepare(
    `INSERT INTO orders (token, name, phone, location, pickup_date, pickup_slot, items, notes, subtotal_cents, tax_cents, total_cents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(token, name, phone, w.location, w.date, slot, JSON.stringify(priced.lines), notes, priced.subtotal, priced.tax, priced.total);
  return { token };
});

const shape = (o) => ({ ...o, items: JSON.parse(o.items), pickup_label: label(o.pickup_slot) });

function publicOrder(token) {
  const row = db.prepare('SELECT * FROM orders WHERE token = ?').get(String(token));
  if (!row) return null;
  const { id, status, location, pickup_label, items, subtotal_cents, tax_cents, total_cents } = shape(row);
  return { id, status, location, pickup_label, items, subtotal_cents, tax_cents, total_cents };
}

// Full order details for the owner's email alert.
function orderDetails(token) {
  const row = db.prepare('SELECT * FROM orders WHERE token = ?').get(String(token));
  return row ? shape(row) : null;
}

function boardState() {
  const today = maineNow().date;
  const orders = db.prepare(
    `SELECT * FROM orders WHERE pickup_date = ? OR status IN ('new', 'making', 'ready')
     ORDER BY pickup_date, pickup_slot, id`
  ).all(today).map(shape);
  const stop = db.prepare('SELECT place, address, time_label FROM stops WHERE stop_date = ? ORDER BY id LIMIT 1').get(today);
  const w = currentWindow();
  return {
    orders,
    window: w ? { ...w, until_label: label(w.until) } : null,
    todayStop: stop || null,
    settings: settings(),
    soldOut: soldOutIds(),
    lobsterSeason: seasonOn(),
    menu: menu.map((c) => ({ category: c.category, seasonal: Boolean(c.seasonal), items: c.items.map(({ id, name }) => ({ id, name })) })),
  };
}

module.exports = {
  ORDER_STATUSES, maineNow, itemExists, saveSettings, setOrdering, setSeason,
  publicState, placeOrder, publicOrder, orderDetails, boardState,
};
