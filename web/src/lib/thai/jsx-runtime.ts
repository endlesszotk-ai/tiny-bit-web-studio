/**
 * The one place that puts `breakThai.ts` to work: `tsconfig.json` names this folder as the JSX source, so
 * every `<p>ไทย</p>` in the site passes here and a new page or game needs nothing of its own.
 *
 * Only text straight inside an HTML element or a fragment is touched. Props (labels, alt, title) and the
 * text a component receives stay plain strings; the component's own HTML elements handle them. A component
 * from a package (`next/link`) is not compiled with this, so its Thai text goes in a fragment: `<>ไทย</>`.
 */
import type { ElementType, Key, ReactNode } from "react";
import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from "react/jsx-runtime";
import { hasThai, thaiHtml } from "./breakThai.ts";

export { Fragment };
export type { JSX } from "react";

/** Elements that hold plain text only (HTML in them would show or be dropped), and SVG's own text. */
const PLAIN = new Set(["title", "option", "textarea", "script", "style", "text", "tspan", "desc"]);

const isText = (child: unknown): child is string | number => typeof child === "string" || typeof child === "number";

/** `role="text"`: VoiceOver reads the whole text in one go, not word by word. */
const marked = (text: string, key?: Key) =>
  reactJsx("t-h" as ElementType, { role: "text", dangerouslySetInnerHTML: { __html: thaiHtml(text) } }, key);

function markChildren(children: ReactNode): ReactNode {
  if (typeof children === "string") return hasThai(children) ? marked(children) : children;
  if (!Array.isArray(children) || !children.some((child) => typeof child === "string" && hasThai(child))) return children;
  // Neighbouring texts ("รวม ", 3, " แก้ว") are one text to a reader. The emptied places stay, as null, so
  // that React still finds the other children where they were.
  const out: ReactNode[] = [...children];
  for (let i = 0; i < out.length; i += 1) {
    if (!isText(out[i])) continue;
    let end = i + 1;
    while (end < out.length && isText(out[end])) end += 1;
    const text = out.slice(i, end).join("");
    if (hasThai(text)) {
      out.fill(null, i, end);
      out[i] = marked(text, `thai-${i}`);
    }
    i = end;
  }
  return out;
}

type Props = { children?: ReactNode };

/** The props as they go on to React; exported for `jsx-dev-runtime.ts`. */
export function markProps(type: ElementType, props: Props): Props {
  const takesHtml = typeof type === "string" ? !PLAIN.has(type) : (type as unknown) === Fragment;
  if (!takesHtml || props.children === undefined) return props;
  const children = markChildren(props.children);
  return children === props.children ? props : { ...props, children };
}

export const jsx: typeof reactJsx = (type, props, key) => reactJsx(type, markProps(type, props as Props), key);
export const jsxs: typeof reactJsxs = (type, props, key) => reactJsxs(type, markProps(type, props as Props), key);
