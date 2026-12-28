/**
 * DEMO CHANGE (new; the real app has no such helper): draws a sample transfer slip
 * in the browser for the "แนบสลิปตัวอย่าง" button, so a visitor without a real slip
 * can go through the real upload step. The picture says plainly that it is a demo
 * and not a real transfer; it names no bank, account or reference number.
 */
import { formatBaht } from "../format.ts";

export type SampleSlipInput = {
  orderNumber: number;
  amountSatang: number;
  shopName: string;
  at: Date;
};

const WIDTH = 600;
const HEIGHT = 900;

/** The lines written on the sample slip, top to bottom (kept apart so they can be tested). */
export function sampleSlipLines(input: SampleSlipInput): string[] {
  const time = input.at.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
  return [
    "สลิปตัวอย่าง (เดโม่)",
    "ไม่ใช่การโอนเงินจริง",
    formatBaht(input.amountSatang),
    `ถึง ${input.shopName}`,
    `ออเดอร์ #${input.orderNumber}`,
    time,
    "Sample slip for a portfolio demo. Not a real transfer.",
  ];
}

/** Draws the sample slip as a PNG file, ready for the real slip upload step. */
export async function drawSampleSlip(input: SampleSlipInput): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("NO_CANVAS");
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const [title, notReal, amount, to, order, time, english] = sampleSlipLines(input);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // A dashed frame and a diagonal "DEMO" mark, so it cannot pass for a bank's slip.
  ctx.strokeStyle = "#b96f63";
  ctx.lineWidth = 6;
  ctx.setLineDash([18, 12]);
  ctx.strokeRect(24, 24, WIDTH - 48, HEIGHT - 48);
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.rotate(-Math.PI / 6);
  ctx.fillStyle = "rgba(185, 111, 99, 0.12)";
  ctx.font = `bold 150px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DEMO", 0, 0);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const write = (text: string, y: number, size: number, color: string, weight = "normal") => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillText(text, WIDTH / 2, y, WIDTH - 96);
  };
  write(title, 130, 40, "#292d32", "bold");
  write(notReal, 190, 30, "#965a50", "bold"); // darker terracotta: 5.4:1 on white (was 3.8:1)
  write(amount, 380, 72, "#292d32", "bold");
  write(to, 480, 30, "#292d32");
  write(order, 535, 30, "#292d32");
  write(time, 590, 26, "#6b6f75");
  write(english, 800, 20, "#6b6f75");

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("NO_IMAGE");
  return new File([blob], "sample-slip.png", { type: "image/png" });
}
