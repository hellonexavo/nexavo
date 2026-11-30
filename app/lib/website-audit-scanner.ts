import { lookup, resolveTxt } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";
import { parse, type DefaultTreeAdapterTypes } from "parse5";
import {
  auditLinkLimit,
  type AuditFinding,
  type AuditReport,
} from "./website-audit";

const htmlLimit = 512 * 1024;
const requestTimeout = 3_500;
const redirectCodes = new Set([301, 302, 303, 307, 308]);
const brokenCodes = new Set([404, 410]);
const excludedPath = /^\/(?:\.|admin(?:\/|$)|wp-admin(?:\/|$)|wp-login\.php|wp-json(?:\/|$)|api(?:\/|$)|login(?:\/|$)|logout(?:\/|$)|sign-?out(?:\/|$)|delete(?:\/|$)|cart(?:\/|$)|checkout(?:\/|$))/i;
const hostnamePattern = /^(?=.{4,220}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]+$/;

export class AuditError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AuditError";
    this.status = status;
  }
}

export function publicPageUrl(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 340) {
    throw new AuditError("Enter a public website address.");
  }
  let url: URL;
  try {
    const input = value.trim();
    url = new URL(input.includes("://") ? input : "https://" + input);
  } catch {
    throw new AuditError("Enter a valid website address, such as https://example.com.");
  }
  if (
    url.protocol !== "https:" || url.port || url.username || url.password ||
    isIP(url.hostname) || !hostnamePattern.test(url.hostname) ||
    /\.(?:local|internal|localhost|test|invalid|example|onion|lan|home|arpa)$/i.test(url.hostname) ||
    !isPublicPagePath(url.pathname)
  ) {
    throw new AuditError("Choose a public HTTPS page on a domain you control.");
  }
  url.hash = "";
  url.search = "";
  return url;
}

function isPublicPagePath(path: string) {
  try {
    const decoded = decodeURIComponent(path);
    return decoded.length <= 240 && !excludedPath.test(decoded) && !/[%\\\u0000-\u001f]/.test(decoded);
  } catch {
    return false;
  }
}

function baseHost(hostname: string) {
  return hostname.startsWith("www.") ? hostname.slice(4) : hostname;
}

export function auditRecordName(url: string) {
  return "_yy-audit." + baseHost(new URL(url).hostname);
}

export async function verifyAuditOwnership(url: string, value: string) {
  const records = await withDeadline(resolveTxt(auditRecordName(url)), AbortSignal.timeout(3500)).catch(() => []);
  return records.some((chunks) => chunks.join("") === value);
}

const blockedV4 = new BlockList();
const v4Ranges: [string, number][] = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
for (const [address, prefix] of v4Ranges) blockedV4.addSubnet(address, prefix, "ipv4");

const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
blockedV6.addSubnet("2001::", 23, "ipv6");
blockedV6.addSubnet("2001:db8::", 32, "ipv6");
blockedV6.addSubnet("2002::", 16, "ipv6");
blockedV6.addSubnet("3fff::", 20, "ipv6");

export function isPublicAddress(address: string) {
  const version = isIP(address);
  if (version === 4) return !blockedV4.check(address, "ipv4");
  return version === 6 && globalV6.check(address, "ipv6") && !blockedV6.check(address, "ipv6");
}

function withDeadline<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error("Request timeout"));
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    void promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

type PageResponse = {
  status: number;
  location?: string;
  contentType?: string;
  elapsedMs: number;
  bytes: number;
  truncated: boolean;
  body: string;
};

async function requestPage(url: URL, readBody: boolean, deadline: AbortSignal): Promise<PageResponse> {
  const signal = AbortSignal.any([deadline, AbortSignal.timeout(requestTimeout)]);
  const started = performance.now();
  const addresses = await withDeadline(lookup(url.hostname, { all: true }), signal);
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new AuditError("This domain does not resolve to a public web server.");
  }
  const { address, family } = addresses.find((entry) => entry.family === 4) ?? addresses[0];
  return new Promise((resolve, reject) => {
    const request = httpsRequest(url, {
      agent: false,
      signal,
      family,
      lookup: (_hostname, _options, callback) => callback(null, address, family),
      headers: {
        Accept: "text/html, application/xhtml+xml;q=0.9, */*;q=0.1",
        "Accept-Encoding": "identity",
        "User-Agent": "YYBuildsWebsiteAudit/1.0 (+https://yybuilds.com/website-audit)",
      },
    }, (response) => {
      const result: PageResponse = {
        status: response.statusCode ?? 0,
        location: response.headers.location,
        contentType: response.headers["content-type"],
        elapsedMs: Math.round(performance.now() - started),
        bytes: 0,
        truncated: false,
        body: "",
      };
      if (!readBody || result.status < 200 || result.status >= 300 || !isHtml(result.contentType)) {
        response.destroy();
        resolve(result);
        return;
      }
      const encoding = response.headers["content-encoding"];
      if (encoding && encoding !== "identity") {
        response.destroy();
        reject(new AuditError("This page could not be read in an uncompressed response.", 422));
        return;
      }
      const chunks: Buffer[] = [];
      const finish = () => {
        result.body = Buffer.concat(chunks).toString("utf8");
        resolve(result);
      };
      response.on("data", (chunk: Buffer) => {
        const remaining = htmlLimit - result.bytes;
        const used = chunk.subarray(0, remaining);
        chunks.push(used);
        result.bytes += used.length;
        if (chunk.length > remaining) {
          result.truncated = true;
          finish();
          response.destroy();
        }
      });
      response.once("end", finish);
      response.once("error", reject);
    });
    request.once("error", reject);
    request.end();
  });
}

function isHtml(contentType: string | undefined) {
  return /^(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType ?? "");
}

function sameWebsite(candidate: URL, starting: URL) {
  return baseHost(candidate.hostname) === baseHost(starting.hostname);
}

async function readPage(
  url: URL,
  starting: URL,
  readBody: boolean,
  signal: AbortSignal,
  fetchPage: typeof requestPage,
) {
  let current = url;
  for (let i = 0; i < 4; i++) {
    const response = await fetchPage(current, readBody, signal);
    if (!redirectCodes.has(response.status) || !response.location) return { response, url: current };
    current = publicPageUrl(new URL(response.location, current).href);
    if (!sameWebsite(current, starting)) {
      throw new AuditError("The page redirects outside the verified domain.", 422);
    }
  }
  throw new AuditError("The page has too many redirects.", 422);
}

type HtmlNode = DefaultTreeAdapterTypes.Node;
const voidHref = /^(?:#|javascript:\s*void\s*\(\s*0\s*\)\s*;?)?$/i;

function markupChecks(html: string, url: URL, truncated: boolean) {
  const dom = parse(html);
  const anchors = new Set<string>();
  const links = new Map<string, URL>();
  const fragments = new Set<string>();
  const findings = new Map<string, AuditFinding>();
  let viewport = false;
  let scriptControls = 0;
  const addFinding = (kind: AuditFinding["kind"], location: string) => {
    const compact = location.slice(0, 90);
    findings.set(kind + compact, { kind, location: compact });
  };
  const nodes: HtmlNode[] = [dom];
  while (nodes.length) {
    const node = nodes.pop()!;
    if ("tagName" in node) {
      const attr = (name: string) => node.attrs.find((a) => a.name === name)?.value;
      const id = attr("id");
      if (id) anchors.add(id);
      const tag = node.tagName;
      if (tag === "meta" && attr("name")?.toLowerCase() === "viewport") {
        viewport ||= /(?:^|[,;])\s*width\s*=\s*device-width\b/i.test(attr("content") ?? "");
      }
      if (tag === "button" || tag === "a") {
        const label = attr("aria-label") ?? attr("title") ??
          node.childNodes.filter((child) => child.nodeName === "#text")
            .map((child) => ("value" in child ? child.value : "")).join(" ").trim();
        const control = label.trim().slice(0, 36) || "On " + url.pathname;
        if (attr("disabled") !== undefined || attr("aria-disabled")?.toLowerCase() === "true") {
          addFinding("disabled-control", control);
        }
        if (tag === "button" || attr("role") === "button") scriptControls++;
        if (tag === "a") {
          const name = attr("name");
          if (name) anchors.add(name);
          const href = attr("href")?.trim();
          if (href !== undefined) {
            if (voidHref.test(href)) addFinding("placeholder", control);
            else if (href.startsWith("#")) fragments.add(href.slice(1));
            else {
              try {
                const candidate = new URL(href, url);
                if (!candidate.search && candidate.protocol === "https:") {
                  const target = publicPageUrl(candidate.href);
                  if (sameWebsite(target, url) && target.href !== url.href) links.set(target.href, target);
                }
              } catch {
                // Non-HTTP destinations and private or unsupported paths stay out of the request list.
              }
            }
          }
        }
      }
    }
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i]);
    }
  }
  for (const fragment of fragments) {
    let decoded = fragment;
    try { decoded = decodeURIComponent(fragment); } catch { /* Keep the source fragment. */ }
    if (!truncated && !anchors.has(decoded) && !decoded.startsWith(":~:") && decoded.toLowerCase() !== "top") {
      addFinding("broken-anchor", "#" + fragment);
    }
  }
  if (!viewport && !truncated) addFinding("missing-viewport", url.pathname);
  return { links: [...links.values()], findings: [...findings.values()], viewport, scriptControls };
}

async function mobileSpeed(url: URL): Promise<AuditReport["lighthouse"]> {
  if (!process.env.YY_AUDIT_PAGESPEED_KEY) return;
  const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  endpoint.searchParams.set("key", process.env.YY_AUDIT_PAGESPEED_KEY);
  endpoint.searchParams.set("url", url.href);
  endpoint.searchParams.set("strategy", "mobile");
  endpoint.searchParams.set("category", "performance");
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(18_000), cache: "no-store" });
    if (!response.ok) return;
    const { lighthouseResult } = await response.json() as {
      lighthouseResult?: {
        finalDisplayedUrl?: string;
        categories?: { performance?: { score?: number } };
        audits?: Record<string, { numericValue?: number }>;
      };
    };
    const score = lighthouseResult?.categories?.performance?.score;
    if (typeof score !== "number" || !lighthouseResult?.finalDisplayedUrl) return;
    if (!sameWebsite(new URL(lighthouseResult.finalDisplayedUrl), url)) return;
    return {
      score: Math.round(score * 100),
      lcpMs: lighthouseResult.audits?.["largest-contentful-paint"]?.numericValue,
      cls: lighthouseResult.audits?.["cumulative-layout-shift"]?.numericValue,
    };
  } catch {
    return;
  }
}

export async function scanWebsite(
  target: string,
  fetchPage: typeof requestPage = requestPage,
): Promise<AuditReport> {
  const start = publicPageUrl(target);
  const signal = AbortSignal.timeout(27_000);
  const { response, url } = await readPage(start, start, true, signal, fetchPage);
  if (response.status < 200 || response.status >= 300 || !isHtml(response.contentType) || !response.body) {
    throw new AuditError("The page could not be read as public HTML (HTTP " + response.status + "). Try the final public address.", 422);
  }
  const { links, findings, scriptControls, viewport } = markupChecks(response.body, url, response.truncated);
  const selected = links.slice(0, auditLinkLimit);
  let checkedLinks = 0;
  async function checkLink(link: URL): Promise<AuditFinding | undefined> {
    const location = link.pathname.slice(0, 90);
    try {
      const first = (await readPage(link, start, false, signal, fetchPage)).response.status;
      if (brokenCodes.has(first) || first >= 500) {
        const second = (await readPage(link, start, false, signal, fetchPage)).response.status;
        checkedLinks++;
        if (brokenCodes.has(first) && brokenCodes.has(second)) return { kind: "broken-link", location, status: second };
        if (first >= 500 && second >= 500) return { kind: "server-error", location, status: second };
        if (second >= 400) return { kind: "unverified-link", location, status: second };
      } else {
        checkedLinks++;
        if (first >= 300) return { kind: "unverified-link", location, status: first };
      }
    } catch {
      return { kind: "unverified-link", location };
    }
  }
  const speed = mobileSpeed(url);
  const networkFindings: AuditFinding[] = [];
  for (let i = 0; i < selected.length && !signal.aborted; i += 3) {
    const results = await Promise.all(selected.slice(i, i + 3).map(checkLink));
    for (const finding of results) if (finding) networkFindings.push(finding);
  }
  const allFindings = [...networkFindings, ...findings];
  const maxFindings = 22;
  return {
    url: url.href,
    scannedAt: new Date().toISOString(),
    checkedLinks,
    scriptControls,
    incomplete: response.truncated || checkedLinks < selected.length || allFindings.length > maxFindings,
    responseMs: response.elapsedMs,
    htmlBytes: response.bytes,
    viewport,
    lighthouse: await speed,
    findings: allFindings.slice(0, maxFindings),
  };
}
