/* Modelo y piezas comunes de los prototipos. Sin dependencias ni red. */
const PROPUESTAS = [["index.html", "Resumen"], ["1-radial.html", "1. Radial completo"], ["2-lectura.html", "2. Lectura continua"], ["3-mapa.html", "3. Mapa de cobertura"], ["4-revision.html", "4. Mesa de revisión"]];
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const dec = (n) => n.toFixed(2).replace(".", ",");

const gi = Math.min(Math.max(parseInt(new URLSearchParams(location.search).get("g")) || 0, 0), DATOS.length - 1);
const G = DATOS[gi];
const M = new Map();
for (const [tipo, lista] of [["hu", G.hu], ["cl", G.cl], ["rf", G.rf], ["cp", G.cp]]) for (const x of lista) M.set(x.code, Object.assign(x, { tipo }));
for (const h of G.hu) h.actor = cap((h.rol || "Sin actor").toLowerCase());
for (const r of G.rf) {
  r.cp = G.cp.filter((c) => c.rf.includes(r.code)).map((c) => c.code);
  const h = M.get(r.hu[0]);
  r.actor = h ? h.actor : "Sin actor";
  // Enunciado corto: sin «El sistema debe» y, si es una capacidad del actor, solo la acción.
  const rol = (h?.rol || "").toLowerCase();
  let t = r.texto.replace(/^El sistema debe /, "").replace(/\.$/, "");
  const m = t.match(/^permitir (?:al|a la|a los|a las) /);
  if (m && rol && t.slice(m[0].length).toLowerCase().startsWith(rol)) t = t.slice(m[0].length + rol.length).replace(/^e?s /, "").trim();
  r.corto = cap(t);
}
const SIN = G.rf.filter((r) => !r.cp.length);
const DUDA = G.hu.filter((h) => h.cls === "requiere_aclaracion");
const AVISO = G.hu.filter((h) => h.val === "valid_with_warnings");
const porque = (r) => (r.fuera ? "El clustering (P4) no lo asignó a ningún clúster, así que no llegó a la generación de casos." : "La generación terminó sin casos para este requisito.");

/** Agrupa los RF por clúster, actor o historia. */
function grupos(por) {
  if (por === "cluster") {
    const g = G.cl.map((c) => ({ id: c.code, nombre: c.code, breve: c.code.replace(/\D+/, "C"), rf: c.rf.map((x) => M.get(x)) }));
    const f = G.rf.filter((r) => !r.cl);
    return f.length ? [...g, { id: "fuera", nombre: "Sin clúster", breve: "Sin", rf: f, fuera: true }] : g;
  }
  const m = new Map();
  for (const r of G.rf) {
    const k = por === "actor" ? r.actor : r.hu[0] || "Sin historia";
    if (!m.has(k)) m.set(k, { id: k, nombre: k, breve: por === "actor" ? k.split(" ")[0] : k.slice(3), rf: [] });
    m.get(k).rf.push(r);
  }
  return [...m.values()];
}
const OPC = [...(G.agrupada ? [["cluster", "Clúster"]] : []), ["actor", "Actor"], ["historia", "Historia"]];
const seg = (id, ops, val) => `<span class="seg" id="${id}" role="group">${ops.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join("")}</span>`;
function onSeg(id, fn) {
  $("#" + id).onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    for (const x of $$("button", $("#" + id))) x.setAttribute("aria-pressed", x === b);
    fn(b.dataset.v);
  };
}
/** Todo lo conectado con un artefacto, hacia arriba y hacia abajo. */
function cadena(code) {
  const x = M.get(code), s = new Set([code]);
  if (!x) return s;
  const rfs = x.tipo === "rf" ? [code] : x.rf;
  for (const c of rfs) {
    const r = M.get(c);
    s.add(c); r.hu.forEach((h) => s.add(h)); if (r.cl) s.add(r.cl);
    if (x.tipo !== "cp") r.cp.forEach((p) => s.add(p));
  }
  return s;
}

/* ---------- Fragmentos ---------- */
function kv(o) {
  if (o === null || o === undefined || o === "") return "—";
  if (Array.isArray(o)) return o.map(kv).join(", ");
  if (typeof o === "object") return `<dl class="kv">${Object.entries(o).filter(([, v]) => v !== null).map(([k, v]) => `<dt>${esc(cap(k.replace(/_/g, " ")))}</dt><dd>${kv(v)}</dd>`).join("")}</dl>`;
  return esc(o === true ? "Sí" : o === false ? "No" : o);
}
function cuerpoCaso(c, conRf = true) {
  const d = c.datos || {};
  return `<div class="cuerpo">${c.objetivo ? `<p>${esc(c.objetivo)}</p>` : ""}
  ${c.pre.length ? `<h4>Antes de empezar</h4><ul>${c.pre.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
  ${d.inputs && Object.keys(d.inputs).length ? `<h4>Datos de prueba</h4>${kv(d.inputs)}` : ""}${d.notes ? `<p class="mut">${esc(d.notes)}</p>` : ""}
  <h4>Pasos</h4><ol class="pasos">${c.pasos.map(([a, e]) => `<li>${esc(a)}${e ? `<small>${esc(e)}</small>` : ""}</li>`).join("")}</ol>
  ${c.esperado ? `<h4>Resultado esperado</h4><p>${esc(c.esperado)}</p>` : ""}
  ${conRf && c.rf.length > 1 ? `<h4>Verifica ${c.rf.length} requisitos</h4><p>${c.rf.map((r) => `<button class="lnk" data-ir="${r}">${r}</button>`).join(", ")}</p>` : ""}</div>`;
}
const caso = (code, abierto) => {
  const c = M.get(code);
  return `<details class="caso" data-c="${code}"${abierto ? " open" : ""}><summary><span class="cod">${code}</span><span>${esc(c.titulo)}</span><span class="mut">${pl(c.pasos.length, "paso", "pasos")}</span></summary>${cuerpoCaso(c)}</details>`;
};
const etiquetaHU = (h) => (h.cls === "requiere_aclaracion" ? `<span class="tag w">Requiere aclaración</span>` : h.val === "valid_with_warnings" ? `<span class="tag">Con avisos</span>` : "");
const filaRF = (code) => {
  const r = M.get(code);
  return `<button class="fila" data-ir="${code}"><span class="cod">${code}</span><span>${esc(r.corto)}</span>${r.cp.length ? `<span class="mut">${r.cp.length} CP</span>` : `<span class="tag w">Sin casos</span>`}</button>`;
};
const TIPO = { hu: "Historia de usuario", rf: "Requisito funcional", cp: "Caso de prueba", cl: "Clúster" };

/** Detalle completo: la cadena entera del artefacto, sin tener que saltar de nodo en nodo. */
function detalle(code) {
  const x = M.get(code);
  const top = `<div class="top"><span>${TIPO[x.tipo]}</span><span class="cod">${code}</span><button class="x" data-cerrar aria-label="Cerrar detalle">×</button></div>`;
  const origen = (codes) => codes.map((c) => { const h = M.get(c); return `<p style="font-size:14px"><button class="lnk" data-ir="${c}">${c}</button> ${esc(h.texto)} ${etiquetaHU(h)}</p>`; }).join("");
  if (x.tipo === "rf") return `${top}<h2>${esc(x.texto)}</h2>${x.cp.length ? "" : `<p class="aviso"><b>Sin casos de prueba.</b> ${porque(x)}</p>`}
    <h3>Historia de origen</h3>${origen(x.hu)}
    ${x.cp.length ? `<h3>${pl(x.cp.length, "caso lo verifica", "casos lo verifican")}</h3>${x.cp.map((c) => caso(c)).join("")}` : ""}
    ${x.cl ? `<h3>Agrupado con</h3><p style="font-size:14px"><button class="lnk" data-ir="${x.cl}">${x.cl}</button>, similitud con el centroide ${dec(x.sim)}</p>${M.get(x.cl).rf.filter((r) => r !== code).map(filaRF).join("")}` : ""}`;
  if (x.tipo === "cp") return `${top}<h2>${esc(x.titulo)}</h2>${cuerpoCaso(x, false)}<h3>Verifica</h3>${x.rf.map(filaRF).join("")}<h3>Historia de origen</h3>${origen([...new Set(x.rf.flatMap((r) => M.get(r).hu))])}`;
  if (x.tipo === "hu") return `${top}<h2>${esc(x.texto)}</h2><p>${etiquetaHU(x)}</p>${x.dudas.length ? `<h3>Preguntas por aclarar</h3><ul style="margin:0;padding-left:18px;font-size:14px">${x.dudas.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
    <h3>${pl(x.rf.length, "requisito derivado", "requisitos derivados")}</h3>${x.rf.map(filaRF).join("")}${x.motivo ? `<h3>Por qué se clasificó así</h3><p style="font-size:14px">${esc(x.motivo)}</p>` : ""}`;
  return `${top}<h2>${pl(x.rf.length, "requisito afín", "requisitos afines")}</h2>${x.rf.map(filaRF).join("")}`;
}
/** Lo que necesita atención: contenido del panel cuando no hay nada seleccionado. */
function atencion(intro) {
  return `<h2 style="margin-top:0">${SIN.length ? pl(SIN.length, "requisito sin casos", "requisitos sin casos") : "Todos los requisitos tienen casos"}</h2>
  ${SIN.length ? `<p class="mut" style="font-size:14px;margin-bottom:12px">${SIN.every((r) => r.fuera) ? "El clustering (P4) no los asignó a ningún clúster, así que no llegaron a la generación de casos." : "La generación terminó sin casos para ellos."}</p>${SIN.map((r) => `<button class="fila" data-ir="${r.code}"><span class="cod">${r.code}</span><span>${esc(r.corto)}</span><span></span></button>`).join("")}` : ""}
  ${DUDA.length ? `<h3>${pl(DUDA.length, "historia requiere", "historias requieren")} aclaración</h3>${DUDA.map((h) => `<button class="fila" data-ir="${h.code}"><span class="cod">${h.code}</span><span>${esc(h.texto)}</span><span></span></button>`).join("")}` : ""}
  ${intro ? `<p class="mut" style="font-size:14px;margin-top:18px">${intro}</p>` : ""}`;
}

/* ---------- Marco ---------- */
let alElegir = () => {};
const elegido = () => { const c = decodeURIComponent(location.hash.slice(1)); return M.has(c) ? c : null; };
function enlaces() { for (const a of $$(".proto a")) a.href = `${a.dataset.h}?g=${gi}${location.hash}`; }
function elegir(code) {
  history.replaceState(null, "", location.pathname + location.search + (code ? "#" + encodeURIComponent(code) : ""));
  enlaces();
  alElegir(code);
}
function marco(activa, extra = "") {
  const min = Math.floor((new Date(G.fin) - new Date(G.inicio)) / 1000);
  const dur = min >= 60 ? `${Math.floor(min / 60)} min ${min % 60} s` : `${min} s`;
  document.body.insertAdjacentHTML("afterbegin", `<nav class="proto" aria-label="Prototipos">${PROPUESTAS.map(([h, t], i) => `<a data-h="${h}" class="${i === activa ? "on" : ""}">${t}</a>`).join("")}
    <label>Generación de ejemplo <select id="gen">${DATOS.map((d, i) => `<option value="${i}"${i === gi ? " selected" : ""}>${esc(d.nombre)}</option>`).join("")}</select></label></nav>
    ${activa ? `<div class="nav" aria-hidden="true"><b>TestGen</b><span>Nueva generación</span><span>Historial de generaciones</span><span class="on">Resultados</span><span>Documentos</span></div>
    <header class="head"><div><h1>${esc(G.doc)}</h1><p>${G.hu.length} HU, ${G.rf.length} RF, ${G.agrupada ? pl(G.cl.length, "clúster", "clústeres") : "sin clústeres"}, ${G.cp.length} CP. Generada en ${dur}.</p></div>${extra}
    <div class="buscar"><input id="q" type="search" autocomplete="off" placeholder="Buscar código o texto ( / )" aria-label="Buscar código o texto"><div class="hits" id="hits" hidden></div></div></header>` : ""}`);
  $("#gen").onchange = (e) => { location.href = `${location.pathname}?g=${e.target.value}`; };
  enlaces();
  if (!activa) return;
  const q = $("#q"), hits = $("#hits");
  let pos = 0;
  const pinta = () => {
    const t = norm(q.value.trim());
    hits.hidden = !t;
    if (!t) return;
    const r = [...M.values()].map((x) => { const txt = x.texto || x.titulo || ""; const c = norm(x.code); return { x, txt, p: c.startsWith(t) || c.replace("-", "").startsWith(t) ? 0 : norm(txt).includes(t) ? 1 : 9 }; }).filter((h) => h.p < 9).sort((a, b) => a.p - b.p).slice(0, 12);
    pos = Math.min(pos, Math.max(r.length - 1, 0));
    hits.innerHTML = r.map((h, i) => `<button data-hit="${h.x.code}" class="${i === pos ? "on" : ""}"><span class="cod">${h.x.code}</span><span>${esc(h.txt.length > 110 ? h.txt.slice(0, 108) + "…" : h.txt)}</span></button>`).join("") || "<p>Sin coincidencias.</p>";
  };
  const usar = (c) => { q.value = ""; hits.hidden = true; q.blur(); elegir(c); };
  q.oninput = () => { pos = 0; pinta(); };
  q.onkeydown = (e) => {
    const n = $$("button", hits).length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n) { pos = (pos + (e.key === "ArrowDown" ? 1 : n - 1)) % n; pinta(); $(".on", hits).scrollIntoView({ block: "nearest" }); } }
    if (e.key === "Enter" && n && !hits.hidden) usar($$("button", hits)[pos].dataset.hit);
    if (e.key === "Escape") { e.stopPropagation(); q.value = ""; hits.hidden = true; q.blur(); }
  };
  hits.onclick = (e) => { const b = e.target.closest("[data-hit]"); if (b) usar(b.dataset.hit); };
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".buscar")) hits.hidden = true;
    const ir = e.target.closest("[data-ir]");
    if (ir) elegir(ir.dataset.ir);
    if (e.target.closest("[data-cerrar]")) elegir(null);
  });
  document.addEventListener("keydown", (e) => {
    const escribe = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
    if (e.key === "/" && !escribe) { e.preventDefault(); q.focus(); }
    if (e.key === "Escape" && !escribe) elegir(null);
  });
  window.addEventListener("hashchange", () => { enlaces(); alElegir(elegido()); });
}
