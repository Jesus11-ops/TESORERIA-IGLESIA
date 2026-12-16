// Módulo: ofrendas culto a culto, con presupuesto por culto/directiva.
// Cada ofrenda registrada entra también como ingreso a la Caja general.
import {
  $, el, fmt, toast, hoyISO, isoDe, mesActualISO, fechaLegible, leerMonto, ponerMonto,
  formatearCampoMonto, sinEsperarDeMas, DIAS, MESES
} from "../util.js";

// Cultos fijos de la iglesia. Se pueden editar, quitar o agregar otros desde la app.
const CULTOS_INICIALES = [
  { id: "martes",                nombre: "Oración, adoración y enseñanza", dia: 2, horario: "Noche",  directiva: "General",           orden: 1 },
  { id: "jueves-caballeros",     nombre: "Culto de caballeros",            dia: 4, horario: "Noche",  directiva: "Caballeros",        orden: 2 },
  { id: "jueves-dorcas",         nombre: "Culto de Dorcas",                dia: 4, horario: "Noche",  directiva: "Dorcas",            orden: 3 },
  { id: "sabado-jovenes",        nombre: "Culto de jóvenes",               dia: 6, horario: "Noche",  directiva: "Jóvenes",           orden: 4 },
  { id: "domingo-escuela",       nombre: "Escuela dominical",              dia: 0, horario: "Mañana", directiva: "Escuela dominical", orden: 5 },
  { id: "domingo-evangelistico", nombre: "Culto evangelístico",            dia: 0, horario: "Noche",  directiva: "General",           orden: 6 }
];

const OTRO = "__otro__";

export function evaluarOfrenda(monto, presupuesto) {
  if (!presupuesto) return { estado: "neutro", texto: "Sin presupuesto definido" };
  const diferencia = monto - presupuesto;
  if (monto >= presupuesto * 1.2) return { estado: "verde", texto: `¡Excelente! Superó el presupuesto por ${fmt.format(diferencia)}` };
  if (monto >= presupuesto) return { estado: "verde", texto: "¡Excelente! Llegó al presupuesto" };
  if (monto >= presupuesto * 0.8) return { estado: "naranja", texto: `Casi llega: faltaron ${fmt.format(-diferencia)}. Hay que aumentar un poco` };
  return { estado: "rojo", texto: `La ofrenda no llegó al presupuesto: faltaron ${fmt.format(-diferencia)}. Hay que aumentar` };
}

// Última fecha (hoy o antes) que cae en ese día de la semana.
function ultimaFechaDelDia(dia) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() - dia + 7) % 7));
  return isoDe(d);
}

const HTML = `
  <div class="mod-cabecera">
    <a href="#" class="btn btn-chico">← Inicio</a>
    <h2>🙏 Ofrendas por culto</h2>
  </div>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Resumen del mes</h3>
      <input type="month" data-o="mes" class="input-mes" aria-label="Mes">
    </div>
    <div class="cifras">
      <div><p class="muted chico">Total ofrendas</p><p class="cifra" data-o="total-mes">$ 0</p></div>
      <div><p class="muted chico">Cultos registrados</p><p class="cifra" data-o="cultos-mes">0</p></div>
      <div><p class="muted chico">Llegaron al presupuesto</p><p class="cifra" data-o="cumplidos-mes">0</p></div>
    </div>
    <div class="tabla-scroll">
      <table class="tabla" data-o="tabla-directivas">
        <thead><tr><th>Directiva</th><th>Cultos</th><th>Total</th><th>Cumplieron</th></tr></thead>
        <tbody></tbody>
      </table>
    </div>
  </section>

  <section class="card">
    <h3>Registrar ofrenda</h3>
    <form data-o="form">
      <label for="o-culto">Culto</label>
      <select id="o-culto" data-o="culto"></select>

      <label for="o-nombre">Nombre de este culto</label>
      <input id="o-nombre" data-o="nombre" type="text" maxlength="80" required>
      <p class="ayuda">Si este culto fue especial (Misionero, Banco de recuerdos…), cámbiale el nombre aquí.</p>

      <div class="fila">
        <div>
          <label for="o-directiva">Directiva</label>
          <input id="o-directiva" data-o="directiva" type="text" maxlength="60" placeholder="General">
        </div>
        <div>
          <label for="o-fecha">Fecha del culto</label>
          <input id="o-fecha" data-o="fecha" type="date" required>
        </div>
      </div>

      <div class="fila">
        <div>
          <label for="o-presupuesto">Presupuesto</label>
          <div class="campo-monto"><span>$</span><input id="o-presupuesto" data-o="presupuesto" type="text" inputmode="numeric" placeholder="0"></div>
        </div>
        <div>
          <label for="o-monto">Ofrenda recogida</label>
          <div class="campo-monto"><span>$</span><input id="o-monto" data-o="monto" type="text" inputmode="numeric" placeholder="0" required></div>
        </div>
      </div>

      <p class="evaluacion" data-o="vista-previa" hidden></p>
      <button class="btn btn-primario btn-ingreso" type="submit" data-o="guardar">Registrar ofrenda</button>
    </form>
  </section>

  <section class="card">
    <h3 data-o="titulo-lista">Ofrendas del mes</h3>
    <ul class="lista" data-o="lista"></ul>
    <p class="muted vacio" data-o="vacia">No hay ofrendas registradas en este mes.</p>
  </section>

  <details class="card">
    <summary><h3>⚙ Cultos y presupuestos</h3></summary>
    <p class="ayuda">Aquí cambias el nombre, la directiva o el presupuesto de cada culto. Lo que cambies aplica a las ofrendas nuevas; las ya registradas no cambian.</p>
    <div data-o="cultos"></div>
    <button class="btn" type="button" data-o="agregar-culto">+ Agregar culto</button>
  </details>
`;

export function crearModuloOfrendas() {
  let store, alCambiar;
  let cultos = [];
  let ofrendas = [];
  let eligioOtro = false;
  const seccion = el("section", { class: "vista", id: "mod-ofrendas", hidden: true });
  seccion.innerHTML = HTML;
  const q = nombre => $(`[data-o="${nombre}"]`, seccion);

  q("mes").value = mesActualISO();
  formatearCampoMonto(q("monto"));
  formatearCampoMonto(q("presupuesto"));

  // ---------- Render ----------

  const cultosOrdenados = () => [...cultos].sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99) || a.nombre.localeCompare(b.nombre, "es"));
  const ofrendasDelMes = mes => ofrendas.filter(o => o.fecha.startsWith(mes));

  function renderSelectorCultos() {
    const sel = q("culto");
    const anterior = sel.value;
    sel.replaceChildren(
      ...cultosOrdenados().map(c => new Option(`${DIAS[c.dia]} ${c.horario ? c.horario.toLowerCase() : ""} · ${c.nombre}`.replace("  ", " "), c.id)),
      new Option("Otro culto (escribir nombre)", OTRO)
    );
    const elegidoPorUsuario = anterior && (anterior !== OTRO || eligioOtro);
    if (elegidoPorUsuario && [...sel.options].some(o => o.value === anterior)) {
      sel.value = anterior;
      // Si cambiaron los datos del culto y no se está llenando una ofrenda, refrescar el formulario.
      if (anterior !== OTRO && !q("monto").value) elegirCulto();
    } else { sel.selectedIndex = 0; elegirCulto(); }
  }

  function elegirCulto() {
    const c = cultos.find(x => x.id === q("culto").value);
    q("nombre").value = c ? c.nombre : "";
    q("directiva").value = c ? c.directiva : "";
    ponerMonto(q("presupuesto"), c ? c.presupuesto : 0);
    q("fecha").value = c ? ultimaFechaDelDia(c.dia) : hoyISO();
    vistaPrevia();
  }

  function vistaPrevia() {
    const monto = leerMonto(q("monto").value);
    const p = q("vista-previa");
    if (!monto) { p.hidden = true; return; }
    const ev = evaluarOfrenda(monto, leerMonto(q("presupuesto").value));
    p.hidden = false;
    p.dataset.estado = ev.estado;
    p.textContent = ev.texto;
  }

  function renderResumen() {
    const mes = q("mes").value || mesActualISO();
    const delMes = ofrendasDelMes(mes);
    const conPresupuesto = delMes.filter(o => o.presupuesto > 0);
    const cumplidos = conPresupuesto.filter(o => o.monto >= o.presupuesto).length;
    const [a, m] = mes.split("-").map(Number);

    q("total-mes").textContent = fmt.format(delMes.reduce((s, o) => s + o.monto, 0));
    q("cultos-mes").textContent = delMes.length;
    q("cumplidos-mes").textContent = conPresupuesto.length ? `${cumplidos} de ${conPresupuesto.length}` : "—";
    q("titulo-lista").textContent = `Ofrendas de ${MESES[m - 1].toLowerCase()} ${a}`;

    const porDirectiva = new Map();
    for (const o of delMes) {
      const d = porDirectiva.get(o.directiva) || { cultos: 0, total: 0, cumplidos: 0, conPresupuesto: 0 };
      d.cultos++; d.total += o.monto;
      if (o.presupuesto > 0) { d.conPresupuesto++; if (o.monto >= o.presupuesto) d.cumplidos++; }
      porDirectiva.set(o.directiva, d);
    }
    const tbody = $("tbody", q("tabla-directivas"));
    tbody.replaceChildren(...[...porDirectiva].sort((x, y) => y[1].total - x[1].total).map(([nombre, d]) =>
      el("tr", {},
        el("td", { text: nombre }),
        el("td", { text: d.cultos }),
        el("td", { text: fmt.format(d.total) }),
        el("td", { text: d.conPresupuesto ? `${d.cumplidos} de ${d.conPresupuesto}` : "—" })
      )));
    q("tabla-directivas").hidden = porDirectiva.size === 0;

    const lista = delMes.sort((x, y) => y.fecha.localeCompare(x.fecha) || y.creadoEn - x.creadoEn);
    q("vacia").hidden = lista.length > 0;
    q("lista").replaceChildren(...lista.map(o => {
      const ev = evaluarOfrenda(o.monto, o.presupuesto);
      return el("li", { class: "mov mov-ingreso" },
        el("span", { class: "mov-icono", text: "🙏" }),
        el("div", { class: "mov-info" },
          el("strong", { text: o.nombre }),
          el("span", { text: `${fechaLegible(o.fecha)} · ${o.directiva}${o.presupuesto ? ` · Presupuesto ${fmt.format(o.presupuesto)}` : ""}` }),
          el("span", { class: `chip chip-${ev.estado}`, text: ev.texto })
        ),
        el("span", { class: "mov-monto", text: fmt.format(o.monto) }),
        el("button", {
          class: "mov-borrar", type: "button", title: "Eliminar", text: "✕",
          "aria-label": `Eliminar ofrenda de ${o.nombre}`, onclick: () => eliminarOfrenda(o)
        })
      );
    }));
  }

  function renderCultos() {
    q("cultos").replaceChildren(...cultosOrdenados().map(c => {
      const nombre = el("input", { type: "text", value: c.nombre, maxlength: "80", "aria-label": "Nombre del culto" });
      const dia = el("select", { "aria-label": "Día" }, DIAS.map((d, i) => new Option(d, i)));
      dia.value = c.dia;
      const horario = el("select", { "aria-label": "Horario" }, ["Mañana", "Tarde", "Noche"].map(h => new Option(h, h)));
      horario.value = c.horario || "Noche";
      const directiva = el("input", { type: "text", value: c.directiva, maxlength: "60", "aria-label": "Directiva" });
      const presupuesto = el("input", { type: "text", inputmode: "numeric", placeholder: "0", "aria-label": "Presupuesto" });
      ponerMonto(presupuesto, c.presupuesto);
      formatearCampoMonto(presupuesto);

      const guardar = async () => {
        if (!nombre.value.trim()) { toast("El culto necesita un nombre", true); return; }
        try {
          await sinEsperarDeMas(store.combinar("cultos", c.id, {
            nombre: nombre.value.trim(), dia: Number(dia.value), horario: horario.value,
            directiva: directiva.value.trim() || "General", presupuesto: leerMonto(presupuesto.value)
          }));
          toast("Culto guardado");
        } catch (e) { console.error(e); toast("No se pudo guardar el culto", true); }
      };
      const quitar = async () => {
        if (!confirm(`¿Quitar "${c.nombre}" de la lista de cultos? Las ofrendas ya registradas no se borran.`)) return;
        try { await sinEsperarDeMas(store.eliminar("cultos", c.id)); toast("Culto quitado"); }
        catch (e) { console.error(e); toast("No se pudo quitar", true); }
      };

      return el("div", { class: "culto-edit" },
        el("div", { class: "fila" }, el("div", {}, el("label", { text: "Nombre" }), nombre), el("div", {}, el("label", { text: "Directiva" }), directiva)),
        el("div", { class: "fila fila-3" },
          el("div", {}, el("label", { text: "Día" }), dia),
          el("div", {}, el("label", { text: "Horario" }), horario),
          el("div", {}, el("label", { text: "Presupuesto" }), el("div", { class: "campo-monto" }, el("span", { text: "$" }), presupuesto))
        ),
        el("div", { class: "culto-acciones" },
          el("button", { class: "btn btn-chico", type: "button", text: "Quitar", onclick: quitar }),
          el("button", { class: "btn btn-chico btn-guardar-culto", type: "button", text: "Guardar cambios", onclick: guardar })
        )
      );
    }));
  }

  function renderTodo() {
    renderSelectorCultos();
    renderResumen();
    renderCultos();
    alCambiar?.();
  }

  // ---------- Acciones ----------

  async function registrar(ev) {
    ev.preventDefault();
    const monto = leerMonto(q("monto").value);
    const nombre = q("nombre").value.trim();
    if (!nombre) { toast("Escribe el nombre del culto", true); q("nombre").focus(); return; }
    if (monto <= 0) { toast("Escribe la ofrenda recogida", true); q("monto").focus(); return; }

    const id = store.nuevoId("ofrendas");
    const ofrenda = {
      cultoId: q("culto").value === OTRO ? "" : q("culto").value,
      nombre,
      directiva: q("directiva").value.trim() || "General",
      fecha: q("fecha").value || hoyISO(),
      presupuesto: leerMonto(q("presupuesto").value),
      monto
    };
    const btn = q("guardar");
    btn.disabled = true;
    try {
      await sinEsperarDeMas(store.lote([
        { op: "set", col: "ofrendas", id, data: ofrenda },
        { op: "set", col: "movimientos", id: `ofrenda_${id}`, data: {
          tipo: "ingreso", monto, categoria: "Ofrendas",
          descripcion: `${ofrenda.nombre} · ${ofrenda.directiva}`,
          fecha: ofrenda.fecha, origen: "ofrendas", refId: id
        } }
      ]));
      q("monto").value = "";
      q("vista-previa").hidden = true;
      q("mes").value = ofrenda.fecha.slice(0, 7);
      renderResumen();
      const evaluacion = evaluarOfrenda(monto, ofrenda.presupuesto);
      toast(`Ofrenda registrada. ${evaluacion.texto}`);
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar la ofrenda", true);
    } finally {
      btn.disabled = false;
    }
  }

  async function eliminarOfrenda(o) {
    if (!confirm(`¿Eliminar la ofrenda de "${o.nombre}" (${fmt.format(o.monto)})? También se quita de la Caja general.`)) return;
    try {
      await sinEsperarDeMas(store.lote([
        { op: "delete", col: "ofrendas", id: o.id },
        { op: "delete", col: "movimientos", id: `ofrenda_${o.id}` }
      ]));
      toast("Ofrenda eliminada");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  async function agregarCulto() {
    const orden = Math.max(0, ...cultos.map(c => c.orden ?? 0)) + 1;
    try {
      await sinEsperarDeMas(store.crear("cultos", { nombre: "Nuevo culto", dia: 0, horario: "Noche", directiva: "General", presupuesto: 0, orden }));
      toast("Culto agregado: cámbiale el nombre y guarda");
    } catch (e) { console.error(e); toast("No se pudo agregar", true); }
  }

  q("culto").addEventListener("change", () => {
    eligioOtro = q("culto").value === OTRO;
    elegirCulto();
    if (q("culto").value === OTRO) q("nombre").focus();
  });
  q("monto").addEventListener("input", vistaPrevia);
  q("presupuesto").addEventListener("input", vistaPrevia);
  q("mes").addEventListener("change", renderResumen);
  q("form").addEventListener("submit", registrar);
  q("agregar-culto").addEventListener("click", agregarCulto);

  return {
    id: "ofrendas",
    titulo: "Ofrendas por culto",
    icono: "🙏",
    seccion,

    iniciar(ctx) {
      store = ctx.store;
      alCambiar = ctx.alCambiar;
      return [
        store.escuchar("cultos", (docs, { desdeCache }) => {
          cultos = docs;
          // Primera vez: crea los cultos fijos (solo con la respuesta del servidor, para no pisar datos).
          if (!docs.length && !desdeCache) {
            store.lote(CULTOS_INICIALES.map(({ id, ...data }) => ({ op: "set", col: "cultos", id, data: { ...data, presupuesto: 0 } })))
              .catch(console.error);
          }
          renderTodo();
        }),
        store.escuchar("ofrendas", docs => { ofrendas = docs; renderResumen(); alCambiar?.(); })
      ];
    },

    generarReporte(p) {
      const lista = ofrendas
        .filter(o => o.fecha.startsWith(p.prefijo))
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn - b.creadoEn);
      const conPresupuesto = lista.filter(o => o.presupuesto > 0);
      const cumplidos = conPresupuesto.filter(o => o.monto >= o.presupuesto).length;
      const total = lista.reduce((s, o) => s + o.monto, 0);
      const totalPresupuesto = conPresupuesto.reduce((s, o) => s + o.presupuesto, 0);

      const porDirectiva = new Map();
      for (const o of lista) {
        const d = porDirectiva.get(o.directiva) || { cultos: 0, presupuesto: 0, total: 0, cumplidos: 0, conPresupuesto: 0 };
        d.cultos++; d.total += o.monto; d.presupuesto += o.presupuesto || 0;
        if (o.presupuesto > 0) { d.conPresupuesto++; if (o.monto >= o.presupuesto) d.cumplidos++; }
        porDirectiva.set(o.directiva, d);
      }

      return {
        titulo: "Ofrendas por culto",
        subtitulo: p.etiqueta,
        resumen: [
          ["Total de ofrendas", total],
          ["Presupuesto de esos cultos", totalPresupuesto],
          ["Diferencia (ofrendas − presupuesto)", total - totalPresupuesto],
          ["Cultos registrados", String(lista.length)],
          ["Llegaron al presupuesto", conPresupuesto.length ? `${cumplidos} de ${conPresupuesto.length}` : "—"]
        ],
        tablas: [
          {
            titulo: "Por directiva",
            columnas: [
              { titulo: "Directiva" }, { titulo: "Cultos" }, { titulo: "Presupuesto", dinero: true },
              { titulo: "Recogido", dinero: true }, { titulo: "Diferencia", dinero: true }, { titulo: "Cumplieron" }
            ],
            filas: [...porDirectiva].sort((a, b) => b[1].total - a[1].total).map(([nombre, d]) => [
              nombre, String(d.cultos), d.presupuesto, d.total, d.total - d.presupuesto,
              d.conPresupuesto ? `${d.cumplidos} de ${d.conPresupuesto}` : "—"
            ])
          },
          {
            titulo: "Ofrendas culto a culto",
            columnas: [
              { titulo: "Fecha" }, { titulo: "Culto" }, { titulo: "Directiva" }, { titulo: "Presupuesto", dinero: true },
              { titulo: "Ofrenda", dinero: true }, { titulo: "Diferencia", dinero: true }, { titulo: "Resultado" }
            ],
            filas: lista.map(o => [
              fechaLegible(o.fecha), o.nombre, o.directiva, o.presupuesto || "", o.monto,
              o.presupuesto ? o.monto - o.presupuesto : "", evaluarOfrenda(o.monto, o.presupuesto).texto
            ]),
            totales: ["Totales", "", "", totalPresupuesto, total, "", ""]
          }
        ]
      };
    },

    resumen() {
      const delMes = ofrendasDelMes(mesActualISO());
      const conPresupuesto = delMes.filter(o => o.presupuesto > 0);
      const cumplidos = conPresupuesto.filter(o => o.monto >= o.presupuesto).length;
      return {
        valor: fmt.format(delMes.reduce((s, o) => s + o.monto, 0)),
        detalle: conPresupuesto.length
          ? `Este mes · ${cumplidos} de ${conPresupuesto.length} llegaron al presupuesto`
          : `Este mes · ${delMes.length} cultos registrados`
      };
    }
  };
}
