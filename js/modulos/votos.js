// Módulo: votos mensuales de los creyentes (enero a diciembre).
// Cada pago registrado entra también como ingreso a la Caja general.
import {
  $, el, fmt, toast, hoyISO, fechaLegible, leerMonto, ponerMonto, formatearCampoMonto,
  sinEsperarDeMas, MESES, MESES_CORTOS, porcentaje, nivelDe, renderConsejos, tablaConsejos, mesAnterior
} from "../util.js";

const ESTADOS = {
  pagado:    { texto: "Pagado",              marca: "✓" },
  pendiente: { texto: "Pendiente",           marca: "" },
  mitad:     { texto: "Pasó la mitad del mes", marca: "!" },
  atrasado:  { texto: "Atrasado",            marca: "✕" },
  futuro:    { texto: "Aún no llega",        marca: "" },
  na:        { texto: "Antes de su inicio",  marca: "–" }
};

const idPago = (creyenteId, año, mes) => `${creyenteId}_${año}_${String(mes + 1).padStart(2, "0")}`;
const indiceMes = (año, mes) => año * 12 + mes;

function inicioDe(creyente) {
  const [a, m] = (creyente.inicio || "2000-01").split("-").map(Number);
  return indiceMes(a, m - 1);
}

export function estadoMes(creyente, año, mes, pagado, hoy = new Date()) {
  const i = indiceMes(año, mes);
  if (i < inicioDe(creyente)) return "na";
  if (pagado) return "pagado";
  const actual = indiceMes(hoy.getFullYear(), hoy.getMonth());
  if (i > actual) return "futuro";
  if (i < actual) return "atrasado";
  const diasDelMes = new Date(año, mes + 1, 0).getDate();
  return hoy.getDate() > diasDelMes / 2 ? "mitad" : "pendiente";
}

const HTML = `
  <div class="mod-cabecera">
    <a href="#" class="btn btn-chico">← Inicio</a>
    <h2>🗓 Votos mensuales</h2>
  </div>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Resumen</h3>
      <div class="controles">
        <select data-v="mes" aria-label="Mes"></select>
        <select data-v="año" aria-label="Año"></select>
      </div>
    </div>
    <div class="meta-bloque" data-v="bloque-mes">
      <div class="meta-fila">
        <span data-v="titulo-mes">Mes</span>
        <strong data-v="pct-mes">—</strong>
      </div>
      <div class="barra-meta"><div data-v="barra-mes"></div></div>
      <p class="muted chico"><span data-v="total-mes">$ 0</span> recogido de una meta de <span data-v="meta-mes">$ 0</span> · <span data-v="falta-mes"></span></p>
    </div>
    <div class="meta-bloque" data-v="bloque-año">
      <div class="meta-fila">
        <span data-v="titulo-año">Año</span>
        <strong data-v="pct-año">—</strong>
      </div>
      <div class="barra-meta"><div data-v="barra-año"></div></div>
      <p class="muted chico"><span data-v="total-año">$ 0</span> recogido de una meta anual de <span data-v="meta-año">$ 0</span><span data-v="meta-a-hoy"></span></p>
    </div>
    <div class="cifras">
      <div><p class="muted chico">Meta mensual (hoy)</p><p class="cifra" data-v="meta-mensual">$ 0</p></div>
      <div><p class="muted chico">Por cobrar (atrasado)</p><p class="cifra cifra-rojo" data-v="deuda">$ 0</p></div>
      <div><p class="muted chico">Creyentes al día</p><p class="cifra" data-v="al-dia">0</p></div>
    </div>
    <p class="muted chico" data-v="detalle-mes"></p>
  </section>

  <section class="card">
    <h3 data-v="titulo-grafica">📈 Mes a mes</h3>
    <p class="ayuda">Barra = porcentaje de la meta que se recogió cada mes.</p>
    <ul class="grafica-meses" data-v="grafica"></ul>
  </section>

  <section class="card">
    <h3>💡 Para mejorar</h3>
    <ul class="consejos" data-v="consejos"></ul>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Creyentes</h3>
      <button class="btn btn-chico btn-ingreso-suave solo-editor" type="button" data-v="agregar">+ Agregar creyente</button>
    </div>
    <input type="search" data-v="buscar" placeholder="Buscar por nombre…" aria-label="Buscar creyente">
    <ul class="leyenda leyenda-fila">
      <li><span class="celda-mini e-pagado">✓</span>Pagado</li>
      <li><span class="celda-mini e-pendiente"></span>Pendiente</li>
      <li><span class="celda-mini e-mitad">!</span>Pasó la mitad del mes</li>
      <li><span class="celda-mini e-atrasado">✕</span>Atrasado</li>
    </ul>
    <p class="ayuda solo-editor">Toca un mes para registrar o quitar el pago. Toca el nombre para editar al creyente.</p>
    <div class="tabla-scroll">
      <table class="tabla tabla-votos" data-v="tabla">
        <thead></thead><tbody></tbody><tfoot></tfoot>
      </table>
    </div>
    <p class="muted vacio" data-v="vacia">Agrega el primer creyente con el botón “+ Agregar creyente”.</p>
  </section>

  <dialog data-v="dlg-pago">
    <form data-v="form-pago">
      <h2 data-v="pago-titulo"></h2>
      <p class="muted" data-v="pago-info"></p>
      <div data-v="pago-campos">
        <div class="fila">
          <div>
            <label for="v-pago-monto">Monto</label>
            <div class="campo-monto"><span>$</span><input id="v-pago-monto" data-v="pago-monto" type="text" inputmode="numeric"></div>
          </div>
          <div>
            <label for="v-pago-fecha">Fecha de pago</label>
            <input id="v-pago-fecha" data-v="pago-fecha" type="date">
          </div>
        </div>
      </div>
      <div class="dlg-botones">
        <button class="btn" type="button" data-v="pago-cancelar">Cerrar</button>
        <button class="btn btn-primario" type="submit" data-v="pago-ok"></button>
      </div>
    </form>
  </dialog>

  <dialog data-v="dlg-creyente">
    <form data-v="form-creyente">
      <h2 data-v="creyente-titulo">Agregar creyente</h2>
      <label for="v-nombre">Nombre completo</label>
      <input id="v-nombre" data-v="creyente-nombre" type="text" maxlength="80" required>
      <div class="fila">
        <div>
          <label for="v-voto">Voto mensual</label>
          <div class="campo-monto"><span>$</span><input id="v-voto" data-v="creyente-voto" type="text" inputmode="numeric" placeholder="0"></div>
        </div>
        <div>
          <label for="v-inicio">Desde (mes)</label>
          <input id="v-inicio" data-v="creyente-inicio" type="month" required>
        </div>
      </div>
      <p class="ayuda">Los meses antes de “Desde” no cuentan como deuda.</p>
      <div class="dlg-botones">
        <button class="btn" type="button" data-v="creyente-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </div>
      <button class="btn-enlace btn-peligro" type="button" data-v="creyente-borrar" hidden>Eliminar creyente</button>
    </form>
  </dialog>
`;

export function crearModuloVotos() {
  let store, alCambiar;
  let creyentes = [];
  let pagos = new Map();
  let pagoAbierto = null;
  let creyenteAbierto = null;
  const hoy = new Date();
  const seccion = el("section", { class: "vista vista-ancha", id: "mod-votos", hidden: true });
  seccion.innerHTML = HTML;
  const q = nombre => $(`[data-v="${nombre}"]`, seccion);

  q("mes").replaceChildren(...MESES.map((m, i) => new Option(m, i)));
  q("mes").value = hoy.getMonth();
  formatearCampoMonto(q("pago-monto"));
  formatearCampoMonto(q("creyente-voto"));

  const añoSel = () => Number(q("año").value) || hoy.getFullYear();
  const pagoDe = (c, año, mes) => pagos.get(idPago(c.id, año, mes));

  function renderAños() {
    const años = new Set([hoy.getFullYear() - 1, hoy.getFullYear(), hoy.getFullYear() + 1]);
    pagos.forEach(p => años.add(p.anio));
    const anterior = q("año").value || hoy.getFullYear();
    q("año").replaceChildren(...[...años].sort().map(a => new Option(a, a)));
    q("año").value = anterior;
  }

  // Meses atrasados de un creyente desde su inicio hasta hoy (todos los años).
  function deudaDe(c) {
    let meses = 0;
    const actual = indiceMes(hoy.getFullYear(), hoy.getMonth());
    for (let i = inicioDe(c); i < actual; i++) {
      const año = Math.floor(i / 12), mes = i % 12;
      if (!pagoDe(c, año, mes)) meses++;
    }
    return { meses, monto: meses * (c.voto || 0) };
  }

  function totalMes(año, mes) {
    let total = 0, cuantos = 0;
    pagos.forEach(p => { if (p.anio === año && p.mes === mes + 1) { total += p.monto; cuantos++; } });
    return { total, cuantos };
  }

  // ---------- Metas e indicadores ----------

  const activoEn = (c, año, mes) => indiceMes(año, mes) >= inicioDe(c);
  const yaPaso = (año, mes) => indiceMes(año, mes) <= indiceMes(hoy.getFullYear(), hoy.getMonth());
  const activosHoy = () => creyentes.filter(c => activoEn(c, hoy.getFullYear(), hoy.getMonth()));

  // Meta del mes = suma de los votos de los creyentes que ya habían empezado ese mes.
  function metaMes(año, mes) {
    return creyentes.filter(c => activoEn(c, año, mes)).reduce((s, c) => s + (c.voto || 0), 0);
  }

  function cumplimientoMes(año, mes) {
    const meta = metaMes(año, mes);
    const recogido = totalMes(año, mes).total;
    return { meta, recogido, pct: meta ? recogido / meta : null };
  }

  function resumenAño(año) {
    const meses = MESES.map((_, m) => cumplimientoMes(año, m));
    const pasados = meses.filter((_, m) => yaPaso(año, m));
    const suma = (lista, k) => lista.reduce((s, x) => s + x[k], 0);
    const meta = suma(meses, "meta"), recogido = suma(meses, "recogido");
    const metaAHoy = suma(pasados, "meta"), recogidoAHoy = suma(pasados, "recogido");
    return {
      meses, meta, recogido, metaAHoy,
      pct: meta ? recogido / meta : null,
      pctAHoy: metaAHoy ? recogidoAHoy / metaAHoy : null
    };
  }

  function consejosVotos(año, mes) {
    if (!creyentes.length) return [{ nivel: "info", texto: "Agrega a los creyentes con su voto mensual para ver el análisis." }];
    const lista = [];
    const nombreMes = `${MESES[mes].toLowerCase()} ${año}`;
    const c = cumplimientoMes(año, mes);
    const esActual = año === hoy.getFullYear() && mes === hoy.getMonth();

    if (!c.meta) {
      lista.push({ nivel: "info", texto: `Para ${nombreMes} no hay creyentes con voto mensual definido.` });
    } else if (!yaPaso(año, mes)) {
      lista.push({ nivel: "info", texto: `La meta de ${nombreMes} es ${fmt.format(c.meta)}.` });
    } else {
      const falta = Math.max(0, c.meta - c.recogido);
      if (c.pct >= 1) {
        lista.push({ nivel: "bien", texto: `¡Meta cumplida! En ${nombreMes} se recogió el ${porcentaje(c.pct)} (${fmt.format(c.recogido)} de ${fmt.format(c.meta)}).` });
      } else if (esActual && hoy.getDate() <= 15) {
        lista.push({ nivel: c.pct >= 0.5 ? "bien" : "atencion", texto: `Vamos en el ${porcentaje(c.pct)} de la meta de ${nombreMes}. Faltan ${fmt.format(falta)} y todavía queda medio mes.` });
      } else {
        lista.push({ nivel: c.pct >= 0.9 ? "bien" : c.pct >= 0.6 ? "atencion" : "alerta", texto: `En ${nombreMes} se ha recogido el ${porcentaje(c.pct)} de la meta: faltan ${fmt.format(falta)}.` });
      }
      const ant = mesAnterior(año, mes);
      const ca = cumplimientoMes(ant.año, ant.mes);
      if (ca.pct != null) {
        const dif = Math.round((c.pct - ca.pct) * 100);
        if (dif) lista.push({
          nivel: dif > 0 ? "bien" : "atencion",
          texto: `${dif > 0 ? "Subió" : "Bajó"} ${Math.abs(dif)} puntos frente a ${MESES[ant.mes].toLowerCase()} (${porcentaje(ca.pct)} → ${porcentaje(c.pct)}).`
        });
      }
    }

    const pasados = resumenAño(año).meses.map((x, m) => ({ ...x, m })).filter(x => yaPaso(año, x.m) && x.meta > 0);
    if (pasados.length >= 2) {
      const promedio = pasados.reduce((s, x) => s + x.pct, 0) / pasados.length;
      const mejor = pasados.reduce((a, b) => (b.pct > a.pct ? b : a));
      const peor = pasados.reduce((a, b) => (b.pct < a.pct ? b : a));
      lista.push({
        nivel: nivelDe(promedio) === "verde" ? "bien" : "info",
        texto: `En ${año} se recoge en promedio el ${porcentaje(promedio)} de la meta cada mes. Mejor mes: ${MESES[mejor.m].toLowerCase()} (${porcentaje(mejor.pct)}); más bajo: ${MESES[peor.m].toLowerCase()} (${porcentaje(peor.pct)}).`
      });
    }

    const deudores = creyentes.map(cr => ({ cr, ...deudaDe(cr) })).filter(d => d.meses > 0)
      .sort((a, b) => b.monto - a.monto || b.meses - a.meses);
    if (deudores.length) {
      const primeros = deudores.slice(0, 5).map(d => `${d.cr.nombre} (${d.meses} ${d.meses === 1 ? "mes" : "meses"}, ${fmt.format(d.monto)})`).join("; ");
      lista.push({ nivel: "alerta", texto: `Visitar o llamar primero a: ${primeros}${deudores.length > 5 ? `; y ${deudores.length - 5} más` : ""}.` });
      lista.push({ nivel: "info", texto: `Si se recupera lo atrasado entrarían ${fmt.format(deudores.reduce((s, d) => s + d.monto, 0))} a la caja.` });
    } else if (activosHoy().length) {
      lista.push({ nivel: "bien", texto: "Nadie tiene meses atrasados. ¡Excelente!" });
    }

    const pagosAño = [...pagos.values()].filter(p => p.anio === año);
    const incompletos = pagosAño
      .map(p => ({ p, cr: creyentes.find(x => x.id === p.creyenteId) }))
      .filter(x => x.cr?.voto && x.p.monto < x.cr.voto);
    if (incompletos.length) {
      const faltante = incompletos.reduce((s, x) => s + (x.cr.voto - x.p.monto), 0);
      lista.push({ nivel: "atencion", texto: `${incompletos.length} pago(s) de ${año} fueron menores al voto acordado (faltaron ${fmt.format(faltante)}). Revisa si alguien cambió su voto.` });
    }

    if (pagosAño.length >= 3) {
      const aTiempo = pagosAño.filter(p => {
        const [fa, fm, fd] = p.fecha.split("-").map(Number);
        const pagoEn = indiceMes(fa, fm - 1), delMes = indiceMes(p.anio, p.mes - 1);
        return pagoEn < delMes || (pagoEn === delMes && fd <= 15);
      }).length / pagosAño.length;
      lista.push({
        nivel: aTiempo >= 0.7 ? "bien" : "atencion",
        texto: `El ${porcentaje(aTiempo)} de los pagos de ${año} se hicieron en la primera quincena del mes.` +
          (aTiempo < 0.7 ? " Recordar el voto en los cultos de inicio de mes ayuda a mejorar." : "")
      });
    }

    const sinVoto = creyentes.filter(x => !x.voto).length;
    if (sinVoto) lista.push({ nivel: "atencion", texto: `${sinVoto} creyente(s) no tienen voto mensual definido y no cuentan en la meta.` });

    const alDia = activosHoy().filter(x => deudaDe(x).meses === 0).length;
    if (alDia && deudores.length) lista.push({ nivel: "bien", texto: `${alDia} creyente(s) están al día. Un agradecimiento en el culto los anima a seguir.` });

    return lista;
  }

  function render() {
    renderAños();
    const año = añoSel();
    const mes = Number(q("mes").value);
    const filtro = q("buscar").value.trim().toLowerCase();

    // Resumen: meta y porcentaje del mes y del año
    const delMes = totalMes(año, mes);
    const cm = cumplimientoMes(año, mes);
    const ra = resumenAño(año);
    const totalAño = ra.recogido;
    const deudas = creyentes.map(deudaDe);
    const conDeuda = deudas.filter(d => d.meses > 0).length;

    q("titulo-mes").textContent = `${MESES[mes]} ${año}`;
    q("pct-mes").textContent = porcentaje(cm.pct);
    q("pct-mes").dataset.nivel = nivelDe(cm.pct);
    q("barra-mes").style.width = `${Math.min(100, (cm.pct || 0) * 100)}%`;
    q("barra-mes").dataset.nivel = nivelDe(cm.pct);
    q("total-mes").textContent = fmt.format(cm.recogido);
    q("meta-mes").textContent = fmt.format(cm.meta);
    q("falta-mes").textContent = cm.recogido >= cm.meta ? "meta cumplida" : `faltan ${fmt.format(cm.meta - cm.recogido)}`;

    q("titulo-año").textContent = `Año ${año}`;
    q("pct-año").textContent = porcentaje(ra.pct);
    q("pct-año").dataset.nivel = nivelDe(ra.pctAHoy);
    q("barra-año").style.width = `${Math.min(100, (ra.pct || 0) * 100)}%`;
    q("barra-año").dataset.nivel = nivelDe(ra.pctAHoy);
    q("total-año").textContent = fmt.format(ra.recogido);
    q("meta-año").textContent = fmt.format(ra.meta);
    q("meta-a-hoy").textContent = ra.metaAHoy && ra.metaAHoy < ra.meta
       ? ` · a hoy se esperaban ${fmt.format(ra.metaAHoy)} (${porcentaje(ra.pctAHoy)} cumplido)`
      : "";

    q("meta-mensual").textContent = fmt.format(activosHoy().reduce((s, c) => s + (c.voto || 0), 0));
    q("deuda").textContent = fmt.format(deudas.reduce((s, d) => s + d.monto, 0));
    q("al-dia").textContent = `${activosHoy().filter(c => deudaDe(c).meses === 0).length} de ${activosHoy().length}`;
    const activos = creyentes.filter(c => activoEn(c, año, mes)).length;
    q("detalle-mes").textContent =
      `${delMes.cuantos} de ${activos} creyentes pagaron en ${MESES[mes].toLowerCase()}. ` +
      (conDeuda ? `${conDeuda} con meses atrasados.` : "Nadie tiene meses atrasados.");

    // Gráfica mes a mes
    q("titulo-grafica").textContent = `📈 Mes a mes ${año}`;
    q("grafica").replaceChildren(...ra.meses.map((x, m) => el("li", { class: yaPaso(año, m) ? "gm-fila" : "gm-fila gm-futuro" },
      el("span", { class: "gm-mes", text: MESES_CORTOS[m] }),
      el("div", { class: "gm-barra" },
        el("div", { class: "gm-relleno", "data-nivel": nivelDe(x.pct), style: `width:${Math.min(100, (x.pct || 0) * 100)}%` })),
      el("span", { class: "gm-pct", "data-nivel": nivelDe(x.pct), text: x.meta ? porcentaje(x.pct) : "—" }),
      el("span", { class: "gm-monto", text: `${fmt.format(x.recogido)} de ${fmt.format(x.meta)}` })
    )));

    renderConsejos(q("consejos"), consejosVotos(año, mes));

    // Tabla
    q("vacia").hidden = creyentes.length > 0;
    q("tabla").hidden = creyentes.length === 0;
    $("thead", q("tabla")).replaceChildren(el("tr", {},
      el("th", { class: "col-nombre", text: "Nombre" }),
      MESES_CORTOS.map((m, i) => el("th", { class: i === hoy.getMonth() && año === hoy.getFullYear() ? "mes-actual" : null, text: m })),
      el("th", { text: "Debe" })
    ));

    const visibles = creyentes
      .filter(c => !filtro || c.nombre.toLowerCase().includes(filtro))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    $("tbody", q("tabla")).replaceChildren(...visibles.map(c => {
      const deuda = deudaDe(c);
      return el("tr", {},
        el("th", { class: "col-nombre", scope: "row" },
          el("button", { class: "btn-nombre", type: "button", onclick: () => abrirCreyente(c) },
            el("span", { text: c.nombre }),
            el("small", { text: c.voto ? `${fmt.format(c.voto)}/mes` : "Sin voto definido" })
          )
        ),
        MESES.map((nombreMes, m) => {
          const pago = pagoDe(c, año, m);
          const estado = estadoMes(c, año, m, Boolean(pago), hoy);
          const titulo = pago ? `${nombreMes}: pagó ${fmt.format(pago.monto)}` : `${nombreMes}: ${ESTADOS[estado].texto}`;
          return el("td", {},
            el("button", {
              class: `celda e-${estado}`, type: "button", title: titulo, "aria-label": `${c.nombre}, ${titulo}`,
              disabled: estado === "na", text: ESTADOS[estado].marca,
              onclick: () => abrirPago(c, año, m)
            })
          );
        }),
        el("td", { class: deuda.meses ? "debe" : "al-dia" },
          deuda.meses ? el("span", {}, `${deuda.meses} ${deuda.meses === 1 ? "mes" : "meses"}`, el("small", { text: fmt.format(deuda.monto) })) : "Al día"
        )
      );
    }));

    $("tfoot", q("tabla")).replaceChildren(
      el("tr", {},
        el("th", { class: "col-nombre", text: "Total del mes" }),
        MESES.map((_, m) => el("td", { class: "total-mes", text: abreviar(totalMes(año, m).total) })),
        el("td", { class: "total-mes", text: `Año ${abreviar(totalAño)}` })
      ),
      el("tr", {},
        el("th", { class: "col-nombre", text: "% de la meta" }),
        ra.meses.map(x => el("td", { class: "pct-meta", "data-nivel": nivelDe(x.pct), text: x.meta ? porcentaje(x.pct) : "–" })),
        el("td", { class: "pct-meta", "data-nivel": nivelDe(ra.pctAHoy), text: porcentaje(ra.pct) })
      )
    );

    alCambiar?.();
  }

  // En celular la tabla no cabe: la desplaza para que se vea el mes actual.
  function mostrarMesActual() {
    const th = $("thead .mes-actual", q("tabla"));
    const caja = q("tabla").parentElement;
    if (th) caja.scrollLeft = Math.max(0, th.offsetLeft - caja.clientWidth / 2);
  }

  // $ 1.250.000 → 1,25M para que quepa en la tabla.
  function abreviar(n) {
    if (!n) return "–";
    if (n >= 1e6) return `${(n / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 2 })}M`;
    if (n >= 1e3) return `${(n / 1e3).toLocaleString("es-CO", { maximumFractionDigits: 1 })}k`;
    return String(n);
  }

  // ---------- Pagos ----------

  function abrirPago(c, año, mes) {
    const pago = pagoDe(c, año, mes);
    pagoAbierto = { c, año, mes, pago };
    q("pago-titulo").textContent = `${c.nombre} — ${MESES[mes]} ${año}`;
    q("pago-campos").hidden = Boolean(pago);
    if (pago) {
      q("pago-info").textContent = `Pagó ${fmt.format(pago.monto)} el ${fechaLegible(pago.fecha)}.`;
      q("pago-ok").textContent = "Quitar pago";
      q("pago-ok").classList.add("btn-rojo");
    } else {
      const estado = estadoMes(c, año, mes, false, hoy);
      q("pago-info").textContent = `Estado: ${ESTADOS[estado].texto}.`;
      ponerMonto(q("pago-monto"), c.voto || 0);
      q("pago-fecha").value = hoyISO();
      q("pago-ok").textContent = "Registrar pago";
      q("pago-ok").classList.remove("btn-rojo");
    }
    q("dlg-pago").showModal();
  }

  async function confirmarPago(ev) {
    ev.preventDefault();
    const { c, año, mes, pago } = pagoAbierto;
    const id = idPago(c.id, año, mes);
    try {
      if (pago) {
        if (!confirm(`¿Quitar el pago de ${MESES[mes]} de ${c.nombre}? También se quita de la Caja general.`)) return;
        await sinEsperarDeMas(store.lote([
          { op: "delete", col: "votosPagos", id },
          { op: "delete", col: "movimientos", id: `voto_${id}` }
        ]));
        toast("Pago quitado");
      } else {
        const monto = leerMonto(q("pago-monto").value);
        if (monto <= 0) { toast("Escribe el monto pagado", true); q("pago-monto").focus(); return; }
        const fecha = q("pago-fecha").value || hoyISO();
        await sinEsperarDeMas(store.lote([
          { op: "set", col: "votosPagos", id, data: { creyenteId: c.id, nombre: c.nombre, anio: año, mes: mes + 1, monto, fecha } },
          { op: "set", col: "movimientos", id: `voto_${id}`, data: {
            tipo: "ingreso", monto, categoria: "Votos",
            descripcion: `Voto ${MESES[mes].toLowerCase()} ${año} · ${c.nombre}`,
            fecha, origen: "votos", refId: id
          } }
        ]));
        toast(`Pago de ${MESES[mes].toLowerCase()} registrado`);
      }
      q("dlg-pago").close();
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar el pago", true);
    }
  }

  // ---------- Creyentes ----------

  function abrirCreyente(c = null) {
    creyenteAbierto = c;
    q("creyente-titulo").textContent = c ? "Editar creyente" : "Agregar creyente";
    q("creyente-nombre").value = c ? c.nombre : "";
    ponerMonto(q("creyente-voto"), c ? c.voto : 0);
    q("creyente-inicio").value = c ? c.inicio : `${añoSel()}-01`;
    q("creyente-borrar").hidden = !c;
    q("dlg-creyente").showModal();
    if (!c) q("creyente-nombre").focus();
  }

  async function guardarCreyente(ev) {
    ev.preventDefault();
    const nombre = q("creyente-nombre").value.trim().replace(/\s+/g, " ");
    if (!nombre) { toast("Escribe el nombre", true); return; }
    const repetido = creyentes.find(x => x.nombre.toLowerCase() === nombre.toLowerCase() && x.id !== creyenteAbierto?.id);
    if (repetido) { toast("Ya hay un creyente con ese nombre", true); return; }
    const data = { nombre, voto: leerMonto(q("creyente-voto").value), inicio: q("creyente-inicio").value || `${añoSel()}-01` };
    try {
      await sinEsperarDeMas(creyenteAbierto
        ? store.combinar("creyentes", creyenteAbierto.id, data)
        : store.crear("creyentes", data));
      q("dlg-creyente").close();
      toast(creyenteAbierto ? "Creyente actualizado" : "Creyente agregado");
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function borrarCreyente() {
    const c = creyenteAbierto;
    const suyos = [...pagos.values()].filter(p => p.creyenteId === c.id);
    if (suyos.length) {
      toast(`${c.nombre} tiene ${suyos.length} pago(s) registrados. Quítalos primero.`, true);
      return;
    }
    if (!confirm(`¿Eliminar a ${c.nombre} de la lista de votos?`)) return;
    try {
      await sinEsperarDeMas(store.eliminar("creyentes", c.id));
      q("dlg-creyente").close();
      toast("Creyente eliminado");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  q("mes").addEventListener("change", render);
  q("año").addEventListener("change", render);
  q("buscar").addEventListener("input", render);
  q("agregar").addEventListener("click", () => abrirCreyente());
  q("form-pago").addEventListener("submit", confirmarPago);
  q("pago-cancelar").addEventListener("click", () => q("dlg-pago").close());
  q("form-creyente").addEventListener("submit", guardarCreyente);
  q("creyente-cancelar").addEventListener("click", () => q("dlg-creyente").close());
  q("creyente-borrar").addEventListener("click", borrarCreyente);

  return {
    id: "votos",
    paraLectores: true,
    titulo: "Votos mensuales",
    icono: "🗓",
    seccion,

    alMostrar() {
      requestAnimationFrame(mostrarMesActual);
    },

    iniciar(ctx) {
      store = ctx.store;
      alCambiar = ctx.alCambiar;
      return [
        store.escuchar("creyentes", docs => { creyentes = docs; render(); }),
        store.escuchar("votosPagos", docs => { pagos = new Map(docs.map(p => [p.id, p])); render(); })
      ];
    },

    generarReporte(p) {
      const ordenados = [...creyentes].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
      const deudaTotal = ordenados.reduce((s, c) => s + deudaDe(c).monto, 0);

      if (p.tipo === "mes") {
        const { año, mes } = p;
        const activos = ordenados.filter(c => estadoMes(c, año, mes, false, hoy) !== "na");
        const pagaron = activos.filter(c => pagoDe(c, año, mes));
        const noPagaron = activos.filter(c => !pagoDe(c, año, mes));
        const { total } = totalMes(año, mes);
        const cm = cumplimientoMes(año, mes);
        return {
          titulo: "Votos mensuales",
          subtitulo: p.etiqueta,
          resumen: [
            [`Meta de ${MESES[mes].toLowerCase()} ${año}`, cm.meta],
            [`Recogido en ${MESES[mes].toLowerCase()} ${año}`, total],
            ["Porcentaje de la meta", porcentaje(cm.pct)],
            ["Falta para la meta", Math.max(0, cm.meta - total)],
            ["Creyentes que pagaron", `${pagaron.length} de ${activos.length}`],
            ["Total por cobrar (meses atrasados, a hoy)", deudaTotal]
          ],
          tablas: [
            {
              titulo: "Pagaron",
              columnas: [{ titulo: "Nombre" }, { titulo: "Voto mensual", dinero: true }, { titulo: "Pagó", dinero: true }, { titulo: "Fecha de pago" }],
              filas: pagaron.map(c => { const pg = pagoDe(c, año, mes); return [c.nombre, c.voto || "", pg.monto, fechaLegible(pg.fecha)]; }),
              totales: ["Total", "", total, ""]
            },
            {
              titulo: "No han pagado",
              columnas: [
                { titulo: "Nombre" }, { titulo: "Voto mensual", dinero: true }, { titulo: "Estado del mes" },
                { titulo: "Meses que debe (total)" }, { titulo: "Debe en total", dinero: true }
              ],
              filas: noPagaron.map(c => {
                const d = deudaDe(c);
                return [c.nombre, c.voto || "", ESTADOS[estadoMes(c, año, mes, false, hoy)].texto, String(d.meses), d.monto];
              })
            },
            tablaConsejos(consejosVotos(año, mes))
          ]
        };
      }

      const { año } = p;
      const ra = resumenAño(año);
      const totalAño = ra.recogido;
      const totalesMes = ra.meses.map(x => x.recogido);
      const mesConsejos = año === hoy.getFullYear() ? hoy.getMonth() : 11;
      return {
        titulo: "Votos mensuales",
        subtitulo: p.etiqueta,
        horizontal: true,
        resumen: [
          [`Meta de ${año}`, ra.meta],
          [`Recogido en ${año}`, totalAño],
          ["Porcentaje de la meta anual", porcentaje(ra.pct)],
          ...(ra.metaAHoy && ra.metaAHoy < ra.meta
            ? [["Meta hasta hoy", ra.metaAHoy], ["Cumplimiento hasta hoy", porcentaje(ra.pctAHoy)]]
            : []),
          ["Creyentes registrados", String(ordenados.length)],
          ["Total por cobrar (meses atrasados, a hoy)", deudaTotal]
        ],
        tablas: [{
          titulo: "Mes a mes",
          columnas: [
            { titulo: "Mes" }, { titulo: "Meta", dinero: true }, { titulo: "Recogido", dinero: true },
            { titulo: "% de la meta" }, { titulo: "Diferencia", dinero: true }
          ],
          filas: ra.meses.map((x, m) => [MESES[m], x.meta, x.recogido, x.meta ? porcentaje(x.pct) : "—", x.recogido - x.meta]),
          totales: ["Total", ra.meta, ra.recogido, porcentaje(ra.pct), ra.recogido - ra.meta]
        }, {
          titulo: `Votos ${año}`,
          columnas: [
            { titulo: "Nombre" }, { titulo: "Voto", dinero: true },
            ...MESES_CORTOS.map(m => ({ titulo: m, dinero: true })),
            { titulo: "Total pagado", dinero: true }, { titulo: "Meses que debe" }
          ],
          filas: ordenados.map(c => {
            let pagado = 0;
            const meses = MESES.map((_, m) => {
              const pg = pagoDe(c, año, m);
              if (pg) { pagado += pg.monto; return pg.monto; }
              const e = estadoMes(c, año, m, false, hoy);
              return e === "atrasado" ? "Debe" : e === "mitad" ? "Pendiente" : "";
            });
            return [c.nombre, c.voto || "", ...meses, pagado, String(deudaDe(c).meses)];
          }),
          totales: ["Total del mes", "", ...totalesMes, totalAño, ""]
        }, tablaConsejos(consejosVotos(año, mesConsejos))]
      };
    },

    resumen() {
      const cm = cumplimientoMes(hoy.getFullYear(), hoy.getMonth());
      const conDeuda = creyentes.filter(c => deudaDe(c).meses > 0).length;
      return {
        valor: fmt.format(cm.recogido),
        detalle: creyentes.length
          ? `Este mes · ${porcentaje(cm.pct)} de la meta · ${conDeuda ? `${conDeuda} atrasados` : "todos al día"}`
          : "Agrega a los creyentes"
      };
    }
  };
}
