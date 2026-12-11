// Captura a home em 360 e 1440 px para comparação visual (Recorte A).
// Uso: node scripts/capture-home.mjs <prefixo> [url]
import { chromium } from "playwright";
const [prefix = "depois", url = "http://127.0.0.1:3000/"] = process.argv.slice(2);
const browser = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });
for (const width of [360, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: width === 360 ? 780 : 900 }, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `docs/capturas/renovacao-a/${prefix}-${width}.png`, fullPage: true });
  const h1 = await page.locator("h1").count();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  console.log(`${prefix}-${width}: h1=${h1} scrollHorizontal=${overflow}`);
  await page.close();
}
await browser.close();
