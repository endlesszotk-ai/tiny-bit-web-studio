/**
 * DEMO CHANGE: Shared browser runtime holding the single demo server instance so that
 * switching between "ลูกค้า" and "พนักงาน" always reads and writes the same in-memory data.
 */

import { createDemoLineQoaServer, type DemoLineQoaServer } from "./server.ts";

let instance: DemoLineQoaServer | null = null;

export function getDemoServer(): DemoLineQoaServer {
  if (!instance) instance = createDemoLineQoaServer();
  return instance;
}

export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return getDemoServer().handle(input, init);
}

export function demoSlipDataUrl(bookingId: string): string {
  return getDemoServer().getSlipDataUrl(bookingId);
}
