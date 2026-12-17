import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.QA_URL || "http://localhost:3000";
const ROUTES = [
  { slug: "home", path: "/" },
  { slug: "talento", path: "/talento" },
  { slug: "proyectos", path: "/proyectos" },
  { slug: "publicar", path: "/publicar" },
];

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];

const outDir = path.join(process.cwd(), "qa-screenshots");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const criticalFindings = [];
const improvements = [];

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
    const consoleErrors = [];
    const failedResponses = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });

    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: "networkidle" });
    await page.screenshot({
      path: path.join(outDir, `qa-${route.slug}-${vp.name}.png`),
      fullPage: true,
    });

    const domMetrics = await page.evaluate(() => {
      const overflowX = document.documentElement.scrollWidth > window.innerWidth;
      const imgs = [...document.querySelectorAll("img")].map((img) => {
        const rect = img.getBoundingClientRect();
        const style = getComputedStyle(img);
        const broken = img.complete && img.naturalWidth === 0;
        const badAlt = !img.alt || /^(imagen|image|foto|photo|placeholder)$/i.test(img.alt.trim());
        const natRatio = img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0;
        const renRatio = rect.height ? rect.width / rect.height : 0;
        const distorted = !broken && style.objectFit === "fill" && Math.abs(natRatio - renRatio) > 0.25;
        return { src: img.getAttribute("src"), broken, badAlt, distorted };
      });

      const smallTargets = [...document.querySelectorAll("a, button")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return style.visibility !== "hidden" && r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44);
        })
        .map((el) => ({
          text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 32),
          w: Math.round(el.getBoundingClientRect().width),
          h: Math.round(el.getBoundingClientRect().height),
        }));

      return { overflowX, imgs, smallTargets };
    });

    // Foco por teclado (Tab)
    await page.keyboard.press("Tab");
    const focusInfo = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return { tag: null, outlineWidth: "0px" };
      const st = getComputedStyle(el);
      return { tag: el.tagName, outlineWidth: st.outlineWidth, outlineStyle: st.outlineStyle };
    });

    // Prueba rápida de tema oscuro en desktop
    if (vp.name === "desktop" && route.slug === "home") {
      const themeBtn = page.locator(".header-actions .btn-theme");
      if (await themeBtn.count()) {
        await themeBtn.click();
        await page.waitForTimeout(250);
        await page.screenshot({
          path: path.join(outDir, `qa-${route.slug}-${vp.name}-dark.png`),
          fullPage: true,
        });
      }
    }

    // Verificación de prefers-reduced-motion
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload({ waitUntil: "networkidle" });
    const hiddenOnReducedMotion = await page.evaluate(() =>
      [...document.querySelectorAll("section, main, h1")].filter(
        (el) => getComputedStyle(el).opacity === "0"
      ).length
    );

    const tag = `${route.path} [${vp.name}]`;
    if (consoleErrors.length) criticalFindings.push(`${tag}: console/page errors -> ${consoleErrors.join(" | ")}`);
    if (failedResponses.length) criticalFindings.push(`${tag}: HTTP >= 400 -> ${failedResponses.join(" | ")}`);
    if (domMetrics.overflowX) criticalFindings.push(`${tag}: overflow horizontal detectado`);
    if (domMetrics.imgs.some((i) => i.broken)) criticalFindings.push(`${tag}: imágenes rotas detectadas`);
    if (domMetrics.imgs.some((i) => i.badAlt)) improvements.push(`${tag}: alt genérico o vacío en imagen`);
    if (domMetrics.imgs.some((i) => i.distorted)) criticalFindings.push(`${tag}: distorsión de aspecto en imagen`);
    if (hiddenOnReducedMotion > 0) criticalFindings.push(`${tag}: ${hiddenOnReducedMotion} bloques ocultos con reduced-motion`);
    if (vp.name === "mobile" && domMetrics.smallTargets.length > 0) {
      improvements.push(`${tag}: ${domMetrics.smallTargets.length} controles < 44x44px`);
    }

    console.log(`✓ Auditado ${tag} | imgs:${domMetrics.imgs.length} | tabFocus:${focusInfo.tag} | reducedHidden:${hiddenOnReducedMotion}`);
    await page.close();
  }
}

await browser.close();

console.log("\n=== RESUMEN QA VISUAL PLAYWRIGHT ===");
console.log(`Capturas guardadas en: ${outDir}`);
console.log(`Críticos: ${criticalFindings.length}`);
criticalFindings.forEach((c) => console.error(`  [CRÍTICO] ${c}`));
console.log(`Mejoras: ${improvements.length}`);
improvements.forEach((m) => console.warn(`  [MEJORA] ${m}`));

if (criticalFindings.length > 0) {
  process.exit(1);
}
