const nodemailer = require('nodemailer');

// Email alerts to Sarah. They only send once SMTP_HOST, SMTP_USER and
// SMTP_PASS are set in Render; NOTIFY_EMAIL picks where they go.
const configured = () => process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;
const oneLine = (v) => String(v || '').replace(/[\r\n]+/g, ' ').trim();
const money = (cents) => `$${(cents / 100).toFixed(2)}`;

function transport() {
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

async function send(message) {
  if (!configured()) return false;
  await transport().sendMail({
    from: `"Chef's Kiss Website" <${process.env.SMTP_USER}>`,
    to: process.env.NOTIFY_EMAIL || 'foodtruck207@yahoo.com',
    ...message,
  });
  return true;
}

async function notifyBooking(b) {
  const lines = [
    `Name: ${b.name}`,
    `Phone: ${b.phone}`,
    `Email: ${b.email || '-'}`,
    `Event: ${b.event_type || '-'}`,
    `Date: ${b.event_date || '-'}`,
    `Location: ${b.location || '-'}`,
    `Guests: ${b.guest_count || '-'}`,
    '',
    b.message || '',
    '',
    'See it in your dashboard: https://chefskiss207.com/admin (Bookings tab)',
  ];
  return send({
    replyTo: b.email || undefined,
    subject: `New catering request: ${oneLine(b.name)}`,
    text: lines.join('\n'),
  });
}

async function notifyOrder(o) {
  const items = o.items.map((i) =>
    `${i.qty} x ${i.name}${i.choices && i.choices.length ? ` (${i.choices.join(', ')})` : ''}  ${money(i.unit_cents * i.qty)}`);
  const lines = [
    `Order #${o.id} for ${o.name}`,
    `Pickup: ${o.pickup_label} at ${o.location}`,
    `Phone: ${o.phone}`,
    '',
    ...items,
    '',
    `Subtotal: ${money(o.subtotal_cents)}`,
    `Tax: ${money(o.tax_cents)}`,
    `Total due at the truck: ${money(o.total_cents)}`,
    ...(o.notes ? ['', `Notes: ${o.notes}`] : []),
    '',
    'Open your order board: https://chefskiss207.com/admin',
  ];
  return send({
    subject: `New order #${o.id}: ${oneLine(o.name)}, pickup ${oneLine(o.pickup_label)}`,
    text: lines.join('\n'),
  });
}

module.exports = { notifyBooking, notifyOrder, configured };
