// Proxy de desenvolvimento para abrir o app no navegador (`npm run web`): o backend não manda
// CORS (o app nativo não precisa). Repassa :3001 → :3000 acrescentando os headers.
//   node app/scripts/proxy-cors.mjs        e   EXPO_PUBLIC_API_URL=http://localhost:3001/v1 npm run web -w @shrink/app
import http from "node:http";

const ALVO = Number(process.env.ALVO_PORTA ?? 3000);
const PORTA = Number(process.env.PORTA ?? 3001);
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, accept",
  "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
};

http
  .createServer((req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      return res.end();
    }
    const p = http.request({ host: "127.0.0.1", port: ALVO, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, { ...r.headers, ...cors });
      r.pipe(res);
    });
    p.on("error", () => {
      res.writeHead(502, cors);
      res.end();
    });
    req.pipe(p);
  })
  .listen(PORTA, "127.0.0.1", () => console.log(`proxy CORS em http://localhost:${PORTA} → :${ALVO}`));
