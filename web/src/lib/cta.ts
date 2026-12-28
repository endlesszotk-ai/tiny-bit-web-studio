export interface FastworkCtaResolution {
  enabled: boolean;
  href: string | null;
  reason: "configured" | "missing" | "generic-homepage" | "invalid";
}

export function resolveFastworkCta(
  rawUrl?: string | null
): FastworkCtaResolution {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return { enabled: false, href: null, reason: "missing" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { enabled: false, href: null, reason: "invalid" };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { enabled: false, href: null, reason: "invalid" };
  }

  const host = parsed.hostname.toLowerCase();
  const isFastworkRoot =
    (host === "fastwork.co" || host === "www.fastwork.co") &&
    (parsed.pathname === "/" || parsed.pathname === "") &&
    !parsed.search &&
    !parsed.hash;

  if (isFastworkRoot) {
    return { enabled: false, href: null, reason: "generic-homepage" };
  }

  return {
    enabled: true,
    href: parsed.toString(),
    reason: "configured",
  };
}

export interface QuestBriefInput {
  scope: string;
  addOns: string[];
  estimate: string;
}

export function buildQuestBrief(input: QuestBriefInput): string {
  return [
    "สวัสดีครับ สนใจสอบถามโปรเจกต์พัฒนาเว็บไซต์ / Web App",
    `- Quest: ${input.scope}`,
    `- ฟีเจอร์เพิ่มเติม: ${input.addOns.length ? input.addOns.join(", ") : "ยังไม่มี"}`,
    `- ราคา/ระยะเวลาอ้างอิง: ${input.estimate}`,
    "- กรุณาช่วยประเมินขอบเขต ราคา และกำหนดส่งก่อนเริ่มงาน",
  ].join("\n");
}
