/** Payment-proof image checks. The type comes from the file's bytes, never from the browser. */

export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export type ProofImageType = "image/jpeg" | "image/png" | "image/webp";

export const PROOF_EXTENSION: Record<ProofImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** JPEG, PNG, or WebP by magic number; anything else (PDF, HEIC, SVG, HTML, ...) is null. */
export function detectProofImageType(bytes: Uint8Array): ProofImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // "RIFF" <size> "WEBP"
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}
