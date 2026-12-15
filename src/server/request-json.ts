export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; response: Response };

/** Read bounded JSON bodies before parsing to avoid unbounded allocations in API handlers. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<JsonBodyResult> {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return { ok: false, response: Response.json({ error: "O conteúdo deve ser enviado como JSON." }, { status: 415 }) };
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) {
    return { ok: false, response: Response.json({ error: "O corpo da solicitação excede o limite permitido." }, { status: 413 }) };
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, response: Response.json({ error: "Envie um corpo JSON válido." }, { status: 400 }) };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { ok: false, response: Response.json({ error: "O corpo da solicitação excede o limite permitido." }, { status: 413 }) };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, response: Response.json({ error: "Não foi possível ler o corpo da solicitação." }, { status: 400 }) };
  } finally {
    reader.releaseLock();
  }

  try {
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: Response.json({ error: "Envie um corpo JSON válido em UTF-8." }, { status: 400 }) };
  }
}
