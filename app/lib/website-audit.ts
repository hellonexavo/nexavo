export const auditPath = "/website-audit";
export const auditPrice = "29.00";
export const auditPriceLabel = "€29";
export const auditLinkLimit = 20;

export type AuditMode = "demo" | "sandbox" | "live";
export type FindingKind =
  | "broken-link"
  | "server-error"
  | "unverified-link"
  | "broken-anchor"
  | "placeholder"
  | "disabled-control"
  | "missing-viewport";

export type AuditFinding = { kind: FindingKind; location: string; status?: number };

export type AuditReport = {
  url: string;
  scannedAt: string;
  checkedLinks: number;
  scriptControls: number;
  incomplete: boolean;
  responseMs: number;
  htmlBytes: number;
  viewport: boolean;
  lighthouse?: { score: number; lcpMs?: number; cls?: number };
  findings: AuditFinding[];
};

type Summary = { url: string; checkedLinks: number; findings: number; incomplete: boolean };

export type AuditState =
  | { phase: "empty" }
  | { phase: "verify"; url: string; recordName: string; recordValue: string }
  | { phase: "locked"; summary: Summary; checkoutStarted: boolean }
  | { phase: "paid"; report: AuditReport; captureId: string };

export const auditFindingText: Record<FindingKind, { title: string; fix: string; review?: boolean }> = {
  "broken-link": {
    title: "Broken link",
    fix: "Point the link to its current page and verify the destination opens.",
  },
  "server-error": {
    title: "Server error on a linked page",
    fix: "Check the server logs for this route and repeat the test after restoring the page.",
  },
  "unverified-link": {
    title: "Link needs a browser check",
    fix: "Open the link in a regular browser and check the destination.",
    review: true,
  },
  "broken-anchor": {
    title: "Section link has no matching target",
    fix: "Match the link fragment to the intended section ID.",
  },
  placeholder: {
    title: "Control without a static destination",
    fix: "Check the intended click in a browser. Set a destination if the control should navigate.",
    review: true,
  },
  "disabled-control": {
    title: "Disabled button or link",
    fix: "Check whether the disabled state is intentional and whether users can complete the action.",
    review: true,
  },
  "missing-viewport": {
    title: "Mobile viewport setting missing or incomplete",
    fix: "Set the viewport width to device-width and review the page on a phone.",
  },
};

export const sampleAuditReport: AuditReport = {
  url: "https://studio.example",
  scannedAt: "2026-11-30T09:30:00.000Z",
  checkedLinks: 12,
  scriptControls: 2,
  incomplete: false,
  responseMs: 340,
  htmlBytes: 49_200,
  viewport: false,
  lighthouse: { score: 73, lcpMs: 3400, cls: 0.08 },
  findings: [
    { kind: "broken-link", location: "/book", status: 404 },
    { kind: "broken-anchor", location: "#prices" },
    { kind: "missing-viewport", location: "/" },
  ],
};
