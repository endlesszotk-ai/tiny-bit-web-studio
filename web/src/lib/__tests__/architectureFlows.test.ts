import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  mobileCliHarnessFlow,
  productionSystemFlow,
} from "../../data/architectureFlows.ts";
import { projects } from "../../data/portfolio.ts";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("every project has non-empty quick summary fields", () => {
  assert.ok(projects.length > 0);
  for (const project of projects) {
    assert.ok(project.quick.problem.trim().length > 0, `${project.id}.quick.problem`);
    assert.ok(project.quick.architecture.trim().length > 0, `${project.id}.quick.architecture`);
    assert.ok(project.quick.proof.trim().length > 0, `${project.id}.quick.proof`);
  }
});

test("system flow defines expected heading, node labels, order, and Lalamove branch", () => {
  assert.equal(productionSystemFlow.heading, "System Flow · LINE Ordering × Kradok POS");
  assert.deepEqual(
    productionSystemFlow.steps.map((step) => (step.kind === "node" ? step.label : step.label)),
    [
      "Customer (LINE LIFF)",
      "Next.js API Routes",
      "Supabase (PostgreSQL Realtime)",
      "Kradok POS / Staff",
    ],
  );
  const apiStep = productionSystemFlow.steps[1];
  assert.equal(apiStep.kind, "node");
  assert.deepEqual(apiStep.branch, {
    id: "lalamove-api",
    label: "Lalamove Sandbox API (Fee Estimate)",
    meta: "จัดส่ง",
  });
});

test("mobile CLI harness flow defines expected heading, node order, and parallel agy workers", () => {
  assert.equal(mobileCliHarnessFlow.heading, "Mobile CLI Wrapper & Multi-Model Harness Flow");
  assert.equal(mobileCliHarnessFlow.steps.length, 6);
  const [step0, step1, step2, step3, step4, step5] = mobileCliHarnessFlow.steps;
  assert.equal(step0.kind === "node" && step0.label, "Huawei MatePad (Termux)");
  assert.equal(step1.kind === "node" && step1.label, "Claude Code CLI (Plan & Review)");
  assert.equal(step2.kind === "node" && step2.label, "CLI Wrapper");
  assert.equal(step3.kind, "parallel");
  assert.deepEqual(
    step3.nodes.map((node) => node.label),
    ["agy Scanner (Audit/Diff)", "agy Coder (Code/Test)"],
  );
  assert.equal(step4.kind === "node" && step4.label, "Automated QA (node:test · lint · typecheck)");
  assert.equal(step5.kind === "node" && step5.label, "PR Merge & Vercel Deploy");
});

test("WorksPanel project cards do not contain a brief button", () => {
  const panels = read("components/home/SitePanels.tsx");
  const start = panels.indexOf("export function WorksPanel(");
  const end = panels.indexOf("export function PricingPanel(");
  assert.ok(start !== -1 && end !== -1);
  const worksPanelSource = panels.slice(start, end);
  assert.equal(worksPanelSource.includes("เตรียมบรีฟ"), false);
  assert.equal(worksPanelSource.includes("onStartBrief"), false);
});

test("ArchitectureFlow.module.css uses existing CSS variables and no hex literals", () => {
  const css = read("components/ArchitectureFlow.module.css");
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(css), false);
});
