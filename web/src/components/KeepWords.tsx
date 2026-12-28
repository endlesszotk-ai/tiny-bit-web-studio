/**
 * Once kept "โปรเจกต์" and "ออเดอร์" on one line. Every Thai word on the site is kept whole now, by
 * `lib/thai/jsx-runtime.ts`, so this only passes the text on; new code can write the text by itself.
 */
export function KeepWords({ text }: { text: string }) {
  return <>{text}</>;
}
