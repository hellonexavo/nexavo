import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { paypalRequestForMode } from "./paypal";
import { auditPath, auditPrice, type AuditReport, type AuditState } from "./website-audit";
import { auditRecordName, AuditError } from "./website-audit-scanner";

const reportHours = 168;
const hour = 3600_000;
const cookieLimit = 3700;
const sessionVersion = 1;
const orderPath = "/v2/checkout/orders";
const productReference = "YY_WEBSITE_AUDIT";

export type AuditCheckoutConfig = {
  mode: "sandbox" | "live";
  sessionKey: Buffer;
  clientId: string;
  clientSecret: string;
  merchantId?: string;
};

export function auditCheckoutConfig(): AuditCheckoutConfig | null {
  const mode = process.env.YY_AUDIT_MODE;
  if (mode !== "sandbox" && mode !== "live") return null;
  const sessionKey = Buffer.from(process.env.YY_AUDIT_SESSION_KEY ?? "", "base64");
  if (sessionKey.length !== 32) return null;
  const clientId = mode === "live" ? process.env.YY_AUDIT_PAYPAL_CLIENT_ID : process.env.PAYPAL_CLIENT_ID;
  const clientSecret = mode === "live" ? process.env.YY_AUDIT_PAYPAL_CLIENT_SECRET : process.env.PAYPAL_CLIENT_SECRET;
  const merchantId = mode === "live" ? process.env.YY_AUDIT_PAYPAL_MERCHANT_ID : undefined;
  if (!clientId || !clientSecret || (mode === "live" && !merchantId) ||
      (mode === "sandbox" && process.env.PAYPAL_ENV !== "sandbox")) return null;
  return { mode, sessionKey, clientId, clientSecret, merchantId };
}

type SessionBase = {
  version: typeof sessionVersion;
  mode: AuditCheckoutConfig["mode"];
  id: string;
  expiresAt: number;
};
type Verification = SessionBase & { phase: "verify"; url: string; challenge: string };
type Checkout = { id: string; url: string };
type Locked = SessionBase & { phase: "locked"; report: AuditReport; checkout?: Checkout };
type Paid = SessionBase & { phase: "paid"; report: AuditReport; captureId: string };
export type AuditSession = Verification | Locked | Paid;

export function newAuditSession(config: AuditCheckoutConfig, url: string): Verification {
  return {
    version: sessionVersion,
    id: randomUUID(),
    mode: config.mode,
    expiresAt: Date.now() + hour,
    phase: "verify",
    url,
    challenge: "yy-audit-" + randomBytes(18).toString("base64url"),
  };
}

export function lockedAudit(session: Verification, report: AuditReport): Locked {
  return {
    version: sessionVersion,
    id: session.id,
    mode: session.mode,
    expiresAt: Date.now() + 24 * hour,
    phase: "locked",
    report,
  };
}

export function paidAudit(session: Locked, captureId: string): Paid {
  return {
    version: sessionVersion,
    id: session.id,
    mode: session.mode,
    expiresAt: Date.now() + reportHours * hour,
    phase: "paid",
    report: session.report,
    captureId,
  };
}

export function auditWithCheckout(session: Locked, checkout: Checkout): Locked {
  return { ...session, checkout, expiresAt: Date.now() + 24 * hour };
}

export function sealAudit(session: AuditSession, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = deflateRawSync(JSON.stringify(session));
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  const token = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
  const limit = session.phase === "locked" && !session.checkout ? cookieLimit - 400 : cookieLimit;
  if (token.length > limit) {
    throw new AuditError("The report is too large to save. Try a smaller page.", 422);
  }
  return token;
}

export function openAudit(token: string | undefined, config: AuditCheckoutConfig): AuditSession | undefined {
  if (!token || token.length > cookieLimit || !/^[\w-]+$/.test(token)) return;
  try {
    const bytes = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", config.sessionKey, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const data = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
    const session = JSON.parse(inflateRawSync(data, { maxOutputLength: 32_768 }).toString("utf8")) as AuditSession;
    if (session.version === sessionVersion && session.mode === config.mode && session.expiresAt > Date.now()) return session;
  } catch {
    // Damaged or expired sessions are treated as absent.
  }
}

export function auditState(session?: AuditSession): AuditState {
  if (!session) return { phase: "empty" };
  if (session.phase === "verify") {
    return {
      phase: "verify",
      url: session.url,
      recordName: auditRecordName(session.url),
      recordValue: session.challenge,
    };
  }
  if (session.phase === "paid") return { phase: "paid", report: session.report, captureId: session.captureId };
  const { url, checkedLinks, findings, incomplete } = session.report;
  return { phase: "locked", summary: { url, checkedLinks, findings: findings.length, incomplete }, checkoutStarted: !!session.checkout };
}

type Amount = { currency_code?: string; value?: string };
type PayPalOrder = {
  id?: string;
  intent?: string;
  status?: string;
  links?: Array<{ href?: string; rel?: string }>;
  purchase_units?: Array<{
    reference_id?: string;
    custom_id?: string;
    amount?: Amount;
    payee?: { merchant_id?: string };
    payments?: { captures?: Array<{ id?: string; status?: string; amount?: Amount }> };
  }>;
};
type RequestOrder = (path: string, init?: RequestInit) => Promise<PayPalOrder>;

function paypal(config: AuditCheckoutConfig): RequestOrder {
  return (path, init) => paypalRequestForMode(config.mode, config, path, {
    ...init,
    signal: AbortSignal.timeout(12_000),
  });
}

export function isPayPalOrderId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z0-9]{6,30}$/.test(value);
}

function approvalUrl(order: PayPalOrder, config: AuditCheckoutConfig) {
  const expectedHost = config.mode === "sandbox" ? "www.sandbox.paypal.com" : "www.paypal.com";
  for (const { href, rel } of order.links ?? []) {
    if (!href || (rel !== "approve" && rel !== "payer-action")) continue;
    try {
      const url = new URL(href);
      if (url.protocol === "https:" && url.hostname === expectedHost && !url.username && !url.password && !url.port &&
          url.searchParams.get("token") === order.id) return url.href;
    } catch {
      // Only validated PayPal approval URLs can leave the website.
    }
  }
  throw new AuditError("PayPal did not return a valid checkout link. Please try again.", 502);
}

export async function startAuditCheckout(
  session: Locked,
  config: AuditCheckoutConfig,
  origin: string,
  request: RequestOrder = paypal(config),
): Promise<Checkout> {
  if (session.checkout) return session.checkout;
  if (session.expiresAt - Date.now() < hour) {
    throw new AuditError("This report is close to expiring. Run a new scan before paying.", 409);
  }
  const returnUrl = new URL(auditPath, origin);
  const cancelUrl = new URL(auditPath + "?checkout=cancelled", origin);
  const order = await request(orderPath, {
    method: "POST",
    headers: { "PayPal-Request-Id": "yy-audit-create-" + session.id },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: productReference,
        custom_id: session.id,
        invoice_id: "YY-AUDIT-" + session.id,
        description: "YY Builds Website Audit — one-page report",
        amount: { currency_code: "EUR", value: auditPrice },
      }],
      payment_source: { paypal: { experience_context: {
        brand_name: "YY Builds",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
        return_url: returnUrl.href,
        cancel_url: cancelUrl.href,
      } } },
    }),
  });
  if (!isPayPalOrderId(order.id)) throw new AuditError("PayPal did not create an order. Please try again.", 502);
  return { id: order.id, url: approvalUrl(order, config) };
}

function matchesPrice(amount?: Amount) {
  return amount?.currency_code === "EUR" && amount.value === auditPrice;
}

function verifyOrder(order: PayPalOrder, session: Locked, config: AuditCheckoutConfig) {
  const unit = order.purchase_units?.[0];
  if (order.id !== session.checkout?.id || order.intent !== "CAPTURE" || order.purchase_units?.length !== 1 ||
      unit?.reference_id !== productReference || unit.custom_id !== session.id || !matchesPrice(unit.amount) ||
      (config.merchantId && unit.payee?.merchant_id !== config.merchantId)) {
    throw new AuditError("This PayPal order does not match the report.", 409);
  }
  return unit;
}

export async function confirmAuditPayment(
  session: Locked,
  config: AuditCheckoutConfig,
  request: RequestOrder = paypal(config),
) {
  if (!session.checkout) throw new AuditError("Start checkout for this report first.", 409);
  const path = orderPath + "/" + session.checkout.id;
  let order = await request(path);
  verifyOrder(order, session, config);
  if (order.status === "APPROVED") {
    try {
      await request(path + "/capture", {
        method: "POST",
        headers: { "PayPal-Request-Id": "yy-audit-capture-" + session.id },
        body: "{}",
      });
    } catch {
      // Check the order again after an interrupted or concurrent capture.
    }
    order = await request(path);
  }
  const unit = verifyOrder(order, session, config);
  const captures = unit.payments?.captures;
  const capture = captures?.[0];
  if (order.status !== "COMPLETED" || captures?.length !== 1 || capture?.status !== "COMPLETED" ||
      !isPayPalOrderId(capture.id) || !matchesPrice(capture.amount)) {
    throw new AuditError("PayPal has yet to confirm this payment. Return to checkout or check again.", 409);
  }
  return capture.id;
}
