export const MAX_IMPORT_BYTES = 20_000_000;

// Count UTF-8 bytes without relying on a browser-only Blob or TextEncoder API.
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes++;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
    else bytes += 3;
  }
  return bytes;
}

export function validateImportText(text: string): string {
  if (text.length > MAX_IMPORT_BYTES || utf8ByteLength(text) > MAX_IMPORT_BYTES) throw new Error('Please select a file smaller than 20 MB.');
  return text;
}
