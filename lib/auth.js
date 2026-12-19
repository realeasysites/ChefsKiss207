const crypto = require('crypto');

const COOKIE = 'ck_admin';
const MAX_AGE_MS = 1000 * 60 * 60 * 12;
const ROLES = ['owner', 'staff'];

// The owner (Sarah) signs in with ADMIN_PASSWORD and sees everything.
// Workers sign in with STAFF_PASSWORD and only see the order board.
const password = () => process.env.ADMIN_PASSWORD || '';
const staffPassword = () => process.env.STAFF_PASSWORD || '';
const secret = () =>
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(`chefs-kiss:${password()}:${staffPassword()}`).digest('hex');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

// Returns 'owner', 'staff' or null for a typed password.
function roleFor(typed) {
  const value = String(typed || '');
  if (password() && safeEqual(value, password())) return 'owner';
  if (staffPassword() && safeEqual(value, staffPassword())) return 'staff';
  return null;
}

const sign = (value) => crypto.createHmac('sha256', secret()).update(value).digest('hex');

function issue(res, role) {
  const value = `${role}.${Date.now() + MAX_AGE_MS}`;
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${value}.${sign(value)}; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=${MAX_AGE_MS / 1000}${secure}`
  );
}

function clear(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=0`);
}

// Returns the signed-in role, or null.
function roleOf(req) {
  if (!password()) return null;
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!match) return null;
  const [role, expires, sig] = match[1].split('.');
  if (!ROLES.includes(role) || !expires || !sig) return null;
  if (!safeEqual(sig, sign(`${role}.${expires}`))) return null;
  if (Number(expires) <= Date.now()) return null;
  if (role === 'staff' && !staffPassword()) return null;
  return role;
}

const isAuthed = (req) => Boolean(roleOf(req));

function requireAuth(req, res, next) {
  const role = roleOf(req);
  if (!role) return res.status(401).json({ error: 'Not signed in' });
  req.role = role;
  next();
}

function requireOwner(req, res, next) {
  if (req.role === 'owner') return next();
  res.status(403).json({ error: 'Only the owner login can do that.' });
}

module.exports = { password, staffPassword, roleFor, safeEqual, issue, clear, roleOf, isAuthed, requireAuth, requireOwner };
