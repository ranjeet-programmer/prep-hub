/**
 * Local dev API on :8788 (vite proxies /api here). Mirrors api/gemini.mjs.
 * Run via `npm run dev` (reads .env through node --env-file).
 */
import http from 'node:http';
import { runTask } from './core.mjs';

const PORT = 8788;

http
  .createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/api/gemini') {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      const result = await runTask(process.env.GEMINI_API_KEY ?? '', body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (error) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : 'failed' }));
    }
  })
  .listen(PORT, () => console.log(`prep-hub dev API on http://localhost:${PORT}`));
