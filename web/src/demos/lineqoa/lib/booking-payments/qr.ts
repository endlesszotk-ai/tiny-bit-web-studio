import qrcode from "qrcode-generator";

/** Draws a QR code (error correction M) as an SVG string, drawn locally in the browser. */
export function qrSvg(payload: string, cellSize = 4): string {
  const qr = qrcode(0, "M");
  qr.addData(payload);
  qr.make();
  return qr.createSvgTag({ cellSize, margin: 2, scalable: true });
}
