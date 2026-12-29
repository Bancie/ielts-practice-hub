import { describe, expect, it } from "vitest";
import {
  maybeServeByteRange,
  parseByteRange,
} from "../functions/_lib/media-range";

describe("parseByteRange", () => {
  it("parses the Safari probe range bytes=0-1", () => {
    expect(parseByteRange("bytes=0-1", 1290153)).toEqual({ start: 0, end: 1 });
  });

  it("parses open-ended and suffix ranges", () => {
    expect(parseByteRange("bytes=100-", 250)).toEqual({ start: 100, end: 249 });
    expect(parseByteRange("bytes=-50", 250)).toEqual({ start: 200, end: 249 });
  });

  it("rejects ranges past the end of the file", () => {
    expect(parseByteRange("bytes=300-400", 250)).toBe("unsatisfiable");
    expect(parseByteRange("bytes=-0", 250)).toBe("unsatisfiable");
  });

  it("ignores multipart or malformed range headers", () => {
    expect(parseByteRange("bytes=0-1,4-5", 250)).toBeNull();
    expect(parseByteRange("items=0-1", 250)).toBeNull();
  });
});

describe("maybeServeByteRange", () => {
  const body = new Uint8Array([10, 20, 30, 40, 50]);

  function assetResponse() {
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "video/mp4",
        etag: '"demo"',
      },
    });
  }

  it("returns 206 with two bytes for Range bytes=0-1", async () => {
    const response = await maybeServeByteRange(
      new Request("https://intro.example/demo.mp4", {
        headers: { Range: "bytes=0-1" },
      }),
      assetResponse(),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("Accept-Ranges")).toBe("bytes");
    expect(response.headers.get("Content-Range")).toBe("bytes 0-1/5");
    expect(response.headers.get("Content-Length")).toBe("2");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([10, 20]),
    );
  });

  it("returns 416 when the range starts past the file", async () => {
    const response = await maybeServeByteRange(
      new Request("https://intro.example/demo.mp4", {
        headers: { Range: "bytes=9-12" },
      }),
      assetResponse(),
    );

    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */5");
  });

  it("keeps a full 200 response when Range is absent", async () => {
    const response = await maybeServeByteRange(
      new Request("https://intro.example/demo.mp4"),
      assetResponse(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Accept-Ranges")).toBe("bytes");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(body);
  });
});
