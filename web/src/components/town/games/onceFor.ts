/**
 * The first deal of a visit, made once however often React asks: `rand` is new
 * with every opening, so the same seed always gives the same game.
 */
const dealt = new WeakMap<() => number, unknown>();

export function onceFor<S>(rand: () => number, deal: () => S): S {
  if (!dealt.has(rand)) dealt.set(rand, deal());
  return dealt.get(rand) as S;
}
