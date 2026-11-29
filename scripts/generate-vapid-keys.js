// Paste this whole file into your browser's DevTools console (F12 -> Console) and press Enter.
// It prints a fresh VAPID key pair. Nothing is sent anywhere; keep the private key secret.
(async () => {
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("raw", k.publicKey);     // 65 bytes, uncompressed point
  const jwk = await crypto.subtle.exportKey("jwk", k.privateKey);    // jwk.d = 32-byte private key (base64url)
  console.log("VAPID_PUBLIC_KEY  (also VITE_VAPID_PUBLIC_KEY in Vercel):\n" + b64u(pub));
  console.log("VAPID_PRIVATE_KEY (Supabase secret only, never in the app):\n" + jwk.d);
})();
