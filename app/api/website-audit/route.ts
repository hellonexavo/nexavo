import { NextRequest, NextResponse } from "next/server";
import {
  auditCheckoutConfig,
  auditState,
  auditWithCheckout,
  confirmAuditPayment,
  lockedAudit,
  newAuditSession,
  openAudit,
  paidAudit,
  sealAudit,
  startAuditCheckout,
  type AuditCheckoutConfig,
  type AuditSession,
} from "../../lib/website-audit-checkout";
import { AuditError, publicPageUrl, scanWebsite, verifyAuditOwnership } from "../../lib/website-audit-scanner";

export const runtime = "nodejs";
export const maxDuration = 60;

const noStore = { "Cache-Control": "private, no-store" };
const activeScans = new Set<string>();

function secure(request: NextRequest) {
  return request.nextUrl.protocol === "https:" || process.env.VERCEL === "1";
}

function requestOrigin(request: NextRequest) {
  const host = request.headers.get("host");
  if (!host || !/^[a-z0-9.:[\]-]+$/i.test(host)) return null;
  try {
    return new URL((secure(request) ? "https://" : "http://") + host).origin;
  } catch {
    return null;
  }
}

function cookieName(request: NextRequest) {
  return secure(request) ? "__Host-yy-audit" : "yy-audit";
}

function currentSession(request: NextRequest, config: AuditCheckoutConfig) {
  return openAudit(request.cookies.get(cookieName(request))?.value, config);
}

function respond(
  request: NextRequest,
  config: AuditCheckoutConfig,
  session: AuditSession,
  checkoutUrl?: string,
) {
  const response = NextResponse.json({ state: auditState(session), checkoutUrl }, { headers: noStore });
  response.cookies.set(cookieName(request), sealAudit(session, config.sessionKey), {
    httpOnly: true,
    secure: secure(request),
    sameSite: "lax",
    path: "/",
    expires: new Date(session.expiresAt),
  });
  return response;
}

export function GET(request: NextRequest) {
  const config = auditCheckoutConfig();
  const state = auditState(config ? currentSession(request, config) : undefined);
  return NextResponse.json({ state, mode: config?.mode ?? "demo" }, { headers: noStore });
}

export async function POST(request: NextRequest) {
  try {
    const config = auditCheckoutConfig();
    if (!config) throw new AuditError("Website audit is in demo mode. View the sample report to try it.", 503);
    const origin = request.headers.get("origin");
    if (!origin || origin !== requestOrigin(request) || !/^application\/json\b/.test(request.headers.get("content-type") ?? "")) {
      throw new AuditError("Start the request from the Website Audit page.", 403);
    }
    if (Number(request.headers.get("content-length") ?? 0) > 2048) throw new AuditError("Request is too large.", 413);
    const raw = await request.text();
    if (raw.length > 2048) throw new AuditError("Request is too large.", 413);
    let input: { action?: unknown; url?: unknown; consent?: unknown; orderId?: unknown };
    try {
      input = JSON.parse(raw);
      if (!input || typeof input !== "object") throw new Error("Invalid input");
    } catch {
      throw new AuditError("Enter a valid request.");
    }
    const session = currentSession(request, config);
    if (input.action === "prepare") {
      if (session?.phase === "locked" && session.checkout) {
        throw new AuditError("Finish or check the current payment before starting a new audit.", 409);
      }
      if (input.consent !== true) throw new AuditError("Confirm that you have permission to test the site.");
      const url = publicPageUrl(input.url);
      return respond(request, config, newAuditSession(config, url.href));
    }
    if (!session) throw new AuditError("Your audit session has expired. Start a new scan.", 409);
    if (input.action === "scan" && session.phase === "verify") {
      if (activeScans.has(session.id) || activeScans.size >= 4) throw new AuditError("Please wait and try again shortly.", 429);
      activeScans.add(session.id);
      try {
        if (!(await verifyAuditOwnership(session.url, session.challenge))) {
          throw new AuditError("The TXT record is not visible yet. Check its name and value, wait for DNS to update, then try again.", 422);
        }
        const report = await scanWebsite(session.url);
        return respond(request, config, lockedAudit(session, report));
      } finally {
        activeScans.delete(session.id);
      }
    }
    if (input.action === "checkout" && session.phase === "locked") {
      const checkout = await startAuditCheckout(session, config, origin);
      return respond(request, config, auditWithCheckout(session, checkout), checkout.url);
    }
    if (input.action === "confirm" && session.phase === "locked") {
      if (input.orderId !== undefined && input.orderId !== session.checkout?.id) {
        throw new AuditError("This payment belongs to a different audit. Open the original browser session.", 409);
      }
      const captureId = await confirmAuditPayment(session, config);
      return respond(request, config, paidAudit(session, captureId));
    }
    if (input.action === "confirm" && session.phase === "paid") {
      return NextResponse.json({ state: auditState(session) }, { headers: noStore });
    }
    throw new AuditError("This action is unavailable at the current step.", 409);
  } catch (error) {
    if (error instanceof AuditError) return NextResponse.json({ error: error.message }, { status: error.status, headers: noStore });
    return NextResponse.json({ error: "The audit service timed out. Try again in a moment." }, { status: 502, headers: noStore });
  }
}
