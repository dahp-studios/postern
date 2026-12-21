// Byte ranges for the demo video (relay/src/range.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRange, withRange } from "../relay/src/range.js";

test("parseRange: start-end, open end, suffix", () => {
  assert.deepEqual(parseRange("bytes=0-99", 1000), [0, 99]);
  assert.deepEqual(parseRange("bytes=0-1", 1000), [0, 1]);
  assert.deepEqual(parseRange("bytes=500-", 1000), [500, 999]);
  assert.deepEqual(parseRange("bytes=900-5000", 1000), [900, 999]);
  assert.deepEqual(parseRange("bytes=-100", 1000), [900, 999]);
  assert.deepEqual(parseRange("bytes=-5000", 1000), [0, 999]);
});

test("parseRange: unsatisfiable is 416, unsupported forms get the whole file", () => {
  assert.equal(parseRange("bytes=1000-", 1000), "bad");
  assert.equal(parseRange("bytes=5-4", 1000), "bad");
  assert.equal(parseRange("bytes=-0", 1000), "bad");
  assert.equal(parseRange("bytes=0-1,5-9", 1000), null);
  assert.equal(parseRange("items=0-1", 1000), null);
  assert.equal(parseRange("bytes=-", 1000), null);
});

const file = new Uint8Array(1000).map((_, i) => i % 256);
const video = () => new Response(file, { status: 200, headers: { "Content-Type": "video/mp4" } });
const req = (range, method = "GET") => new Request("https://x/demo/v.mp4", { method, headers: range ? { Range: range } : {} });

test("withRange: 206 with the right bytes and headers", async () => {
  const r = await withRange(req("bytes=10-19"), video());
  assert.equal(r.status, 206);
  assert.equal(r.headers.get("Content-Range"), "bytes 10-19/1000");
  assert.equal(r.headers.get("Content-Length"), "10");
  assert.equal(r.headers.get("Accept-Ranges"), "bytes");
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), file.subarray(10, 20));
});

test("withRange: no Range gives the whole video, advertising ranges", async () => {
  const r = await withRange(req(null), video());
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Accept-Ranges"), "bytes");
  assert.equal((await r.arrayBuffer()).byteLength, 1000);
});

test("withRange: unsatisfiable range is 416", async () => {
  const r = await withRange(req("bytes=2000-"), video());
  assert.equal(r.status, 416);
  assert.equal(r.headers.get("Content-Range"), "bytes */1000");
});

test("withRange: anything that isn't a whole video is untouched", async () => {
  const page = new Response("<p>hi</p>", { status: 200, headers: { "Content-Type": "text/html" } });
  assert.equal(await withRange(req("bytes=0-1"), page), page);
  const missing = new Response("nope", { status: 404, headers: { "Content-Type": "video/mp4" } });
  assert.equal(await withRange(req("bytes=0-1"), missing), missing);
});
