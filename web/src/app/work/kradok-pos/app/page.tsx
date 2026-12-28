import type { Metadata } from "next";
import { DemoPosApp } from "@/demos/kradok-pos/components/DemoPosApp";
import "@/demos/line-ordering/demo.css";
import "@/demos/kradok-pos/demo.css";
import { TownReturnBar } from "../../line-ordering/app/TownReturnBar";

export const metadata: Metadata = {
  title: "เดโม่ Kradok POS (ข้อมูลจำลอง)",
  robots: { index: false, follow: false },
};

/**
 * The counter screens on their own, shown inside the tablet frame of /work/kradok-pos.
 * The real POS shares the LINE app's colours and base styles, so the LINE demo's styles
 * (`lod-app`, demo.css) are reused here.
 */
export default function KradokPosDemoAppPage() {
  return (
    <>
      <TownReturnBar />
      <div className="lod-app">
        <DemoPosApp />
      </div>
    </>
  );
}
