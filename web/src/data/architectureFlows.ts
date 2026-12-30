export interface ArchitectureFlowNode {
  readonly id: string;
  readonly label: string;
  readonly meta?: string;
}

export type ArchitectureFlowStep =
  | {
      readonly kind: "node";
      readonly id: string;
      readonly label: string;
      readonly meta?: string;
      readonly branch?: ArchitectureFlowNode;
    }
  | {
      readonly kind: "parallel";
      readonly id: string;
      readonly label: string;
      readonly nodes: readonly ArchitectureFlowNode[];
    };

export interface ArchitectureFlowData {
  readonly id: string;
  readonly heading: string;
  readonly steps: readonly ArchitectureFlowStep[];
}

export const productionSystemFlow: ArchitectureFlowData = {
  id: "production-system-flow",
  heading: "System Flow · LINE Ordering × Kradok POS",
  steps: [
    {
      kind: "node",
      id: "customer-liff",
      label: "Customer (LINE LIFF)",
    },
    {
      kind: "node",
      id: "nextjs-api",
      label: "Next.js API Routes",
      branch: {
        id: "lalamove-api",
        label: "Lalamove Sandbox API (Fee Estimate)",
        meta: "จัดส่ง",
      },
    },
    {
      kind: "node",
      id: "supabase-realtime",
      label: "Supabase (PostgreSQL Realtime)",
    },
    {
      kind: "node",
      id: "kradok-pos-staff",
      label: "Kradok POS / Staff",
    },
  ],
};

export const mobileCliHarnessFlow: ArchitectureFlowData = {
  id: "mobile-cli-harness-flow",
  heading: "Mobile CLI Wrapper & Multi-Model Harness Flow",
  steps: [
    {
      kind: "node",
      id: "matepad-termux",
      label: "Huawei MatePad (Termux)",
    },
    {
      kind: "node",
      id: "claude-cli",
      label: "Claude Code CLI (Plan & Review)",
    },
    {
      kind: "node",
      id: "cli-wrapper",
      label: "CLI Wrapper",
    },
    {
      kind: "parallel",
      id: "agy-workers",
      label: "Parallel workers",
      nodes: [
        {
          id: "agy-scanner",
          label: "agy Scanner (Audit/Diff)",
        },
        {
          id: "agy-coder",
          label: "agy Coder (Code/Test)",
        },
      ],
    },
    {
      kind: "node",
      id: "automated-qa",
      label: "Automated QA (node:test · lint · typecheck)",
    },
    {
      kind: "node",
      id: "pr-merge-deploy",
      label: "PR Merge & Vercel Deploy",
    },
  ],
};
