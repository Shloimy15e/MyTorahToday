const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const source = readFileSync(join(__dirname, "../netlify/edge-functions/request-ip.js"), "utf8");
const handlerModule = import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const context = { deploy: { context: "deploy-preview" } };
const page = "https://example.com/videos/123";

test("only clean anonymous document requests use the internal video renderer", async t => {
  const { default: handle } = await handlerModule;
  const calls = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("unexpected subrequest");
  });
  const bypass = [
    new Request(page, { method: "POST" }),
    new Request(page + "?preview=1"),
    new Request("https://example.com/videos/saved"),
    ...Object.entries({
      cookie: "auth_token=fixture", authorization: "Bearer fixture",
      rsc: "1", "next-action": "fixture", "next-router-state-tree": "[]",
      "next-router-prefetch": "1", "sec-fetch-dest": "script",
      accept: "text/x-component", range: "bytes=0-255",
    }).map(([key, value]) => new Request(page, { headers: { [key]: value } })),
  ];
  for (const request of bypass) assert.equal(await handle(request, context), undefined);
  for (const cookie of [
    "__Host-authjs.csrf-token=x; __Secure-authjs.session-token.0=y",
    "__Host-authjs.csrf-token=x; tracking=y", "__Secure-authjs.callback-url=x; broken",
    "__Host-authjs.csrf-token=x, auth_token=y", "__Host-authjs.csrf-token=",
  ]) {
    assert.equal(await handle(new Request(page, { headers: { cookie } }), context), undefined);
  }
  assert.equal(calls.mock.callCount(), 0);
});

test("public responses use a credential-free fetch and keep the canonical URL private", async t => {
  const { default: handle } = await handlerModule;
  const calls = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://example.com/public-video/123");
    assert.deepEqual([...new Headers(options.headers)], [["accept", "text/html"]]);
    assert.equal(options.redirect, "manual");
    return new Response('<html><main data-public-video-id="123">Public video</main></html>', {
      headers: { "content-type": "text/html", "cache-control": "public, s-maxage=300" },
    });
  });
  const result = await handle(new Request(page, { headers: { "x-custom": "unused" } }), context);
  assert.equal(calls.mock.callCount(), 1);
  assert.match(await result.text(), /Public video/);
  for (const header of ["cache-control", "cdn-cache-control", "netlify-cdn-cache-control"]) {
    assert.match(result.headers.get(header), /no-store/);
  }
  for (const cookie of [
    "__Host-authjs.csrf-token=x", "__Secure-authjs.callback-url=y",
    "__Host-authjs.csrf-token=x; __Secure-authjs.callback-url=y",
  ]) {
    const response = await handle(new Request(page, { headers: { cookie } }), context);
    assert.equal(response.headers.get("x-mtt-video-render"), "public");
  }
});

test("invalid public responses fall through to the original video page", async t => {
  const { default: handle } = await handlerModule;
  const responses = [
    new Response(null, { status: 401 }), new Response(null, { status: 404 }),
    new Response(null, { status: 500 }), new Response("data", { headers: { "content-type": "text/x-component" } }),
    new Response("html", { headers: { "content-type": "text/html", "set-cookie": "test=fixture" } }),
    new Response("<html>Teaching unavailable</html>", { headers: { "content-type": "text/html" } }),
  ];
  const total = responses.length;
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (let i = 0; i < total; i++) assert.equal(await handle(new Request(page), context), undefined);
});
