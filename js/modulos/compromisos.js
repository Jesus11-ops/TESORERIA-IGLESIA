// Módulo: compromisos (envíos de dinero y tareas) con fecha mínima y máxima.
// Pueden repetirse cada mes (del día X al día Y) o ser de una sola vez.
// Al marcarlos como realizados se puede registrar el egreso en la Caja general.
import {
  $, el, fmt, toast, hoyISO, fechaLegible, leerMonto, ponerMonto, formatearCampoMonto,
  sinEsperarDeMas, MESES, mesActualISO, porcentaje, tablaConsejos
} from "../util.js";

const pad = n => String(n).padStart(2, "0");
const isoDe = (a, m, d) => `${a}-${pad(m + 1)}-${pad(d)}`;
const indice = (a, m) => a * 12 + m;
const diasEntre = (desde, hasta) => Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 864e5);
const sumarDias = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const fmtCorta = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });
const corta = iso => fmtCorta.format(new Date(`${iso}T00:00:00Z`));
const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? "" : "s"}`;

const ORDEN_ESTADO = { vencido: 0, urgente: 1, "en-curso": 2, proximo: 3, hecho: 4 };

export function estadoOcurrencia(o, hoy = hoyISO()) {
  if (o.hecho) return { estado: "hecho", texto: `Realizado el ${fechaLegible(o.hecho.fecha)}` };
  if (hoy > o.fin) return { estado: "vencido", texto: `Vencido hace ${plural(diasEntre(o.fin, hoy), "día")}` };
  if (hoy >= o.inicio) {
    const quedan = diasEntre(hoy, o.fin);
    if (quedan === 0) return { estado: "urgente", texto: "Vence HOY" };
    return { estado: quedan <= 2 ? "urgente" : "en-curso", texto: `Vence en ${plural(quedan, "día")}` };
  }
  return { estado: "proximo", texto: `Empieza en ${plural(diasEntre(hoy, o.inicio), "día")}` };
}

function ventana(o) {
  const [a1, m1, d1] = o.inicio.split("-").map(Number);
  const [a2, m2, d2] = o.fin.split("-").map(Number);
  if (o.inicio === o.fin) return `El ${d1} de ${MESES[m1 - 1].toLowerCase()}`;
  if (a1 === a2 && m1 === m2) return `Del ${d1} al ${d2} de ${MESES[m1 - 1].toLowerCase()}`;
  return `Del ${corta(o.inicio)}${a1 !== a2 ? ` ${a1}` : ""} al ${corta(o.fin)} ${a2}`;
}

const HTML = `
  <div class="mod-cabecera">
    <a href="#" class="btn btn-chico">← Inicio</a>
    <h2>📅 Compromisos</h2>
  </div>

  <section class="card card-urgente" data-c="urgente">
    <h3>⏰ Lo más urgente</h3>
    <div data-c="urgente-cuerpo"></div>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Por atender</h3>
      <span class="muted chico" data-c="conteo"></span>
    </div>
    <div class="meta-bloque">
      <div class="meta-fila"><span data-c="titulo-avance">Avance del mes</span><strong data-c="pct-avance">—</strong></div>
      <div class="barra-meta"><div data-c="barra-avance"></div></div>
      <p class="muted chico" data-c="texto-avance"></p>
    </div>
    <div class="cifras">
      <div><p class="muted chico" data-c="titulo-hechos">Realizados este mes</p><p class="cifra" data-c="hechos">0</p></div>
      <div><p class="muted chico">Vencidos sin hacer</p><p class="cifra cifra-rojo" data-c="vencidos">0</p></div>
      <div><p class="muted chico">Dinero por enviar</p><p class="cifra" data-c="por-enviar">$ 0</p></div>
    </div>
    <ul class="compromisos" data-c="pendientes"></ul>
    <p class="muted vacio" data-c="pendientes-vacia">¡Todo al día! No hay compromisos pendientes. 🙌</p>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Registro del mes</h3>
      <input type="month" class="input-mes" data-c="mes" aria-label="Mes">
    </div>
    <p class="muted chico" data-c="resumen-mes"></p>
    <ul class="compromisos" data-c="registro"></ul>
    <p class="muted vacio" data-c="registro-vacio">No hay compromisos en este mes.</p>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Mis compromisos</h3>
      <button class="btn btn-chico btn-ingreso-suave solo-editor" type="button" data-c="nuevo">+ Nuevo compromiso</button>
    </div>
    <p class="ayuda">📅 Con “Google Calendar” el compromiso queda en tu calendario y el celular te avisa cada mes.</p>
    <ul class="lista-compromisos" data-c="lista"></ul>
    <p class="muted vacio" data-c="lista-vacia">Aún no hay compromisos. Créalos con “+ Nuevo compromiso”.</p>
  </section>

  <dialog data-c="dlg-comp">
    <form data-c="form-comp">
      <h2 data-c="comp-titulo">Nuevo compromiso</h2>
      <label for="c-nombre">Nombre</label>
      <input id="c-nombre" data-c="c-nombre" type="text" maxlength="100" placeholder="Ej.: Envío al distrito" required>

      <label>¿Cada cuánto?</label>
      <div class="filtros" role="group" aria-label="Frecuencia">
        <button type="button" data-frecuencia="mensual" aria-pressed="true">Cada mes</button>
        <button type="button" data-frecuencia="unico" aria-pressed="false">Una sola vez</button>
      </div>

      <div data-c="campos-mensual">
        <div class="fila">
          <div>
            <label for="c-dia-min">Desde el día</label>
            <input id="c-dia-min" data-c="c-dia-min" type="number" min="1" max="31" inputmode="numeric" placeholder="1">
          </div>
          <div>
            <label for="c-dia-max">Hasta el día</label>
            <input id="c-dia-max" data-c="c-dia-max" type="number" min="1" max="31" inputmode="numeric" placeholder="10">
          </div>
        </div>
        <label for="c-desde">Empieza en el mes</label>
        <input id="c-desde" data-c="c-desde" type="month">
      </div>

      <div data-c="campos-unico" hidden>
        <div class="fila">
          <div>
            <label for="c-fecha-min">Fecha mínima</label>
            <input id="c-fecha-min" data-c="c-fecha-min" type="date">
          </div>
          <div>
            <label for="c-fecha-max">Fecha máxima</label>
            <input id="c-fecha-max" data-c="c-fecha-max" type="date">
          </div>
        </div>
      </div>

      <label for="c-monto">Monto <span class="muted">(opcional)</span></label>
      <div class="campo-monto"><span>$</span><input id="c-monto" data-c="c-monto" type="text" inputmode="numeric" placeholder="0"></div>

      <label for="c-detalle">A quién / detalle <span class="muted">(opcional)</span></label>
      <input id="c-detalle" data-c="c-detalle" type="text" maxlength="200" placeholder="Ej.: Tesorería del distrito, cuenta Bancolombia…">

      <div class="dlg-botones">
        <button class="btn" type="button" data-c="comp-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </div>
    </form>
  </dialog>

  <dialog data-c="dlg-hecho">
    <form data-c="form-hecho">
      <h2>Marcar como realizado</h2>
      <p class="muted" data-c="hecho-info"></p>
      <div class="fila">
        <div>
          <label for="c-h-fecha">Fecha en que se hizo</label>
          <input id="c-h-fecha" data-c="h-fecha" type="date" required>
        </div>
        <div>
          <label for="c-h-monto">Monto enviado</label>
          <div class="campo-monto"><span>$</span><input id="c-h-monto" data-c="h-monto" type="text" inputmode="numeric" placeholder="0"></div>
        </div>
      </div>
      <label class="check"><input type="checkbox" data-c="h-egreso"> Registrar como egreso en la Caja general</label>
      <label for="c-h-nota">Nota <span class="muted">(opcional)</span></label>
      <input id="c-h-nota" data-c="h-nota" type="text" maxlength="200" placeholder="Ej.: Transferencia Nequi, comprobante 1234">
      <div class="dlg-botones">
        <button class="btn" type="button" data-c="hecho-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">✓ Realizado</button>
      </div>
    </form>
  </dialog>
`;

export function crearModuloCompromisos() {
  let store, alCambiar;
  let compromisos = [];
  let cumplidos = new Map();
  let frecuencia = "mensual";
  let editando = null;
  let marcando = null;
  const seccion = el("section", { class: "vista", id: "mod-compromisos", hidden: true });
  seccion.innerHTML = HTML;
  const q = nombre => $(`[data-c="${nombre}"]`, seccion);

  q("mes").value = mesActualISO();
  formatearCampoMonto(q("c-monto"));
  formatearCampoMonto(q("h-monto"));

  // ---------- Ocurrencias ----------

  const desdeIndice = c => { const [a, m] = (c.desde || "2000-01").split("-").map(Number); return indice(a, m - 1); };

  function ocurrenciaMensual(c, a, m) {
    const dias = new Date(a, m + 1, 0).getDate();
    const periodo = `${a}-${pad(m + 1)}`;
    const id = `${c.id}_${periodo}`;
    return {
      c, id, periodo,
      inicio: isoDe(a, m, Math.min(c.diaMin, dias)),
      fin: isoDe(a, m, Math.min(c.diaMax, dias)),
      hecho: cumplidos.get(id)
    };
  }

  function ocurrenciaUnica(c) {
    const id = `${c.id}_unico`;
    return { c, id, periodo: "unico", inicio: c.fechaMin, fin: c.fechaMax, hecho: cumplidos.get(id) };
  }

  const conEstado = o => ({ ...o, ...estadoOcurrencia(o) });
  const ordenar = (a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado]
    || (a.estado === "proximo" ? a.inicio.localeCompare(b.inicio) : a.fin.localeCompare(b.fin));

  // Pendientes: atrasados (hasta 12 meses), los de este mes y los del próximo que empiezan pronto.
  function pendientes() {
    const hoy = hoyISO();
    const [ha, hm] = hoy.split("-").map(Number);
    const actual = indice(ha, hm - 1);
    const lista = [];
    for (const c of compromisos.filter(x => x.activo !== false)) {
      if (c.tipo === "unico") {
        const o = ocurrenciaUnica(c);
        if (!o.hecho) lista.push(o);
        continue;
      }
      for (let i = Math.max(desdeIndice(c), actual - 12); i <= actual + 1; i++) {
        const o = ocurrenciaMensual(c, Math.floor(i / 12), i % 12);
        if (o.hecho) continue;
        if (i > actual && diasEntre(hoy, o.inicio) > 10) continue;
        lista.push(o);
      }
    }
    return lista.map(conEstado).sort(ordenar);
  }

  function ocurrenciasDelMes(mesISO) {
    const [a, m] = mesISO.split("-").map(Number);
    const primero = `${mesISO}-01`;
    const ultimo = isoDe(a, m - 1, new Date(a, m, 0).getDate());
    const lista = [];
    for (const c of compromisos) {
      if (c.tipo === "unico") {
        if (c.fechaMin <= ultimo && c.fechaMax >= primero) lista.push(ocurrenciaUnica(c));
        continue;
      }
      if (indice(a, m - 1) < desdeIndice(c)) continue;
      const o = ocurrenciaMensual(c, a, m - 1);
      if (c.activo === false && !o.hecho) continue;
      lista.push(o);
    }
    return lista.map(conEstado).sort((x, y) => x.inicio.localeCompare(y.inicio) || x.c.nombre.localeCompare(y.c.nombre, "es"));
  }

  // ---------- Render ----------

  function itemOcurrencia(o) {
    const monto = o.hecho?.monto || o.c.monto;
    return el("li", { class: `comp comp-${o.estado}` },
      el("div", { class: "comp-cuerpo" },
        el("strong", { text: o.c.nombre }),
        el("span", { class: "muted chico", text: [ventana(o), monto ? fmt.format(monto) : null, o.c.detalle].filter(Boolean).join(" · ") }),
        o.hecho?.nota && el("span", { class: "muted chico", text: `Nota: ${o.hecho.nota}` }),
        el("span", { class: `chip chip-comp-${o.estado}`, text: o.texto })
      ),
      o.hecho
        ? el("button", { class: "btn btn-chico solo-editor", type: "button", text: "Deshacer", onclick: () => deshacer(o) })
        : el("button", { class: "btn btn-chico btn-hecho solo-editor", type: "button", text: "✓ Realizado", onclick: () => abrirHecho(o) })
    );
  }

  function renderUrgente(lista) {
    const cuerpo = q("urgente-cuerpo");
    const primero = lista[0];
    q("urgente").dataset.estado = primero ? primero.estado : "hecho";
    if (!primero) {
      cuerpo.replaceChildren(el("p", { class: "urgente-ok", text: compromisos.length ? "Nada pendiente por ahora. ¡Todo al día! 🙌" : "Cuando crees tus compromisos, aquí verás el más urgente." }));
      return;
    }
    const monto = primero.c.monto;
    cuerpo.replaceChildren(
      el("p", { class: "urgente-nombre", text: primero.c.nombre }),
      el("p", { class: "urgente-tiempo", text: primero.texto }),
      el("p", { class: "muted", text: [ventana(primero), monto ? fmt.format(monto) : null, primero.c.detalle].filter(Boolean).join(" · ") }),
      el("button", { class: "btn btn-primario btn-hecho solo-editor", type: "button", text: "✓ Marcar como realizado", onclick: () => abrirHecho(primero) })
    );
  }

  function renderLista() {
    const ordenados = [...compromisos].sort((a, b) => (a.activo === false) - (b.activo === false) || a.nombre.localeCompare(b.nombre, "es"));
    q("lista-vacia").hidden = ordenados.length > 0;
    q("lista").replaceChildren(...ordenados.map(c => {
      const cuando = c.tipo === "unico"
        ? `Una vez · del ${fechaLegible(c.fechaMin)} al ${fechaLegible(c.fechaMax)}`
        : `Cada mes · del día ${c.diaMin} al ${c.diaMax}`;
      const tieneHistorial = [...cumplidos.values()].some(h => h.compromisoId === c.id);
      return el("li", { class: `comp-plantilla${c.activo === false ? " pausado" : ""}` },
        el("div", { class: "comp-cuerpo" },
          el("strong", { text: c.nombre + (c.activo === false ? " (pausado)" : "") }),
          el("span", { class: "muted chico", text: [cuando, c.monto ? fmt.format(c.monto) : null, c.detalle].filter(Boolean).join(" · ") })
        ),
        el("div", { class: "comp-acciones" },
          el("a", { class: "btn btn-chico", href: enlaceCalendario(c), target: "_blank", rel: "noopener", text: "📅 Google Calendar" }),
          el("button", { class: "btn btn-chico solo-editor", type: "button", text: "Editar", onclick: () => abrirCompromiso(c) }),
          tieneHistorial
            ? el("button", { class: "btn btn-chico solo-editor", type: "button", text: c.activo === false ? "Reanudar" : "Pausar", onclick: () => pausar(c) })
            : el("button", { class: "btn btn-chico btn-texto-rojo solo-editor", type: "button", text: "Eliminar", onclick: () => eliminar(c) })
        )
      );
    }));
  }

  function render() {
    const lista = pendientes();
    renderUrgente(lista);
    q("pendientes").replaceChildren(...lista.map(itemOcurrencia));
    q("pendientes-vacia").hidden = lista.length > 0;
    q("conteo").textContent = lista.length ? plural(lista.length, "pendiente") : "";

    const delMesActual = ocurrenciasDelMes(mesActualISO());
    const hechosMes = delMesActual.filter(o => o.hecho).length;
    const avance = delMesActual.length ? hechosMes / delMesActual.length : null;
    const nivelAvance = avance == null ? "neutro" : avance >= 1 ? "verde" : lista.some(o => o.estado === "vencido") ? "rojo" : "naranja";
    q("titulo-avance").textContent = `Avance de ${MESES[new Date().getMonth()].toLowerCase()}`;
    q("pct-avance").textContent = porcentaje(avance);
    q("pct-avance").dataset.nivel = nivelAvance;
    q("barra-avance").style.width = `${(avance || 0) * 100}%`;
    q("barra-avance").dataset.nivel = nivelAvance;
    q("texto-avance").textContent = delMesActual.length
      ? (hechosMes === delMesActual.length ? "¡Todos los compromisos del mes están hechos!" : `Faltan ${plural(delMesActual.length - hechosMes, "compromiso")} por hacer este mes.`)
      : "No hay compromisos este mes.";
    q("hechos").textContent = `${hechosMes} de ${delMesActual.length}`;
    q("vencidos").textContent = lista.filter(o => o.estado === "vencido").length;
    q("por-enviar").textContent = fmt.format(lista.filter(o => o.estado !== "proximo").reduce((s, o) => s + (o.c.monto || 0), 0));

    const mes = q("mes").value || mesActualISO();
    const delMes = ocurrenciasDelMes(mes);
    const hechos = delMes.filter(o => o.hecho);
    const aTiempo = hechos.filter(o => o.hecho.fecha <= o.fin).length;
    q("registro").replaceChildren(...delMes.map(itemOcurrencia));
    q("registro-vacio").hidden = delMes.length > 0;
    q("resumen-mes").textContent = delMes.length
      ? `${hechos.length} de ${delMes.length} realizados${hechos.length ? ` · ${aTiempo} a tiempo` : ""} · enviado ${fmt.format(hechos.reduce((s, o) => s + (o.hecho.monto || 0), 0))}`
      : "";

    renderLista();
    alCambiar?.();
  }

  // ---------- Google Calendar ----------

  function enlaceCalendario(c) {
    const compacta = iso => iso.replace(/-/g, "");
    const p = new URLSearchParams({
      action: "TEMPLATE",
      text: `Tesorería: ${c.nombre}`,
      details: [c.monto ? `Monto: ${fmt.format(c.monto)}` : "", c.detalle || "", "Marcar como realizado en la app de Tesorería."].filter(Boolean).join("\n")
    });
    if (c.tipo === "unico") {
      p.set("dates", `${compacta(c.fechaMin)}/${compacta(sumarDias(c.fechaMax, 1))}`);
    } else {
      const hoy = hoyISO();
      const [a, m] = hoy.split("-").map(Number);
      let o = ocurrenciaMensual(c, a, m - 1);
      if (o.fin < hoy) o = ocurrenciaMensual(c, m === 12 ? a + 1 : a, m === 12 ? 0 : m);
      p.set("dates", `${compacta(o.inicio)}/${compacta(sumarDias(o.fin, 1))}`);
      p.set("recur", `RRULE:FREQ=MONTHLY;BYMONTHDAY=${c.diaMin}`);
    }
    return `https://calendar.google.com/calendar/render?${p}`;
  }

  // ---------- Crear / editar ----------

  function ponerFrecuencia(f) {
    frecuencia = f;
    seccion.querySelectorAll("[data-frecuencia]").forEach(b => b.setAttribute("aria-pressed", b.dataset.frecuencia === f));
    q("campos-mensual").hidden = f !== "mensual";
    q("campos-unico").hidden = f !== "unico";
  }

  function abrirCompromiso(c = null) {
    editando = c;
    q("comp-titulo").textContent = c ? "Editar compromiso" : "Nuevo compromiso";
    q("c-nombre").value = c?.nombre || "";
    ponerFrecuencia(c?.tipo || "mensual");
    q("c-dia-min").value = c?.diaMin || "";
    q("c-dia-max").value = c?.diaMax || "";
    q("c-desde").value = c?.desde || mesActualISO();
    q("c-fecha-min").value = c?.fechaMin || "";
    q("c-fecha-max").value = c?.fechaMax || "";
    ponerMonto(q("c-monto"), c?.monto || 0);
    q("c-detalle").value = c?.detalle || "";
    q("dlg-comp").showModal();
  }

  async function guardarCompromiso(ev) {
    ev.preventDefault();
    const nombre = q("c-nombre").value.trim().replace(/\s+/g, " ");
    if (!nombre) { toast("Ponle nombre al compromiso", true); return; }
    const data = { nombre, tipo: frecuencia, monto: leerMonto(q("c-monto").value), detalle: q("c-detalle").value.trim() };

    if (frecuencia === "mensual") {
      const diaMin = Number(q("c-dia-min").value), diaMax = Number(q("c-dia-max").value);
      if (!(diaMin >= 1 && diaMin <= 31 && diaMax >= 1 && diaMax <= 31)) { toast("Escribe los días (del 1 al 31)", true); return; }
      if (diaMin > diaMax) { toast("El día mínimo no puede ser mayor que el máximo", true); return; }
      Object.assign(data, { diaMin, diaMax, desde: q("c-desde").value || mesActualISO() });
    } else {
      const fechaMin = q("c-fecha-min").value, fechaMax = q("c-fecha-max").value;
      if (!fechaMin || !fechaMax) { toast("Escribe la fecha mínima y la máxima", true); return; }
      if (fechaMin > fechaMax) { toast("La fecha mínima no puede ser después de la máxima", true); return; }
      Object.assign(data, { fechaMin, fechaMax });
    }

    try {
      await sinEsperarDeMas(editando
        ? store.combinar("compromisos", editando.id, data)
        : store.crear("compromisos", { ...data, activo: true }));
      q("dlg-comp").close();
      toast(editando ? "Compromiso actualizado" : "Compromiso creado");
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function pausar(c) {
    const activo = c.activo === false;
    try {
      await sinEsperarDeMas(store.combinar("compromisos", c.id, { activo }));
      toast(activo ? "Compromiso reanudado" : "Compromiso pausado: ya no aparecerá como pendiente");
    } catch (e) { console.error(e); toast("No se pudo cambiar", true); }
  }

  async function eliminar(c) {
    if (!confirm(`¿Eliminar el compromiso "${c.nombre}"?`)) return;
    try { await sinEsperarDeMas(store.eliminar("compromisos", c.id)); toast("Compromiso eliminado"); }
    catch (e) { console.error(e); toast("No se pudo eliminar", true); }
  }

  // ---------- Marcar realizado ----------

  function abrirHecho(o) {
    marcando = o;
    q("hecho-info").textContent = `${o.c.nombre} · ${ventana(o)}`;
    q("h-fecha").value = hoyISO();
    ponerMonto(q("h-monto"), o.c.monto || 0);
    q("h-egreso").checked = Boolean(o.c.monto);
    q("h-nota").value = "";
    q("dlg-hecho").showModal();
  }

  async function guardarHecho(ev) {
    ev.preventDefault();
    const o = marcando;
    const monto = leerMonto(q("h-monto").value);
    const conEgreso = q("h-egreso").checked;
    if (conEgreso && monto <= 0) { toast("Para registrar el egreso escribe el monto enviado", true); return; }
    const fecha = q("h-fecha").value || hoyISO();
    const etiqueta = o.periodo === "unico" ? "" : ` · ${MESES[Number(o.periodo.slice(5)) - 1].toLowerCase()} ${o.periodo.slice(0, 4)}`;
    const ops = [{ op: "set", col: "compromisosCumplidos", id: o.id, data: {
      compromisoId: o.c.id, nombre: o.c.nombre, periodo: o.periodo, fecha, monto, nota: q("h-nota").value.trim(), conEgreso
    } }];
    if (conEgreso) ops.push({ op: "set", col: "movimientos", id: `compromiso_${o.id}`, data: {
      tipo: "egreso", monto, categoria: "Compromisos", descripcion: `${o.c.nombre}${etiqueta}`,
      fecha, origen: "compromisos", refId: o.id
    } });
    try {
      await sinEsperarDeMas(store.lote(ops));
      q("dlg-hecho").close();
      toast(conEgreso ? "Realizado y registrado en la Caja general" : "Marcado como realizado");
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function deshacer(o) {
    if (!confirm(`¿Desmarcar "${o.c.nombre}"? ${o.hecho.conEgreso ? "También se quita el egreso de la Caja general." : ""}`)) return;
    try {
      await sinEsperarDeMas(store.lote([
        { op: "delete", col: "compromisosCumplidos", id: o.id },
        ...(o.hecho.conEgreso ? [{ op: "delete", col: "movimientos", id: `compromiso_${o.id}` }] : [])
      ]));
      toast("Marcado como pendiente otra vez");
    } catch (e) {
      console.error(e);
      toast("No se pudo deshacer", true);
    }
  }

  seccion.querySelectorAll("[data-frecuencia]").forEach(b => b.addEventListener("click", () => ponerFrecuencia(b.dataset.frecuencia)));
  q("nuevo").addEventListener("click", () => abrirCompromiso());
  q("form-comp").addEventListener("submit", guardarCompromiso);
  q("comp-cancelar").addEventListener("click", () => q("dlg-comp").close());
  q("form-hecho").addEventListener("submit", guardarHecho);
  q("hecho-cancelar").addEventListener("click", () => q("dlg-hecho").close());
  q("mes").addEventListener("change", render);

  return {
    id: "compromisos",
    titulo: "Compromisos",
    icono: "📅",
    seccion,

    iniciar(ctx) {
      store = ctx.store;
      alCambiar = ctx.alCambiar;
      return [
        store.escuchar("compromisos", docs => { compromisos = docs; render(); }),
        store.escuchar("compromisosCumplidos", docs => { cumplidos = new Map(docs.map(d => [d.id, d])); render(); })
      ];
    },

    // Aviso para el Inicio cuando hay algo vencido o por vencer en 3 días.
    alerta() {
      const lista = pendientes().filter(o => o.estado === "vencido" || o.estado === "urgente"
        || (o.estado === "en-curso" && diasEntre(hoyISO(), o.fin) <= 3));
      if (!lista.length) return null;
      const primero = lista[0];
      return {
        nivel: lista.some(o => o.estado === "vencido" || o.estado === "urgente") ? "alerta" : "atencion",
        texto: `⏰ ${plural(lista.length, "compromiso")} por atender. Lo más urgente: “${primero.c.nombre}” — ${primero.texto.toLowerCase()}.`,
        enlace: "#compromisos"
      };
    },

    generarReporte(p) {
      const meses = p.tipo === "mes" ? [p.valor] : Array.from({ length: 12 }, (_, i) => `${p.año}-${pad(i + 1)}`);
      const filas = meses.flatMap(mes => ocurrenciasDelMes(mes).map(o => ({ mes, o })));
      const vistos = new Set();
      const unicas = filas.filter(({ o }) => (o.periodo !== "unico" || !vistos.has(o.id)) && vistos.add(o.id));
      const hechos = unicas.filter(({ o }) => o.hecho);
      const aTiempo = hechos.filter(({ o }) => o.hecho.fecha <= o.fin).length;
      const vencidos = unicas.filter(({ o }) => o.estado === "vencido");
      const enviado = hechos.reduce((s, { o }) => s + (o.hecho.monto || 0), 0);

      const consejos = [];
      if (vencidos.length) consejos.push({ nivel: "alerta", texto: `Quedaron sin hacer y ya vencieron: ${vencidos.map(({ o }) => `${o.c.nombre} (${ventana(o).toLowerCase()})`).join("; ")}.` });
      if (hechos.length) consejos.push({
        nivel: aTiempo === hechos.length ? "bien" : "atencion",
        texto: `${porcentaje(aTiempo / hechos.length)} de los compromisos realizados se hicieron dentro del plazo (${aTiempo} de ${hechos.length}).`
      });
      if (!unicas.length) consejos.push({ nivel: "info", texto: "No hubo compromisos en este periodo." });

      return {
        titulo: "Compromisos",
        subtitulo: p.etiqueta,
        resumen: [
          ["Compromisos del periodo", String(unicas.length)],
          ["Realizados", `${hechos.length} de ${unicas.length}`],
          ["Realizados a tiempo", hechos.length ? `${aTiempo} de ${hechos.length}` : "—"],
          ["Vencidos sin hacer", String(vencidos.length)],
          ["Dinero enviado", enviado]
        ],
        tablas: [{
          titulo: "Detalle",
          columnas: [
            { titulo: "Compromiso" }, { titulo: "Plazo" }, { titulo: "Monto", dinero: true },
            { titulo: "Estado" }, { titulo: "Realizado el" }, { titulo: "Enviado", dinero: true }, { titulo: "Nota" }
          ],
          filas: unicas.map(({ o }) => [
            o.c.nombre, ventana(o), o.c.monto || "", o.hecho ? (o.hecho.fecha <= o.fin ? "Realizado a tiempo" : "Realizado tarde") : o.texto,
            o.hecho ? fechaLegible(o.hecho.fecha) : "", o.hecho?.monto || "", o.hecho?.nota || ""
          ]),
          totales: ["Total enviado", "", "", "", "", enviado, ""]
        }, tablaConsejos(consejos)]
      };
    },

    resumen() {
      const lista = pendientes().filter(o => o.estado !== "proximo");
      const primero = lista[0];
      return {
        valor: lista.length ? plural(lista.length, "pendiente") : "Al día",
        nivel: lista.some(o => o.estado === "vencido") ? "rojo" : lista.length ? "naranja" : "verde",
        detalle: primero ? `Más urgente: ${primero.c.nombre} (${primero.texto.toLowerCase()})` : "Nada vencido ni por vencer"
      };
    }
  };
}
