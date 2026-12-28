/**
 * Pure rows for the lantern festival quest book (step 3B,
 * docs/FESTIVAL_QUEST_BUILD.md section 3). Accepted quests come first in order;
 * the remaining quests are always appended as "???" so position never hints
 * at who is left. No React, DOM, storage, Date, or Math.random.
 */
import { questCopy } from "../data/lanternQuest.ts";
import { FOLK } from "./folk.ts";
import {
  FISH_NEEDED,
  FLOWER_SPOTS,
  INVITE_SPOTS,
  QUEST_IDS,
  canLight,
  questStatus,
  type QuestId,
  type QuestSave,
  type QuestStatus,
} from "./lanternQuest.ts";
import { FOLK_QUEST, questGoal, type QuestGoal } from "./questTalk.ts";

export interface QuestBookRow {
  readonly id: QuestId;
  readonly known: boolean;
  readonly status: QuestStatus;
  readonly title: string;
  readonly step: string;
  readonly done: number;
  readonly total: number;
  readonly goal: QuestGoal | null;
}

function ownerName(id: QuestId): string {
  return FOLK.find((f) => FOLK_QUEST[f.id] === id)!.name;
}

function progressOf(q: QuestSave, id: QuestId): { done: number; total: number } {
  switch (id) {
    case "flowers":
      return { done: q.flowers.length, total: FLOWER_SPOTS.length };
    case "invites":
      return { done: q.invites.length, total: INVITE_SPOTS.length };
    case "fish":
      return { done: q.fish, total: FISH_NEEDED };
  }
}

function stepOf(id: QuestId, status: QuestStatus): string {
  if (status === "done") return questCopy.ui.x8.done;
  if (status === "ready") return questCopy.ui.x8.turnIn(ownerName(id));
  switch (id) {
    case "flowers":
      return questCopy.ui.x7.flowers;
    case "invites":
      return questCopy.ui.x7.invites;
    case "fish":
      return questCopy.ui.x7.fish;
  }
}

/**
 * Builds the quest book list: accepted quests first, then unknown "???" rows.
 */
export function questBookRows(q: QuestSave): QuestBookRow[] {
  const known: QuestBookRow[] = [];
  const unknown: QuestBookRow[] = [];

  for (const id of QUEST_IDS) {
    const status = questStatus(q, id);
    if (status === "new") {
      unknown.push({
        id,
        known: false,
        status,
        title: "???",
        step: "",
        done: 0,
        total: 0,
        goal: null,
      });
    } else {
      const { done, total } = progressOf(q, id);
      known.push({
        id,
        known: true,
        status,
        title: questCopy.ui.x6[id],
        step: stepOf(id, status),
        done,
        total,
        goal: questGoal(q, id),
      });
    }
  }

  return [...known, ...unknown];
}

/** Top banner in the quest book once all three quests are done and not yet lit. */
export function questBookReadyBanner(q: QuestSave): { text: string; goal: QuestGoal } | null {
  if (!canLight(q)) return null;
  return { text: questCopy.ui.x8.allDone, goal: { kind: "folk", who: "mali" } };
}
