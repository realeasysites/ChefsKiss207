const path = require('path');
const fs = require('fs');
const express = require('express');
const adminRoutes = require('./routes/admin');
const publicApi = require('./routes/api');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

// Her real address. Visits to the old onrender.com address (old links, the
// first printed QR sign) are forwarded here so Google sees one site.
// Set CANONICAL_HOST=off in Render to stop forwarding (for example if the
// domain is ever down), so the onrender.com address keeps working.
const CANONICAL_HOST = process.env.CANONICAL_HOST || 'chefskiss207.com';
const FORWARDING = CANONICAL_HOST !== 'off';
app.use((req, res, next) => {
  const host = (req.get('host') || '').toLowerCase();
  if (FORWARDING && (req.method === 'GET' || req.method === 'HEAD') && host.endsWith('.onrender.com')) {
    return res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
  }
  next();
});

// Admin comes before static files so /admin always asks for the password first.
app.use('/admin', adminRoutes);
app.use('/api', publicApi);

const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
app.get(['/', '/index.html'], (req, res) => {
  const siteUrl = FORWARDING ? `https://${CANONICAL_HOST}` : `https://${req.get('host')}`;
  res.type('html').send(indexHtml.replaceAll('__SITE_URL__', siteUrl));
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', extensions: ['html'] }));
app.use((req, res) => res.redirect('/'));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Chef's Kiss site running on port ${port}`));
