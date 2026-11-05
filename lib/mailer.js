const nodemailer = require('nodemailer');

const configured = () => process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS;

async function notifyBooking(b) {
  if (!configured()) return false;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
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
  ];
  await transport.sendMail({
    from: process.env.SMTP_USER,
    to: process.env.NOTIFY_EMAIL || 'foodtruck207@yahoo.com',
    replyTo: b.email || undefined,
    subject: `New booking request: ${String(b.name).replace(/[\r\n]+/g, ' ')}`,
    text: lines.join('\n'),
  });
  return true;
}

module.exports = { notifyBooking };
