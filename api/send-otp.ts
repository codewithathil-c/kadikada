import crypto from "node:crypto";
import {
  DISPOSABLE_DOMAINS,
  getMailer,
  getSupabaseAdmin,
  hashOtp,
  isValidEmail,
  parseBody,
  type ApiReq,
  type ApiRes,
} from "./_otp.js";

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = parseBody<{ email?: string }>(req);
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: "Please enter a valid email address" });

    const domain = email.split("@")[1] ?? "";
    if (DISPOSABLE_DOMAINS.has(domain)) {
      return res.status(400).json({ error: "Disposable email addresses are not allowed" });
    }

    const db = getSupabaseAdmin();

    // Check if an account with this email already exists
    const { data: existingProfile } = await db
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existingProfile) {
      return res.status(409).json({ error: "An account with this email already exists. Please log in." });
    }

    // Enforce 60-second resend cooldown
    const { data: existingOtp } = await db
      .from("email_otps")
      .select("created_at")
      .eq("email", email)
      .maybeSingle();
    if (existingOtp && Date.now() - new Date(existingOtp.created_at).getTime() < 60_000) {
      return res.status(429).json({ error: "Please wait 60 seconds before requesting another code" });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

    const { error: upsertErr } = await db.from("email_otps").upsert(
      {
        email,
        code_hash: codeHash,
        attempts: 0,
        expires_at: expiresAt,
        created_at: new Date().toISOString(),
      },
      { onConflict: "email" },
    );
    if (upsertErr) throw upsertErr;

    const mailer = getMailer();
    const from = process.env.SMTP_FROM || process.env.SMTP_USER;
    await mailer.sendMail({
      from: `Luqma <${from}>`,
      to: email,
      subject: `Your Luqma security code: ${code}`,
      text: `We received a request to confirm email verification on your Luqma account. Use this code:\n\n${code}\n\nThis code expires in 10 minutes. If you did not request it, you can safely ignore this email.`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;font-size:14px;line-height:1.6;">
          <p style="margin:0 0 16px;">We received a request to confirm <strong>email verification</strong> on your Luqma account. Use this code:</p>
          <p style="margin:0 0 16px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:24px;font-weight:700;letter-spacing:2px;color:#111827;">${code}</p>
          <p style="margin:0;color:#374151;">This code expires in 10 minutes. If you did not request it, you can safely ignore this email.</p>
        </div>
      `,
    });

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("send-otp error:", err);
    const msg = err instanceof Error ? err.message : (err as { message?: string })?.message ?? JSON.stringify(err);
    if (/Missing (SUPABASE|SMTP|OTP)/i.test(msg)) return res.status(500).json({ error: msg });
    if (/email_otps/i.test(msg)) return res.status(500).json({ error: "Database missing email_otps table (run 015_email_otp.sql)" });
    if (/Invalid login|auth|535|EAUTH/i.test(msg)) return res.status(500).json({ error: "SMTP login failed — check SMTP_USER and Gmail App Password (SMTP_PASS)" });
    return res.status(500).json({ error: `Could not send verification code: ${msg}` });
  }
}
