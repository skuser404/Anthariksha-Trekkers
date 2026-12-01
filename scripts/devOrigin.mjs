/**
 * Keeps local development on ONE browser origin: http://localhost:<port>.
 *
 * Why: the browser keeps the Supabase sign-in (and the PKCE code used by
 * Google sign-in and password-reset links) per origin. http://127.0.0.1:5173
 * and http://localhost:5173 are different origins, so signing in on one and
 * returning on the other looks like a lost or failed sign-in. Supabase redirect
 * URLs are also allow-listed for localhost only.
 *
 * The server binds to 127.0.0.1 (reachable from Chrome, Edge, curl and tools,
 * never from the network). Chrome reaches it at "localhost" too. Any request
 * that arrives under another host name is redirected to the localhost URL.
 */
export function canonicalLocalOrigin(port) {
  return `http://localhost:${port}`;
}

export function devOriginPlugin(port) {
  const origin = canonicalLocalOrigin(port);
  return {
    name: 'anth-dev-origin',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const host = String(req.headers.host || '').toLowerCase();
        if (host === `localhost:${port}`) return next();
        res.statusCode = 307;
        res.setHeader('Location', origin + (req.url || '/'));
        res.end();
      });
      server.httpServer?.once('listening', () => {
        setTimeout(() => {
          const line = '-'.repeat(60);
          server.config.logger.info(
            `\n${line}\n  Open in Chrome:  ${origin}/\n  Control Room:    ${origin}/control-room\n` +
            `  Always use "localhost" (not 127.0.0.1) so sign-in is kept.\n${line}\n`
          );
        }, 50);
      });
    }
  };
}
