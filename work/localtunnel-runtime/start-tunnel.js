const localtunnel = require('localtunnel');

const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port <= 0) throw new Error('A valid port is required.');

(async () => {
  const tunnel = await localtunnel({ port, local_host: '127.0.0.1' });
  console.log(`URL=${tunnel.url}`);
  tunnel.on('error', error => console.error(`TUNNEL_ERROR=${error.message}`));
})();
