import type { Metadata } from "next";
import { DemoOrderingApp } from "@/demos/line-ordering/components/DemoOrderingApp";
import { LanguageProvider } from "@/demos/line-ordering/lib/i18n/LanguageProvider";
import "@/demos/line-ordering/demo.css";
import { TownReturnBar } from "./TownReturnBar";

export const metadata: Metadata = {
  title: "เดโม่ LINE Direct Ordering (ข้อมูลจำลอง)",
  robots: { index: false, follow: false },
};

/** The customer screens on their own, shown inside the phone frame of /work/line-ordering. */
export default function LineOrderingDemoAppPage() {
  return (
    <>
      <TownReturnBar />
      <div className="lod-app">
        <LanguageProvider>
          <DemoOrderingApp />
        </LanguageProvider>
      </div>
    </>
  );
}
