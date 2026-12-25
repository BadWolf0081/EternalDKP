import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { preview } from "vite";

test("preview proxies authentication and API routes to the backend", async () => {
  let forwardedHost;
  const backend = createServer((req, res) => {
    forwardedHost = req.headers.host;
    res.setHeader("content-type", "text/plain");
    res.end(`backend:${req.url}`);
  });
  backend.listen(0, "127.0.0.1");
  await once(backend, "listening");
  process.env.BACKEND_PROXY_TARGET = `http://127.0.0.1:${backend.address().port}`;

  let frontend;
  try {
    frontend = await preview({
      configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
      root: fileURLToPath(new URL("..", import.meta.url)),
      preview: { port: 0, host: "127.0.0.1", strictPort: true },
      logLevel: "silent",
    });
    const origin = `http://127.0.0.1:${frontend.httpServer.address().port}`;
    for (const path of ["/auth/discord/start", "/auth/me", "/api/loots"]) {
      const response = await fetch(`${origin}${path}`);
      assert.equal(await response.text(), `backend:${path}`);
      assert.equal(forwardedHost, new URL(origin).host);
    }
    const page = await fetch(`${origin}/`);
    assert.match(await page.text(), /<div id="root">/);
  } finally {
    if (frontend) await new Promise((resolve, reject) => frontend.httpServer.close((error) => error ? reject(error) : resolve()));
    await new Promise((resolve, reject) => backend.close((error) => error ? reject(error) : resolve()));
    delete process.env.BACKEND_PROXY_TARGET;
  }
});
