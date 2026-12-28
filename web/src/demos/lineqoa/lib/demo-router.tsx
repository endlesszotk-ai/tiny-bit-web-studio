"use client";

/**
 * DEMO CHANGE: In-app router replacing Next.js links and navigation inside the demo frame,
 * so no click ever leaves the phone frame or triggers a real navigation.
 */

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

type Route = { pathname: string; search: string };

type DemoRouterValue = {
  pathname: string;
  search: string;
  push: (href: string) => void;
  replace: (href: string) => void;
};

const DemoRouterContext = createContext<DemoRouterValue>({
  pathname: "/",
  search: "",
  push: () => {},
  replace: () => {},
});

function parseHref(href: string): Route {
  const [pathPart, searchPart = ""] = href.split("?");
  return {
    pathname: pathPart || "/",
    search: searchPart,
  };
}

export function DemoRouterProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<Route>({ pathname: "/", search: "" });

  const navigate = useCallback((href: string) => {
    setRoute(parseHref(href));
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }, []);

  const value = useMemo<DemoRouterValue>(
    () => ({
      pathname: route.pathname,
      search: route.search,
      push: navigate,
      replace: navigate,
    }),
    [route.pathname, route.search, navigate],
  );

  return <DemoRouterContext.Provider value={value}>{children}</DemoRouterContext.Provider>;
}

export function useDemoRouter() {
  return useContext(DemoRouterContext);
}

export function useDemoSearchParams() {
  const { search } = useContext(DemoRouterContext);
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useDemoPathname() {
  return useContext(DemoRouterContext).pathname;
}

type DemoLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  prefetch?: boolean;
};

export function DemoLink({ href, onClick, prefetch: _prefetch, children, ...rest }: DemoLinkProps) {
  void _prefetch;
  const router = useDemoRouter();
  return (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        event.preventDefault();
        router.push(href);
      }}
    >
      {children}
    </a>
  );
}
