/** `jsx-runtime.ts` for `next dev`, where React also wants to know the place in the source. */
import * as react from "react/jsx-dev-runtime";
import { markProps } from "./jsx-runtime.ts";

export { Fragment } from "./jsx-runtime.ts";
export type { JSX } from "react";

type Jsx = (type: React.ElementType, props: object, ...rest: unknown[]) => React.ReactElement;
const reactJsx = (react as unknown as { jsxDEV: Jsx }).jsxDEV;

export const jsxDEV: Jsx = (type, props, ...rest) => reactJsx(type, markProps(type, props), ...rest);
