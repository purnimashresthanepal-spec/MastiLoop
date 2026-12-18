import { createTurnService } from '../src/server/turnCore.mjs';

const turnService = createTurnService();

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  try {
    const parsedUrl = new URL(req.url || '/api/ice-servers', 'http://localhost');
    const forceRefresh = parsedUrl.searchParams.get('refresh') === '1';
    const verifyReachability = parsedUrl.searchParams.get('verify') === '1';

    const payload = await turnService.resolveIceServers({
      forceRefresh,
      verifyReachability,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ ...payload, wsSupported: false }));
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Failed to resolve ICE servers',
        wsSupported: false,
      }),
    );
  }
}
