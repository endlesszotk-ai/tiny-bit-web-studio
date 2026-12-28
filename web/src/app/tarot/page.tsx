import type { Metadata } from "next";
import TarotLinkPage from "./TarotLinkPage";

const TITLE = "ซุ้มพ่อหมอ | Tiny Bit Web Studio";
const DESCRIPTION = "ดูไพ่ทาโรต์กับพ่อหมอจ๋าย";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: {
    canonical: "/tarot",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    locale: "th_TH",
    url: "/tarot",
    images: ["/opengraph-image.png"],
  },
};

export default function TarotPage() {
  return <TarotLinkPage />;
}
