"use client";

/**
 * The room behind a section building (Owner, 2026-12-24: "อยากให้ทุกอาคารนอกจาก
 * บ้านจ๋ายเข้าไปได้จริง"): on arrival the building's window opens over it; once
 * closed, Jai introduces the place (the first time) or greets with one line
 * (later visits) and offers to open the window again. A room with a mini-game
 * also starts it from Jai or its counter.
 */
import { useCallback, useState } from "react";
import GameHost, { prefersReducedMotion } from "./games/GameHost";
import LazyBoundary from "./LazyBoundary";
import RoomScene, { HostPortrait, type RoomEntryProps, type RoomSpec } from "./RoomScene";
import { INTERIOR_EXIT_LABEL, INTERIOR_TALK_HINT, interiorCopy } from "@/data/interiors";
import { readyGame } from "@/town/games/registry";
import { drawInterior, prerenderInterior } from "@/town/interiorRenderer";
import {
  findInteriorTarget,
  INTERIOR_COLS,
  INTERIOR_ENTRY,
  INTERIOR_ROWS,
  INTERIORS,
  isAtInteriorExit,
  isInteriorSolid,
  type Interior,
  type InteriorId,
} from "@/town/interiors";
import type { RoomTalkConfig } from "@/town/roomTalk";
import { heroSprite } from "@/town/festivalOutfit";
import { ensureJaiOutfit, type TownArt } from "@/town/townArt";
import { jaiOutfitSprite } from "@/town/townCast";
import { promptFor } from "@/town/townDialog";
import { playsByTouch } from "./playsByTouch";
import type { TownSectionId } from "@/town/townMap";
import { parseRoomIntros, ROOM_INTRO_KEY, roomIntrosValue } from "@/town/townSave";

/** The rooms whose intro has played on this device; none when storage is off. */
function readIntros(): InteriorId[] {
  try {
    return parseRoomIntros(window.localStorage.getItem(ROOM_INTRO_KEY));
  } catch {
    return [];
  }
}

function saveIntro(id: InteriorId): void {
  try {
    window.localStorage.setItem(ROOM_INTRO_KEY, roomIntrosValue(readIntros(), id));
  } catch {
    // Storage is off: nothing is remembered for next time.
  }
}

export function interiorRoom(
  interior: Interior,
  copy: { title: string; talk: RoomTalkConfig },
  playHint: string,
  night: boolean,
  art: TownArt,
  outfit: boolean,
): RoomSpec {
  const { title, talk } = copy;
  const hostSprite = jaiOutfitSprite(interior.id);
  return {
    title,
    ariaLabel: `${title} ใช้ลูกศรหรือ WASD เดิน กด Enter หรือ Z เพื่อคุยกับจ๋าย เดินลงประตูด้านล่างเพื่อออก`,
    cols: INTERIOR_COLS,
    rows: INTERIOR_ROWS,
    // The hero walks in from the doorway.
    entryFromY: 10.6,
    entryTo: INTERIOR_ENTRY,
    host: interior.host,
    talk,
    hostSprite,
    heroSprite: (heroIndex) => heroSprite(art, heroIndex, outfit),
    isSolid: (x, y) => isInteriorSolid(interior, x, y),
    findTarget: (hero) => findInteriorTarget(interior, hero),
    isAtExit: isAtInteriorExit,
    prerender: (art) => prerenderInterior(interior, art, night),
    draw: (ctx, { target, ...frame }) =>
      drawInterior(ctx, interior, {
        ...frame,
        hostSprite,
        nearHost: target?.kind === "host",
        nearGame: target?.kind === "game",
        hostName: talk.name,
        talkHint: promptFor(INTERIOR_TALK_HINT, playsByTouch()),
        playHint: promptFor(playHint, playsByTouch()),
        exitLabel: INTERIOR_EXIT_LABEL,
      }),
  };
}

export interface InteriorSceneProps extends RoomEntryProps {
  id: InteriorId;
  /** The town's lights were on when the hero walked in. */
  night: boolean;
  /** Whether the hero is wearing the festival outfit. */
  outfit: boolean;
  /** The building's window is open over the room. */
  paused: boolean;
  onOpenSection: (section: TownSectionId) => void;
}

/** Mount with `key={id}`: the room is built once. */
export default function InteriorScene({ id, night, outfit, onOpenSection, ...props }: InteriorSceneProps) {
  const [room] = useState(() => {
    // Jai's outfit must exist before the room first draws him.
    ensureJaiOutfit(props.art, id);
    return interiorRoom(INTERIORS[id], interiorCopy[id], readyGame(id)?.playHint ?? "", night, props.art, outfit);
  });
  const openWindow = useCallback(() => onOpenSection(interiorCopy[id].section), [id, onOpenSection]);
  // Jai's intro plays only the first time; later visits get a one-line greeting (Owner, 2026-12-24).
  const [skipIntro] = useState(() => readIntros().includes(id));
  const rememberIntro = useCallback(() => saveIntro(id), [id]);

  const game = readyGame(id);
  const [playing, setPlaying] = useState(false);
  // The list view takes over: the game is closed, not kept behind it.
  if (playing && !props.active) setPlaying(false);
  const openGame = useCallback(() => setPlaying(true), []);
  const closeGame = useCallback(() => setPlaying(false), []);

  return (
    <RoomScene
      {...props}
      room={room}
      paused={props.paused || playing}
      onArrive={openWindow} onOpen={openWindow}
      onPlay={game ? openGame : undefined}
      skipIntro={skipIntro}
      onIntro={rememberIntro}
    >
      {playing && game && (
        <LazyBoundary onFail={closeGame}>
          <GameHost
            game={game}
            art={props.art}
            heroIndex={props.heroIndex}
            onClose={closeGame}
            portrait={<HostPortrait art={props.art} sprite={room.hostSprite} reduced={prefersReducedMotion()} />}
          />
        </LazyBoundary>
      )}
    </RoomScene>
  );
}
