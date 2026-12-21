const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../db');
const auth = require('../lib/auth');
const rateLimit = require('../lib/rateLimit');
const ordering = require('../lib/ordering');

const router = express.Router();
const STATUSES = ['new', 'contacted', 'booked', 'closed'];
const view = (name) => path.join(__dirname, '..', 'views', name);
const clean = (v, max) => String(v ?? '').trim().slice(0, max);

const adminHtml = fs.readFileSync(view('admin.html'), 'utf8');

router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const role = auth.roleOf(req);
  if (!role) return res.sendFile(view('login.html'));
  res.type('html').send(adminHtml.replace('__ROLE__', role));
});

router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), (req, res) => {
  if (!auth.password()) {
    return res.status(503).json({ error: 'Login is off until ADMIN_PASSWORD is set on the server.' });
  }
  const role = auth.roleFor((req.body || {}).password);
  if (!role) return res.status(401).json({ error: 'Wrong password.' });
  auth.issue(res, role);
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  auth.clear(res);
  res.json({ ok: true });
});

router.use('/api', auth.requireAuth);

// Staff (workers at the truck) can only run the order board: open or close
// ordering, move orders along, cancel them and mark items sold out.
// Everything else on the dashboard is owner-only.
const STAFF_ALLOWED = [
  ['GET', /^\/board$/],
  ['POST', /^\/ordering$/],
  ['PATCH', /^\/orders\/\d+$/],
  ['POST', /^\/sold-out$/],
];
router.use('/api', (req, res, next) => {
  if (req.role === 'owner') return next();
  if (STAFF_ALLOWED.some(([m, re]) => m === req.method && re.test(req.path))) return next();
  res.status(403).json({ error: 'Only the owner login can do that.' });
});

router.get('/api/bookings', (req, res) => {
  res.json(db.prepare('SELECT * FROM bookings ORDER BY id DESC').all());
});

router.patch('/api/bookings/:id', (req, res) => {
  const status = (req.body || {}).status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

router.delete('/api/bookings/:id', (req, res) => {
  db.prepare('DELETE FROM bookings WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.get('/api/stops', (req, res) => {
  res.json(db.prepare('SELECT * FROM stops ORDER BY stop_date DESC, id DESC LIMIT 100').all());
});

router.post('/api/stops', (req, res) => {
  const body = req.body || {};
  const stop = {
    stop_date: clean(body.stop_date, 10),
    time_label: clean(body.time_label, 60),
    place: clean(body.place, 120),
    address: clean(body.address, 160),
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(stop.stop_date) || !stop.place) {
    return res.status(400).json({ error: 'A date and a place are required.' });
  }
  db.prepare(
    'INSERT INTO stops (stop_date, time_label, place, address) VALUES (@stop_date, @time_label, @place, @address)'
  ).run(stop);
  res.json({ ok: true });
});

router.delete('/api/stops/:id', (req, res) => {
  db.prepare('DELETE FROM stops WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.get('/api/board', (req, res) => {
  res.json(ordering.boardState());
});

router.post('/api/ordering', (req, res) => {
  const result = ordering.setOrdering(req.body || {});
  if (result.error) return res.status(400).json(result);
  res.json({ ok: true });
});

router.patch('/api/orders/:id', (req, res) => {
  const status = (req.body || {}).status;
  if (!ordering.ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

router.delete('/api/orders/:id', (req, res) => {
  db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/api/sold-out', (req, res) => {
  const { id, soldOut } = req.body || {};
  if (!ordering.itemExists(id)) return res.status(400).json({ error: 'Unknown item' });
  if (soldOut) db.prepare('INSERT OR IGNORE INTO sold_out (item_id) VALUES (?)').run(id);
  else db.prepare('DELETE FROM sold_out WHERE item_id = ?').run(id);
  res.json({ ok: true });
});

router.post('/api/season', (req, res) => {
  ordering.setSeason((req.body || {}).on);
  res.json({ ok: true });
});

router.post('/api/settings', (req, res) => {
  const result = ordering.saveSettings(req.body || {});
  if (result.error) return res.status(400).json(result);
  res.json({ ok: true });
});

module.exports = router;
