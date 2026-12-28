import React from "react";

import { formatBaht } from "@/demos/lineqoa/lib/format";

/** An amount set in large numerals, with a small raised baht sign. Reads the same as `formatBaht`. */
export function Baht({ satang }: { satang: number }) {
  const [sign, amount] = formatBaht(satang).split("฿");
  return (
    <span className="whitespace-nowrap">
      {sign}
      <span className="baht">฿</span>
      {amount}
    </span>
  );
}
