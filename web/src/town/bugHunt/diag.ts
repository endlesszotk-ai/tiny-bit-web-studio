/**
 * What `?diag=1` tells a play-tester's script about the fight, as JSON on the
 * canvas (`data-diag`): where everyone stands and what they are about to do.
 * Read only; positions are in tiles.
 */
import type { FreeHero } from "../freeMove.ts";
import type { Hearts } from "./combat.ts";
import type { QuestWorld } from "./enemies.ts";
import type { QuestPhase } from "./questState.ts";

const tenth = (n: number) => Math.round(n * 10) / 10;

export function fightDiag(phase: QuestPhase, clock: number, hero: FreeHero, hearts: Hearts, world: QuestWorld | null): string {
  const boss = world?.boss;
  return JSON.stringify({
    phase,
    clock: tenth(clock),
    hearts: hearts.left,
    safe: clock < hearts.safeUntil,
    hero: { x: tenth(hero.x), y: tenth(hero.y), facing: hero.facing },
    bugs: (world?.bugs ?? []).map(({ id, kind, x, y, hp }) => ({ id, kind, x: tenth(x), y: tenth(y), hp })),
    boss: boss
      ? {
          x: tenth(boss.x),
          y: tenth(boss.y),
          hp: boss.hp,
          mode: boss.mode,
          phase: boss.phase,
          dx: tenth(boss.dx),
          dy: tenth(boss.dy),
        }
      : null,
  });
}
