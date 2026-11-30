import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !specifier.endsWith(".ts") && context.parentURL?.endsWith(".ts")) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { isPublicAddress, publicPageUrl, scanWebsite } = await import("../app/lib/website-audit-scanner.ts");
const { sampleAuditReport } = await import("../app/lib/website-audit.ts");
const {
  auditState, confirmAuditPayment, lockedAudit, newAuditSession, openAudit, paidAudit, sealAudit, startAuditCheckout,
} = await import("../app/lib/website-audit-checkout.ts");

const config = { mode: "sandbox", sessionKey: randomBytes(32), clientId: "sandbox", clientSecret: "fixture" };
const checkout = { id: "PAYPALORDER1", url: "https://www.sandbox.paypal.com/checkoutnow?token=PAYPALORDER1" };

function reportSession() {
  return lockedAudit(newAuditSession(config, "https://studio.example"), sampleAuditReport);
}

test("only public HTTPS pages and public addresses are eligible for the audit", () => {
  for (const address of ["https://127.0.0.1", "https://[::1]", "https://metadata.google.internal", "https://test.nl:8000", "https://test.nl/api/delete", "https://user:pass@test.nl"]) {
    assert.throws(() => publicPageUrl(address));
  }
  for (const ip of ["127.0.0.1", "169.254.169.254", "100.64.0.1", "10.0.0.1", "::ffff:127.0.0.1", "fd00::1", "2001:db8::1"]) {
    assert.equal(isPublicAddress(ip), false);
  }
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(publicPageUrl("studio.nl/reserve?private=1#info").href, "https://studio.nl/reserve");
});

test("scan confirms repeated HTTP errors, identifies markup issues and keeps requests on the verified domain", async () => {
  const visited = [];
  const report = await scanWebsite("https://studio.nl", async (url) => {
    visited.push(url.href);
    assert.equal(url.hostname, "studio.nl");
    const page = {
      status: 200, contentType: "text/html", elapsedMs: 260, bytes: 390, truncated: false, body: "",
    };
    if (url.pathname === "/") return {
      ...page,
      body: '<a href="/book">Book</a><a href="#prices">Pricing</a><a href="/contacts">Contact</a>' +
        '<a href="https://extern.nl/">External</a><a href="/logout">Logout</a><button disabled>Chat</button>',
    };
    if (url.pathname === "/book") return { ...page, status: 404 };
    return { ...page, status: 302, location: "https://extern.nl/contact" };
  });
  assert.deepEqual(visited.sort(), ["https://studio.nl/", "https://studio.nl/book", "https://studio.nl/book", "https://studio.nl/contacts"]);
  assert.ok(report.findings.some((f) => f.kind === "broken-link" && f.location === "/book" && f.status === 404));
  assert.ok(report.findings.some((f) => f.kind === "unverified-link" && f.location === "/contacts"));
  assert.ok(report.findings.some((f) => f.kind === "disabled-control"));
  assert.ok(report.findings.some((f) => f.kind === "broken-anchor"));
  assert.ok(report.findings.some((f) => f.kind === "missing-viewport"));
});

test("a free preview contains counts and an encrypted session cannot be forged or used across modes", () => {
  const session = reportSession();
  assert.deepEqual(auditState(session), {
    phase: "locked",
    summary: { url: sampleAuditReport.url, checkedLinks: 12, findings: 3, incomplete: false },
    checkoutStarted: false,
  });
  const token = sealAudit(session, config.sessionKey);
  assert.deepEqual(openAudit(token, config), session);
  const modified = token.slice(0, 14) + (token[14] === "A" ? "B" : "A") + token.slice(15);
  assert.equal(openAudit(modified, config), undefined);
  assert.equal(openAudit(token, { ...config, mode: "live" }), undefined);
});

test("checkout uses the server price, domain and report reference", async () => {
  const session = reportSession();
  const result = await startAuditCheckout(session, config, "https://www.yybuilds.com", async (path, options) => {
    assert.equal(path, "/v2/checkout/orders");
    assert.equal(options.method, "POST");
    assert.equal(options.headers["PayPal-Request-Id"], "yy-audit-create-" + session.id);
    const order = JSON.parse(options.body);
    assert.deepEqual(order.purchase_units[0].amount, { currency_code: "EUR", value: "29.00" });
    assert.equal(order.purchase_units[0].custom_id, session.id);
    assert.equal(order.payment_source.paypal.experience_context.return_url, "https://www.yybuilds.com/website-audit");
    return { id: checkout.id, links: [{ href: checkout.url, rel: "payer-action" }] };
  });
  assert.deepEqual(result, checkout);
});

test("real report access requires the matching and fully captured payment", async () => {
  const session = { ...reportSession(), checkout };
  const amount = { currency_code: "EUR", value: "29.00" };
  const order = {
    id: checkout.id,
    status: "COMPLETED",
    intent: "CAPTURE",
    purchase_units: [{
      reference_id: "YY_WEBSITE_AUDIT",
      custom_id: session.id,
      amount,
      payments: { captures: [{ id: "CAPTURE01234", status: "COMPLETED", amount }] },
    }],
  };
  const sameUnit = order.purchase_units[0];
  const wrongReport = { ...order, purchase_units: [{ ...sameUnit, custom_id: "someone-else" }] };
  const wrongAmount = { ...order, purchase_units: [{ ...sameUnit, amount: { ...amount, value: "1.00" } }] };
  await assert.rejects(confirmAuditPayment(session, config, async () => wrongReport), /does not match/);
  await assert.rejects(confirmAuditPayment(session, config, async () => wrongAmount), /does not match/);
  await assert.rejects(confirmAuditPayment(session, config, async () => ({ ...order, status: "CREATED" })), /yet to confirm/);
  let captured = false;
  const captureId = await confirmAuditPayment(session, config, async (path, options) => {
    if (path.endsWith("/capture")) {
      assert.equal(options.headers["PayPal-Request-Id"], "yy-audit-capture-" + session.id);
      captured = true;
      throw new Error("Reply lost after capture");
    }
    return captured ? order : { ...order, status: "APPROVED" };
  });
  assert.equal(captureId, "CAPTURE01234");
  assert.deepEqual(auditState(paidAudit(session, captureId)), { phase: "paid", report: sampleAuditReport, captureId });
});
