import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.QA_URL || "http://localhost:3000";
const ROUTES = ["/", "/talento", "/proyectos", "/publicar", "/api/projects", "/api/specialists"];
const EXPECTED_IMAGES = [
  "hero-especialista-estudio.webp",
  "talento-camila-morales.webp",
  "talento-mateo-roldan.webp",
  "talento-sofia-vera.webp",
  "talento-diego-salvatierra.webp",
  "caso-fintech-santiago.webp",
  "caso-logistica-lima.webp",
  "caso-salud-guadalajara.webp",
];

let failures = 0;

console.log(`Verificando servidor Oficio en ${BASE_URL}...\n`);

for (const route of ROUTES) {
  try {
    const res = await fetch(`${BASE_URL}${route}`);
    if (!res.ok) {
      console.error(`  ✗ GET ${route} -> HTTP ${res.status}`);
      failures += 1;
    } else {
      console.log(`  ✓ GET ${route} -> HTTP ${res.status}`);
    }
  } catch (err) {
    console.error(`  ✗ GET ${route} -> Error de conexión (${err.message})`);
    failures += 1;
  }
}

for (const img of EXPECTED_IMAGES) {
  const localPath = path.join(process.cwd(), "public", "images", img);
  const exists = fs.existsSync(localPath) && fs.statSync(localPath).size > 1000;
  if (!exists) {
    console.error(`  ✗ Falta activo local: public/images/${img}`);
    failures += 1;
    continue;
  }
  try {
    const res = await fetch(`${BASE_URL}/images/${img}`);
    if (!res.ok) {
      console.error(`  ✗ GET /images/${img} -> HTTP ${res.status}`);
      failures += 1;
    } else {
      console.log(`  ✓ Imagen servida: /images/${img}`);
    }
  } catch (err) {
    console.error(`  ✗ GET /images/${img} -> ${err.message}`);
    failures += 1;
  }
}

try {
  const postRes = await fetch(`${BASE_URL}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Verificación automática de hitos",
      company: "QA Oficio",
      city: "La Paz",
      discipline: "ingenieria",
      description: "Prueba automatizada del endpoint de publicación por hitos.",
      milestones: [{ title: "Hito de prueba", days: 5, amount: 500 }],
    }),
  });
  if (postRes.status === 201) {
    console.log("  ✓ POST /api/projects -> HTTP 201 Created");
  } else {
    console.error(`  ✗ POST /api/projects -> HTTP ${postRes.status}`);
    failures += 1;
  }
} catch (err) {
  console.error(`  ✗ POST /api/projects -> ${err.message}`);
  failures += 1;
}

if (failures > 0) {
  console.error(`\nVerificación terminada con ${failures} fallo(s). Asegúrate de tener \`npm run dev\` activo.`);
  process.exit(1);
}

console.log("\n✓ Verificación integral de rutas, APIs e imágenes aprobada sin errores.");
