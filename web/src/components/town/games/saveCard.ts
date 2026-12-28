/** Hands a finished picture to the player: the phone's share sheet, else a download, else a picture to hold. Nothing is uploaded. */
export async function saveCard(card: HTMLCanvasElement, name: string): Promise<{ url: string; saved: boolean } | null> {
  const blob = await new Promise<Blob | null>((done) => card.toBlob(done, "image/png"));
  if (!blob) return null;
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return null;
    } catch (error) {
      // Closing the share sheet is a choice, not a fault.
      if (error instanceof DOMException && error.name === "AbortError") return null;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  if (!("download" in link)) return { url, saved: false };
  link.href = url;
  link.download = name;
  link.click();
  return { url, saved: true };
}
