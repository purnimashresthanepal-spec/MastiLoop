import { createTurnService } from '../../src/server/turnCore.mjs';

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
    const payload = await turnService.resolveIceServers({
      forceRefresh: true,
      verifyReachability: true,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        ok: payload.turnStatus === 'verified',
        turnStatus: payload.turnStatus,
        hasTurn: payload.hasTurn,
        expiresAt: payload.expiresAt,
        diagnostics: payload.diagnostics,
      }),
    );
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'TURN verification failed',
      }),
    );
  }
}
