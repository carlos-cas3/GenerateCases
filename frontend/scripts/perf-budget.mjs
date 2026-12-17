#!/usr/bin/env node
/*
 * Presupuesto de rendimiento del frontend.
 *
 * Lee `dist/` (tras `npm run build`), calcula el peso real de cada archivo (crudo, gzip y
 * brotli) y reconstruye qué descarga el navegador al abrir «/»: el script de entrada de
 * `index.html`, sus `modulepreload` y los imports estáticos que cuelgan de ellos (los
 * `import("./chunk.js")` dinámicos NO cuentan: esos son rutas lazy).
 *
 * Falla (exit 1) si la carga inicial o algún chunk lazy superan los presupuestos de abajo.
 * Sin dependencias: solo Node. Uso: node scripts/perf-budget.mjs [carpeta-dist]
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.resolve(root, process.argv[2] ?? "dist");
const assetsDir = path.join(distDir, "assets");

const KB = 1024;
const round = (n) => Math.round((n / KB) * 10) / 10;

/**
 * Presupuestos en kB gzip (Vercel sirve brotli a navegadores modernos, aún más ligero;
 * se presupuesta con gzip para cubrir el peor caso).
 * - initialJsGzipKb: JS descargado al abrir «/» (medido: ~219 kB; React 95 + MUI 112 + app 10).
 * - lazyChunkGzipKb: el chunk diferido más pesado (medido: 149 kB, cytoscape en «Resultados»).
 */
const BUDGETS = {
    initialJsGzipKb: 250,
    lazyChunkGzipKb: 200,
};

const sizes = (file) => {
    const buf = fs.readFileSync(path.join(assetsDir, file));
    return {
        raw: buf.length,
        gzip: zlib.gzipSync(buf, { level: 9 }).length,
        brotli: zlib.brotliCompressSync(buf, {
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
        }).length,
    };
};

/** Imports estáticos de un chunk: `from"./x.js"` y `import"./x.js"`. Los dinámicos usan `import(...)` y se ignoran. */
const staticImports = (file) => {
    const code = fs.readFileSync(path.join(assetsDir, file), "utf8");
    const found = new Set();
    for (const m of code.matchAll(/from\s*["']\.\/([^"']+\.js)["']/g)) found.add(m[1]);
    for (const m of code.matchAll(/import\s*["']\.\/([^"']+\.js)["']/g)) found.add(m[1]);
    return [...found];
};

if (!fs.existsSync(path.join(distDir, "index.html"))) {
    console.error(`No existe ${path.join(distDir, "index.html")}. Ejecuta antes: npm run build`);
    process.exit(2);
}

const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
const refsInHtml = [...html.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map((m) => m[1]);
const initial = new Set(refsInHtml.filter((f) => f.endsWith(".js")));
const queue = [...initial];
while (queue.length) {
    for (const dep of staticImports(queue.shift())) {
        if (!initial.has(dep)) {
            initial.add(dep);
            queue.push(dep);
        }
    }
}

const files = fs.readdirSync(assetsDir).filter((f) => /\.(js|css)$/.test(f));
const table = files
    .map((f) => ({ file: f, ...sizes(f), initial: initial.has(f) }))
    .sort((a, b) => b.gzip - a.gzip);

const row = (r) =>
    `${r.initial ? "●" : " "} ${r.file.padEnd(40)} ${String(round(r.raw)).padStart(8)} ${String(round(r.gzip)).padStart(8)} ${String(round(r.brotli)).padStart(8)}`;

console.log("\nCarga inicial de «/» (●) y chunks diferidos — kB\n");
console.log(`  ${"archivo".padEnd(40)} ${"crudo".padStart(8)} ${"gzip".padStart(8)} ${"brotli".padStart(8)}`);
for (const r of table) console.log(row(r));

const initJs = table.filter((r) => r.initial && r.file.endsWith(".js"));
const initCss = table.filter((r) => r.initial && r.file.endsWith(".css"));
const lazyJs = table.filter((r) => !r.initial && r.file.endsWith(".js"));
const sum = (list, key) => list.reduce((acc, r) => acc + r[key], 0);

const total = {
    files: initJs.length,
    raw: round(sum(initJs, "raw")),
    gzip: round(sum(initJs, "gzip")),
    brotli: round(sum(initJs, "brotli")),
};
const heaviestLazy = lazyJs[0];

console.log(
    `\nTOTAL inicial: ${total.files} archivos JS, ${total.raw} kB crudo / ${total.gzip} kB gzip / ${total.brotli} kB brotli` +
        (initCss.length ? `  (+ ${round(sum(initCss, "gzip"))} kB gzip de CSS bloqueante)` : "  (sin CSS bloqueante: los estilos los inyecta Emotion desde el JS)"),
);
console.log(
    `Chunk diferido más pesado: ${heaviestLazy.file} — ${round(heaviestLazy.gzip)} kB gzip (se descarga solo al entrar a su ruta)`,
);
console.log(
    `\nPresupuesto: inicial ≤ ${BUDGETS.initialJsGzipKb} kB gzip · chunk lazy ≤ ${BUDGETS.lazyChunkGzipKb} kB gzip\n`,
);

const problems = [];
if (total.gzip > BUDGETS.initialJsGzipKb) {
    problems.push(`carga inicial ${total.gzip} kB gzip > ${BUDGETS.initialJsGzipKb} kB`);
}
if (round(heaviestLazy.gzip) > BUDGETS.lazyChunkGzipKb) {
    problems.push(`chunk lazy ${heaviestLazy.file} ${round(heaviestLazy.gzip)} kB gzip > ${BUDGETS.lazyChunkGzipKb} kB`);
}

if (problems.length) {
    console.error("PRESUPUESTO EXCEDIDO: " + problems.join("; "));
    process.exit(1);
}
console.log("Dentro del presupuesto.");
