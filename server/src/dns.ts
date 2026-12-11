import dns from 'node:dns';

// On some Windows PCs the lookup for mongodb+srv:// fails ("querySrv ECONNREFUSED").
// DNS_SERVERS, e.g. 8.8.8.8,1.1.1.1, makes Node ask those servers instead. Only used locally.
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()));
}
