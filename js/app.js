import { crearStore } from "./store.js";
import { NOMBRE_IGLESIA } from "./firebase-config.js";

const CATEGORIAS = {
  ingreso: ["Diezmos", "Ofrendas", "Primicias", "Donaciones", "Actividades y eventos", "Otros ingresos"],
  egreso:  ["Servicios públicos", "Arriendo", "Mantenimiento", "Compras y materiales", "Ayuda social", "Misiones", "Apoyo ministerial", "Otros egresos"]
};

const ESTADOS = {
  verde:   "Fondos suficientes",
  naranja: "Fondos moderados",
  rojo:    "Sin fondos"
};

const $ = sel => document.querySelector(sel);
const fmt = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const fmtFecha = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

let store;
let movimientos = [];
let conceptosExtra = [];
let ajustes = { umbralVerde: 1 };
let tipoActual = "ingreso";
let filtroActual = "todos";
let desuscribir = [];

// ---------- Utilidades ----------

function hoyISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function leerMonto(texto) {
  return Number(String(texto).replace(/\D/g, "")) || 0;
}

function toast(msg, error = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.toggle("error", error);
  t.classList.add("visible");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("visible"), 2800);
}

export function calcularEstado(saldo, umbralVerde) {
  if (saldo <= 0) return "rojo";
  if (saldo >= umbralVerde) return "verde";
  return "naranja";
}

// ---------- Render ----------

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
  const lista = $("#lista");
  const visibles = movimientos
    .filter(m => filtroActual === "todos" || m.tipo === filtroActual)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn - a.creadoEn);

  lista.replaceChildren();
  $("#lista-vacia").hidden = visibles.length > 0;

  for (const m of visibles) {
    const li = document.createElement("li");
    li.className = `mov mov-${m.tipo}`;

    const icono = document.createElement("span");
    icono.className = "mov-icono";
    icono.textContent = m.tipo === "ingreso" ? "↑" : "↓";

    const info = document.createElement("div");
    info.className = "mov-info";
    const titulo = document.createElement("strong");
    titulo.textContent = m.categoria;
    const detalle = document.createElement("span");
    const fecha = fmtFecha.format(new Date(`${m.fecha}T00:00:00Z`));
    detalle.textContent = m.descripcion ? `${fecha} · ${m.descripcion}` : fecha;
    info.append(titulo, detalle);

    const monto = document.createElement("span");
    monto.className = "mov-monto";
    monto.textContent = `${m.tipo === "ingreso" ? "+" : "−"}${fmt.format(m.monto)}`;

    const borrar = document.createElement("button");
    borrar.className = "mov-borrar";
    borrar.type = "button";
    borrar.title = "Eliminar";
    borrar.setAttribute("aria-label", `Eliminar ${m.categoria} de ${fmt.format(m.monto)}`);
    borrar.textContent = "✕";
    borrar.addEventListener("click", () => eliminar(m));

    li.append(icono, info, monto, borrar);
    lista.append(li);
  }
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
  if (!nombre) return null;
  const existente = conceptosDe(tipoActual).find(c => c.toLowerCase() === nombre.toLowerCase());
  if (existente) return existente;

  await Promise.race([store.agregarConcepto(tipoActual, nombre), new Promise(r => setTimeout(r, 1500))]);
  return nombre;
}

// ---------- Acciones ----------

function cambiarTipo(tipo) {
  tipoActual = tipo;
  document.querySelectorAll("[data-tipo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo === tipo));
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
    const mov = {
      tipo: tipoActual,
      monto,
      categoria,
      descripcion: $("#descripcion").value.trim(),
      fecha: $("#fecha").value || hoyISO()
    };
    // Con la caché offline de Firestore la escritura queda en cola si no hay internet.
    await Promise.race([store.agregarMovimiento(mov), new Promise(r => setTimeout(r, 1500))]);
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
    await store.eliminarMovimiento(m.id);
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
    await store.guardarAjustes({ umbralVerde: umbral });
    $("#dlg-ajustes").close();
    toast("Ajustes guardados");
  } catch (e) {
    console.error(e);
    toast("No se pudieron guardar los ajustes", true);
  }
}

function formatearCampoMonto(input) {
  input.addEventListener("input", () => {
    const n = leerMonto(input.value);
    input.value = n ? fmtNum.format(n) : "";
  });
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
  desuscribir = [
    store.escucharMovimientos(m => { movimientos = m; render(); }, e => {
      console.error(e);
      toast("Sin permiso para ver los datos. Revisa las reglas de Firestore.", true);
    }),
    store.escucharAjustes(a => { ajustes = a; render(); }),
    store.escucharConceptos(c => { conceptosExtra = c; renderCategorias(); })
  ];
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
  document.querySelectorAll(".nombre-iglesia").forEach(el => { el.textContent = NOMBRE_IGLESIA; });
  $("#fecha").value = hoyISO();
  cambiarTipo("ingreso");
  formatearCampoMonto($("#monto"));
  formatearCampoMonto($("#umbral"));

  document.querySelectorAll("[data-tipo]").forEach(b => b.addEventListener("click", () => cambiarTipo(b.dataset.tipo)));
  document.querySelectorAll("[data-filtro]").forEach(b => b.addEventListener("click", () => {
    filtroActual = b.dataset.filtro;
    document.querySelectorAll("[data-filtro]").forEach(x => x.setAttribute("aria-pressed", x === b));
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
