import { handleSharePreviewRequest } from '../src/server/sharePreviewCore.mjs';

export default async function handler(req, res) {
  const result = handleSharePreviewRequest({
    headers: req.headers,
    query: req.query && typeof req.query === 'object' ? req.query : {},
    url: req.url || '',
    env: process.env,
  });
  res.statusCode = result.status;
  for (const [key, value] of Object.entries(result.headers)) {
    res.setHeader(key, value);
  }
  res.end(result.html);
}
