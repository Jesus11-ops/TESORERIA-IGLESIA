import { crearStore } from "./store.js";
import { NOMBRE_IGLESIA, UMBRAL_VERDE_INICIAL, EDITORES } from "./firebase-config.js";
import {
  $, $$, el, fmt, fmtNum, fechaLegible, hoyISO, leerMonto, formatearCampoMonto, toast, sinEsperarDeMas,
  MESES, porcentaje, renderConsejos, tablaConsejos, mesAnterior
} from "./util.js";
import { crearModuloOfrendas } from "./modulos/ofrendas.js";
import { crearModuloVotos } from "./modulos/votos.js";
import { crearModuloApuntes } from "./modulos/apuntes.js";
import { crearModuloCompromisos } from "./modulos/compromisos.js";
import { crearModuloSillas } from "./modulos/sillas.js";
import { abrirReportes, imprimirReportes } from "./reportes.js";

// Módulos (recuadros). Para agregar uno nuevo: crear js/modulos/<nombre>.js y sumarlo aquí.
const MODULOS = [crearModuloCompromisos(), crearModuloOfrendas(), crearModuloVotos(), crearModuloSillas(), crearModuloApuntes()];
// Módulos que ve el usuario actual (los lectores solo ven los marcados con paraLectores).
let modulosActivos = MODULOS;

const CATEGORIAS = {
  ingreso: ["Diezmos", "Ofrendas", "Votos", "Primicias", "Donaciones", "Actividades y eventos", "Otros ingresos"],
  egreso:  ["Servicios públicos", "Arriendo", "Mantenimiento", "Compras y materiales", "Ayuda social", "Misiones", "Apoyo ministerial", "Otros egresos"]
};

const ESTADOS = {
  verde:   "Fondos suficientes",
  naranja: "Fondos moderados",
  rojo:    "Sin fondos"
};

const ORIGENES = { ofrendas: "Ofrendas por culto", votos: "Votos mensuales", compromisos: "Compromisos", sillas: "Sillas" };

let store;
let movimientos = [];
let conceptosExtra = [];
let ajustes = { umbralVerde: UMBRAL_VERDE_INICIAL };
let tipoActual = "ingreso";
let filtroActual = "todos";
let desuscribir = [];

export function calcularEstado(saldo, umbralVerde) {
  if (saldo <= 0) return "rojo";
  if (saldo >= umbralVerde) return "verde";
  return "naranja";
}

// ---------- Recuadros de inicio y navegación ----------

function renderTiles() {
  // Avisos de los módulos (por ejemplo, compromisos vencidos o por vencer).
  $("#alertas").replaceChildren(...modulosActivos.map(m => m.alerta?.()).filter(Boolean).map(a =>
    el("a", { class: `consejo consejo-${a.nivel} alerta-inicio`, href: a.enlace }, el("span", { text: a.texto }), el("span", { class: "alerta-ir", text: "Ver →" }))
  ));
  $("#tiles").replaceChildren(...modulosActivos.map(m => {
    const r = m.resumen();
    return el("a", { class: "tile", href: `#${m.id}` },
      el("span", { class: "tile-icono", text: m.icono }),
      el("span", { class: "tile-titulo", text: m.titulo }),
      el("span", { class: "tile-valor", "data-nivel": r.nivel, text: r.valor }),
      el("span", { class: "tile-detalle", text: r.detalle })
    );
  }));
}

function navegar() {
  const id = location.hash.slice(1);
  const actual = modulosActivos.find(m => m.id === id);
  $("#inicio").hidden = Boolean(actual);
  MODULOS.forEach(m => { m.seccion.hidden = m !== actual; });
  document.body.dataset.vista = actual ? actual.id : "inicio";
  window.scrollTo(0, 0);
  actual?.alMostrar?.();
}

// ---------- Caja general ----------

function render() {
  const ingresos = movimientos.filter(m => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
  const egresos  = movimientos.filter(m => m.tipo === "egreso").reduce((s, m) => s + m.monto, 0);
  const saldo = ingresos - egresos;
  const estado = calcularEstado(saldo, ajustes.umbralVerde);

  $("#saldo").dataset.estado = estado;
  $("#saldo-valor").textContent = fmt.format(saldo);
  $("#saldo-estado").textContent = ESTADOS[estado];
  $("#saldo-meta").textContent = `Meta de fondo suficiente: ${fmt.format(ajustes.umbralVerde)}`;
  const pct = Math.max(0, Math.min(100, (saldo / ajustes.umbralVerde) * 100));
  $("#saldo-barra").style.width = `${pct}%`;

  $("#total-ingresos").textContent = fmt.format(ingresos);
  $("#total-egresos").textContent = fmt.format(egresos);
  $("#cuenta-ingresos").textContent = contar(movimientos.filter(m => m.tipo === "ingreso").length);
  $("#cuenta-egresos").textContent = contar(movimientos.filter(m => m.tipo === "egreso").length);

  renderLista();
  const hoy = new Date();
  $("#titulo-analisis").textContent = `💡 Análisis de ${MESES[hoy.getMonth()].toLowerCase()}`;
  renderConsejos($("#consejos-caja"), [...consejosCaja(hoy.getFullYear(), hoy.getMonth()), ...avisoRespaldo()]);
}

const claveMes = (año, mes) => `${año}-${String(mes + 1).padStart(2, "0")}`;

function consejosCaja(año, mes) {
  const lista = [];
  const delMes = movimientos.filter(m => m.fecha.startsWith(claveMes(año, mes)));
  const ingresos = sumar(delMes, "ingreso");
  const egresos = sumar(delMes, "egreso");
  const nombreMes = MESES[mes].toLowerCase();

  const saldo = sumar(movimientos, "ingreso") - sumar(movimientos, "egreso");
  if (saldo <= 0) lista.push({ nivel: "alerta", texto: "La caja está en cero o en negativo. Hay que frenar gastos hasta que entren fondos." });
  else if (saldo < ajustes.umbralVerde) lista.push({ nivel: "atencion", texto: `Faltan ${fmt.format(ajustes.umbralVerde - saldo)} para llegar a la meta de fondo suficiente (${fmt.format(ajustes.umbralVerde)}).` });
  else lista.push({ nivel: "bien", texto: `El fondo supera la meta de ${fmt.format(ajustes.umbralVerde)} por ${fmt.format(saldo - ajustes.umbralVerde)}.` });

  if (!delMes.length) {
    lista.push({ nivel: "info", texto: `Todavía no hay movimientos en ${nombreMes}.` });
    return lista;
  }

  if (egresos > ingresos) {
    lista.push({ nivel: "alerta", texto: `En ${nombreMes} se ha gastado más de lo que entró: egresos ${fmt.format(egresos)} contra ingresos ${fmt.format(ingresos)} (${fmt.format(ingresos - egresos)}).` });
  } else if (ingresos && egresos / ingresos > 0.8) {
    lista.push({ nivel: "atencion", texto: `Los egresos de ${nombreMes} ya son el ${porcentaje(egresos / ingresos)} de los ingresos. Queda poco margen.` });
  } else {
    lista.push({ nivel: "bien", texto: `En ${nombreMes} entraron ${fmt.format(ingresos)} y salieron ${fmt.format(egresos)}: quedan ${fmt.format(ingresos - egresos)} a favor.` });
  }

  if (ingresos) {
    const porOrigen = new Map();
    for (const m of delMes.filter(x => x.tipo === "ingreso")) {
      const clave = ORIGENES[m.origen] || m.categoria;
      porOrigen.set(clave, (porOrigen.get(clave) || 0) + m.monto);
    }
    const partes = [...porOrigen].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${porcentaje(v / ingresos)}`).join(", ");
    lista.push({ nivel: "info", texto: `De dónde vienen los ingresos de ${nombreMes}: ${partes}.` });
  }

  if (egresos) {
    const porConcepto = new Map();
    for (const m of delMes.filter(x => x.tipo === "egreso")) porConcepto.set(m.categoria, (porConcepto.get(m.categoria) || 0) + m.monto);
    const [concepto, valor] = [...porConcepto].sort((a, b) => b[1] - a[1])[0];
    lista.push({ nivel: "info", texto: `El mayor gasto de ${nombreMes} es ${concepto}: ${fmt.format(valor)} (${porcentaje(valor / egresos)} de los egresos).` });
  }

  const ant = mesAnterior(año, mes);
  const delAnterior = movimientos.filter(m => m.fecha.startsWith(claveMes(ant.año, ant.mes)));
  const egresosAnt = sumar(delAnterior, "egreso");
  if (egresosAnt && egresos > egresosAnt * 1.2) {
    lista.push({ nivel: "atencion", texto: `Los gastos de ${nombreMes} ya superan en ${porcentaje(egresos / egresosAnt - 1)} a los de ${MESES[ant.mes].toLowerCase()} (${fmt.format(egresosAnt)}).` });
  }

  // ¿Para cuántos meses de gastos alcanza el fondo? (promedio de los 3 meses anteriores)
  let gastos = 0, meses = 0, cursor = { año, mes };
  for (let i = 0; i < 3; i++) {
    cursor = mesAnterior(cursor.año, cursor.mes);
    const g = sumar(movimientos.filter(m => m.fecha.startsWith(claveMes(cursor.año, cursor.mes))), "egreso");
    if (g) { gastos += g; meses++; }
  }
  if (meses && saldo > 0) {
    const promedio = gastos / meses;
    const alcanza = saldo / promedio;
    lista.push({
      nivel: alcanza >= 3 ? "bien" : alcanza >= 1 ? "info" : "atencion",
      texto: `Con el gasto promedio de los últimos meses (${fmt.format(promedio)} al mes), el fondo alcanza para ${alcanza.toLocaleString("es-CO", { maximumFractionDigits: 1 })} mes(es).`
    });
  }
  return lista;
}

function diasDesde(iso) {
  return Math.floor((new Date(`${hoyISO()}T00:00:00Z`) - new Date(`${iso}T00:00:00Z`)) / 86400000);
}

function avisoRespaldo() {
  const ultimo = ajustes.ultimoRespaldo;
  if (ultimo && diasDesde(ultimo) <= 30) return [];
  return [{
    nivel: "atencion",
    texto: ultimo
      ? `Hace ${diasDesde(ultimo)} días que no se descarga un respaldo de los datos. Hazlo desde ⚙ Ajustes.`
      : "Todavía no se ha descargado ningún respaldo de los datos. Hazlo desde ⚙ Ajustes."
  }];
}

function contar(n) {
  return n === 1 ? "1 movimiento" : `${n} movimientos`;
}

function renderLista() {
  const visibles = movimientos
    .filter(m => filtroActual === "todos" || m.tipo === filtroActual)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn - a.creadoEn);

  $("#lista-vacia").hidden = visibles.length > 0;
  $("#lista").replaceChildren(...visibles.map(m => {
    const fecha = fechaLegible(m.fecha);
    const origen = ORIGENES[m.origen];
    return el("li", { class: `mov mov-${m.tipo}` },
      el("span", { class: "mov-icono", text: m.tipo === "ingreso" ? "↑" : "↓" }),
      el("div", { class: "mov-info" },
        el("strong", { text: m.categoria }),
        el("span", { text: m.descripcion ? `${fecha} · ${m.descripcion}` : fecha }),
        origen && el("a", { class: "chip chip-origen", href: `#${m.origen}`, text: `Desde ${origen}` })
      ),
      el("span", { class: "mov-monto", text: `${m.tipo === "ingreso" ? "+" : "−"}${fmt.format(m.monto)}` }),
      origen
        ? el("span", { class: "mov-borrar-espacio", title: `Se elimina desde ${origen}` })
        : el("button", {
            class: "mov-borrar", type: "button", title: "Eliminar", text: "✕",
            "aria-label": `Eliminar ${m.categoria} de ${fmt.format(m.monto)}`, onclick: () => eliminar(m)
          })
    );
  }));
}

const NUEVO = "__nuevo__";

function conceptosDe(tipo) {
  const extra = conceptosExtra
    .filter(c => c.tipo === tipo)
    .map(c => c.nombre)
    .sort((a, b) => a.localeCompare(b, "es"));
  return [...new Set([...CATEGORIAS[tipo], ...extra])];
}

function renderCategorias() {
  const sel = $("#categoria");
  const anterior = sel.value;
  sel.replaceChildren(
    ...conceptosDe(tipoActual).map(c => new Option(c, c)),
    new Option("➕ Crear nuevo concepto…", NUEVO)
  );
  if ([...sel.options].some(o => o.value === anterior)) sel.value = anterior;
  mostrarCampoNuevo();
}

function mostrarCampoNuevo() {
  const nuevo = $("#categoria").value === NUEVO;
  $("#campo-nuevo-concepto").hidden = !nuevo;
  return nuevo;
}

// Devuelve el nombre del concepto elegido, creando uno nuevo si hace falta.
async function resolverConcepto() {
  if ($("#categoria").value !== NUEVO) return $("#categoria").value;

  const nombre = $("#nuevo-concepto").value.trim().replace(/\s+/g, " ");
  const existente = conceptosDe(tipoActual).find(c => c.toLowerCase() === nombre.toLowerCase());
  if (existente) return existente;

  await sinEsperarDeMas(store.crear("conceptos", { tipo: tipoActual, nombre }));
  return nombre;
}

function cambiarTipo(tipo) {
  tipoActual = tipo;
  $$("[data-tipo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo === tipo));
  $("#form-mov").dataset.tipo = tipo;
  $("#btn-guardar").textContent = tipo === "ingreso" ? "Registrar ingreso" : "Registrar egreso";
  renderCategorias();
}

async function guardar(ev) {
  ev.preventDefault();
  const monto = leerMonto($("#monto").value);
  if (monto <= 0) { toast("Escribe un monto mayor a cero", true); $("#monto").focus(); return; }
  if ($("#categoria").value === NUEVO && !$("#nuevo-concepto").value.trim()) {
    toast("Escribe el nombre del nuevo concepto", true); $("#nuevo-concepto").focus(); return;
  }

  const btn = $("#btn-guardar");
  btn.disabled = true;
  try {
    const categoria = await resolverConcepto();
    await sinEsperarDeMas(store.crear("movimientos", {
      tipo: tipoActual,
      monto,
      categoria,
      descripcion: $("#descripcion").value.trim(),
      fecha: $("#fecha").value || hoyISO()
    }));
    $("#monto").value = "";
    $("#descripcion").value = "";
    $("#nuevo-concepto").value = "";
    renderCategorias();
    $("#categoria").value = categoria;
    mostrarCampoNuevo();
    toast(tipoActual === "ingreso" ? "Ingreso registrado" : "Egreso registrado");
  } catch (e) {
    console.error(e);
    toast("No se pudo guardar. Revisa tu conexión o permisos.", true);
  } finally {
    btn.disabled = false;
  }
}

async function eliminar(m) {
  if (!confirm(`¿Eliminar ${m.categoria} por ${fmt.format(m.monto)}?`)) return;
  try {
    await sinEsperarDeMas(store.eliminar("movimientos", m.id));
    toast("Movimiento eliminado");
  } catch (e) {
    console.error(e);
    toast("No se pudo eliminar", true);
  }
}

function abrirAjustes() {
  $("#umbral").value = fmtNum.format(ajustes.umbralVerde);
  $("#ultimo-respaldo").textContent = ajustes.ultimoRespaldo
    ? `Último respaldo: ${fechaLegible(ajustes.ultimoRespaldo)}.`
    : "Todavía no se ha descargado ningún respaldo.";
  $("#dlg-ajustes").showModal();
}

async function guardarAjustes(ev) {
  ev.preventDefault();
  const umbral = leerMonto($("#umbral").value);
  if (umbral <= 0) { toast("El monto debe ser mayor a cero", true); return; }
  try {
    await sinEsperarDeMas(store.combinar("ajustes", "general", { umbralVerde: umbral }));
    $("#dlg-ajustes").close();
    toast("Ajustes guardados");
  } catch (e) {
    console.error(e);
    toast("No se pudieron guardar los ajustes", true);
  }
}

// ---------- Respaldo ----------

// Todas las colecciones de la base de datos. Al crear un módulo nuevo, sumar aquí las suyas.
const COLECCIONES = [
  "movimientos", "conceptos", "ajustes",
  "cultos", "ofrendas",
  "creyentes", "votosPagos",
  "compromisos", "compromisosCumplidos",
  "apuntes", "apuntesEntradas",
  "sillasCreyentes", "sillasAbonos", "sillasMovs"
];

async function marcarRespaldo() {
  const hoy = hoyISO();
  await sinEsperarDeMas(store.combinar("ajustes", "general", { umbralVerde: ajustes.umbralVerde, ultimoRespaldo: hoy }));
  $("#ultimo-respaldo").textContent = `Último respaldo: ${fechaLegible(hoy)}.`;
}

// PDF con la Caja general y todos los módulos, año por año, desde el primer registro.
async function respaldoPdf() {
  try {
    const añoActual = new Date().getFullYear();
    const primero = movimientos.reduce((min, m) => Math.min(min, Number(m.fecha.slice(0, 4)) || añoActual), añoActual);
    const ingresos = sumar(movimientos, "ingreso"), egresos = sumar(movimientos, "egreso");
    const reportes = [{
      titulo: "Respaldo completo de la tesorería",
      subtitulo: `Al ${fechaLegible(hoyISO())}`,
      resumen: [
        ["Saldo actual de la Caja general", ingresos - egresos],
        ["Ingresos registrados (todo el historial)", ingresos],
        ["Egresos registrados (todo el historial)", egresos],
        ["Años incluidos", primero === añoActual ? String(añoActual) : `${primero} a ${añoActual}`]
      ],
      tablas: [{
        titulo: "Contenido",
        columnas: [{ titulo: "Año" }, { titulo: "Reportes" }],
        filas: Array.from({ length: añoActual - primero + 1 }, (_, i) => [
          String(añoActual - i), ["Caja general", ...MODULOS.filter(m => m.generarReporte).map(m => m.titulo)].join(", ")
        ])
      }]
    }];
    for (let año = añoActual; año >= primero; año--) {
      const p = { tipo: "año", valor: String(año), prefijo: String(año), año, etiqueta: `Año ${año}` };
      reportes.push(reporteCaja(p));
      for (const m of MODULOS) if (m.generarReporte) reportes.push(m.generarReporte(p));
    }
    imprimirReportes(reportes, `Respaldo Tesoreria ${hoyISO()}`);
    $("#dlg-ajustes").close();
    await marcarRespaldo();
  } catch (e) {
    console.error(e);
    toast("No se pudo armar el respaldo", true);
  }
}

async function descargarRespaldo() {
  const btn = $("#btn-respaldo-datos");
  btn.disabled = true;
  try {
    const datos = {};
    for (const col of COLECCIONES) datos[col] = await store.leerTodo(col);
    const registros = Object.values(datos).reduce((s, d) => s + d.length, 0);
    const respaldo = { app: "Tesorería", iglesia: NOMBRE_IGLESIA, fecha: new Date().toISOString(), registros, datos };
    const url = URL.createObjectURL(new Blob([JSON.stringify(respaldo, null, 2)], { type: "application/json" }));
    const enlace = el("a", { href: url, download: `Respaldo-Tesoreria-${hoyISO()}.json` });
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    await marcarRespaldo();
    toast(`Copia descargada: ${registros} registros`);
  } catch (e) {
    console.error(e);
    toast("No se pudo descargar la copia. Revisa tu conexión.", true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Reporte de la Caja general ----------

const sumar = (lista, tipo) => lista.filter(m => m.tipo === tipo).reduce((s, m) => s + m.monto, 0);

function reporteCaja(p) {
  const delPeriodo = movimientos
    .filter(m => m.fecha.startsWith(p.prefijo))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn - b.creadoEn);
  const anteriores = movimientos.filter(m => m.fecha < p.prefijo);
  const saldoInicial = sumar(anteriores, "ingreso") - sumar(anteriores, "egreso");
  const ingresos = sumar(delPeriodo, "ingreso");
  const egresos = sumar(delPeriodo, "egreso");

  const porConcepto = new Map();
  for (const m of delPeriodo) {
    const clave = `${m.tipo}|${m.categoria}`;
    porConcepto.set(clave, (porConcepto.get(clave) || 0) + m.monto);
  }
  const conceptos = [...porConcepto]
    .map(([clave, total]) => { const [tipo, categoria] = clave.split("|"); return { tipo, categoria, total }; })
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || b.total - a.total);

  return {
    titulo: "Caja general",
    subtitulo: p.etiqueta,
    resumen: [
      ["Saldo al iniciar el periodo", saldoInicial],
      ["Ingresos del periodo", ingresos],
      ["Egresos del periodo", egresos],
      ["Saldo al cerrar el periodo", saldoInicial + ingresos - egresos],
      ["Movimientos registrados", String(delPeriodo.length)]
    ],
    tablas: [
      {
        titulo: "Totales por concepto",
        columnas: [{ titulo: "Tipo" }, { titulo: "Concepto" }, { titulo: "Total", dinero: true }],
        filas: conceptos.map(c => [c.tipo === "ingreso" ? "Ingreso" : "Egreso", c.categoria, c.total])
      },
      {
        titulo: "Movimientos",
        columnas: [
          { titulo: "Fecha" }, { titulo: "Tipo" }, { titulo: "Concepto" }, { titulo: "Descripción" }, { titulo: "Origen" },
          { titulo: "Ingreso", dinero: true }, { titulo: "Egreso", dinero: true }
        ],
        filas: delPeriodo.map(m => [
          fechaLegible(m.fecha), m.tipo === "ingreso" ? "Ingreso" : "Egreso", m.categoria, m.descripcion || "",
          ORIGENES[m.origen] || "Caja general",
          m.tipo === "ingreso" ? m.monto : "", m.tipo === "egreso" ? m.monto : ""
        ]),
        totales: ["Totales", "", "", "", "", ingresos, egresos]
      },
      ...(p.tipo === "mes" ? [tablaConsejos(consejosCaja(p.año, p.mes))] : [])
    ]
  };
}

// ---------- Sesión ----------

function mostrar(vista) {
  $("#vista-login").hidden = vista !== "login";
  $("#vista-app").hidden = vista !== "app";
  $("#cargando").hidden = true;
}

function alEntrar(usuario) {
  const puedeEditar = store.modo === "demo" || EDITORES.includes((usuario.email || "").toLowerCase());
  document.body.classList.toggle("solo-lectura", !puedeEditar);
  $("#banner-lectura").hidden = puedeEditar;
  $("#usuario").textContent = puedeEditar ? usuario.email : `${usuario.email} (solo lectura)`;
  desuscribir.forEach(f => f());
  const ctx = { store, alCambiar: renderTiles, puedeEditar };
  // La Caja general, los compromisos y los apuntes son solo para los editores.
  modulosActivos = puedeEditar ? MODULOS : MODULOS.filter(m => m.paraLectores);
  desuscribir = [
    ...(puedeEditar ? [
      store.escuchar("movimientos", m => { movimientos = m; render(); }, e => {
        console.error(e);
        toast("Sin permiso para ver los datos. Revisa las reglas de Firestore.", true);
      }),
      store.escucharDoc("ajustes", "general", a => { ajustes = { umbralVerde: UMBRAL_VERDE_INICIAL, ...a }; render(); }),
      store.escuchar("conceptos", c => { conceptosExtra = c; renderCategorias(); })
    ] : []),
    ...modulosActivos.flatMap(m => m.iniciar(ctx))
  ];
  renderTiles();
  navegar();
  mostrar("app");
}

function alSalir() {
  desuscribir.forEach(f => f());
  desuscribir = [];
  movimientos = [];
  mostrar("login");
}

async function login(ev) {
  ev.preventDefault();
  const err = $("#login-error");
  err.hidden = true;
  const btn = $("#btn-login");
  btn.disabled = true;
  try {
    await store.login($("#email").value.trim().toLowerCase(), $("#password").value.trim());
  } catch (e) {
    console.error(e);
    const codigo = e.code || "";
    err.textContent =
      codigo.includes("network") ? "Sin conexión a internet. Intenta de nuevo." :
      codigo.includes("too-many-requests") ? "Demasiados intentos. Espera unos minutos." :
      codigo.includes("invalid-email") ? "El correo no es válido." :
      "Correo o contraseña incorrectos";
    err.hidden = false;
  } finally {
    btn.disabled = false;
  }
}

async function recuperarClave() {
  const email = $("#email").value.trim();
  if (!email) { toast("Escribe primero tu correo", true); $("#email").focus(); return; }
  try {
    await store.recuperarClave(email);
    toast("Te enviamos un correo para crear una nueva contraseña");
  } catch (e) {
    console.error(e);
    toast("No se pudo enviar el correo", true);
  }
}

// ---------- Instalación como app ----------

let eventoInstalar = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  eventoInstalar = e;
  $("#btn-instalar").hidden = false;
});
window.addEventListener("appinstalled", () => { $("#btn-instalar").hidden = true; });

async function instalar() {
  if (eventoInstalar) {
    eventoInstalar.prompt();
    await eventoInstalar.userChoice;
    eventoInstalar = null;
    $("#btn-instalar").hidden = true;
  }
}

// ---------- Inicio ----------

async function iniciar() {
  $$(".nombre-iglesia").forEach(e => { e.textContent = NOMBRE_IGLESIA; });
  MODULOS.forEach(m => {
    $("#modulos").append(m.seccion);
    if (m.generarReporte) {
      $(".mod-cabecera", m.seccion).append(el("button", {
        class: "btn btn-chico", type: "button", text: "📄 Reportes",
        onclick: () => abrirReportes({ titulo: m.titulo, generar: m.generarReporte })
      }));
    }
  });
  $("#btn-reporte-caja").addEventListener("click", () => abrirReportes({ titulo: "Caja general", generar: reporteCaja }));
  $("#fecha").value = hoyISO();
  cambiarTipo("ingreso");
  formatearCampoMonto($("#monto"));
  formatearCampoMonto($("#umbral"));

  $$("[data-tipo]").forEach(b => b.addEventListener("click", () => cambiarTipo(b.dataset.tipo)));
  $$("[data-filtro]").forEach(b => b.addEventListener("click", () => {
    filtroActual = b.dataset.filtro;
    $$("[data-filtro]").forEach(x => x.setAttribute("aria-pressed", x === b));
    renderLista();
  }));
  $("#form-mov").addEventListener("submit", guardar);
  $("#categoria").addEventListener("change", () => { if (mostrarCampoNuevo()) $("#nuevo-concepto").focus(); });
  $("#form-login").addEventListener("submit", login);
  $("#btn-recuperar").addEventListener("click", recuperarClave);
  $("#btn-ver-clave").addEventListener("click", () => {
    const p = $("#password");
    p.type = p.type === "password" ? "text" : "password";
  });
  $("#form-ajustes").addEventListener("submit", guardarAjustes);
  $("#btn-ajustes").addEventListener("click", abrirAjustes);
  $("#btn-respaldo").addEventListener("click", respaldoPdf);
  $("#btn-respaldo-datos").addEventListener("click", descargarRespaldo);
  $("#btn-cancelar-ajustes").addEventListener("click", () => $("#dlg-ajustes").close());
  $("#btn-salir").addEventListener("click", () => store.logout());
  $("#btn-instalar").addEventListener("click", instalar);
  window.addEventListener("hashchange", navegar);

  store = await crearStore();
  if (store.modo === "demo") {
    $("#banner-demo").hidden = false;
    $("#btn-salir").hidden = true;
  }
  store.onAuth(u => (u ? alEntrar(u) : alSalir()));
}

iniciar().catch(e => {
  console.error(e);
  $("#cargando").textContent = "No se pudo cargar la aplicación. Revisa tu conexión.";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(console.error));
  // Cuando se publica una versión nueva, recargar una vez para usarla de inmediato.
  const habiaVersion = Boolean(navigator.serviceWorker.controller);
  let recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!habiaVersion || recargando) return;
    recargando = true;
    location.reload();
  });
}
