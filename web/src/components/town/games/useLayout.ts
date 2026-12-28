import { useEffect, useState } from "react";
import type { Size } from "@/town/games/shell";

/** The picture's layout for this window, chosen again when it is turned or resized. `choose` returns one object per layout. */
export function useLayout<L>(choose: (view: Size, dpr: number) => L): L {
  const [layout, setLayout] = useState(() => choose({ w: window.innerWidth, h: window.innerHeight }, window.devicePixelRatio || 1));
  useEffect(() => {
    const update = () => setLayout(choose({ w: window.innerWidth, h: window.innerHeight }, window.devicePixelRatio || 1));
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [choose]);
  return layout;
}
