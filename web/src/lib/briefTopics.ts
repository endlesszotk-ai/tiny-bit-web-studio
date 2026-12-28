/** Brief topics shared by the quest board, the pricing cards and the brief modal. */

export type QuestScope = "one-page" | "business-site" | "custom-system";

export const QUEST_TOPICS: Record<QuestScope, string> = {
  "one-page": "One-page Website (อ้างอิงเริ่มต้น 2,500 บาท)",
  "business-site": "Business Website (อ้างอิงเริ่มต้น 5,500 บาท)",
  "custom-system": "Custom System / Web App (ประเมินตามขอบเขต)",
};

const LINE_ORDERING_TOPIC = "ระบบสั่งอาหารและเครื่องดื่มผ่าน LINE OA";

/** With add-ons the reference price no longer applies, so the topic carries none. */
export function questBriefTopic(scope: QuestScope, addOnLabels: string[]): string {
  if (addOnLabels.length === 0) return QUEST_TOPICS[scope];
  const name = QUEST_TOPICS[scope].replace(/\s*\(.*\)\s*$/, "");
  return `${name} + ${addOnLabels.join(", ")} (ต้องประเมินเพิ่มเติม)`;
}

export function projectBriefTopic(title: string): string {
  return `งานลักษณะเดียวกับ ${title}`;
}

/** The select's options; a topic that is not listed (e.g. from the quest board) goes first. */
export function briefTopicOptions(current: string, projectTitles: string[]): string[] {
  const base = [
    QUEST_TOPICS["one-page"],
    QUEST_TOPICS["business-site"],
    LINE_ORDERING_TOPIC,
    QUEST_TOPICS["custom-system"],
    ...projectTitles.map(projectBriefTopic),
  ];
  const unique = base.filter((topic, index) => base.indexOf(topic) === index);
  return unique.includes(current) ? unique : [current, ...unique];
}
