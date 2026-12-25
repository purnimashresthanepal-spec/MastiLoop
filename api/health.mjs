export default function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const pushConfigured = Boolean(
    (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim() &&
      (process.env.VAPID_PRIVATE_KEY || '').trim(),
  );

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      wsSupported: false,
      pushConfigured,
      activeChannels: 0,
      activeRelays: 0,
    }),
  );
}
