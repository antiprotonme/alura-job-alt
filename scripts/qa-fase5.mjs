import { chromium } from "playwright";

const BASE_URL = process.env.QA_BASE_URL || "http://localhost:3000";
const ROUTES = ["/", "/acceso", "/proyectos", "/publicar", "/panel/especialista", "/panel/cliente", "/admin"];
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

async function run() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  let failures = 0;

  try {
    for (const theme of ["light", "dark"]) {
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const page = await context.newPage();

        await page.addInitScript((t) => {
          window.localStorage.setItem("oficio_theme", t);
          document.documentElement.setAttribute("data-theme", t);
        }, theme);

        for (const route of ROUTES) {
          const errors = [];
          const onPageError = (e) => errors.push(e.message);
          page.on("pageerror", onPageError);

          const res = await page.goto(BASE_URL + route, { waitUntil: "load", timeout: 30000 });
          await page.waitForTimeout(450);

          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth + 2
          );
          const brokenImgs = await page.evaluate(() =>
            Array.from(document.querySelectorAll("img"))
              .filter((img) => !img.complete || img.naturalWidth === 0)
              .map((img) => img.getAttribute("src"))
          );

          page.off("pageerror", onPageError);

          const okStatus = res && res.status() < 400;
          if (!okStatus || overflow || brokenImgs.length > 0 || errors.length > 0) {
            failures++;
            console.error(
              `[FAIL] ${theme} ${vp.name} ${route} | status=${res?.status()} overflow=${overflow} brokenImgs=${brokenImgs.length} errors=${errors.join("; ")}`
            );
          } else {
            console.log(`[OK]   ${theme.padEnd(5)} ${vp.name.padEnd(7)} ${route}`);
          }
        }
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  if (failures > 0) {
    console.error(`\nQA Fase 5 finalizó con ${failures} fallo(s).`);
    process.exit(1);
  }
  console.log("\nQA Fase 5 completado: 0 errores, 0 overflow y 0 imágenes rotas en Light y Dark.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
