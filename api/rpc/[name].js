// Vercel serverless entry: POST /api/rpc/<name>
import { handle, has } from '../../server/core.mjs';

export default async function handler(req, res) {
  const name = req.query.name;
  if (req.method !== 'POST' || !has(name)) return res.status(404).json({ error: 'Unknown call.' });
  try {
    res.status(200).json({ data: await handle(name, req.body ?? {}) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}
