/**
 * Serve a stored upload without letting it run as a page on our origin.
 *
 * The MIME type on an upload comes from the uploader, so it is never trusted:
 * only a short list of passive types may render inline; everything else
 * (HTML, SVG, scripts, unknown) is sent as a generic download. `nosniff`
 * stops the browser from second-guessing the declared type.
 */
const INLINE_SAFE = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "text/plain",
]);

export function fileResponse(file: {
  data: Uint8Array;
  filename: string;
  mimeType: string | null;
  /** Ask for inline display; honoured only for a safe type. Default true. */
  inline?: boolean;
}): Response {
  const declared = (file.mimeType || "").split(";")[0].trim().toLowerCase();
  const safe = INLINE_SAFE.has(declared);
  const inline = safe && file.inline !== false;
  const body = new Uint8Array(file.data);

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": safe ? declared : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(
        file.filename || "file"
      )}`,
      "Content-Length": String(body.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
