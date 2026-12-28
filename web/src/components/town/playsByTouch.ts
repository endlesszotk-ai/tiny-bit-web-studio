/** Fingers first, as the style sheet asks (`.pad`): words then speak of buttons instead of keys. */
export const playsByTouch = (): boolean => window.matchMedia("(pointer: coarse)").matches;
