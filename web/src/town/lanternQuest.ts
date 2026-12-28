/**
 * State and save rules for the lantern festival story (Owner, 2026-12-26,
 * docs/FESTIVAL_QUEST_PLAN.md, section 1). Three quests in any order, then the
 * lanterns are lit and the festival outfit unlocks. Pure: no React, DOM,
 * storage, Date, or Math.random.
 */

export const QUEST_IDS = ["flowers", "invites", "fish"] as const;
export type QuestId = (typeof QUEST_IDS)[number];

export const FLOWER_SPOTS = ["west", "east", "south"] as const;
export type FlowerSpot = (typeof FLOWER_SPOTS)[number];

export const INVITE_SPOTS = ["bush", "crate", "bag"] as const;
export type InviteSpot = (typeof INVITE_SPOTS)[number];

export const FISH_NEEDED = 3;

export const QUEST_KEY = "tinybit-town-lantern";
export const QUEST_VERSION = 1;

export interface QuestSave {
  readonly v: typeof QUEST_VERSION;
  readonly accepted: readonly QuestId[];
  readonly done: readonly QuestId[];
  readonly flowers: readonly FlowerSpot[];
  readonly invites: readonly InviteSpot[];
  readonly fish: number;
  readonly lit: boolean;
  readonly outfit: boolean;
  readonly revealed: boolean;
}

export const NEW_QUEST: QuestSave = {
  v: QUEST_VERSION,
  accepted: [],
  done: [],
  flowers: [],
  invites: [],
  fish: 0,
  lit: false,
  outfit: false,
  revealed: false,
};

export type QuestStatus = "new" | "active" | "ready" | "done";

function pickIn<T extends string>(allowed: readonly T[], value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return allowed.filter((item) => value.includes(item));
}

function pickPrefix<T extends string>(allowed: readonly T[], value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  const out: T[] = [];
  for (const item of allowed) {
    if (value.includes(item)) out.push(item);
    else break;
  }
  return out;
}

function clampFish(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return 0;
  return Math.min(FISH_NEEDED, Math.max(0, value));
}

/** Anything broken or from another version reads as a new story. Never throws. */
export function parseQuest(raw: string | null): QuestSave {
  try {
    const d = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (typeof d !== "object" || d === null || Array.isArray(d) || d.v !== QUEST_VERSION) {
      return NEW_QUEST;
    }
    const done = pickIn(QUEST_IDS, d.done);
    const acceptedRaw = pickIn(QUEST_IDS, d.accepted);
    const accepted = QUEST_IDS.filter((id) => acceptedRaw.includes(id) || done.includes(id));
    const flowers = accepted.includes("flowers") ? pickIn(FLOWER_SPOTS, d.flowers) : [];
    const invites = accepted.includes("invites") ? pickPrefix(INVITE_SPOTS, d.invites) : [];
    const fish = accepted.includes("fish") ? clampFish(d.fish) : 0;
    const allDone = done.length === QUEST_IDS.length;
    const lit = allDone && d.lit === true;
    const outfit = lit && d.outfit === true;
    const revealed = lit && d.revealed === true;
    return { v: QUEST_VERSION, accepted, done, flowers, invites, fish, lit, outfit, revealed };
  } catch {
    return NEW_QUEST;
  }
}

export function questValue(q: QuestSave): string {
  return JSON.stringify(q);
}

export function questStatus(q: QuestSave, id: QuestId): QuestStatus {
  if (q.done.includes(id)) return "done";
  if (!q.accepted.includes(id)) return "new";
  switch (id) {
    case "flowers":
      return FLOWER_SPOTS.every((s) => q.flowers.includes(s)) ? "ready" : "active";
    case "invites":
      return INVITE_SPOTS.every((s) => q.invites.includes(s)) ? "ready" : "active";
    case "fish":
      return q.fish >= FISH_NEEDED ? "ready" : "active";
  }
}

export function nextInvite(q: QuestSave): InviteSpot | null {
  if (!q.accepted.includes("invites") || q.done.includes("invites")) return null;
  return INVITE_SPOTS.find((s) => !q.invites.includes(s)) ?? null;
}

export function acceptQuest(q: QuestSave, id: QuestId): QuestSave {
  if (q.accepted.includes(id)) return q;
  return {
    ...q,
    accepted: QUEST_IDS.filter((x) => x === id || q.accepted.includes(x)),
  };
}

export function pickFlower(q: QuestSave, spot: FlowerSpot): QuestSave {
  if (!q.accepted.includes("flowers") || q.done.includes("flowers") || q.flowers.includes(spot)) {
    return q;
  }
  return {
    ...q,
    flowers: FLOWER_SPOTS.filter((s) => s === spot || q.flowers.includes(s)),
  };
}

export function takeInvite(q: QuestSave, spot: InviteSpot): QuestSave {
  if (nextInvite(q) !== spot) return q;
  return {
    ...q,
    invites: INVITE_SPOTS.filter((s) => s === spot || q.invites.includes(s)),
  };
}

export function landQuestFish(q: QuestSave): QuestSave {
  if (!q.accepted.includes("fish") || q.done.includes("fish") || q.fish >= FISH_NEEDED) {
    return q;
  }
  return { ...q, fish: q.fish + 1 };
}

export function finishQuest(q: QuestSave, id: QuestId): QuestSave {
  if (questStatus(q, id) !== "ready") return q;
  return {
    ...q,
    done: QUEST_IDS.filter((x) => x === id || q.done.includes(x)),
  };
}

export function canLight(q: QuestSave): boolean {
  return QUEST_IDS.every((id) => q.done.includes(id)) && !q.lit;
}

export function lightLanterns(q: QuestSave): QuestSave {
  if (!canLight(q)) return q;
  return { ...q, lit: true };
}

export function setOutfit(q: QuestSave, on: boolean): QuestSave {
  if (!q.lit || q.outfit === on) return q;
  return { ...q, outfit: on };
}

export function markRevealed(q: QuestSave): QuestSave {
  if (!q.lit || q.revealed) return q;
  return { ...q, revealed: true };
}

/** `?quest=new`, `?quest=ready`, or `?quest=lit` (review only, saves nothing). */
export function questForReview(search: string): QuestSave | null {
  const raw = new URLSearchParams(search).get("quest");
  if (raw === "new") return NEW_QUEST;
  if (raw === "ready") {
    return {
      v: QUEST_VERSION,
      accepted: [...QUEST_IDS],
      done: [...QUEST_IDS],
      flowers: [...FLOWER_SPOTS],
      invites: [...INVITE_SPOTS],
      fish: FISH_NEEDED,
      lit: false,
      outfit: false,
      revealed: false,
    };
  }
  if (raw === "lit") {
    return {
      v: QUEST_VERSION,
      accepted: [...QUEST_IDS],
      done: [...QUEST_IDS],
      flowers: [...FLOWER_SPOTS],
      invites: [...INVITE_SPOTS],
      fish: FISH_NEEDED,
      lit: true,
      outfit: false,
      revealed: false,
    };
  }
  return null;
}
