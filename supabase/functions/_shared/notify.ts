// ============================================================
//  Emails to the gallery and to artists, sent from the gallery's Google Workspace
//  mailbox over SMTP: smtp.gmail.com on port 465 (edge functions
//  can't use ports 25 or 587).
//
//  Secrets:
//    SMTP_USER      the Workspace address that signs in, e.g.
//                   notifications@saam.gallery
//    SMTP_PASS      an app password for that address (Google account
//                   → Security → 2-Step Verification → App passwords)
//    NOTIFY_FROM    optional; default "SAAM <SMTP_USER>". Gmail sends
//                   only from SMTP_USER or one of its "Send mail as"
//                   aliases.
//    GALLERY_EMAIL  optional; who is told, default hello@saam.gallery
//
//  Without SMTP_USER and SMTP_PASS nothing is sent and notifyGallery
//  answers false: callers keep their own record either way.
// ============================================================

import nodemailer from "npm:nodemailer@6";

// deno-lint-ignore no-explicit-any
let transport: any = null;

function mailer() {
  const user = Deno.env.get("SMTP_USER") ?? "";
  const pass = Deno.env.get("SMTP_PASS") ?? "";
  if (!user || !pass) return null;
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
  return transport;
}

// One plain-text email from the gallery's mailbox. False when it
// couldn't be sent (or SMTP isn't set up).
export async function sendEmail(
  env: number, to: string, subject: string, body: string, replyTo?: string,
): Promise<boolean> {
  const smtp = mailer();
  if (!smtp) return false;
  try {
    await smtp.sendMail({
      from: Deno.env.get("NOTIFY_FROM") || `SAAM <${Deno.env.get("SMTP_USER")}>`,
      to,
      subject: (env === 1 ? "" : "[staging] ") + subject,
      text: body,
      ...(replyTo ? { replyTo } : {}),
    });
    return true;
  } catch (e) {
    console.error("email failed:", e instanceof Error ? e.message : e);
    return false;
  }
}

export function notifyGallery(
  env: number, subject: string, body: string, replyTo?: string,
): Promise<boolean> {
  return sendEmail(env, Deno.env.get("GALLERY_EMAIL") || "hello@saam.gallery", subject, body, replyTo);
}
