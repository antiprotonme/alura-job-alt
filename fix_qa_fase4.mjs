import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const usesSrc = fs.existsSync(path.join(root, "src", "app"));
const globalsPath = path.join(root, usesSrc ? "src" : "", "app", "globals.css");

if (!fs.existsSync(globalsPath)) {
  console.error("No se encontró app/globals.css.");
  process.exit(1);
}

const MARKER = "/* === FIX QA MOBILE 44x44px === */";
const FIX_CSS = `
${MARKER}
.intent-tab {
  min-height: 44px;
  min-width: 44px;
}

.escrow-link {
  min-height: 44px;
  min-width: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.modal-close {
  min-width: 44px;
  min-height: 44px;
}

.modal-backdrop {
  visibility: hidden;
}

.modal-backdrop.is-open {
  visibility: visible;
}
`;

const current = fs.readFileSync(globalsPath, "utf8");
const idx = current.indexOf(MARKER);
const base = idx >= 0 ? current.slice(0, idx).trimEnd() : current.trimEnd();
fs.writeFileSync(globalsPath, base + "\n" + FIX_CSS, "utf8");

console.log(`✓ ${path.relative(root, globalsPath)} actualizado (44x44px en móvil y visibility en modal cerrado).`);
console.log("Ejecuta ahora `npm run qa:playwright` para confirmar 0 críticos y 0 mejoras.");