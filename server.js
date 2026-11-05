const path = require('path');
const fs = require('fs');
const express = require('express');
const adminRoutes = require('./routes/admin');
const publicApi = require('./routes/api');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

// Admin comes before static files so /admin always asks for the password first.
app.use('/admin', adminRoutes);
app.use('/api', publicApi);

const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
app.get(['/', '/index.html'], (req, res) => {
  const siteUrl = `${req.protocol}://${req.get('host')}`;
  res.type('html').send(indexHtml.replaceAll('__SITE_URL__', siteUrl));
});

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h', extensions: ['html'] }));
app.use((req, res) => res.redirect('/'));

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Chef's Kiss site running on port ${port}`));
