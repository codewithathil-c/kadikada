import {
  checkVerifyToken,
  getSupabaseAdmin,
  hashOtp,
  isValidEmail,
  parseBody,
  safeHashEqual,
  signVerifyToken,
  type ApiReq,
  type ApiRes,
} from "./_otp.js";

export default async function handler(req: ApiReq, res: ApiRes) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const body = parseBody<{
      email?: string;
      otp?: string;
      verifyToken?: string;
      checkOnly?: boolean;
      password?: string;
      name?: string;
    }>(req);

    const email = String(body.email ?? "").trim().toLowerCase();
    const otp = String(body.otp ?? "").trim();
    const verifyToken = String(body.verifyToken ?? "").trim();
    const checkOnly = Boolean(body.checkOnly);
    const password = String(body.password ?? "");
    const name = String(body.name ?? "").trim().slice(0, 80);

    if (!isValidEmail(email)) return res.status(400).json({ error: "Invalid email address" });

    const db = getSupabaseAdmin();

    // Step A: Verify 6-digit OTP and issue a short-lived signed verifyToken
    if (checkOnly || !verifyToken) {
      if (!/^\d{6}$/.test(otp)) return res.status(400).json({ error: "Enter the 6-digit verification code" });

      const { data: row, error: fetchErr } = await db
        .from("email_otps")
        .select("*")
        .eq("email", email)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!row) return res.status(400).json({ error: "No verification code found. Please request a new one." });
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await db.from("email_otps").delete().eq("email", email);
        return res.status(400).json({ error: "Verification code expired. Please request a new one." });
      }
      if (row.attempts >= 5) {
        await db.from("email_otps").delete().eq("email", email);
        return res.status(429).json({ error: "Too many incorrect attempts. Please request a new code." });
      }

      const expectedHash = hashOtp(email, otp);
      if (!safeHashEqual(row.code_hash, expectedHash)) {
        await db.from("email_otps").update({ attempts: row.attempts + 1 }).eq("email", email);
        return res.status(400).json({ error: "Incorrect verification code" });
      }

      await db.from("email_otps").delete().eq("email", email);
      const token = signVerifyToken(email);
      if (checkOnly) return res.status(200).json({ ok: true, verifyToken: token });
    } else {
      // Step B: Create account using the verified token
      if (!checkVerifyToken(email, verifyToken)) {
        return res.status(400).json({ error: "Email verification expired. Please verify your email again." });
      }
    }

    if (password.length < 6) return res.status(400).json({ error: "Password must be at least 6 characters" });

    const { error: createErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      ...(name ? { user_metadata: { name } } : {}),
    });

    if (createErr) {
      if (/already/i.test(createErr.message)) {
        return res.status(409).json({ error: "An account with this email already exists. Please log in." });
      }
      throw createErr;
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("verify-otp error:", err);
    const msg = err instanceof Error ? err.message : (err as { message?: string })?.message ?? JSON.stringify(err);
    if (/Missing (SUPABASE|SMTP|OTP)/i.test(msg)) return res.status(500).json({ error: msg });
    return res.status(500).json({ error: `Could not verify code: ${msg}` });
  }
}
