const express = require('express');
const db = require('../db');
const rateLimit = require('../lib/rateLimit');
const { notifyBooking } = require('../lib/mailer');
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

router.post('/booking', rateLimit({ windowMs: 60 * 60 * 1000, max: 8 }), (req, res) => {
  const body = req.body || {};
  // Hidden field: real people never fill it in.
  if (body.company_site) return res.json({ ok: true });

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
  if (body.company_site) return res.json({ token: 'ok' });
  const result = ordering.placeOrder({
    name: clean(body.name, 120),
    phone: clean(body.phone, 40),
    notes: clean(body.notes, 500),
    slot: clean(body.slot, 5),
    lines: body.lines,
  });
  if (result.error) return res.status(400).json({ error: result.error });
  res.json({ token: result.token });
});

router.get('/order/:token', (req, res) => {
  const order = ordering.publicOrder(req.params.token);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  res.json(order);
});

module.exports = router;
