"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  auditFindingText,
  auditPriceLabel,
  sampleAuditReport,
  type AuditMode,
  type AuditReport,
  type AuditState,
} from "../lib/website-audit";
import s from "./audit.module.css";

const endpoint = "/api/website-audit";
type AuditAction = { action: "prepare"; url: string; consent: boolean } |
  { action: "scan" | "checkout" | "confirm"; orderId?: string };
type AuditResponse = { state?: AuditState; error?: string; checkoutUrl?: string };

async function sendAction(action: AuditAction, signal?: AbortSignal) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(action),
    signal,
  });
  const result = await response.json() as AuditResponse;
  if (!response.ok || !result.state) throw new Error(result.error || "The audit could not continue. Please try again.");
  return { state: result.state, checkoutUrl: result.checkoutUrl };
}

function hostLabel(url: string) {
  return new URL(url).hostname;
}

function SummaryMetrics({ links, findings }: { links: number; findings: number }) {
  return (
    <dl className={s.metrics}>
      <div><dt>Links checked</dt><dd>{links}</dd></div>
      <div><dt>Findings to review</dt><dd>{findings}</dd></div>
    </dl>
  );
}

function Report({ report, captureId }: { report: AuditReport; captureId?: string }) {
  return (
    <div className={s.report} id="audit-report">
      <div className={s.reportHeading}>
        <div>
          <p className={s.eyebrow}>{captureId ? "Audit report" : "Sample report"}</p>
          <h2>{hostLabel(report.url)}</h2>
          <p className={s.pathLabel}>{report.url}</p>
        </div>
        <button className={s.secondary} type="button" onClick={() => window.print()}>Print / save PDF</button>
      </div>
      <SummaryMetrics links={report.checkedLinks} findings={report.findings.length} />
      <dl className={s.measurements}>
        <div><dt>Page response</dt><dd>{report.responseMs} ms</dd></div>
        <div><dt>HTML size</dt><dd>{(report.htmlBytes / 1024).toFixed(1)} KB</dd></div>
        <div><dt>Mobile viewport</dt><dd>{report.viewport ? "Detected" : "Review needed"}</dd></div>
        {report.lighthouse && (
          <div><dt>Mobile Lighthouse</dt><dd>{report.lighthouse.score}/100</dd></div>
        )}
      </dl>
      {report.lighthouse && (
        <p className={s.detail}>
          Lighthouse lab run
          {typeof report.lighthouse.lcpMs === "number" && <> · LCP {(report.lighthouse.lcpMs / 1000).toFixed(2)} s</>}
          {typeof report.lighthouse.cls === "number" && <> · CLS {report.lighthouse.cls.toFixed(2)}</>}
        </p>
      )}
      <h3>Findings and fixes</h3>
      {report.findings.length ? (
        <ul className={s.findings}>
          {report.findings.map((finding, index) => {
            const detail = auditFindingText[finding.kind];
            return (
              <li key={finding.kind + index}>
                <div className={s.findingHead}>
                  <strong>{detail.title}</strong>
                  <span className={detail.review ? s.review : s.confirmed}>{detail.review ? "Review" : "Confirmed"}</span>
                </div>
                <p className={s.pathLabel}>{finding.location}{finding.status ? " · HTTP " + finding.status : ""}</p>
                <p>{detail.fix}</p>
              </li>
            );
          })}
        </ul>
      ) : <p className={s.detail}>No findings in the checks that completed.</p>}
      <p className={s.detail}>
        Scanned {new Date(report.scannedAt).toISOString().slice(0, 16).replace("T", " ")} UTC.
        {report.scriptControls > 0 && <> Test {report.scriptControls} buttons or script-driven controls in a browser to confirm what happens on click.</>}
        {report.incomplete && <> Some checks reached the scan limits or need a manual follow-up.</>}
      </p>
      {captureId && <p className={s.pathLabel}>PayPal reference {captureId}</p>}
    </div>
  );
}

export default function AuditExperience({ mode }: { mode: AuditMode }) {
  const [state, setState] = useState<AuditState>({ phase: "empty" });
  const [stage, setStage] = useState<"start" | "locked" | "report">("start");
  const [url, setUrl] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    if (mode === "demo") return;
    const controller = new AbortController();
    async function restore() {
      try {
        setBusy("Restoring audit…");
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("The audit session could not be restored.");
        const { state: saved } = await response.json() as AuditResponse;
        if (!saved) return;
        setState(saved);
        const currentUrl = new URL(window.location.href);
        const orderId = currentUrl.searchParams.get("token");
        if (orderId && saved.phase === "locked") {
          setBusy("Confirming payment with PayPal…");
          const result = await sendAction({ action: "confirm", orderId }, controller.signal);
          setState(result.state);
          window.history.replaceState(null, "", currentUrl.pathname);
        } else if (currentUrl.search) {
          if (currentUrl.searchParams.get("checkout") === "cancelled" && saved.phase === "locked") {
            setError("Checkout was cancelled. Your report is ready when you want to resume.");
          } else if (orderId && saved.phase === "empty") {
            setError("Open the report in the browser where you started it. If you paid, contact YY Builds with your PayPal receipt.");
          }
          window.history.replaceState(null, "", currentUrl.pathname);
        }
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Try reloading the audit.");
      } finally {
        if (!controller.signal.aborted) setBusy("");
      }
    }
    void restore();
    return () => controller.abort();
  }, [mode]);

  async function act(action: AuditAction, workingLabel: string) {
    if (working.current) return;
    working.current = true;
    setBusy(workingLabel);
    setError("");
    try {
      const result = await sendAction(action);
      setState(result.state);
      setEditing(false);
      if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
      if (action.action === "confirm" && result.state.phase === "paid") {
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Try again in a moment.");
    } finally {
      working.current = false;
      setBusy("");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void act({ action: "prepare", url, consent }, "Preparing domain check…");
  }

  function enterAnother() {
    setEditing(true);
    setUrl("");
    setConsent(false);
    setError("");
  }

  return (
    <section className={s.widget} aria-label="Website audit">
      <div className={s.widgetBar}>
        <span>Website Audit</span>
        <span className={s.mode} data-mode={mode}>{mode === "demo" ? "Demo" : mode === "sandbox" ? "Sandbox" : "Mini audit"}</span>
      </div>
      {busy && <p className={s.status} role="status">{busy}</p>}
      {error && <p className={s.error} role="alert">{error}</p>}
      {mode === "demo" ? (
        <>
          {stage === "start" && (
            <div className={s.panel}>
              <h2>Try a sample audit</h2>
              <p>See what a scan and the full report look like. Live checkout is currently closed.</p>
              <label htmlFor="audit-example">Sample website</label>
              <input id="audit-example" type="url" className={s.input} value={sampleAuditReport.url} readOnly />
              <button className={s.primary} type="button" onClick={() => setStage("locked")}>Run sample scan <span aria-hidden="true">↗</span></button>
            </div>
          )}
          {stage === "locked" && (
            <div className={s.panel}>
              <h2>Sample scan complete</h2>
              <p className={s.pathLabel}>{hostLabel(sampleAuditReport.url)}</p>
              <SummaryMetrics links={sampleAuditReport.checkedLinks} findings={sampleAuditReport.findings.length} />
              <p>In the live service, opening the full report is a one-time {auditPriceLabel} purchase.</p>
              <button className={s.primary} type="button" onClick={() => setStage("report")}>Open sample report <span aria-hidden="true">↗</span></button>
            </div>
          )}
          {stage === "report" && (
            <div className={s.panel}>
              <Report report={sampleAuditReport} />
              <button className={s.secondary} type="button" onClick={() => setStage("start")}>Start again</button>
            </div>
          )}
        </>
      ) : (
        <div className={s.panel} aria-busy={!!busy}>
          {mode === "sandbox" && <p className={s.testNote}>PayPal Sandbox uses test payments.</p>}
          {(state.phase === "empty" || editing) && (
            <form className={s.form} onSubmit={submit}>
              <h2>Scan your website</h2>
              <p>The scan is free. Unlock the full report for {auditPriceLabel} after seeing the summary.</p>
              <label htmlFor="audit-domain">Website address</label>
              <input
                id="audit-domain"
                className={s.input}
                type="text"
                inputMode="url"
                spellCheck={false}
                autoCapitalize="none"
                placeholder="https://your-business.nl"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                required
                maxLength={340}
              />
              <label className={s.checkbox}>
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
                I own the website or have permission to check it.
              </label>
              <button className={s.primary} type="submit" disabled={!!busy}>Continue to domain verification <span aria-hidden="true">↗</span></button>
              {editing && <button className={s.secondary} type="button" onClick={() => setEditing(false)}>Back to current audit</button>}
            </form>
          )}
          {state.phase === "verify" && !editing && (
            <>
              <h2>Verify your domain</h2>
              <p>Add this TXT record with your DNS provider. When it appears, we’ll check {hostLabel(state.url)}.</p>
              <dl className={s.dns}>
                <div><dt>Record name</dt><dd><code>{state.recordName}</code></dd></div>
                <div><dt>TXT value</dt><dd><code>{state.recordValue}</code></dd></div>
              </dl>
              <button type="button" className={s.primary} disabled={!!busy} onClick={() => void act({ action: "scan" }, "Verifying your domain and running the audit…")}>
                Verify & run free scan <span aria-hidden="true">↗</span>
              </button>
              <button type="button" className={s.secondary} disabled={!!busy} onClick={enterAnother}>Use a different page</button>
            </>
          )}
          {state.phase === "locked" && !editing && (
            <>
              <h2>Your scan is ready</h2>
              <p className={s.pathLabel}>{state.summary.url}</p>
              <SummaryMetrics links={state.summary.checkedLinks} findings={state.summary.findings} />
              {state.summary.incomplete && <p>Some checks need manual follow-up. The report records what the scan could verify.</p>}
              <p>Get the exact locations, HTTP evidence, mobile and speed results, and recommended fixes. Save the report as a PDF after payment.</p>
              <button type="button" className={s.primary} disabled={!!busy} onClick={() => void act({ action: "checkout" }, "Opening PayPal checkout…")}>
                {state.checkoutStarted ? "Resume PayPal checkout" : "Unlock report for " + auditPriceLabel} <span aria-hidden="true">↗</span>
              </button>
              {state.checkoutStarted ? (
                <button type="button" className={s.secondary} disabled={!!busy} onClick={() => void act({ action: "confirm" }, "Confirming payment with PayPal…")}>
                  Check payment
                </button>
              ) : (
                <button type="button" className={s.secondary} disabled={!!busy} onClick={enterAnother}>Run another scan</button>
              )}
              <p className={s.detail}>Use this browser to return to your report.</p>
            </>
          )}
          {state.phase === "paid" && !editing && (
            <>
              <Report report={state.report} captureId={state.captureId} />
              <p className={s.detail}>Your report stays in this browser for 7 days. Save a PDF before starting another audit.</p>
              <button type="button" className={s.secondary} onClick={enterAnother}>Run another scan</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
