/**
 * Vercel serverless function: POST /api/gemini { task, trackId, topic?, count? }
 * Proxies Gemini so the API key never reaches the browser.
 */
import { runTask } from '../server/core.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' });
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'GEMINI_API_KEY is not configured' });
    return;
  }
  try {
    const result = await runTask(apiKey, req.body ?? {});
    res.status(200).json(result);
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : 'Gemini call failed' });
  }
}
