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
      subject: `${code} is your Luqma verification code`,
      text: `Your Luqma verification code is ${code}. It expires in 10 minutes. Do not share this code with anyone.`,
      html: `
        <div style="font-family:Poppins,Arial,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #f0e6e0;border-radius:16px;">
          <h2 style="margin:0 0 8px;color:#18181b;">Verify your email</h2>
          <p style="margin:0 0 20px;color:#52525b;font-size:14px;">Enter this 6-digit code to finish creating your Luqma account:</p>
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;background:#fff3f0;color:#e84225;border-radius:12px;">
            ${code}
          </div>
          <p style="margin:20px 0 0;color:#71717a;font-size:12px;">This code expires in 10 minutes. If you didn't request it, you can ignore this email.</p>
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
