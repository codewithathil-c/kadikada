// Regenerates every PWA icon + iOS splash image. Run: node scripts/make-icons.cjs   (needs playwright + an emoji font)
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const out = path.join(__dirname, "..", "public");
const ORANGE = "#e8590c", CREAM = "#fffaf5";
const logoDataUri = `data:image/png;base64,${fs.readFileSync(path.join(out, "logo.png")).toString("base64")}`;

const iconHtml = (size, { rounded, emojiScale, bg }) => `<html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;background:${bg};${rounded ? `border-radius:${size * 0.22}px;` : ""}display:flex;align-items:center;justify-content:center;font-size:${size * emojiScale}px;line-height:1;font-family:'Noto Color Emoji',sans-serif">🍠</div></body></html>`;

const badgeHtml = (size) => `<html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;font-size:${size * 0.7}px;line-height:1;font-family:'Noto Color Emoji',sans-serif;filter:brightness(0) invert(1)">🍠</div></body></html>`;

const splashHtml = (w, h, dpr) => `<html><body style="margin:0;background:${CREAM}">
<div style="width:${w / dpr}px;height:${h / dpr}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-family:'Inter','Helvetica Neue',Arial,sans-serif">
<img src="${logoDataUri}" style="width:112px;height:112px;object-fit:contain" />
<div style="font-size:38px;font-weight:800;color:${ORANGE};letter-spacing:-0.5px">لُقْمَة</div>
<div style="font-size:15px;color:#6b625c">Evening snacks from home kitchens</div></div></body></html>`;

const splashes = [[1290, 2796, 3], [1179, 2556, 3], [1284, 2778, 3], [1170, 2532, 3], [1125, 2436, 3], [828, 1792, 2], [1242, 2688, 3], [1242, 2208, 3], [750, 1334, 2]];

(async () => {
  const b = await chromium.launch();
  const shot = async (html, w, h, file, transparent, dpr = 1) => {
    const ctx = await b.newContext({ viewport: { width: Math.round(w / dpr), height: Math.round(h / dpr) }, deviceScaleFactor: dpr });
    const p = await ctx.newPage(); await p.setContent(html); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, file), omitBackground: transparent }); await ctx.close();
  };
  for (const s of [192, 512]) await shot(iconHtml(s, { rounded: true, emojiScale: 0.62, bg: ORANGE }), s, s, `icon-${s}.png`, true);
  await shot(iconHtml(512, { rounded: false, emojiScale: 0.5, bg: ORANGE }), 512, 512, "icon-maskable-512.png", false);   // emoji kept inside the 80% safe zone
  await shot(iconHtml(180, { rounded: false, emojiScale: 0.62, bg: ORANGE }), 180, 180, "apple-touch-icon.png", false);   // iOS rounds it itself
  await shot(iconHtml(48, { rounded: true, emojiScale: 0.62, bg: ORANGE }), 48, 48, "favicon-48.png", true);
  await shot(badgeHtml(96), 96, 96, "badge-96.png", true);                                                                // monochrome status-bar icon
  for (const [w, h, d] of splashes) await shot(splashHtml(w, h, d), w, h, `splash/splash-${w}x${h}.png`, false, d);
  await b.close();
  console.log("icons done");
})();
