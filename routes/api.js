const express = require('express');
const db = require('../db');
const rateLimit = require('../lib/rateLimit');
const { notifyBooking, notifyOrder } = require('../lib/mailer');
const ordering = require('../lib/ordering');

const router = express.Router();

const clean = (v, max) => String(v ?? '').trim().slice(0, max);

router.get('/stops', (req, res) => {
  const today = ordering.maineNow().date;
  const stops = db
    .prepare(
      `SELECT stop_date, time_label, place, address FROM stops
       WHERE stop_date >= ? ORDER BY stop_date, id LIMIT 10`
    )
    .all(today);
  res.json({ today, stops });
});

// Spam check. The hidden "leave this blank" field catches bots, but a
// browser's autofill can fill it for real people too. So a form only counts
// as spam when that field is filled AND it was sent within a few seconds of
// the page opening (or without our page script at all), which people never do.
function looksLikeSpam(body) {
  const trap = body.ck_hp || body.company_site;
  if (!trap) return false;
  const openFor = Number(body.ck_t);
  return !Number.isFinite(openFor) || openFor < 4000;
}

router.post('/booking', rateLimit({ windowMs: 60 * 60 * 1000, max: 8 }), (req, res) => {
  const body = req.body || {};
  if (looksLikeSpam(body)) return res.json({ ok: true });

  const booking = {
    name: clean(body.name, 120),
    phone: clean(body.phone, 40),
    email: clean(body.email, 160),
    event_type: clean(body.event_type, 80),
    event_date: clean(body.event_date, 40),
    location: clean(body.location, 160),
    guest_count: clean(body.guest_count, 40),
    message: clean(body.message, 2000),
  };
  if (!booking.name || !booking.phone) {
    return res.status(400).json({ error: 'Please add your name and phone number.' });
  }

  db.prepare(
    `INSERT INTO bookings (name, phone, email, event_type, event_date, location, guest_count, message)
     VALUES (@name, @phone, @email, @event_type, @event_date, @location, @guest_count, @message)`
  ).run(booking);

  notifyBooking(booking).catch((err) => console.error('Booking email failed:', err.message));
  res.json({ ok: true });
});

router.get('/ordering', (req, res) => {
  res.json(ordering.publicState());
});

router.post('/order', rateLimit({ windowMs: 60 * 60 * 1000, max: 30 }), (req, res) => {
  const body = req.body || {};
  if (looksLikeSpam(body)) {
    console.warn('Order blocked as spam');
    return res.status(400).json({ error: 'That did not go through. Please try again.' });
  }
  const result = ordering.placeOrder({
    name: clean(body.name, 120),
    phone: clean(body.phone, 40),
    notes: clean(body.notes, 500),
    slot: clean(body.slot, 5),
    lines: body.lines,
  });
  if (result.error) return res.status(400).json({ error: result.error });
  res.json({ token: result.token });
  const details = ordering.orderDetails(result.token);
  if (details) notifyOrder(details).catch((err) => console.error('Order email failed:', err.message));
});

router.get('/order/:token', (req, res) => {
  const order = ordering.publicOrder(req.params.token);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

module.exports = router;
