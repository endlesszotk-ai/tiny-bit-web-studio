/**
 * Where Thai text may go to a new line.
 *
 * Thai has no spaces between words, so each browser guesses with its own dictionary, and none of them knows
 * loan words: an iPhone broke "แพ็กเกจ" after "แพ็กเก". Here the site decides, with its own word list
 * (`words.ts`): a word is kept whole and only the edge between two words may break.
 *
 * The marks are elements, not characters, so nothing odd is copied, searched or read aloud:
 * `<t-w>` is a word (never breaks), `<t-b>` a place that may break (a zero-width space that CSS draws).
 * They have their own names so that no rule for `span` reaches them. Styles: `globals.css`.
 */
import { THAI_WORDS } from "./words.ts";

/** Thai letters, vowels and marks with nothing between them (no digits, no ฿). */
export const THAI_RUN = /[\u0E01-\u0E3A\u0E40-\u0E4E]+/g;

const words: ReadonlySet<string> = new Set(THAI_WORDS.split(/\s+/));
const longest = Math.max(...[...words].map((word) => word.length));

/** The beginnings of the words, for text that is still being typed out letter by letter. */
let beginnings: Set<string> | null = null;
function isBeginning(text: string): boolean {
  beginnings ??= new Set([...words].flatMap((word) => Array.from(word, (_, i) => word.slice(0, i + 1))));
  return beginnings.has(text);
}

/**
 * The words of one run, or null when the list does not cover all of it (a name someone typed).
 * With `typing`, the last word may be unfinished: Jai's lines appear letter by letter.
 */
export function splitThai(run: string, typing = false): string[] | null {
  // count[i]: the fewest words that make up run.slice(i); first[i]: the length of the first of them.
  const count = new Array<number>(run.length + 1).fill(Infinity);
  const first = new Array<number>(run.length + 1).fill(0);
  count[run.length] = 0;
  for (let i = run.length - 1; i >= 0; i -= 1) {
    for (let size = Math.min(longest, run.length - i); size > 0; size -= 1) {
      if (count[i + size] + 1 < count[i] && words.has(run.slice(i, i + size))) {
        count[i] = count[i + size] + 1;
        first[i] = size;
      }
    }
    if (typing && count[i] > 1 && isBeginning(run.slice(i))) {
      count[i] = 1;
      first[i] = run.length - i;
    }
  }
  if (count[0] === Infinity) return null;
  const parts: string[] = [];
  for (let i = 0; i < run.length; i += first[i]) {
    const word = run.slice(i, i + first[i]);
    // ๆ repeats the word before it and stays with it.
    if (word === "ๆ" && parts.length > 0) parts[parts.length - 1] += word;
    else parts.push(word);
  }
  return parts;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
const cache = new Map<string, string>();

/** The text as HTML with its Thai words marked. A run with an unknown word is left to the browser. */
export function thaiHtml(text: string): string {
  let html = cache.get(text);
  if (html === undefined) {
    html = text
      .replace(/[&<>]/g, (char) => ESCAPES[char])
      .replace(THAI_RUN, (run) => {
        const parts = splitThai(run) ?? splitThai(run, true);
        return parts ? parts.map((word) => `<t-w>${word}</t-w>`).join("<t-b></t-b>") : run;
      })
      .replace(/<\/t-w> <t-w>ๆ/g, " ๆ");
    // Text that someone types must not pile up here.
    if (cache.size > 2000) cache.clear();
    cache.set(text, html);
  }
  return html;
}

export const hasThai = (text: string): boolean => text.search(THAI_RUN) >= 0;
