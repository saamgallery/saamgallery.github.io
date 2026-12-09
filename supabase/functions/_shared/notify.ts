// ============================================================
//  Emails to the gallery, sent through Resend (resend.com).
//
//  Secrets: RESEND_API_KEY, and optionally NOTIFY_FROM (a sender on a
//  domain verified in Resend; default notifications@saam.gallery) and
//  GALLERY_EMAIL (default hello@saam.gallery). Without a key nothing is
//  sent and notifyGallery answers false: callers keep their own record.
// ============================================================

export async function notifyGallery(env: number, subject: string, body: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY") ?? "";
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("NOTIFY_FROM") || "SAAM <notifications@saam.gallery>",
        to: [Deno.env.get("GALLERY_EMAIL") || "hello@saam.gallery"],
        subject: (env === 1 ? "" : "[staging] ") + subject,
        text: body,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
