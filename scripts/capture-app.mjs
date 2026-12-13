// Captura o Início e uma tela de cada modo em 360 e 1440 px usando as contas fictícias da demo local.
// Uso: node scripts/capture-app.mjs <prefixo> [origem]  (exige DEMO_MODE=true em desenvolvimento)
import { chromium } from "playwright";
const [prefix = "depois", origin = "http://localhost:3000"] = process.argv.slice(2);
const plan = [
  { profile: "demo-trabalhador", tag: "trabalhar", pages: ["/conta", "/vagas"] },
  { profile: "demo-contratante", tag: "contratar", pages: ["/conta", "/vagas/minhas"] },
];
const browser = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });
for (const { profile, tag, pages } of plan) {
  for (const width of [360, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width === 360 ? 780 : 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto(`${origin}/dev/demo`, { waitUntil: "networkidle", timeout: 120000 });
    await Promise.all([page.waitForURL(/\/conta/, { timeout: 120000 }), page.locator(`form:has(input[value="${profile}"]) button`).click()]);
    for (const path of pages) {
      await page.goto(`${origin}${path}`, { waitUntil: "networkidle", timeout: 120000 });
      const name = `${prefix}-${tag}${path.replaceAll("/", "-")}-${width}.png`;
      await page.screenshot({ path: `docs/capturas/renovacao-b/${name}`, fullPage: true });
      const h1 = await page.locator("h1").count();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      const current = await page.locator('.bottomNav a[aria-current="page"], .railList a[aria-current="page"]').allInnerTexts();
      console.log(`${name}: h1=${h1} scrollHorizontal=${overflow} navAtivo=${JSON.stringify(current)}`);
    }
    await context.close();
  }
}
await browser.close();
