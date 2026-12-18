// A short fingerprint of the site's own code files. It is added to every file address (?v=...),
// so after each push browsers load the new files instead of an old saved copy.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const pub = path.join(__dirname, '..', 'public');
const files = ['site/site.js', 'site/site.css', 'shared/bottle3d.js', 'admin/app.js', 'admin/admin.css', 'admin/vendor/preact-htm.js'];

function compute() {
  const h = crypto.createHash('md5');
  for (const f of files) { try { h.update(fs.readFileSync(path.join(pub, f))); } catch (e) { /* missing file */ } }
  return h.digest('hex').slice(0, 10);
}
let ver = compute();
module.exports = { get: () => ver, refresh: () => (ver = compute()) };
