import type { Metadata } from "next";
import localFont from "next/font/local";
import { DemoLineQoaApp } from "@/demos/lineqoa/components/DemoLineQoaApp";
import "@/demos/lineqoa/demo.css";
import { TownReturnBar } from "../../line-ordering/app/TownReturnBar";

const fahkwang = localFont({
  variable: "--font-fahkwang",
  src: [
    { path: "../../../../demos/lineqoa/fonts/Fahkwang-Light.woff2", weight: "300" },
    { path: "../../../../demos/lineqoa/fonts/Fahkwang-Regular.woff2", weight: "400" },
  ],
  display: "swap",
});

export const metadata: Metadata = {
  title: "เดโม่ LineQoa (ข้อมูลจำลอง)",
  robots: { index: false, follow: false },
};

/** The LineQoa customer and staff screens on their own, shown inside the phone frame of /work/lineqoa. */
export default function LineQoaDemoAppPage() {
  return (
    <>
      <TownReturnBar />
      <div className={`lqd-app ${fahkwang.variable}`}>
        <DemoLineQoaApp />
      </div>
    </>
  );
}
