import type { Metadata } from "next";
import PortfolioHome from "@/components/home/PortfolioHome";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/**
 * List view route, reached via the beforeFiles rewrite from /?view=list
 * (and /?view=resume) so the list paints from static HTML without mounting the town.
 */
export default function ListPage() {
  return <PortfolioHome initialView="list" />;
}
