// Reportes compartidos por la Caja general y los módulos: imprimir / PDF y Excel.
//
// Cada pantalla entrega generar(periodo) → {
//   titulo, subtitulo,
//   resumen: [[etiqueta, valor]],          // valor número = dinero; texto = tal cual
//   tablas:  [{ titulo, columnas: [{ titulo, dinero? }], filas: [[...]], totales?: [...] }],
//   horizontal?: true                     // imprimir en hoja horizontal (tablas anchas)
// }
import { $, el, fmt, fechaLegible, hoyISO, mesActualISO, MESES, toast } from "./util.js";
import { NOMBRE_IGLESIA } from "./firebase-config.js";

const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
const FORMATO_DINERO = '"$"#,##0';
const TITULO_APP = document.title;

let fuenteActual = null;
let tipoPeriodo = "mes";
let dialogo = null;

export function abrirReportes(fuente) {
  fuenteActual = fuente;
  if (!dialogo) dialogo = crearDialogo();
  $("[data-r='titulo']", dialogo).textContent = fuente.titulo;
  dialogo.showModal();
}

function crearDialogo() {
  const año = new Date().getFullYear();
  const d = el("dialog", { id: "dlg-reportes" });
  d.innerHTML = `
    <form method="dialog">
      <h2>📄 Reportes</h2>
      <p class="muted" data-r="titulo"></p>
      <div class="filtros" role="group" aria-label="Periodo">
        <button type="button" data-periodo="mes" aria-pressed="true">Por mes</button>
        <button type="button" data-periodo="año" aria-pressed="false">Por año</button>
      </div>
      <div data-r="campo-mes">
        <label for="r-mes">Mes</label>
        <input id="r-mes" type="month" data-r="mes">
      </div>
      <div data-r="campo-año" hidden>
        <label for="r-año">Año</label>
        <select id="r-año" data-r="año"></select>
      </div>
      <div class="botones-reporte">
        <button type="button" class="btn btn-primario" data-r="imprimir">🖨 Imprimir o guardar PDF</button>
        <button type="button" class="btn btn-excel" data-r="excel">📊 Descargar Excel</button>
      </div>
      <p class="ayuda">Para PDF: en la ventana de impresión elige <strong>“Guardar como PDF”</strong>.</p>
      <div class="dlg-botones dlg-uno">
        <button class="btn" value="cerrar">Cerrar</button>
      </div>
    </form>`;
  document.body.append(d);

  const r = n => $(`[data-r="${n}"]`, d);
  r("mes").value = mesActualISO();
  r("año").replaceChildren(...[año - 3, año - 2, año - 1, año, año + 1].map(a => new Option(a, a)));
  r("año").value = año;

  d.querySelectorAll("[data-periodo]").forEach(b => b.addEventListener("click", () => {
    tipoPeriodo = b.dataset.periodo;
    d.querySelectorAll("[data-periodo]").forEach(x => x.setAttribute("aria-pressed", x === b));
    r("campo-mes").hidden = tipoPeriodo !== "mes";
    r("campo-año").hidden = tipoPeriodo !== "año";
  }));

  const periodo = () => {
    if (tipoPeriodo === "año") {
      const valor = r("año").value;
      return { tipo: "año", valor, prefijo: valor, año: Number(valor), etiqueta: `Año ${valor}` };
    }
    const valor = r("mes").value || mesActualISO();
    const [a, m] = valor.split("-").map(Number);
    return { tipo: "mes", valor, prefijo: valor, año: a, mes: m - 1, etiqueta: `${MESES[m - 1]} ${a}` };
  };

  r("imprimir").addEventListener("click", () => {
    try { imprimir(fuenteActual.generar(periodo())); d.close(); }
    catch (e) { console.error(e); toast("No se pudo armar el reporte", true); }
  });
  r("excel").addEventListener("click", async () => {
    const btn = r("excel");
    btn.disabled = true;
    try { await descargarExcel(fuenteActual.generar(periodo()), periodo()); d.close(); }
    catch (e) { console.error(e); toast("No se pudo crear el Excel. Revisa tu conexión a internet.", true); }
    finally { btn.disabled = false; }
  });
  return d;
}

// ---------- Imprimir / PDF ----------

const celdaTexto = (v, dinero) => (typeof v === "number" && dinero ? fmt.format(v) : v ?? "");

function hojaReporte(rep) {
  return el("article", { class: rep.horizontal ? "rep-doc rep-horizontal" : "rep-doc" },
    el("header", { class: "rep-cabecera" },
      el("img", { src: "icons/icon-192.png", alt: "", width: "64", height: "64" }),
      el("div", {},
        el("h1", { text: rep.titulo }),
        el("p", { text: NOMBRE_IGLESIA }),
        el("p", { class: "rep-periodo", text: rep.subtitulo })
      )
    ),
    rep.resumen?.length && el("table", { class: "rep-resumen" },
      el("tbody", {}, rep.resumen.map(([k, v]) => el("tr", {},
        el("th", { text: k }),
        el("td", { text: typeof v === "number" ? fmt.format(v) : v })
      )))
    ),
    rep.tablas.map(t => el("section", { class: "rep-seccion" },
      el("h2", { text: t.titulo }),
      t.filas.length
        ? el("table", { class: "rep-tabla" },
            el("thead", {}, el("tr", {}, t.columnas.map(c => el("th", { class: c.dinero ? "num" : null, text: c.titulo })))),
            el("tbody", {}, t.filas.map(f => el("tr", {}, f.map((v, i) =>
              el("td", { class: t.columnas[i].dinero ? "num" : null, text: celdaTexto(v, t.columnas[i].dinero) }))))),
            t.totales && el("tfoot", {}, el("tr", {}, t.totales.map((v, i) =>
              el("td", { class: t.columnas[i].dinero ? "num" : null, text: celdaTexto(v, t.columnas[i].dinero) }))))
          )
        : el("p", { class: "rep-vacio", text: "Sin datos en este periodo." })
    ))
  );
}

function imprimir(rep) {
  imprimirReportes([rep], `${rep.titulo} - ${rep.subtitulo}`);
}

// Imprime uno o varios reportes seguidos (cada uno empieza en hoja nueva).
// nombre es el que sugiere el navegador para el PDF.
export function imprimirReportes(reportes, nombre) {
  document.getElementById("reporte-impresion")?.remove();
  const hoja = el("div", { id: "reporte-impresion" },
    reportes.map(hojaReporte),
    el("footer", { class: "rep-pie", text: `Generado el ${fechaLegible(hoyISO())} · Tesorería ${NOMBRE_IGLESIA}` })
  );
  document.body.append(hoja);

  document.title = nombre;
  const restaurar = () => { document.title = TITULO_APP; };
  window.addEventListener("afterprint", restaurar, { once: true });
  setTimeout(() => { window.print(); setTimeout(restaurar, 2000); }, 100);
}

// ---------- Excel ----------

let cargaXlsx = null;
function cargarXlsx() {
  cargaXlsx ??= new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = XLSX_URL;
    s.onload = () => ok(window.XLSX);
    s.onerror = () => { cargaXlsx = null; mal(new Error("No se pudo cargar la librería de Excel")); };
    document.head.append(s);
  });
  return cargaXlsx;
}

function nombreHoja(titulo, usados) {
  let base = titulo.replace(/[\\/?*[\]:]/g, " ").slice(0, 28).trim() || "Hoja";
  let nombre = base, n = 2;
  while (usados.has(nombre)) nombre = `${base} ${n++}`;
  usados.add(nombre);
  return nombre;
}

function hojaDesde(XLSX, filas, columnasDinero) {
  const ws = XLSX.utils.aoa_to_sheet(filas);
  filas.forEach((fila, r) => fila.forEach((v, c) => {
    if (typeof v === "number" && columnasDinero(r, c)) ws[XLSX.utils.encode_cell({ r, c })].z = FORMATO_DINERO;
  }));
  const anchos = [];
  filas.forEach(fila => fila.forEach((v, c) => {
    const largo = typeof v === "number" ? 14 : String(v ?? "").length + 2;
    anchos[c] = Math.min(50, Math.max(anchos[c] || 8, largo));
  }));
  ws["!cols"] = anchos.map(wch => ({ wch }));
  return ws;
}

async function descargarExcel(rep, periodo) {
  const XLSX = await cargarXlsx();
  const libro = XLSX.utils.book_new();
  const usados = new Set();

  const filasResumen = [
    [rep.titulo], [NOMBRE_IGLESIA], [rep.subtitulo], [],
    ...(rep.resumen || []).map(([k, v]) => [k, v]),
    [], [`Generado el ${fechaLegible(hoyISO())}`]
  ];
  XLSX.utils.book_append_sheet(libro, hojaDesde(XLSX, filasResumen, (r, c) => c === 1), nombreHoja("Resumen", usados));

  for (const t of rep.tablas) {
    const filas = [t.columnas.map(c => c.titulo), ...t.filas, ...(t.totales ? [t.totales.map(v => v ?? "")] : [])];
    const ws = hojaDesde(XLSX, filas, (r, c) => r > 0 && t.columnas[c]?.dinero);
    XLSX.utils.book_append_sheet(libro, ws, nombreHoja(t.titulo, usados));
  }

  const archivo = `${rep.titulo} ${periodo.valor}`.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 -]/g, "").trim().replace(/\s+/g, "-");
  XLSX.writeFile(libro, `${archivo}.xlsx`);
  toast("Excel descargado");
}
