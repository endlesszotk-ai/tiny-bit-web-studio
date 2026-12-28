"use client";

/**
 * The tarot tent walk-in room (jai-house): Jai the fortune teller stands behind
 * his table, and his text box opens the tarot reading scene lazily.
 */
import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { interiorRoom } from "../InteriorScene";
import LazyBoundary from "../LazyBoundary";
import RoomScene, { type RoomEntryProps } from "../RoomScene";
import { TAROT_ROOM_COPY } from "@/data/tarotRoom";
import { TAROT_ROOM, TAROT_ROOM_ID } from "@/town/interiors";
import { ensureJaiOutfit } from "@/town/townArt";
import { townAudio } from "@/town/townSound";

const TarotTentScene = dynamic(() => import("./TarotTentScene"), { ssr: false });

export interface TarotRoomSceneProps extends RoomEntryProps {
  /** The town's lights were on when the hero walked in. */
  night: boolean;
  /** Whether the hero is wearing the festival outfit. */
  outfit: boolean;
  /** A page window is open over the room. */
  paused: boolean;
}

export default function TarotRoomScene({ night, outfit, paused, ...props }: TarotRoomSceneProps) {
  const [room] = useState(() => {
    ensureJaiOutfit(props.art, TAROT_ROOM_ID);
    return interiorRoom(TAROT_ROOM, TAROT_ROOM_COPY, "", night, props.art, outfit);
  });

  const [tarotOpen, setTarotOpen] = useState(false);
  if (tarotOpen && !props.active) setTarotOpen(false);
  const openTarot = useCallback(() => setTarotOpen(true), []);
  const closeTarot = useCallback(() => {
    setTarotOpen(false);
    townAudio.play("close");
  }, []);

  return (
    <RoomScene
      {...props}
      room={room}
      skipIntro
      paused={paused || tarotOpen}
      onPlay={openTarot}
    >
      {tarotOpen && (
        <LazyBoundary onFail={closeTarot}>
          <TarotTentScene isOpen={tarotOpen} onClose={closeTarot} />
        </LazyBoundary>
      )}
    </RoomScene>
  );
}
