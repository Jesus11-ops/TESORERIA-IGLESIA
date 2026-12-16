import { crearStore } from "./store.js";
import { NOMBRE_IGLESIA, UMBRAL_VERDE_INICIAL } from "./firebase-config.js";
import { $, $$, el, fmt, fmtNum, fechaLegible, hoyISO, leerMonto, formatearCampoMonto, toast, sinEsperarDeMas } from "./util.js";
import { crearModuloOfrendas } from "./modulos/ofrendas.js";
import { crearModuloVotos } from "./modulos/votos.js";
import { abrirReportes } from "./reportes.js";

// Módulos (recuadros). Para agregar uno nuevo: crear js/modulos/<nombre>.js y sumarlo aquí.
const MODULOS = [crearModuloOfrendas(), crearModuloVotos()];

const CATEGORIAS = {
  ingreso: ["Diezmos", "Ofrendas", "Votos", "Primicias", "Donaciones", "Actividades y eventos", "Otros ingresos"],
  egreso:  ["Servicios públicos", "Arriendo", "Mantenimiento", "Compras y materiales", "Ayuda social", "Misiones", "Apoyo ministerial", "Otros egresos"]
};

const ESTADOS = {
  verde:   "Fondos suficientes",
  naranja: "Fondos moderados",
  rojo:    "Sin fondos"
};

const ORIGENES = { ofrendas: "Ofrendas por culto", votos: "Votos mensuales" };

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
  $("#tiles").replaceChildren(...MODULOS.map(m => {
    const r = m.resumen();
    return el("a", { class: "tile", href: `#${m.id}` },
      el("span", { class: "tile-icono", text: m.icono }),
      el("span", { class: "tile-titulo", text: m.titulo }),
      el("span", { class: "tile-valor", text: r.valor }),
      el("span", { class: "tile-detalle", text: r.detalle })
    );
  }));
}

function navegar() {
  const id = location.hash.slice(1);
  const actual = MODULOS.find(m => m.id === id);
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
      }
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
  $("#usuario").textContent = usuario.email;
  desuscribir.forEach(f => f());
  const ctx = { store, alCambiar: renderTiles };
  desuscribir = [
    store.escuchar("movimientos", m => { movimientos = m; render(); }, e => {
      console.error(e);
      toast("Sin permiso para ver los datos. Revisa las reglas de Firestore.", true);
    }),
    store.escucharDoc("ajustes", "general", a => { ajustes = { umbralVerde: UMBRAL_VERDE_INICIAL, ...a }; render(); }),
    store.escuchar("conceptos", c => { conceptosExtra = c; renderCategorias(); }),
    ...MODULOS.flatMap(m => m.iniciar(ctx))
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
}
