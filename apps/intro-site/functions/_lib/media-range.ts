export type ByteRange = {
  start: number;
  end: number;
};

export function parseByteRange(
  header: string | null,
  size: number,
): ByteRange | "unsatisfiable" | null {
  if (!header) {
    return null;
  }

  const trimmed = header.trim();
  if (!trimmed || trimmed.includes(",")) {
    return null;
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(trimmed);
  if (!match) {
    return null;
  }

  const startRaw = match[1];
  const endRaw = match[2];
  if (startRaw === "" && endRaw === "") {
    return "unsatisfiable";
  }

  if (startRaw === "") {
    const suffix = Number(endRaw);
    if (!Number.isInteger(suffix) || suffix <= 0) {
      return "unsatisfiable";
    }
    if (size === 0) {
      return "unsatisfiable";
    }
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }

  const start = Number(startRaw);
  const end = endRaw === "" ? size - 1 : Number(endRaw);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < 0) {
    return null;
  }
  if (size === 0 || start >= size || start > end) {
    return "unsatisfiable";
  }
  return { start, end: Math.min(end, size - 1) };
}

function shouldHonorRange(request: Request, response: Response): boolean {
  const ifRange = request.headers.get("If-Range");
  if (!ifRange) {
    return true;
  }
  const etag = response.headers.get("ETag");
  const lastModified = response.headers.get("Last-Modified");
  return ifRange === etag || ifRange === lastModified;
}

export async function maybeServeByteRange(
  request: Request,
  response: Response,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return response;
  }
  if (!response.ok || response.status === 206) {
    return response;
  }
  if (response.headers.get("Content-Encoding")) {
    return response;
  }

  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");

  const rangeHeader = request.headers.get("Range");
  if (!rangeHeader || !shouldHonorRange(request, response)) {
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const body = await response.arrayBuffer();
  const size = body.byteLength;
  const parsed = parseByteRange(rangeHeader, size);

  if (parsed === null) {
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers,
    });
  }

  if (parsed === "unsatisfiable") {
    headers.set("Content-Range", `bytes */${size}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, headers });
  }

  const slice = body.slice(parsed.start, parsed.end + 1);
  headers.set("Content-Range", `bytes ${parsed.start}-${parsed.end}/${size}`);
  headers.set("Content-Length", String(slice.byteLength));
  return new Response(request.method === "HEAD" ? null : slice, {
    status: 206,
    headers,
  });
}
