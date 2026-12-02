// Shared helpers for the form endpoints in /api.
// Files under api/_lib are not exposed as endpoints by Vercel.
import nodemailer from "nodemailer";

export const SITE_URL = "https://www.techexpressapp.com";
export const PHONE = "+1-732-707-1616";

// Required environment variables (Vercel → Project → Settings → Environment Variables):
//   GMAIL_USER          the Gmail address that sends every email (techexpressapp@gmail.com)
//   GMAIL_APP_PASSWORD  a Google App Password for that account (not the normal password)
// Optional:
//   BOOKING_TO          where consultation requests go (default: GMAIL_USER)
//   CONTACT_TO          where contact-form inquiries go (default: GMAIL_USER)
export function settings() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new ConfigError("GMAIL_USER and GMAIL_APP_PASSWORD must be set");
  return {
    user,
    pass: pass.replace(/\s+/g, ""), // Google shows app passwords in groups of four
    bookingTo: process.env.BOOKING_TO || user,
    contactTo: process.env.CONTACT_TO || user,
  };
}

export class ConfigError extends Error {}
export class InputError extends Error {}

let transporter;
export function mailer(cfg) {
  transporter ??= nodemailer.createTransport({
    service: "gmail",
    auth: { user: cfg.user, pass: cfg.pass },
  });
  return transporter;
}

// ---------- input handling ----------

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Single-line text: trims, collapses whitespace (blocks header injection), enforces length.
export function line(value, field, { required = false, max = 120 } = {}) {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (required && !v) throw new InputError(`Please fill in ${field}.`);
  if (v.length > max) throw new InputError(`${field} is too long (max ${max} characters).`);
  return v;
}

export function text(value, field, { required = false, max = 3000 } = {}) {
  const v = String(value ?? "").replace(/\r\n/g, "\n").trim();
  if (required && !v) throw new InputError(`Please fill in ${field}.`);
  if (v.length > max) throw new InputError(`${field} is too long (max ${max} characters).`);
  return v;
}

export function email(value) {
  const v = line(value, "your email", { required: true, max: 200 });
  if (!/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(v)) throw new InputError("Please enter a valid email address.");
  return v;
}

// Names appear in the confirmation email, so keep them plain: no links or markup.
export function personName(value) {
  const v = line(value, "your name", { required: true, max: 80 });
  if (/https?:|www\.|[<>]/i.test(v)) throw new InputError("Please enter just your name.");
  return v;
}

// ---------- request plumbing ----------

// Simple per-instance rate limit: at most 5 submissions per IP per 10 minutes.
const hits = new Map();
export function rateLimited(req) {
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

export async function handle(req, res, work) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    if (body._honey) return res.status(200).json({ ok: true }); // bot filled the hidden field
    if (rateLimited(req)) return res.status(429).json({ ok: false, error: "Too many requests. Please try again in a few minutes." });
    await work(body, settings());
    return res.status(200).json({ ok: true });
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ ok: false, error: err.message });
    console.error(err);
    return res.status(500).json({ ok: false, error: "Could not send your message." });
  }
}

// ---------- email layout ----------

export function detailsTable(rows) {
  const tr = rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="padding:8px 12px;border:1px solid #E2E8F0;background:#F6F8FB;font-weight:600;color:#0B1F3A;white-space:nowrap;vertical-align:top">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #E2E8F0;white-space:pre-wrap">${escapeHtml(v)}</td></tr>`)
    .join("");
  return `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;color:#1E293B">${tr}</table>`;
}

export function detailsText(rows) {
  return rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
}

// Branded wrapper for emails sent to visitors. `bodyHtml` must already be escaped.
export function branded(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#F6F8FB;font-family:Arial,Helvetica,sans-serif;color:#1E293B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F8FB;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0">
<tr><td style="background:#0B1F3A;padding:22px 28px;font-size:22px;font-weight:800;color:#ffffff">Tech<span style="color:#14B8A6">Express</span></td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 16px;font-size:20px;color:#0B1F3A">${escapeHtml(title)}</h1>
${bodyHtml}
<p style="margin:24px 0 0">Best regards,<br><strong>Tech Express</strong><br>
<a href="${SITE_URL}" style="color:#0E9384">${SITE_URL.replace("https://", "")}</a> · ${PHONE}</p>
</td></tr></table>
<p style="font-size:12px;color:#64748B;margin:14px 0 0">You're receiving this because you submitted a form on techexpressapp.com.</p>
</td></tr></table></body></html>`;
}
