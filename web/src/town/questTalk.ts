/**
 * Pure dialogue and goal rules for the lantern festival story (step 3A,
 * docs/FESTIVAL_QUEST_BUILD.md section 3). Tells what each townsperson says,
 * asks, and how the quest save advances. No React, DOM, storage, Date, or
 * Math.random.
 */
import { questCopy } from "../data/lanternQuest.ts";
import { FOLK, folkLine, type FolkId } from "./folk.ts";
import {
  FLOWER_SPOTS,
  INVITE_SPOTS,
  QUEST_IDS,
  acceptQuest,
  canLight,
  finishQuest,
  nextInvite,
  questStatus,
  type FlowerSpot,
  type QuestId,
  type QuestSave,
} from "./lanternQuest.ts";
import type { TimeOfDay } from "./townLogic.ts";
import { FLOWER_ANCHORS, PAW_ANCHORS } from "./townAnchors.ts";
import type { TilePoint } from "./townMap.ts";

export const FOLK_QUEST: Readonly<Partial<Record<FolkId, QuestId>>> = {
  mali: "flowers",
  song: "invites",
  bueng: "fish",
};

export type Ask = "accept" | "light" | "fish";

export interface Talk {
  readonly pages: readonly string[];
  readonly ask: Ask | null;
  readonly next: QuestSave;
}

export const FLOWER_AT: Readonly<Record<FlowerSpot, TilePoint>> = FLOWER_ANCHORS;

export type QuestGoal =
  | { readonly kind: "tile"; readonly at: TilePoint }
  | { readonly kind: "building"; readonly id: string }
  | { readonly kind: "folk"; readonly who: FolkId };

function folkIndex(who: FolkId): number {
  return FOLK.findIndex((f) => f.id === who);
}

function questOwner(id: QuestId): FolkId {
  return FOLK.find((f) => FOLK_QUEST[f.id] === id)!.id;
}

export function storyPages(q: QuestSave, who: "saeng" | "note"): readonly string[] {
  return questCopy.story[who][Math.min(3, q.done.length)];
}

export function hintLine(
  q: QuestSave,
  who: "saeng" | "note",
  time: TimeOfDay,
  turn: number,
): string {
  const idx = folkIndex(who);
  if (q.lit) return folkLine(idx, time, true);
  if (who === "saeng") {
    const status = questStatus(q, "flowers");
    if (status === "new") return questCopy.hint.flowersNew;
    if (status === "active") {
      const spot = FLOWER_SPOTS.find((s) => !q.flowers.includes(s));
      return spot ? questCopy.hint[spot] : questCopy.hint.flowersDone;
    }
    return turn % 2 === 0 ? questCopy.hint.flowersDone : folkLine(idx, time, false);
  }
  const status = questStatus(q, "invites");
  if (status === "new") return questCopy.hint.invitesNew;
  if (status === "active") {
    const spot = nextInvite(q);
    return spot ? questCopy.hint[spot] : questCopy.hint.invitesDone;
  }
  return turn % 2 === 0 ? questCopy.hint.invitesDone : folkLine(idx, time, false);
}

function inviteLines(who: FolkId): readonly string[] {
  if (who === "mali") return [questCopy.mali.m1, questCopy.mali.m2];
  if (who === "bueng") return [questCopy.bueng.b1, questCopy.bueng.b2];
  return [questCopy.song.p1, questCopy.song.p2];
}

function activeLines(q: QuestSave, who: FolkId): readonly string[] {
  if (who === "mali") {
    const left = FLOWER_SPOTS.length - q.flowers.length;
    return [questCopy.mali.m5(left)];
  }
  if (who === "song") {
    const left = INVITE_SPOTS.length - q.invites.length;
    return [questCopy.song.p6(left)];
  }
  if (who === "bueng") return [questCopy.bueng.b4(q.fish)];
  return [];
}

function readyLines(who: FolkId, next: QuestSave): readonly string[] {
  if (who === "mali") {
    const othersLeft = QUEST_IDS.some((id) => !next.done.includes(id));
    return othersLeft ? [questCopy.mali.m6, questCopy.mali.m7] : [questCopy.mali.m6];
  }
  if (who === "song") return [questCopy.song.p7];
  if (who === "bueng") return [questCopy.bueng.b5, questCopy.bueng.b8];
  return [];
}

export function talkWith(
  q: QuestSave,
  who: FolkId,
  time: TimeOfDay,
  turn = 0,
): Talk {
  if (who === "saeng" || who === "note") {
    if (q.lit) return { pages: [hintLine(q, who, time, turn)], ask: null, next: q };
    const own: QuestId = who === "saeng" ? "flowers" : "invites";
    const status = questStatus(q, own);
    if (status === "new") {
      return { pages: turn % 2 === 0 ? storyPages(q, who) : [hintLine(q, who, time, turn)], ask: null, next: q };
    }
    if (status === "active") {
      return { pages: turn % 2 === 0 ? [hintLine(q, who, time, turn)] : storyPages(q, who), ask: null, next: q };
    }
    const mod = turn % 3;
    if (mod === 0) return { pages: storyPages(q, who), ask: null, next: q };
    return { pages: [hintLine(q, who, time, mod === 1 ? 0 : 1)], ask: null, next: q };
  }
  const id = FOLK_QUEST[who]!;
  const idx = folkIndex(who);
  const status = questStatus(q, id);
  if (status === "new") {
    return { pages: inviteLines(who), ask: "accept", next: q };
  }
  if (status === "active") {
    return { pages: activeLines(q, who), ask: who === "bueng" ? "fish" : null, next: q };
  }
  if (status === "ready") {
    const next = finishQuest(q, id);
    return { pages: readyLines(who, next), ask: null, next };
  }
  if (who === "mali" && canLight(q)) {
    return { pages: [questCopy.end.e1], ask: "light", next: q };
  }
  if (who === "bueng") {
    return {
      pages: [turn % 2 === 0 ? questCopy.bueng.b6 : folkLine(idx, time, q.lit)],
      ask: "fish",
      next: q,
    };
  }
  return { pages: [folkLine(idx, time, q.lit)], ask: null, next: q };
}

export function answerYes(q: QuestSave, who: FolkId): Talk {
  const id = FOLK_QUEST[who];
  if (!id || questStatus(q, id) !== "new") {
    return { pages: [], ask: null, next: q };
  }

  const accepted = acceptQuest(q, id);
  if (who === "mali") {
    return { pages: [questCopy.mali.m5(FLOWER_SPOTS.length)], ask: null, next: accepted };
  }
  if (who === "song") {
    return { pages: [questCopy.song.p4], ask: null, next: accepted };
  }
  if (who === "bueng") {
    return { pages: [], ask: "fish", next: accepted };
  }
  return { pages: [], ask: null, next: q };
}

export function answerNo(who: FolkId): readonly string[] {
  if (who === "mali") return [questCopy.mali.m4];
  if (who === "song") return [questCopy.song.p5];
  if (who === "bueng") return [questCopy.bueng.b7];
  return [];
}

export function questGoal(q: QuestSave, id: QuestId): QuestGoal | null {
  const status = questStatus(q, id);
  if (status === "done") return null;
  if (status === "ready" || status === "new") return { kind: "folk", who: questOwner(id) };

  switch (id) {
    case "flowers": {
      const nextSpot = FLOWER_SPOTS.find((s) => !q.flowers.includes(s));
      return nextSpot ? { kind: "tile", at: FLOWER_AT[nextSpot] } : { kind: "folk", who: "mali" };
    }
    case "invites": {
      const spot = nextInvite(q);
      return spot ? { kind: "tile", at: PAW_ANCHORS[spot] } : { kind: "folk", who: "song" };
    }
    case "fish":
      return { kind: "folk", who: "bueng" };
  }
}
