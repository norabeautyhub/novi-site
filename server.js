const path = require('path');
const express = require('express');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const config = require('./src/config');
const db = require('./src/db');
const content = require('./src/content');
const auth = require('./src/auth');
const webhooks = require('./src/webhooks');

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1);
app.use(compression());
app.use(cookieParser());
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});

const pub = path.join(__dirname, 'public');
const long = { maxAge: '7d' };
app.use('/site', express.static(path.join(pub, 'site'), long));
app.use('/shared', express.static(path.join(pub, 'shared'), { maxAge: '1h' }));
app.use('/uploads', express.static(config.uploadDir, { maxAge: '30d' }));
app.use('/admin', express.static(path.join(pub, 'admin'), { maxAge: 0, index: 'index.html' }));

app.use('/api/v1', require('./src/routes/apiv1'));
app.use(auth.attachUser);
app.use('/admin/api', require('./src/routes/admin'));
app.use('/', require('./src/routes/public'));

app.use((req, res) => res.status(404).type('html').send('<!doctype html><meta charset="utf-8"><title>Not found</title><div style="font:16px sans-serif;text-align:center;padding:80px">Page not found. <a href="/">Go to the home page</a></div>'));
app.use((e, req, res, _next) => {
  console.error(e);
  if (req.path.startsWith('/api')) return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  res.status(500).send('Server error');
});

(async () => {
  try {
    await db.migrate();
    await content.seed();
    await auth.ensureOwner();
  } catch (e) {
    console.error('Database setup failed — check DB_HOST / DB_USER / DB_PASSWORD / DB_NAME.', e.message);
  }
  webhooks.start();
  app.listen(config.port, () => console.log(`NOVI site running on port ${config.port} · uploads: ${config.uploadDir}`));
})();
