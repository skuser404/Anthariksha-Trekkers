/**
 * Fails `npm run dev` / `npm run dev:staging` with a clear message when the
 * dev port is already taken, on EITHER loopback address.
 *
 * Why both: on Windows, "localhost" resolves to ::1 (IPv6) for Node but a
 * browser may use 127.0.0.1 (IPv4). Two servers can then share one port
 * number (one per address family), and Vite's own check only looks at the
 * address it binds, so it starts "successfully" while the browser talks to
 * the other server (often a production-mode one): pages that refresh into a
 * different app, blank screens, wrong database. Supabase auth redirect URLs
 * are allow-listed for this exact port, so the port must not drift either.
 */
import net from 'node:net';

function probe(port, host) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', (err) => {
      // No IPv6 loopback on this machine: nothing can be listening there.
      if (err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT') resolve('unavailable');
      else resolve(err.code === 'EADDRINUSE' || err.code === 'EACCES' ? 'busy' : 'unavailable');
    });
    srv.once('listening', () => srv.close(() => resolve('free')));
    srv.listen({ port, host, exclusive: true });
  });
}

export async function assertDevPortFree(port) {
  // Vite re-runs the config when it restarts itself (config or .env edits)
  // while still holding the port: check only once per process.
  if (globalThis.__anthDevPortChecked === port) return;
  const results = await Promise.all([probe(port, '127.0.0.1'), probe(port, '::1')]);
  const busy = ['127.0.0.1', '::1'].filter((_, i) => results[i] === 'busy');
  if (busy.length) {
    const lines = [
      '',
      `Port ${port} is already in use (${busy.join(' and ')}).`,
      'This project always runs on that port, because the Supabase sign-in and',
      'password-reset links are allow-listed for http://localhost:' + port + '.',
      '',
      'Stop the other server first, then run the command again:',
      `  Windows:  netstat -ano | findstr :${port}     then  taskkill /PID <pid> /F`,
      `  macOS/Linux:  lsof -i :${port}                then  kill <pid>`,
      ''
    ];
    throw new Error(lines.join('\n'));
  }
  globalThis.__anthDevPortChecked = port;
}
