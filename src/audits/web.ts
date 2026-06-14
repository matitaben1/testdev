import type { AuditResult, Finding } from "../core/types.js";

const SECURITY_HEADERS = [
  "strict-transport-security",
  "content-security-policy",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
];

export async function auditWeb(url: string): Promise<AuditResult> {
  const findings: Finding[] = [];

  // 1) security headers + SSL
  const res = await fetch(url, { redirect: "follow" });
  if (!url.startsWith("https://")) findings.push({
    severity: "high", rule: "web/ssl", message: "not using HTTPS", fix: "enable TLS / redirect to https",
  });
  for (const h of SECURITY_HEADERS) {
    if (!res.headers.get(h)) findings.push({
      severity: "medium", rule: `web/header`, message: `${h} header missing`, fix: `set the ${h} header`,
    });
  }

  // 2) basic SEO meta
  const html = await res.text();
  if (!/<title>[^<]+<\/title>/i.test(html)) findings.push({ severity: "medium", rule: "seo/title", message: "<title> tag empty or missing" });
  if (!/name=["']description["']/i.test(html)) findings.push({ severity: "low", rule: "seo/description", message: "meta description missing" });
  if (!/property=["']og:image["']/i.test(html)) findings.push({ severity: "low", rule: "seo/og", message: "Open Graph image missing" });

  // 3) robots & sitemap
  const origin = new URL(url).origin;
  const robots = await fetch(`${origin}/robots.txt`).then((r) => r.ok).catch(() => false);
  if (!robots) findings.push({ severity: "low", rule: "seo/robots", message: "robots.txt not found" });

  // 4) (optional) Lighthouse score via playwright + lighthouse
  // performance < 0.5 => high, < 0.9 => medium, etc.

  return { target: url, kind: "web", findings };
}

