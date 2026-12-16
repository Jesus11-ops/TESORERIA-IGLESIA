// Módulo: votos mensuales de los creyentes (enero a diciembre).
// Cada pago registrado entra también como ingreso a la Caja general.
import {
  $, el, fmt, toast, hoyISO, fechaLegible, leerMonto, ponerMonto, formatearCampoMonto,
  sinEsperarDeMas, MESES, MESES_CORTOS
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
    <div class="cifras">
      <div><p class="muted chico" data-v="titulo-mes">Recogido en el mes</p><p class="cifra" data-v="total-mes">$ 0</p></div>
      <div><p class="muted chico" data-v="titulo-año">Recogido en el año</p><p class="cifra" data-v="total-año">$ 0</p></div>
      <div><p class="muted chico">Por cobrar (atrasado)</p><p class="cifra cifra-rojo" data-v="deuda">$ 0</p></div>
    </div>
    <p class="muted chico" data-v="detalle-mes"></p>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Creyentes</h3>
      <button class="btn btn-chico btn-ingreso-suave" type="button" data-v="agregar">+ Agregar creyente</button>
    </div>
    <input type="search" data-v="buscar" placeholder="Buscar por nombre…" aria-label="Buscar creyente">
    <ul class="leyenda leyenda-fila">
      <li><span class="celda-mini e-pagado">✓</span>Pagado</li>
      <li><span class="celda-mini e-pendiente"></span>Pendiente</li>
      <li><span class="celda-mini e-mitad">!</span>Pasó la mitad del mes</li>
      <li><span class="celda-mini e-atrasado">✕</span>Atrasado</li>
    </ul>
    <p class="ayuda">Toca un mes para registrar o quitar el pago. Toca el nombre para editar al creyente.</p>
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

  function render() {
    renderAños();
    const año = añoSel();
    const mes = Number(q("mes").value);
    const filtro = q("buscar").value.trim().toLowerCase();

    // Resumen
    const delMes = totalMes(año, mes);
    let totalAño = 0;
    pagos.forEach(p => { if (p.anio === año) totalAño += p.monto; });
    const deudas = creyentes.map(deudaDe);
    const conDeuda = deudas.filter(d => d.meses > 0).length;
    q("titulo-mes").textContent = `Recogido en ${MESES[mes].toLowerCase()} ${año}`;
    q("total-mes").textContent = fmt.format(delMes.total);
    q("titulo-año").textContent = `Recogido en ${año}`;
    q("total-año").textContent = fmt.format(totalAño);
    q("deuda").textContent = fmt.format(deudas.reduce((s, d) => s + d.monto, 0));
    const activos = creyentes.filter(c => estadoMes(c, año, mes, false, hoy) !== "na").length;
    q("detalle-mes").textContent =
      `${delMes.cuantos} de ${activos} creyentes pagaron en ${MESES[mes].toLowerCase()}. ` +
      (conDeuda ? `${conDeuda} con meses atrasados.` : "Nadie tiene meses atrasados.");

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

    $("tfoot", q("tabla")).replaceChildren(el("tr", {},
      el("th", { class: "col-nombre", text: "Total del mes" }),
      MESES.map((_, m) => el("td", { class: "total-mes", text: abreviar(totalMes(año, m).total) })),
      el("td", { class: "total-mes", text: `Año ${abreviar(totalAño)}` })
    ));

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
        return {
          titulo: "Votos mensuales",
          subtitulo: p.etiqueta,
          resumen: [
            [`Recogido en ${MESES[mes].toLowerCase()} ${año}`, total],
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
            }
          ]
        };
      }

      const { año } = p;
      let totalAño = 0;
      const totalesMes = MESES.map((_, m) => { const t = totalMes(año, m).total; totalAño += t; return t; });
      return {
        titulo: "Votos mensuales",
        subtitulo: p.etiqueta,
        horizontal: true,
        resumen: [
          [`Recogido en ${año}`, totalAño],
          ["Creyentes registrados", String(ordenados.length)],
          ["Total por cobrar (meses atrasados, a hoy)", deudaTotal]
        ],
        tablas: [{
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
        }]
      };
    },

    resumen() {
      const { total } = totalMes(hoy.getFullYear(), hoy.getMonth());
      const conDeuda = creyentes.filter(c => deudaDe(c).meses > 0).length;
      return {
        valor: fmt.format(total),
        detalle: creyentes.length
          ? `Este mes · ${conDeuda ? `${conDeuda} con meses atrasados` : "todos al día"}`
          : "Agrega a los creyentes"
      };
    }
  };
}
