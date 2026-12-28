/**
 * "Save the QR to this phone" (UX review 2026-12-07). The customer usually
 * opens the shop inside LINE on the same phone that holds the banking app, so
 * they cannot scan their own screen: they save the picture and pick it from the
 * photo album in the banking app. Browser-only helpers.
 */

export function qrFileName(orderNumber: number | null | undefined): string {
  return orderNumber ? `promptpay-qr-order-${orderNumber}.png` : "promptpay-qr.png";
}

/** Draws any image blob (PNG, SVG) onto a white 1024px canvas so the saved file is a plain PNG banking apps can read. */
export async function toPngBlob(source: Blob): Promise<Blob> {
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("QR image could not be read."));
      image.src = url;
    });
    const size = 1024;
    const pad = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, pad, pad, size - pad * 2, size - pad * 2);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("QR image could not be created."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Opens the phone's share sheet (which offers "Save image") when possible, otherwise downloads the file. */
export async function saveQrBlob(png: Blob, fileName: string): Promise<"shared" | "downloaded"> {
  const file = new File([png], fileName, { type: "image/png" });
  if (typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "shared"; // the customer closed the sheet
      // otherwise fall through to a plain download
    }
  }
  const url = URL.createObjectURL(png);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
