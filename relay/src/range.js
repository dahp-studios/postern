// Byte ranges for videos. The assets binding always answers with the whole file, but Safari on
// iPhone plays a video only if the server answers "Range: bytes=…" requests with 206 Partial Content.
// Only video responses are touched; everything else is passed through unchanged.

/** One "bytes=" range as [start, end] (inclusive) for a file of `size` bytes; null = ignore, "bad" = 416. */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null; // not bytes, or several ranges: send the whole file, which is allowed
  const [, a, b] = m;
  if (a === "" && b === "") return null;
  let start;
  let end;
  if (a === "") {
    // The last b bytes.
    const n = Number(b);
    if (n === 0) return "bad";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  }
  if (start >= size || start > end) return "bad";
  return [start, end];
}

/** The response for `request`, cut to its Range header when it is a whole video. */
export async function withRange(request, response) {
  const type = response.headers.get("Content-Type") ?? "";
  if (response.status !== 200 || !type.startsWith("video/")) return response;
  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");
  const header = request.headers.get("Range");
  if (!header || (request.method !== "GET" && request.method !== "HEAD")) {
    return new Response(response.body, { status: 200, headers });
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const range = parseRange(header, bytes.length);
  if (range === null) return new Response(bytes, { status: 200, headers });
  if (range === "bad") {
    headers.set("Content-Range", `bytes */${bytes.length}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, headers });
  }
  const [start, end] = range;
  headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(request.method === "HEAD" ? null : bytes.subarray(start, end + 1), { status: 206, headers });
}
