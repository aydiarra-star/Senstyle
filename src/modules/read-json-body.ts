export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; error: "invalid_body" | "body_too_large" };

/** Read and parse JSON while enforcing a byte limit even without Content-Length. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  const reader = request.body?.getReader();
  if (!reader || !Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    return { ok: false, error: "invalid_body" };
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, error: "body_too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, error: "invalid_body" };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { ok: false, error: "invalid_body" };
  }
}
