// Utilidades compartidas por la pantalla principal y los módulos.

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export const fmt = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const fmtNum = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const fmtFechaLarga = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function isoDe(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function hoyISO() {
  return isoDe(new Date());
}

export function mesActualISO() {
  return hoyISO().slice(0, 7);
}

export function fechaLegible(iso) {
  return fmtFechaLarga.format(new Date(`${iso}T00:00:00Z`));
}

export function leerMonto(texto) {
  return Number(String(texto).replace(/\D/g, "")) || 0;
}

export function formatearCampoMonto(input) {
  input.addEventListener("input", () => {
    const n = leerMonto(input.value);
    input.value = n ? fmtNum.format(n) : "";
  });
}

export function ponerMonto(input, n) {
  input.value = n ? fmtNum.format(n) : "";
}

export function toast(msg, error = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("error", error);
  t.classList.add("visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("visible"), 3000);
}

// Con la caché offline de Firestore una escritura queda en cola si no hay internet:
// no esperamos más de 1,5 s para no congelar la pantalla.
export function sinEsperarDeMas(promesa) {
  return Promise.race([promesa, new Promise(r => setTimeout(r, 1500))]);
}

// Crea elementos sin usar innerHTML con datos del usuario.
export function el(tag, props = {}, ...hijos) {
  const nodo = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") nodo.className = v;
    else if (k === "text") nodo.textContent = v;
    else if (k.startsWith("on")) nodo.addEventListener(k.slice(2), v);
    else if (k in nodo && typeof v !== "string") nodo[k] = v;
    else nodo.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) nodo.append(h);
  return nodo;
}

// ---------- Indicadores y consejos ----------

export function porcentaje(x) {
  return x == null || !isFinite(x) ? "—" : `${Math.round(x * 100)}%`;
}

// verde ≥ 90 %, naranja ≥ 60 %, rojo por debajo.
export function nivelDe(x) {
  if (x == null || !isFinite(x)) return "neutro";
  return x >= 0.9 ? "verde" : x >= 0.6 ? "naranja" : "rojo";
}

const ICONOS_CONSEJO = { bien: "✅", atencion: "⚠️", alerta: "🔴", info: "💡" };

// consejos: [{ nivel: "bien" | "atencion" | "alerta" | "info", texto }]
export function renderConsejos(ul, consejos) {
  ul.replaceChildren(...consejos.map(c => el("li", { class: `consejo consejo-${c.nivel}` },
    el("span", { class: "consejo-icono", "aria-hidden": "true", text: ICONOS_CONSEJO[c.nivel] }),
    el("span", { text: c.texto })
  )));
}

export function tablaConsejos(consejos) {
  return {
    titulo: "Para mejorar",
    columnas: [{ titulo: "Nivel" }, { titulo: "Observación" }],
    filas: consejos.map(c => [{ bien: "Bien", atencion: "Atención", alerta: "Alerta", info: "Dato" }[c.nivel], c.texto])
  };
}

export function mesAnterior(año, mes) {
  return mes === 0 ? { año: año - 1, mes: 11 } : { año, mes: mes - 1 };
}
