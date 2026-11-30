import { StudioFrame } from "../components/StudioFrame";
import { createPageMetadata } from "../lib/seo";
import { auditLinkLimit, auditPath, auditPriceLabel } from "../lib/website-audit";
import { auditCheckoutConfig } from "../lib/website-audit-checkout";
import AuditExperience from "./AuditExperience";
import s from "./audit.module.css";

export const dynamic = "force-dynamic";

export const metadata = createPageMetadata({
  title: "Website Audit | YY Builds",
  description: "Check a page for broken links, mobile setup and load-time problems. Scan for free and unlock the report for €29.",
  path: auditPath,
});

const checks = [
  { title: "Links & errors", body: "Check up to " + auditLinkLimit + " internal links from one page. See recurring 404s, server errors and missing sections." },
  { title: "Buttons & mobile", body: "Find disabled controls and broken anchors. Review the mobile viewport setting and see which buttons need a browser test." },
  { title: "Speed", body: "See how long the page takes to respond and how much HTML it serves. The report includes mobile Lighthouse data when available." },
];

export default function WebsiteAuditPage() {
  const mode = auditCheckoutConfig()?.mode ?? "demo";
  return (
    <StudioFrame>
      <div className={s.page}>
        <section className={s.hero}>
          <div className={s.intro}>
            <p className={s.eyebrow}>YY Builds / Website Audit</p>
            <h1>Can customers take <em>the next step?</em></h1>
            <p className={s.lead}>
              Check the page people use to book, call or send an enquiry. See a summary for free, then unlock the details and fixes for {auditPriceLabel}.
            </p>
            <ul className={s.promise} aria-label="Audit terms">
              <li>One public page</li>
              <li>{auditPriceLabel} one-time</li>
              <li>Printable report</li>
            </ul>
          </div>
          <AuditExperience mode={mode} />
        </section>
        <section className={s.coverage} aria-labelledby="audit-coverage">
          <h2 id="audit-coverage">What the audit checks</h2>
          <div className={s.coverageGrid}>
            {checks.map((check) => (
              <article key={check.title}>
                <h3>{check.title}</h3>
                <p>{check.body}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </StudioFrame>
  );
}
