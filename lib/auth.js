const crypto = require('crypto');

const COOKIE = 'ck_admin';
const MAX_AGE_MS = 1000 * 60 * 60 * 12;

const password = () => process.env.ADMIN_PASSWORD || '';
const secret = () =>
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`chefs-kiss:${password()}`).digest('hex');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

const sign = (value) => crypto.createHmac('sha256', secret()).update(value).digest('hex');

function issue(res) {
  const expires = String(Date.now() + MAX_AGE_MS);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${expires}.${sign(expires)}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=${MAX_AGE_MS / 1000}${secure}`
  );
}

function clear(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=0`);
}

function isAuthed(req) {
  if (!password()) return false;
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!match) return false;
  const [expires, sig] = match[1].split('.');
  if (!expires || !sig || !safeEqual(sig, sign(expires))) return false;
  return Number(expires) > Date.now();
}

function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  res.status(401).json({ error: 'Not signed in' });
}

module.exports = { password, safeEqual, issue, clear, isAuthed, requireAuth };
