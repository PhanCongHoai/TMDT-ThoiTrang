// Serve the browser files and the existing API under one Cloudflare Tunnel.
const http = require('node:http');
const path = require('node:path');
const { isIP } = require('node:net');
const express = require('../backend/node_modules/express');
const frontend = path.resolve(__dirname, '../frontend');
const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  if (!/^\/(api|uploads)\//.test(req.url)) return next();
  const headers = { ...req.headers, host: '127.0.0.1:5000' };
  const clientIp = req.headers['cf-connecting-ip'];
  headers['x-forwarded-for'] = isIP(clientIp) ? clientIp : req.socket.remoteAddress;
  delete headers['x-forwarded-host'];
  const upstream = http.request({
    hostname: '127.0.0.1', port: 5000, method: req.method, path: req.url, headers
  }, response => {
    res.writeHead(response.statusCode, response.headers);
    response.on('error', () => res.destroy());
    response.pipe(res);
  });
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.status(502).json({ status: 'error', message: 'API unavailable' });
  });
  res.on('close', () => upstream.destroy());
  req.pipe(upstream);
});

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
for (const dir of ['assets', 'css', 'js']) {
  app.use('/' + dir, express.static(path.join(frontend, dir), {
    index: false, redirect: false, dotfiles: 'deny'
  }));
}
app.get(/^\/(?:[a-z0-9_-]+\.html)?$/i, (req, res) => {
  res.sendFile(req.path === '/' ? 'index.html' : req.path.slice(1), { root: frontend });
});
app.use((req, res) => res.sendStatus(404));
app.use((err, req, res, next) => {
  if (res.headersSent) return res.destroy();
  res.sendStatus(err.status === 404 ? 404 : 400);
});
app.listen(Number(process.argv[2] || 3000), '127.0.0.1');
