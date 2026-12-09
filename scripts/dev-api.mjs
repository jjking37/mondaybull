// Local stand-in for Cloudflare Pages Functions: serves functions/api/quotes.js on :8788.
// `next dev` proxies /api/* here (see next.config.ts). Run: npm run dev:api
import http from "node:http";
import { onRequestGet } from "../functions/api/quotes.js";

const PORT = Number(process.env.API_PORT || 8788);

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (url.pathname !== "/api/quotes") {
      res.writeHead(404).end("not found");
      return;
    }
    try {
      const r = await onRequestGet({ request: new Request(url, { method: "GET" }) });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      res.writeHead(502, { "content-type": "application/json" }).end(JSON.stringify({ error: String(e) }));
    }
  })
  .listen(PORT, () => console.log(`Local /api/quotes on http://localhost:${PORT}`));
