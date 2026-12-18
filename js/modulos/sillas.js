// Módulo: sillas. Cada creyente se compromete con una o más sillas y las paga completas o por abonos.
// Cada abono entra a la Caja general como ingreso "Sillas" y cada gasto sale como egreso.
// Aquí además se separa el dinero en efectivo y en cuenta, con traslados (retiro de la cuenta
// o consignación) que no cambian el total de la caja.
import {
  $, $$, el, fmt, toast, hoyISO, fechaLegible, leerMonto, ponerMonto, formatearCampoMonto,
  sinEsperarDeMas, porcentaje, nivelDe, renderConsejos, tablaConsejos
} from "../util.js";
import { NOMBRE_IGLESIA } from "../firebase-config.js";

// Valor de cada silla para los compromisos nuevos (se puede cambiar por creyente).
const PRECIO_SILLA = 200000;

const MEDIOS = { efectivo: "Efectivo", cuenta: "Cuenta" };
const otroMedio = medio => (medio === "efectivo" ? "cuenta" : "efectivo");

const ESTADOS = {
  pagado:   { texto: "Pagado completo", chip: "verde" },
  abonando: { texto: "Abonando",        chip: "naranja" },
  sin:      { texto: "Sin abonos",      chip: "rojo" }
};

// Movimientos de la Caja general que corresponden a cada abono y a cada gasto.
const idCajaAbono = id => `silla_${id}`;
const idCajaGasto = id => `sillagasto_${id}`;

const porFecha = (a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn - b.creadoEn;
// Cuántos creyentes y movimientos se ven en la pantalla; el resto, en "Ver todos".
const LIMITE = 5;
const sillasTexto = n => (n === 1 ? "1 silla" : `${n} sillas`);

const HTML = `
  <div class="mod-cabecera">
    <a href="#" class="btn btn-chico">← Inicio</a>
    <h2>🪑 Sillas</h2>
  </div>

  <section class="card">
    <h3>Resumen</h3>
    <div class="meta-bloque">
      <div class="meta-fila">
        <span>Recogido</span>
        <strong data-s="pct">—</strong>
      </div>
      <div class="barra-meta"><div data-s="barra"></div></div>
      <p class="muted chico"><span data-s="recogido">$ 0</span> de <span data-s="comprometido">$ 0</span> comprometidos · <span data-s="falta-texto"></span></p>
    </div>
    <div class="cifras">
      <div><p class="muted chico">Sillas comprometidas</p><p class="cifra" data-s="sillas">0</p></div>
      <div><p class="muted chico">Sillas ya pagadas</p><p class="cifra" data-s="cubiertas">0</p></div>
      <div><p class="muted chico">Pagaron completo</p><p class="cifra" data-s="completos">0</p></div>
      <div><p class="muted chico">Falta por recoger</p><p class="cifra cifra-rojo" data-s="falta">$ 0</p></div>
    </div>
  </section>

  <section class="card">
    <h3>💰 Dónde está el dinero</h3>
    <div class="cifras">
      <div><p class="muted chico">💵 En efectivo</p><p class="cifra" data-s="efectivo">$ 0</p></div>
      <div><p class="muted chico">🏦 En cuenta</p><p class="cifra" data-s="cuenta">$ 0</p></div>
      <div><p class="muted chico">Total disponible</p><p class="cifra" data-s="disponible">$ 0</p></div>
    </div>
    <p class="muted chico" data-s="gastado"></p>
    <div class="botones-dinero solo-editor">
      <button class="btn btn-chico" type="button" data-s="retirar">🏦 → 💵 Saqué de la cuenta</button>
      <button class="btn btn-chico" type="button" data-s="consignar">💵 → 🏦 Consigné a la cuenta</button>
      <button class="btn btn-chico" type="button" data-s="gasto">🧾 Registrar gasto</button>
    </div>
  </section>

  <section class="card">
    <h3>💡 Para mejorar</h3>
    <ul class="consejos" data-s="consejos"></ul>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Creyentes comprometidos</h3>
      <button class="btn btn-chico btn-ingreso-suave solo-editor" type="button" data-s="agregar">+ Agregar</button>
    </div>
    <input type="search" data-s="buscar" placeholder="Buscar por nombre…" aria-label="Buscar creyente">
    <p class="ayuda" data-s="ayuda-lista">Los últimos registrados salen primero. Toca un nombre para ver sus abonos y fechas.</p>
    <ul class="lista" data-s="lista"></ul>
    <p class="muted vacio" data-s="vacia">Agrega al primer creyente con el botón “+ Agregar”.</p>
    <button class="btn btn-ver-todos" type="button" data-s="ver-creyentes"></button>
  </section>

  <section class="card">
    <h3>Movimientos del dinero</h3>
    <p class="ayuda">Abonos, retiros de la cuenta, consignaciones y gastos. Lo último registrado sale primero.</p>
    <ul class="lista" data-s="movs"></ul>
    <p class="muted vacio" data-s="movs-vacia">Todavía no hay movimientos.</p>
    <button class="btn btn-ver-todos" type="button" data-s="ver-movs"></button>
  </section>

  <dialog class="dlg-completo" data-s="dlg-creyentes">
    <div class="dlg-cabecera">
      <h2>🪑 Creyentes <small data-s="todos-cuenta"></small></h2>
      <button class="btn btn-chico" type="button" data-s="cerrar-creyentes">✕ Cerrar</button>
    </div>
    <input type="search" data-s="buscar-todos" placeholder="Buscar por nombre…" aria-label="Buscar creyente">
    <div class="filtros filtros-sillas" role="group" aria-label="Filtrar creyentes">
      <button type="button" data-sf="todos" aria-pressed="true">Todos</button>
      <button type="button" data-sf="debe" aria-pressed="false">Deben</button>
      <button type="button" data-sf="pagado" aria-pressed="false">Pagados</button>
    </div>
    <ul class="lista" data-s="lista-todos"></ul>
    <p class="muted vacio" data-s="vacia-todos">Nadie coincide con la búsqueda.</p>
  </dialog>

  <dialog class="dlg-completo" data-s="dlg-movs">
    <div class="dlg-cabecera">
      <h2>Movimientos <small data-s="movs-cuenta"></small></h2>
      <button class="btn btn-chico" type="button" data-s="cerrar-movs">✕ Cerrar</button>
    </div>
    <ul class="lista" data-s="movs-todos"></ul>
  </dialog>

  <dialog data-s="dlg-creyente">
    <form data-s="form-creyente">
      <h2 data-s="creyente-titulo">Agregar creyente</h2>
      <label for="s-nombre">Nombre completo</label>
      <input id="s-nombre" data-s="creyente-nombre" type="text" maxlength="80" required>
      <div class="fila">
        <div>
          <label for="s-cantidad">¿Cuántas sillas va a dar?</label>
          <input id="s-cantidad" data-s="creyente-sillas" type="number" min="1" max="100" step="1" inputmode="numeric" required>
        </div>
        <div>
          <label for="s-precio">Valor de cada silla</label>
          <div class="campo-monto"><span>$</span><input id="s-precio" data-s="creyente-precio" type="text" inputmode="numeric"></div>
        </div>
      </div>
      <label for="s-telefono">Celular (opcional)</label>
      <input id="s-telefono" data-s="creyente-telefono" type="tel" inputmode="tel" maxlength="15" placeholder="300 123 4567">
      <p class="ayuda">Con el celular, el comprobante de cada abono le llega directo por WhatsApp.</p>
      <p class="evaluacion" data-s="creyente-total" data-estado="neutro"></p>
      <div class="dlg-botones">
        <button class="btn" type="button" data-s="creyente-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </div>
      <button class="btn-enlace btn-peligro" type="button" data-s="creyente-borrar" hidden>Eliminar creyente</button>
    </form>
  </dialog>

  <dialog data-s="dlg-abono">
    <form data-s="form-abono">
      <h2 data-s="abono-titulo"></h2>
      <p class="muted" data-s="abono-info"></p>
      <label for="s-abono-monto">Monto</label>
      <div class="campo-monto"><span>$</span><input id="s-abono-monto" data-s="abono-monto" type="text" inputmode="numeric" required></div>
      <button class="btn-enlace" type="button" data-s="abono-todo">Pagar todo lo que falta</button>
      <div class="fila">
        <div>
          <label for="s-abono-fecha">Fecha</label>
          <input id="s-abono-fecha" data-s="abono-fecha" type="date" required>
        </div>
        <div>
          <label>¿Cómo pagó?</label>
          <div class="filtros filtros-medio" role="group" aria-label="Cómo pagó" data-s="abono-medio">
            <button type="button" data-medio="efectivo" aria-pressed="true">💵 Efectivo</button>
            <button type="button" data-medio="cuenta" aria-pressed="false">🏦 Cuenta</button>
          </div>
        </div>
      </div>
      <label for="s-abono-nota">Nota (opcional)</label>
      <input id="s-abono-nota" data-s="abono-nota" type="text" maxlength="120" placeholder="Ej.: Nequi, transferencia, lo trajo la esposa…">
      <p class="evaluacion" data-s="abono-vista" hidden></p>
      <div class="dlg-botones">
        <button class="btn" type="button" data-s="abono-cancelar">Cancelar</button>
        <button class="btn btn-primario btn-ingreso" type="submit" data-s="abono-ok">Registrar abono</button>
      </div>
    </form>
  </dialog>

  <dialog data-s="dlg-detalle">
    <form method="dialog">
      <h2 data-s="det-nombre"></h2>
      <p class="muted" data-s="det-info"></p>
      <div class="meta-bloque">
        <div class="meta-fila">
          <span data-s="det-estado"></span>
          <strong data-s="det-pct">—</strong>
        </div>
        <div class="barra-meta"><div data-s="det-barra"></div></div>
        <p class="muted chico" data-s="det-fechas"></p>
      </div>
      <div class="cifras">
        <div><p class="muted chico">Total</p><p class="cifra" data-s="det-total">$ 0</p></div>
        <div><p class="muted chico">Abonado</p><p class="cifra" data-s="det-abonado">$ 0</p></div>
        <div><p class="muted chico">Falta</p><p class="cifra cifra-rojo" data-s="det-falta">$ 0</p></div>
      </div>
      <h3>Abonos</h3>
      <ul class="lista" data-s="det-abonos"></ul>
      <p class="muted vacio" data-s="det-vacia">Todavía no ha abonado.</p>
      <div class="det-acciones">
        <button class="btn btn-ingreso-suave solo-editor" type="button" data-s="det-abonar">+ Abonar</button>
        <button class="btn solo-editor" type="button" data-s="det-editar">✏️ Editar</button>
        <button class="btn btn-whatsapp" type="button" data-s="det-wa">📲 Enviar estado de cuenta</button>
      </div>
      <div class="dlg-botones dlg-uno">
        <button class="btn" value="cerrar">Cerrar</button>
      </div>
    </form>
  </dialog>

  <dialog data-s="dlg-mov">
    <form data-s="form-mov">
      <h2 data-s="mov-titulo"></h2>
      <p class="muted" data-s="mov-info"></p>
      <div data-s="mov-desde-campo">
        <label>¿De dónde sale la plata?</label>
        <div class="filtros filtros-medio" role="group" aria-label="De dónde sale" data-s="mov-desde">
          <button type="button" data-medio="efectivo" aria-pressed="true">💵 Efectivo</button>
          <button type="button" data-medio="cuenta" aria-pressed="false">🏦 Cuenta</button>
        </div>
      </div>
      <div class="fila">
        <div>
          <label for="s-mov-monto">Monto</label>
          <div class="campo-monto"><span>$</span><input id="s-mov-monto" data-s="mov-monto" type="text" inputmode="numeric" required></div>
        </div>
        <div>
          <label for="s-mov-fecha">Fecha</label>
          <input id="s-mov-fecha" data-s="mov-fecha" type="date" required>
        </div>
      </div>
      <label for="s-mov-desc" data-s="mov-desc-label">Descripción</label>
      <input id="s-mov-desc" data-s="mov-desc" type="text" maxlength="120">
      <div class="dlg-botones">
        <button class="btn" type="button" data-s="mov-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </div>
    </form>
  </dialog>
`;

export function crearModuloSillas() {
  let store, alCambiar;
  let creyentes = [];
  let abonos = [];
  let movs = [];
  let filtro = "todos";
  let creyenteAbierto = null;
  let abonoPara = null;
  let detalleId = null;
  let movTipo = null;
  let idsCaja = null;
  const cargado = { abonos: false, movs: false };
  const enviadosCaja = new Set();
  const seccion = el("section", { class: "vista", id: "mod-sillas", hidden: true });
  seccion.innerHTML = HTML;
  const q = nombre => $(`[data-s="${nombre}"]`, seccion);

  formatearCampoMonto(q("creyente-precio"));
  formatearCampoMonto(q("abono-monto"));
  formatearCampoMonto(q("mov-monto"));

  // Selector de efectivo / cuenta.
  const medioDe = grupo => grupo.dataset.valor || "efectivo";
  function elegirMedio(grupo, medio) {
    grupo.dataset.valor = medio;
    $$("[data-medio]", grupo).forEach(b => b.setAttribute("aria-pressed", b.dataset.medio === medio));
  }
  for (const grupo of [q("abono-medio"), q("mov-desde")]) {
    $$("[data-medio]", grupo).forEach(b => b.addEventListener("click", () => elegirMedio(grupo, b.dataset.medio)));
  }

  // ---------- Cálculos ----------

  const totalDe = c => (c.sillas || 1) * (c.precio ?? PRECIO_SILLA);
  // Sillas que ya quedaron pagadas con lo abonado (las completas).
  const cubiertasDe = (c, abonado) => Math.min(c.sillas || 1, Math.floor(abonado / (c.precio ?? PRECIO_SILLA)));

  // Estado de cuenta de un creyente: cuánto debe, cuánto abonó, cuándo y si ya terminó.
  function cuentaDe(c) {
    const suyos = abonos.filter(a => a.creyenteId === c.id).sort(porFecha);
    const total = totalDe(c);
    let abonado = 0, fechaCompleto = null;
    for (const a of suyos) {
      abonado += a.monto;
      if (!fechaCompleto && total && abonado >= total) fechaCompleto = a.fecha;
    }
    const estado = total && abonado >= total ? "pagado" : abonado > 0 ? "abonando" : "sin";
    return {
      suyos, total, abonado, estado, fechaCompleto,
      falta: Math.max(0, total - abonado),
      ultimo: suyos.at(-1)?.fecha ?? null
    };
  }

  // Dinero en efectivo y en cuenta, contando solo lo que cumple incluir(fecha).
  function flujo(incluir = () => true) {
    const vacio = () => ({ abonos: 0, entra: 0, sale: 0, gastos: 0, saldo: 0 });
    const f = { efectivo: vacio(), cuenta: vacio() };
    for (const a of abonos) if (incluir(a.fecha)) f[a.medio].abonos += a.monto;
    for (const m of movs) {
      if (!incluir(m.fecha)) continue;
      if (m.tipo === "traslado") { f[m.desde].sale += m.monto; f[otroMedio(m.desde)].entra += m.monto; }
      else f[m.desde].gastos += m.monto;
    }
    for (const x of Object.values(f)) x.saldo = x.abonos + x.entra - x.sale - x.gastos;
    return f;
  }

  function totales() {
    const cuentas = creyentes.map(c => ({ c, ...cuentaDe(c) }));
    const comprometido = cuentas.reduce((s, x) => s + x.total, 0);
    const recogido = abonos.reduce((s, a) => s + a.monto, 0);
    return {
      cuentas, comprometido, recogido,
      sillas: creyentes.reduce((s, c) => s + (c.sillas || 1), 0),
      cubiertas: cuentas.reduce((s, x) => s + cubiertasDe(x.c, x.abonado), 0),
      falta: cuentas.reduce((s, x) => s + x.falta, 0),
      completos: cuentas.filter(x => x.estado === "pagado").length,
      gastado: movs.filter(m => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0),
      pct: comprometido ? recogido / comprometido : null
    };
  }

  function diasDesde(iso) {
    return Math.floor((new Date(`${hoyISO()}T00:00:00Z`) - new Date(`${iso}T00:00:00Z`)) / 86400000);
  }

  const lista = nombres => nombres.slice(0, 5).join(", ") + (nombres.length > 5 ? ` y ${nombres.length - 5} más` : "");

  function consejosSillas() {
    if (!creyentes.length) return [{ nivel: "info", texto: "Agrega a los creyentes que se comprometieron con sillas para ver el análisis." }];
    const t = totales();
    const f = flujo();
    const out = [];

    if (t.pct >= 1) out.push({ nivel: "bien", texto: `¡Se recogió todo lo comprometido! ${fmt.format(t.recogido)} por ${sillasTexto(t.sillas)}.` });
    else out.push({
      nivel: t.pct >= 0.7 ? "bien" : t.pct >= 0.3 ? "atencion" : "alerta",
      texto: `Va recogido el ${porcentaje(t.pct)} de lo comprometido: faltan ${fmt.format(t.falta)} de ${fmt.format(t.comprometido)}.`
    });

    const sinAbono = t.cuentas.filter(x => x.estado === "sin").map(x => x.c.nombre).sort((a, b) => a.localeCompare(b, "es"));
    if (sinAbono.length) out.push({ nivel: "alerta", texto: `Todavía no han abonado (${sinAbono.length}): ${lista(sinAbono)}.` });

    const quietos = t.cuentas.filter(x => x.estado === "abonando" && diasDesde(x.ultimo) > 30)
      .sort((a, b) => a.ultimo.localeCompare(b.ultimo));
    if (quietos.length) out.push({
      nivel: "atencion",
      texto: `Hace más de un mes que no abonan: ${lista(quietos.map(x => `${x.c.nombre} (falta ${fmt.format(x.falta)})`))}.`
    });

    if (t.completos) out.push({ nivel: "bien", texto: `${t.completos} de ${creyentes.length} creyente(s) ya pagaron completo. Un agradecimiento en el culto anima a los demás.` });

    for (const medio of ["efectivo", "cuenta"]) {
      if (f[medio].saldo < 0) out.push({ nivel: "alerta", texto: `${medio === "efectivo" ? "El efectivo" : "La cuenta"} quedó en ${fmt.format(f[medio].saldo)}. Revisa si falta registrar un abono o si un traslado o gasto quedó mal.` });
    }
    if (f.efectivo.saldo >= 1000000) out.push({ nivel: "atencion", texto: `Tienes ${fmt.format(f.efectivo.saldo)} en efectivo. Es más seguro consignarlo a la cuenta.` });

    const disponible = f.efectivo.saldo + f.cuenta.saldo;
    if (disponible >= PRECIO_SILLA) out.push({
      nivel: "info",
      texto: `Con lo disponible (${fmt.format(disponible)}) se pueden pagar ${Math.floor(disponible / PRECIO_SILLA)} silla(s) de ${fmt.format(PRECIO_SILLA)}.`
    });
    return out;
  }

  // ---------- Pantalla ----------

  function render() {
    const t = totales();
    const f = flujo();

    q("pct").textContent = porcentaje(t.pct);
    q("pct").dataset.nivel = nivelDe(t.pct);
    q("barra").style.width = `${Math.min(100, (t.pct || 0) * 100)}%`;
    q("barra").dataset.nivel = nivelDe(t.pct);
    q("recogido").textContent = fmt.format(t.recogido);
    q("comprometido").textContent = fmt.format(t.comprometido);
    q("falta-texto").textContent = t.comprometido && !t.falta ? "todo recogido" : `faltan ${fmt.format(t.falta)}`;
    q("sillas").textContent = String(t.sillas);
    q("cubiertas").textContent = `${t.cubiertas} de ${t.sillas}`;
    q("completos").textContent = `${t.completos} de ${creyentes.length} creyentes`;
    q("falta").textContent = fmt.format(t.falta);

    q("efectivo").textContent = fmt.format(f.efectivo.saldo);
    q("cuenta").textContent = fmt.format(f.cuenta.saldo);
    q("efectivo").classList.toggle("cifra-rojo", f.efectivo.saldo < 0);
    q("cuenta").classList.toggle("cifra-rojo", f.cuenta.saldo < 0);
    q("disponible").textContent = fmt.format(f.efectivo.saldo + f.cuenta.saldo);
    q("gastado").textContent = t.gastado ? `Ya se gastaron ${fmt.format(t.gastado)} de lo recogido.` : "";

    renderConsejos(q("consejos"), consejosSillas());
    renderCreyentes(t.cuentas);
    renderMovs();
    if (q("dlg-detalle").open) renderDetalle();
    alCambiar?.();
  }

  // Lo último registrado primero.
  const recientes = (a, b) => (b.creadoEn || 0) - (a.creadoEn || 0) || (b.fecha || "").localeCompare(a.fecha || "");

  function filaCreyente(x) {
    const pct = x.total ? x.abonado / x.total : null;
    const chip = x.estado === "pagado" ? `Pagado completo · ${fechaLegible(x.fechaCompleto)}`
      : x.estado === "abonando" ? `Último abono · ${fechaLegible(x.ultimo)}`
      : "Sin abonos todavía";
    return el("li", { class: "mov silla" },
      el("button", { class: "mov-info silla-abrir", type: "button", onclick: () => abrirDetalle(x.c) },
        el("strong", { text: x.c.nombre }),
        el("span", { text: `${sillasTexto(x.c.sillas || 1)} · abonado ${fmt.format(x.abonado)} de ${fmt.format(x.total)}` }),
        el("span", { class: `chip chip-${ESTADOS[x.estado].chip}`, text: chip }),
        el("div", { class: "barra-meta barra-fina" },
          el("div", { "data-nivel": nivelDe(pct), style: `width:${Math.min(100, (pct || 0) * 100)}%` }))
      ),
      el("div", { class: x.falta ? "silla-lado" : "silla-lado silla-pagada" },
        el("small", { text: x.falta ? "Falta" : "Listo" }),
        el("strong", { text: x.falta ? fmt.format(x.falta) : "✓ Pagado" }),
        x.falta > 0 && el("button", {
          class: "btn btn-chico btn-ingreso-suave solo-editor", type: "button", text: "Abonar",
          "aria-label": `Registrar abono de ${x.c.nombre}`, onclick: () => abrirAbono(x.c)
        })
      )
    );
  }

  function renderCreyentes(cuentas) {
    const ordenados = [...cuentas].sort((a, b) => recientes(a.c, b.c));
    const coincide = (x, texto) => !texto || x.c.nombre.toLowerCase().includes(texto);

    // En la pantalla: los últimos registrados, o todo lo que coincida con la búsqueda.
    const texto = q("buscar").value.trim().toLowerCase();
    const visibles = texto ? ordenados.filter(x => coincide(x, texto)) : ordenados.slice(0, LIMITE);
    q("vacia").hidden = visibles.length > 0;
    q("vacia").textContent = creyentes.length ? "Nadie coincide con la búsqueda." : "Agrega al primer creyente con el botón “+ Agregar”.";
    q("lista").replaceChildren(...visibles.map(filaCreyente));
    q("ayuda-lista").hidden = !creyentes.length;
    q("ver-creyentes").hidden = Boolean(texto) || ordenados.length <= LIMITE;
    q("ver-creyentes").textContent = `Ver todos los creyentes (${ordenados.length}) →`;

    // En "Ver todos": la lista completa con búsqueda y filtros.
    const textoTodos = q("buscar-todos").value.trim().toLowerCase();
    const todos = ordenados
      .filter(x => coincide(x, textoTodos))
      .filter(x => filtro === "todos" || (filtro === "pagado" ? x.estado === "pagado" : x.estado !== "pagado"));
    q("todos-cuenta").textContent = `(${todos.length} de ${ordenados.length})`;
    q("vacia-todos").hidden = todos.length > 0;
    q("lista-todos").replaceChildren(...todos.map(filaCreyente));
  }

  function filaMov(m) {
    if (m.clase === "abono") {
      const nombre = creyentes.find(c => c.id === m.creyenteId)?.nombre || m.nombre;
      return el("li", { class: "mov mov-ingreso" },
        el("span", { class: "mov-icono", text: "↑" }),
        el("div", { class: "mov-info" },
          el("strong", { text: `Abono · ${nombre}` }),
          el("span", { text: `${fechaLegible(m.fecha)} · ${MEDIOS[m.medio]}${m.nota ? ` · ${m.nota}` : ""}` })
        ),
        el("span", { class: "mov-monto", text: `+${fmt.format(m.monto)}` }),
        el("button", { class: "mov-borrar", type: "button", title: "Eliminar", text: "✕", "aria-label": `Eliminar abono de ${nombre}`, onclick: () => eliminarAbono(m) })
      );
    }
    const traslado = m.clase === "traslado";
    const titulo = traslado
      ? (m.desde === "cuenta" ? "Retiro: de la cuenta a efectivo" : "Consignación: de efectivo a la cuenta")
      : `Gasto · ${m.descripcion}`;
    const detalle = traslado ? m.descripcion : `Salió de ${m.desde === "cuenta" ? "la cuenta" : "efectivo"}`;
    return el("li", { class: traslado ? "mov mov-traslado" : "mov mov-egreso" },
      el("span", { class: "mov-icono", text: traslado ? "⇄" : "↓" }),
      el("div", { class: "mov-info" },
        el("strong", { text: titulo }),
        el("span", { text: detalle ? `${fechaLegible(m.fecha)} · ${detalle}` : fechaLegible(m.fecha) })
      ),
      el("span", { class: "mov-monto", text: traslado ? fmt.format(m.monto) : `−${fmt.format(m.monto)}` }),
      el("button", { class: "mov-borrar", type: "button", title: "Eliminar", text: "✕", "aria-label": `Eliminar ${titulo}`, onclick: () => eliminarMov(m) })
    );
  }

  function renderMovs() {
    const todos = [
      ...abonos.map(a => ({ ...a, clase: "abono" })),
      ...movs.map(m => ({ ...m, clase: m.tipo }))
    ].sort(recientes);

    q("movs-vacia").hidden = todos.length > 0;
    q("movs").replaceChildren(...todos.slice(0, LIMITE).map(filaMov));
    q("ver-movs").hidden = todos.length <= LIMITE;
    q("ver-movs").textContent = `Ver todos los movimientos (${todos.length}) →`;
    q("movs-cuenta").textContent = `(${todos.length})`;
    q("movs-todos").replaceChildren(...todos.map(filaMov));
  }

  // ---------- Detalle de un creyente ----------

  function abrirDetalle(c) {
    detalleId = c.id;
    renderDetalle();
    q("dlg-detalle").showModal();
  }

  function renderDetalle() {
    const c = creyentes.find(x => x.id === detalleId);
    if (!c) { q("dlg-detalle").close(); return; }
    const x = cuentaDe(c);
    const pct = x.total ? x.abonado / x.total : null;

    q("det-nombre").textContent = c.nombre;
    q("det-info").textContent = `Va a dar ${sillasTexto(c.sillas || 1)} (${cubiertasDe(c, x.abonado)} ya pagada(s)) · cada una de ${fmt.format(c.precio ?? PRECIO_SILLA)}${c.telefono ? ` · Cel. ${c.telefono}` : ""}`;
    q("det-estado").textContent = ESTADOS[x.estado].texto;
    q("det-pct").textContent = porcentaje(pct);
    q("det-pct").dataset.nivel = nivelDe(pct);
    q("det-barra").style.width = `${Math.min(100, (pct || 0) * 100)}%`;
    q("det-barra").dataset.nivel = nivelDe(pct);
    q("det-fechas").textContent = x.estado === "pagado"
      ? `Primer abono: ${fechaLegible(x.suyos[0].fecha)} · Pagó completo el ${fechaLegible(x.fechaCompleto)}`
      : x.suyos.length
        ? `Primer abono: ${fechaLegible(x.suyos[0].fecha)} · Último abono: ${fechaLegible(x.ultimo)} (hace ${diasDesde(x.ultimo)} día(s))`
        : "Todavía no ha hecho ningún abono.";
    q("det-total").textContent = fmt.format(x.total);
    q("det-abonado").textContent = fmt.format(x.abonado);
    q("det-falta").textContent = fmt.format(x.falta);
    q("det-abonar").hidden = !x.falta;

    q("det-vacia").hidden = x.suyos.length > 0;
    let acumulado = 0;
    q("det-abonos").replaceChildren(...x.suyos.map((a, i) => {
      acumulado += a.monto;
      const completo = acumulado >= x.total && acumulado - a.monto < x.total;
      return el("li", { class: "mov mov-ingreso" },
        el("span", { class: "mov-icono", text: String(i + 1) }),
        el("div", { class: "mov-info" },
          el("strong", { text: fmt.format(a.monto) }),
          el("span", { text: `${fechaLegible(a.fecha)} · ${MEDIOS[a.medio]}${a.nota ? ` · ${a.nota}` : ""}` }),
          completo && el("span", { class: "chip chip-verde", text: "Con este abono pagó completo" })
        ),
        el("button", {
          class: "btn-wa", type: "button", title: "Enviar comprobante por WhatsApp", text: "📲",
          "aria-label": `Enviar comprobante del abono del ${fechaLegible(a.fecha)}`, onclick: () => enviarComprobante(a)
        }),
        el("button", { class: "mov-borrar", type: "button", title: "Eliminar", text: "✕", "aria-label": `Eliminar abono del ${fechaLegible(a.fecha)}`, onclick: () => eliminarAbono(a) })
      );
    }).reverse());
  }

  // ---------- Creyentes ----------

  function mostrarTotalCreyente() {
    const sillas = Math.max(1, Math.floor(Number(q("creyente-sillas").value) || 1));
    const precio = leerMonto(q("creyente-precio").value);
    q("creyente-total").textContent = `Total del compromiso: ${fmt.format(sillas * precio)}`;
  }

  function abrirCreyente(c = null) {
    creyenteAbierto = c;
    q("creyente-titulo").textContent = c ? "Editar creyente" : "Agregar creyente";
    q("creyente-nombre").value = c ? c.nombre : "";
    q("creyente-sillas").value = c ? c.sillas || 1 : 1;
    ponerMonto(q("creyente-precio"), c ? c.precio ?? PRECIO_SILLA : PRECIO_SILLA);
    q("creyente-telefono").value = c?.telefono || "";
    q("creyente-borrar").hidden = !c;
    mostrarTotalCreyente();
    q("dlg-creyente").showModal();
    if (!c) q("creyente-nombre").focus();
  }

  async function guardarCreyente(ev) {
    ev.preventDefault();
    const nombre = q("creyente-nombre").value.trim().replace(/\s+/g, " ");
    if (!nombre) { toast("Escribe el nombre", true); return; }
    const repetido = creyentes.find(x => x.nombre.toLowerCase() === nombre.toLowerCase() && x.id !== creyenteAbierto?.id);
    if (repetido) { toast("Ya hay un creyente con ese nombre", true); return; }
    const sillas = Math.floor(Number(q("creyente-sillas").value));
    if (!(sillas >= 1)) { toast("Escribe cuántas sillas (mínimo 1)", true); q("creyente-sillas").focus(); return; }
    const precio = leerMonto(q("creyente-precio").value);
    if (precio <= 0) { toast("Escribe el valor de cada silla", true); q("creyente-precio").focus(); return; }
    if (creyenteAbierto) {
      const { abonado } = cuentaDe(creyenteAbierto);
      if (sillas * precio < abonado) { toast(`Ya abonó ${fmt.format(abonado)}: el compromiso no puede quedar por debajo de eso.`, true); return; }
    }
    const data = { nombre, sillas, precio, telefono: q("creyente-telefono").value.replace(/\D/g, "") };
    try {
      await sinEsperarDeMas(creyenteAbierto
        ? store.combinar("sillasCreyentes", creyenteAbierto.id, data)
        : store.crear("sillasCreyentes", data));
      q("dlg-creyente").close();
      toast(creyenteAbierto ? "Creyente actualizado" : `${nombre} agregado: ${sillasTexto(sillas)}`);
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function borrarCreyente() {
    const c = creyenteAbierto;
    const suyos = abonos.filter(a => a.creyenteId === c.id);
    if (suyos.length) { toast(`${c.nombre} tiene ${suyos.length} abono(s). Quítalos primero.`, true); return; }
    if (!confirm(`¿Eliminar a ${c.nombre} de la lista de sillas?`)) return;
    try {
      await sinEsperarDeMas(store.eliminar("sillasCreyentes", c.id));
      q("dlg-creyente").close();
      toast("Creyente eliminado");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  // ---------- Abonos ----------

  function abrirAbono(c) {
    const x = cuentaDe(c);
    abonoPara = c;
    q("abono-titulo").textContent = `Abono de ${c.nombre}`;
    q("abono-info").textContent = `${sillasTexto(c.sillas || 1)} · Total ${fmt.format(x.total)} · Abonado ${fmt.format(x.abonado)} · Falta ${fmt.format(x.falta)}`;
    q("abono-monto").value = "";
    q("abono-fecha").value = hoyISO();
    q("abono-nota").value = "";
    elegirMedio(q("abono-medio"), "efectivo");
    mostrarVistaAbono();
    q("dlg-abono").showModal();
    q("abono-monto").focus();
  }

  function mostrarVistaAbono() {
    const monto = leerMonto(q("abono-monto").value);
    const { falta } = cuentaDe(abonoPara);
    const vista = q("abono-vista");
    vista.hidden = !monto;
    if (!monto) return;
    if (monto > falta) { vista.dataset.estado = "rojo"; vista.textContent = `Es más de lo que falta (${fmt.format(falta)}).`; }
    else if (monto === falta) { vista.dataset.estado = "verde"; vista.textContent = "Con este pago queda pagado completo."; }
    else { vista.dataset.estado = "naranja"; vista.textContent = `Después de este abono le faltarán ${fmt.format(falta - monto)}.`; }
  }

  async function guardarAbono(ev) {
    ev.preventDefault();
    const c = abonoPara;
    const { falta } = cuentaDe(c);
    const monto = leerMonto(q("abono-monto").value);
    if (monto <= 0) { toast("Escribe el monto", true); q("abono-monto").focus(); return; }
    if (monto > falta) { toast(`Solo le faltan ${fmt.format(falta)}. Si se comprometió con otra silla, edita su número de sillas.`, true); return; }
    const abono = {
      creyenteId: c.id, nombre: c.nombre, monto,
      fecha: q("abono-fecha").value || hoyISO(),
      medio: medioDe(q("abono-medio")),
      nota: q("abono-nota").value.trim()
    };
    const btn = q("abono-ok");
    btn.disabled = true;
    try {
      const id = store.nuevoId("sillasAbonos");
      enviadosCaja.add(idCajaAbono(id));
      await sinEsperarDeMas(store.lote([
        { op: "set", col: "sillasAbonos", id, data: abono },
        { op: "set", col: "movimientos", id: idCajaAbono(id), data: movimientoAbono(abono, id) }
      ]));
      q("dlg-abono").close();
      toast(monto === falta ? `${c.nombre} pagó completo` : `Abono registrado. Le faltan ${fmt.format(falta - monto)}`);
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar el abono", true);
    } finally {
      btn.disabled = false;
    }
  }

  async function eliminarAbono(a) {
    const nombre = creyentes.find(c => c.id === a.creyenteId)?.nombre || a.nombre;
    if (!confirm(`¿Eliminar el abono de ${nombre} por ${fmt.format(a.monto)} (${fechaLegible(a.fecha)})?`)) return;
    try {
      // Marcado como enviado para que la sincronización no lo vuelva a crear mientras se borra.
      enviadosCaja.add(idCajaAbono(a.id));
      await sinEsperarDeMas(store.lote([
        { op: "delete", col: "sillasAbonos", id: a.id },
        { op: "delete", col: "movimientos", id: idCajaAbono(a.id) }
      ]));
      toast("Abono eliminado");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  // ---------- Traslados y gastos ----------

  // tipo: "retiro" (cuenta → efectivo), "consignacion" (efectivo → cuenta) o "gasto".
  function abrirMov(tipo) {
    movTipo = tipo;
    const f = flujo();
    q("mov-titulo").textContent = { retiro: "🏦 → 💵 Saqué de la cuenta", consignacion: "💵 → 🏦 Consigné a la cuenta", gasto: "🧾 Registrar gasto" }[tipo];
    q("mov-info").textContent = `Hay ${fmt.format(f.efectivo.saldo)} en efectivo y ${fmt.format(f.cuenta.saldo)} en la cuenta.`;
    q("mov-desde-campo").hidden = tipo !== "gasto";
    elegirMedio(q("mov-desde"), "efectivo");
    q("mov-desc-label").textContent = tipo === "gasto" ? "¿En qué se gastó?" : "Nota (opcional)";
    q("mov-desc").placeholder = tipo === "gasto" ? "Ej.: Pago de 10 sillas al proveedor" : "";
    q("mov-desc").required = tipo === "gasto";
    q("mov-monto").value = "";
    q("mov-desc").value = "";
    q("mov-fecha").value = hoyISO();
    q("dlg-mov").showModal();
    q("mov-monto").focus();
  }

  async function guardarMov(ev) {
    ev.preventDefault();
    const monto = leerMonto(q("mov-monto").value);
    if (monto <= 0) { toast("Escribe el monto", true); q("mov-monto").focus(); return; }
    const descripcion = q("mov-desc").value.trim();
    if (movTipo === "gasto" && !descripcion) { toast("Escribe en qué se gastó", true); q("mov-desc").focus(); return; }
    const desde = movTipo === "gasto" ? medioDe(q("mov-desde")) : movTipo === "retiro" ? "cuenta" : "efectivo";
    const disponible = flujo()[desde].saldo;
    if (monto > disponible) {
      toast(`${desde === "cuenta" ? "En la cuenta" : "En efectivo"} solo hay ${fmt.format(disponible)}.`, true);
      return;
    }
    const data = { tipo: movTipo === "gasto" ? "gasto" : "traslado", desde, monto, fecha: q("mov-fecha").value || hoyISO(), descripcion };
    try {
      const id = store.nuevoId("sillasMovs");
      enviadosCaja.add(idCajaGasto(id));
      await sinEsperarDeMas(store.lote([
        { op: "set", col: "sillasMovs", id, data },
        ...(data.tipo === "gasto" ? [{ op: "set", col: "movimientos", id: idCajaGasto(id), data: movimientoGasto(data, id) }] : [])
      ]));
      q("dlg-mov").close();
      toast(movTipo === "gasto" ? "Gasto registrado" : movTipo === "retiro" ? "Retiro registrado: pasó a efectivo" : "Consignación registrada: pasó a la cuenta");
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function eliminarMov(m) {
    const que = m.tipo === "gasto" ? `el gasto "${m.descripcion}"` : m.desde === "cuenta" ? "el retiro de la cuenta" : "la consignación";
    if (!confirm(`¿Eliminar ${que} por ${fmt.format(m.monto)} (${fechaLegible(m.fecha)})?`)) return;
    try {
      enviadosCaja.add(idCajaGasto(m.id));
      await sinEsperarDeMas(store.lote([
        { op: "delete", col: "sillasMovs", id: m.id },
        ...(m.tipo === "gasto" ? [{ op: "delete", col: "movimientos", id: idCajaGasto(m.id) }] : [])
      ]));
      toast("Movimiento eliminado");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  // ---------- Caja general ----------

  function movimientoAbono(a, id) {
    return {
      tipo: "ingreso", monto: a.monto, categoria: "Sillas",
      descripcion: `Abono sillas · ${a.nombre} (${MEDIOS[a.medio].toLowerCase()})`,
      fecha: a.fecha, origen: "sillas", refId: id
    };
  }

  function movimientoGasto(m, id) {
    return {
      tipo: "egreso", monto: m.monto, categoria: "Sillas",
      descripcion: `${m.descripcion} (de ${MEDIOS[m.desde].toLowerCase()})`,
      fecha: m.fecha, origen: "sillas", refId: id
    };
  }

  // Abonos y gastos registrados antes de que Sillas sumara a la Caja general: les crea su
  // movimiento. Los ids son fijos, así que repetirlo nunca duplica nada.
  function sincronizarCaja() {
    if (!idsCaja || !cargado.abonos || !cargado.movs) return;
    const ops = [
      ...abonos.filter(a => !idsCaja.has(idCajaAbono(a.id)))
        .map(a => ({ op: "set", col: "movimientos", id: idCajaAbono(a.id), data: movimientoAbono(a, a.id) })),
      ...movs.filter(m => m.tipo === "gasto" && !idsCaja.has(idCajaGasto(m.id)))
        .map(m => ({ op: "set", col: "movimientos", id: idCajaGasto(m.id), data: movimientoGasto(m, m.id) }))
    ].filter(o => !enviadosCaja.has(o.id));
    if (!ops.length) return;
    ops.forEach(o => enviadosCaja.add(o.id));
    store.lote(ops).catch(e => {
      console.error(e);
      ops.forEach(o => enviadosCaja.delete(o.id));
    });
  }

  // ---------- WhatsApp ----------

  // Con celular va directo al creyente; sin celular se elige el chat en WhatsApp.
  function abrirWhatsApp(c, texto) {
    const tel = (c?.telefono || "").replace(/\D/g, "");
    const numero = tel.length === 10 ? `57${tel}` : tel;
    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(texto)}`;
    window.open(url, "_blank", "noopener");
  }

  // Sin emojis: al pasar por el enlace de WhatsApp algunos se dañan.
  function enviarComprobante(a) {
    const c = creyentes.find(x => x.id === a.creyenteId);
    if (!c) return;
    const x = cuentaDe(c);
    const hasta = x.suyos.slice(0, x.suyos.findIndex(s => s.id === a.id) + 1);
    const abonadoHasta = hasta.reduce((s, b) => s + b.monto, 0);
    const falta = Math.max(0, x.total - abonadoHasta);
    abrirWhatsApp(c, [
      `*${NOMBRE_IGLESIA}*`,
      "*Comprobante de abono - Sillas*",
      "",
      `*Creyente:* ${c.nombre}`,
      `*Fecha:* ${fechaLegible(a.fecha)}`,
      `*Abono:* ${fmt.format(a.monto)} (${MEDIOS[a.medio]})`,
      `*Compromiso:* ${sillasTexto(c.sillas || 1)} - ${fmt.format(x.total)}`,
      `*Total abonado:* ${fmt.format(abonadoHasta)}`,
      falta ? `*Falta:* ${fmt.format(falta)}` : "*Estado:* Pagado completo. Muchas gracias!",
      "",
      "_Tesorería · ¡Dios le bendiga!_"
    ].join("\n"));
  }

  function enviarEstadoCuenta() {
    const c = creyentes.find(x => x.id === detalleId);
    if (!c) return;
    const x = cuentaDe(c);
    abrirWhatsApp(c, [
      `*${NOMBRE_IGLESIA}*`,
      "*Estado de cuenta - Sillas*",
      "",
      `*Creyente:* ${c.nombre}`,
      `*Compromiso:* ${sillasTexto(c.sillas || 1)} - ${fmt.format(x.total)}`,
      "",
      ...(x.suyos.length
        ? ["*Abonos:*", ...x.suyos.map(a => `- ${fechaLegible(a.fecha)}: ${fmt.format(a.monto)}`)]
        : ["Todavía no hay abonos registrados."]),
      "",
      `*Total abonado:* ${fmt.format(x.abonado)}`,
      x.falta ? `*Falta:* ${fmt.format(x.falta)}` : `*Estado:* Pagado completo el ${fechaLegible(x.fechaCompleto)}. Muchas gracias!`,
      "",
      "_Tesorería · ¡Dios le bendiga!_"
    ].join("\n"));
  }

  // ---------- Eventos ----------

  q("buscar").addEventListener("input", render);
  q("buscar-todos").addEventListener("input", render);
  q("ver-creyentes").addEventListener("click", () => q("dlg-creyentes").showModal());
  q("cerrar-creyentes").addEventListener("click", () => q("dlg-creyentes").close());
  q("ver-movs").addEventListener("click", () => q("dlg-movs").showModal());
  q("cerrar-movs").addEventListener("click", () => q("dlg-movs").close());
  $$("[data-sf]", seccion).forEach(b => b.addEventListener("click", () => {
    filtro = b.dataset.sf;
    $$("[data-sf]", seccion).forEach(x => x.setAttribute("aria-pressed", x === b));
    render();
  }));
  q("agregar").addEventListener("click", () => abrirCreyente());
  q("form-creyente").addEventListener("submit", guardarCreyente);
  q("creyente-cancelar").addEventListener("click", () => q("dlg-creyente").close());
  q("creyente-borrar").addEventListener("click", borrarCreyente);
  q("creyente-sillas").addEventListener("input", mostrarTotalCreyente);
  q("creyente-precio").addEventListener("input", mostrarTotalCreyente);

  q("form-abono").addEventListener("submit", guardarAbono);
  q("abono-cancelar").addEventListener("click", () => q("dlg-abono").close());
  q("abono-monto").addEventListener("input", mostrarVistaAbono);
  q("abono-todo").addEventListener("click", () => { ponerMonto(q("abono-monto"), cuentaDe(abonoPara).falta); mostrarVistaAbono(); });

  q("det-abonar").addEventListener("click", () => { const c = creyentes.find(x => x.id === detalleId); q("dlg-detalle").close(); if (c) abrirAbono(c); });
  q("det-editar").addEventListener("click", () => { const c = creyentes.find(x => x.id === detalleId); q("dlg-detalle").close(); if (c) abrirCreyente(c); });
  q("det-wa").addEventListener("click", enviarEstadoCuenta);

  q("retirar").addEventListener("click", () => abrirMov("retiro"));
  q("consignar").addEventListener("click", () => abrirMov("consignacion"));
  q("gasto").addEventListener("click", () => abrirMov("gasto"));
  q("form-mov").addEventListener("submit", guardarMov);
  q("mov-cancelar").addEventListener("click", () => q("dlg-mov").close());

  return {
    id: "sillas",
    titulo: "Sillas",
    icono: "🪑",
    seccion,

    iniciar(ctx) {
      store = ctx.store;
      alCambiar = ctx.alCambiar;
      return [
        store.escuchar("sillasCreyentes", docs => { creyentes = docs; render(); }),
        store.escuchar("sillasAbonos", docs => { abonos = docs; cargado.abonos = true; render(); sincronizarCaja(); }),
        store.escuchar("sillasMovs", docs => { movs = docs; cargado.movs = true; render(); sincronizarCaja(); }),
        store.escuchar("movimientos", docs => {
          idsCaja = new Set(docs.filter(d => d.origen === "sillas").map(d => d.id));
          sincronizarCaja();
        })
      ];
    },

    generarReporte(p) {
      const largo = p.prefijo.length;
      const enPeriodo = fecha => fecha.startsWith(p.prefijo);
      const antes = fecha => fecha.slice(0, largo) < p.prefijo;
      const hastaFin = fecha => fecha.slice(0, largo) <= p.prefijo;
      const ini = flujo(antes), fin = flujo(hastaFin), del = flujo(enPeriodo);
      const t = totales();
      const nombreDe = a => creyentes.find(c => c.id === a.creyenteId)?.nombre || a.nombre;
      const abonosP = abonos.filter(a => enPeriodo(a.fecha)).sort(porFecha);
      const movsP = movs.filter(m => enPeriodo(m.fecha)).sort(porFecha);
      const recogidoP = abonosP.reduce((s, a) => s + a.monto, 0);
      const cuentas = [...t.cuentas].sort((a, b) => a.c.nombre.localeCompare(b.c.nombre, "es"));
      const fila = (concepto, k) => [concepto, k(ini, del, fin, "efectivo"), k(ini, del, fin, "cuenta")];

      return {
        titulo: "Sillas",
        subtitulo: p.etiqueta,
        horizontal: true,
        resumen: [
          ["Sillas comprometidas", `${t.sillas} (${creyentes.length} creyentes)`],
          ["Total comprometido", t.comprometido],
          ["Recogido en el periodo", recogidoP],
          ["Recogido en total (a hoy)", t.recogido],
          ["Porcentaje recogido (a hoy)", porcentaje(t.pct)],
          ["Falta por recoger (a hoy)", t.falta],
          ["Sillas ya pagadas (a hoy)", `${t.cubiertas} de ${t.sillas}`],
          ["Pagaron completo", `${t.completos} de ${creyentes.length}`],
          ["Efectivo al cerrar el periodo", fin.efectivo.saldo],
          ["En cuenta al cerrar el periodo", fin.cuenta.saldo],
          ["Total disponible al cerrar el periodo", fin.efectivo.saldo + fin.cuenta.saldo]
        ],
        tablas: [
          {
            titulo: "Estado por creyente (a hoy)",
            columnas: [
              { titulo: "Nombre" }, { titulo: "Sillas" }, { titulo: "Sillas pagadas" }, { titulo: "Total", dinero: true }, { titulo: "Abonado", dinero: true },
              { titulo: "Falta", dinero: true }, { titulo: "Estado" }, { titulo: "Último abono" }, { titulo: "Pagó completo" }
            ],
            filas: cuentas.map(x => [
              x.c.nombre, String(x.c.sillas || 1), String(cubiertasDe(x.c, x.abonado)), x.total, x.abonado, x.falta, ESTADOS[x.estado].texto,
              x.ultimo ? fechaLegible(x.ultimo) : "", x.fechaCompleto ? fechaLegible(x.fechaCompleto) : ""
            ]),
            totales: ["Total", String(t.sillas), String(t.cubiertas), t.comprometido, t.recogido, t.falta, "", "", ""]
          },
          {
            titulo: "Abonos del periodo",
            columnas: [{ titulo: "Fecha" }, { titulo: "Creyente" }, { titulo: "Medio" }, { titulo: "Nota" }, { titulo: "Monto", dinero: true }],
            filas: abonosP.map(a => [fechaLegible(a.fecha), nombreDe(a), MEDIOS[a.medio], a.nota || "", a.monto]),
            totales: ["Total", "", "", "", recogidoP]
          },
          {
            titulo: "Traslados y gastos del periodo",
            columnas: [{ titulo: "Fecha" }, { titulo: "Tipo" }, { titulo: "Detalle" }, { titulo: "Monto", dinero: true }],
            filas: movsP.map(m => [
              fechaLegible(m.fecha),
              m.tipo === "gasto" ? `Gasto (de ${MEDIOS[m.desde].toLowerCase()})` : m.desde === "cuenta" ? "Retiro: cuenta → efectivo" : "Consignación: efectivo → cuenta",
              m.descripcion || "", m.monto
            ])
          },
          {
            titulo: "Efectivo y cuenta",
            columnas: [{ titulo: "Concepto" }, { titulo: "Efectivo", dinero: true }, { titulo: "Cuenta", dinero: true }],
            filas: [
              fila("Saldo al iniciar el periodo", (i, d, f, m) => i[m].saldo),
              fila("Abonos recibidos", (i, d, f, m) => d[m].abonos),
              fila("Entró por traslado", (i, d, f, m) => d[m].entra),
              fila("Salió por traslado", (i, d, f, m) => -d[m].sale || 0),
              fila("Gastos", (i, d, f, m) => -d[m].gastos || 0),
              fila("Saldo al cerrar el periodo", (i, d, f, m) => f[m].saldo)
            ]
          },
          tablaConsejos(consejosSillas())
        ]
      };
    },

    resumen() {
      const t = totales();
      return {
        valor: fmt.format(t.recogido),
        nivel: nivelDe(t.pct),
        detalle: creyentes.length
          ? `${porcentaje(t.pct)} de ${fmt.format(t.comprometido)} · ${t.sillas} sillas · falta ${fmt.format(t.falta)}`
          : "Agrega a los comprometidos"
      };
    }
  };
}
