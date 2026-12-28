"use client";

import type { ProjectId } from "@/data/portfolio";
import { KradokPosDemoLaunch } from "./KradokPosDemoLaunch";
import { LineOrderingDemoLaunch } from "./LineOrderingDemoLaunch";
import { LineQoaDemoLaunch } from "./LineQoaDemoLaunch";
import { PortfolioSystemMap } from "./PortfolioSystemMap";
import { TarotDemoLaunch } from "./TarotDemoLaunch";

export function ProjectDemoStage({ projectId }: { projectId: ProjectId }) {
  return (
    <div key={projectId} className="demo-transition-frame">
      {projectId === "line-ordering" && <LineOrderingDemoLaunch href="/work/line-ordering" />}
      {projectId === "kradok-pos" && <KradokPosDemoLaunch href="/work/kradok-pos" />}
      {projectId === "lineqoa" && <LineQoaDemoLaunch href="/work/lineqoa" />}
      {projectId === "tarot-tent" && <TarotDemoLaunch href="/tarot" />}
      {projectId === "portfolio-site" && <PortfolioSystemMap />}
    </div>
  );
}
