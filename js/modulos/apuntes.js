// Módulo: apuntes de tesorería. Cada apunte tiene un título y se le van agregando notas con fecha.
// "Preguntas al pastor" es un apunte fijo: sus notas se marcan como respondidas.
import { $, el, toast, hoyISO, fechaLegible, sinEsperarDeMas } from "../util.js";

const ID_PREGUNTAS = "preguntas-pastor";

const HTML = `
  <div class="mod-cabecera">
    <a href="#" class="btn btn-chico">← Inicio</a>
    <h2>📝 Apuntes</h2>
  </div>

  <section class="card card-preguntas">
    <div class="lista-cabecera">
      <h3>🙋 Preguntas al pastor</h3>
      <div class="filtros" role="group" aria-label="Filtrar preguntas">
        <button type="button" data-filtro-p="pendientes" aria-pressed="true">Pendientes</button>
        <button type="button" data-filtro-p="todas" aria-pressed="false">Todas</button>
      </div>
    </div>
    <ul class="entradas" data-a="preguntas"></ul>
    <p class="muted vacio" data-a="preguntas-vacia">No hay preguntas pendientes.</p>
    <form class="agregar-entrada solo-editor" data-a="form-pregunta">
      <textarea data-a="nueva-pregunta" rows="2" maxlength="2000" placeholder="Escribe una pregunta para el pastor…" aria-label="Nueva pregunta"></textarea>
      <button class="btn btn-primario" type="submit">Guardar pregunta</button>
    </form>
  </section>

  <section class="card solo-editor">
    <h3>Nuevo apunte</h3>
    <form data-a="form-apunte">
      <label for="a-titulo">Título</label>
      <input id="a-titulo" data-a="titulo" type="text" maxlength="100" placeholder="Ej.: Ofrenda por Nequi martes" required>
      <label for="a-texto">Primera nota <span class="muted">(opcional)</span></label>
      <textarea id="a-texto" data-a="texto" rows="3" maxlength="2000" placeholder="Lo que necesites anotar…"></textarea>
      <button class="btn btn-primario" type="submit">Crear apunte</button>
    </form>
  </section>

  <section class="card">
    <div class="lista-cabecera">
      <h3>Mis apuntes</h3>
      <span class="muted chico" data-a="conteo"></span>
    </div>
    <input type="search" data-a="buscar" placeholder="Buscar en títulos y notas…" aria-label="Buscar apuntes">
    <div class="apuntes" data-a="lista"></div>
    <p class="muted vacio" data-a="vacia">Aún no tienes apuntes. Crea el primero arriba.</p>
  </section>

  <dialog data-a="dlg">
    <form data-a="form-editar">
      <h2>Editar nota</h2>
      <label for="a-e-texto">Nota</label>
      <textarea id="a-e-texto" data-a="e-texto" rows="4" maxlength="2000" required></textarea>
      <label for="a-e-fecha">Fecha</label>
      <input id="a-e-fecha" data-a="e-fecha" type="date" required>
      <div data-a="e-pregunta">
        <label class="check"><input type="checkbox" data-a="e-hecho"> Ya fue respondida</label>
        <label for="a-e-respuesta">Respuesta del pastor <span class="muted">(opcional)</span></label>
        <textarea id="a-e-respuesta" data-a="e-respuesta" rows="3" maxlength="2000"></textarea>
      </div>
      <div class="dlg-botones">
        <button class="btn" type="button" data-a="e-cancelar">Cancelar</button>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </div>
    </form>
  </dialog>
`;

export function crearModuloApuntes() {
  let store, alCambiar;
  let apuntes = [];
  let entradas = [];
  let filtroPreguntas = "pendientes";
  let editando = null;
  const abiertos = new Set();
  const seccion = el("section", { class: "vista", id: "mod-apuntes", hidden: true });
  seccion.innerHTML = HTML;
  const q = nombre => $(`[data-a="${nombre}"]`, seccion);

  const entradasDe = id => entradas
    .filter(e => e.apunteId === id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn - b.creadoEn);
  const pendientes = () => entradasDe(ID_PREGUNTAS).filter(e => !e.hecho);

  // ---------- Render ----------

  function itemEntrada(e, esPregunta) {
    return el("li", { class: `entrada${e.hecho ? " entrada-hecha" : ""}` },
      esPregunta && el("input", {
        type: "checkbox", class: "entrada-check", checked: Boolean(e.hecho),
        "aria-label": e.hecho ? "Marcar como pendiente" : "Marcar como respondida",
        onchange: ev => marcar(e, ev.target.checked)
      }),
      el("div", { class: "entrada-cuerpo" },
        el("p", { class: "entrada-texto", text: e.texto }),
        e.respuesta && el("p", { class: "entrada-respuesta", text: `Respuesta: ${e.respuesta}` }),
        el("span", { class: "muted chico", text: fechaLegible(e.fecha) + (esPregunta && e.hecho ? " · respondida" : "") })
      ),
      el("div", { class: "entrada-acciones" },
        el("button", { class: "btn-mini", type: "button", title: "Editar", "aria-label": "Editar nota", text: "✎", onclick: () => abrirEditar(e, esPregunta) }),
        el("button", { class: "btn-mini", type: "button", title: "Eliminar", "aria-label": "Eliminar nota", text: "✕", onclick: () => borrarEntrada(e) })
      )
    );
  }

  function renderPreguntas() {
    const lista = entradasDe(ID_PREGUNTAS).filter(e => filtroPreguntas === "todas" || !e.hecho);
    q("preguntas").replaceChildren(...lista.map(e => itemEntrada(e, true)));
    q("preguntas-vacia").hidden = lista.length > 0;
    q("preguntas-vacia").textContent = filtroPreguntas === "todas" ? "Aún no hay preguntas." : "No hay preguntas pendientes. 🙌";
  }

  function renderApuntes() {
    const filtro = q("buscar").value.trim().toLowerCase();
    const propios = apuntes
      .filter(a => a.id !== ID_PREGUNTAS)
      .sort((a, b) => (b.actualizadoEn || b.creadoEn) - (a.actualizadoEn || a.creadoEn));
    const visibles = propios.filter(a => !filtro
      || a.titulo.toLowerCase().includes(filtro)
      || entradasDe(a.id).some(e => e.texto.toLowerCase().includes(filtro)));

    q("conteo").textContent = propios.length ? `${propios.length} apunte(s)` : "";
    q("vacia").hidden = visibles.length > 0;
    q("vacia").textContent = propios.length ? "Ningún apunte coincide con la búsqueda." : "Aún no tienes apuntes. Crea el primero arriba.";

    q("lista").replaceChildren(...visibles.map(a => {
      const notas = entradasDe(a.id);
      const ultima = notas.at(-1);
      const caja = el("textarea", { rows: "2", maxlength: "2000", placeholder: "Agregar una nota a este apunte…", "aria-label": `Agregar nota a ${a.titulo}` });
      const detalle = el("details", { class: "apunte", open: abiertos.has(a.id) || Boolean(filtro) },
        el("summary", {},
          el("span", { class: "apunte-titulo", text: a.titulo }),
          el("span", { class: "muted chico", text: `${notas.length} nota(s)${ultima ? ` · última: ${fechaLegible(ultima.fecha)}` : ""}` })
        ),
        el("ul", { class: "entradas" }, notas.map(e => itemEntrada(e, false))),
        el("form", {
          class: "agregar-entrada",
          onsubmit: ev => { ev.preventDefault(); agregarEntrada(a.id, caja); }
        }, caja, el("button", { class: "btn btn-chico btn-guardar-culto", type: "submit", text: "+ Agregar nota" })),
        el("div", { class: "culto-acciones" },
          el("button", { class: "btn btn-chico", type: "button", text: "Cambiar título", onclick: () => renombrar(a) }),
          el("button", { class: "btn btn-chico btn-texto-rojo", type: "button", text: "Eliminar apunte", onclick: () => borrarApunte(a) })
        )
      );
      detalle.addEventListener("toggle", () => { detalle.open ? abiertos.add(a.id) : abiertos.delete(a.id); });
      return detalle;
    }));
  }

  function render() {
    renderPreguntas();
    renderApuntes();
    alCambiar?.();
  }

  // ---------- Acciones ----------

  async function agregarEntrada(apunteId, campo, extra = {}) {
    const texto = campo.value.trim();
    if (!texto) { toast("Escribe algo primero", true); campo.focus(); return false; }
    try {
      await sinEsperarDeMas(store.lote([
        { op: "set", col: "apuntesEntradas", id: store.nuevoId("apuntesEntradas"), data: { apunteId, texto, fecha: hoyISO(), hecho: false, ...extra } },
        { op: "merge", col: "apuntes", id: apunteId, data: { actualizadoEn: Date.now() } }
      ]));
      campo.value = "";
      abiertos.add(apunteId);
      toast(apunteId === ID_PREGUNTAS ? "Pregunta guardada" : "Nota agregada");
      return true;
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
      return false;
    }
  }

  async function crearApunte(ev) {
    ev.preventDefault();
    const titulo = q("titulo").value.trim().replace(/\s+/g, " ");
    if (!titulo) { toast("Ponle un título al apunte", true); return; }
    const existente = apuntes.find(a => a.titulo.toLowerCase() === titulo.toLowerCase());
    if (existente) {
      toast("Ya hay un apunte con ese título: agrégale la nota allí", true);
      abiertos.add(existente.id);
      renderApuntes();
      return;
    }
    const id = store.nuevoId("apuntes");
    const texto = q("texto").value.trim();
    const ops = [{ op: "set", col: "apuntes", id, data: { titulo, fijo: false, actualizadoEn: Date.now() } }];
    if (texto) ops.push({ op: "set", col: "apuntesEntradas", id: store.nuevoId("apuntesEntradas"), data: { apunteId: id, texto, fecha: hoyISO(), hecho: false } });
    try {
      await sinEsperarDeMas(store.lote(ops));
      abiertos.add(id);
      q("titulo").value = "";
      q("texto").value = "";
      toast("Apunte creado");
    } catch (e) {
      console.error(e);
      toast("No se pudo crear el apunte", true);
    }
  }

  async function marcar(e, hecho) {
    try { await sinEsperarDeMas(store.combinar("apuntesEntradas", e.id, { hecho })); }
    catch (err) { console.error(err); toast("No se pudo actualizar", true); }
  }

  function abrirEditar(e, esPregunta) {
    editando = e;
    q("e-texto").value = e.texto;
    q("e-fecha").value = e.fecha;
    q("e-pregunta").hidden = !esPregunta;
    q("e-hecho").checked = Boolean(e.hecho);
    q("e-respuesta").value = e.respuesta || "";
    q("dlg").showModal();
  }

  async function guardarEdicion(ev) {
    ev.preventDefault();
    const texto = q("e-texto").value.trim();
    if (!texto) { toast("La nota no puede quedar vacía", true); return; }
    const data = { texto, fecha: q("e-fecha").value || editando.fecha };
    if (!q("e-pregunta").hidden) {
      data.respuesta = q("e-respuesta").value.trim();
      data.hecho = q("e-hecho").checked || Boolean(data.respuesta);
    }
    try {
      await sinEsperarDeMas(store.combinar("apuntesEntradas", editando.id, data));
      q("dlg").close();
      toast("Nota actualizada");
    } catch (e) {
      console.error(e);
      toast("No se pudo guardar", true);
    }
  }

  async function borrarEntrada(e) {
    if (!confirm("¿Eliminar esta nota?")) return;
    try { await sinEsperarDeMas(store.eliminar("apuntesEntradas", e.id)); toast("Nota eliminada"); }
    catch (err) { console.error(err); toast("No se pudo eliminar", true); }
  }

  async function renombrar(a) {
    const titulo = prompt("Nuevo título del apunte:", a.titulo)?.trim().replace(/\s+/g, " ");
    if (!titulo || titulo === a.titulo) return;
    try { await sinEsperarDeMas(store.combinar("apuntes", a.id, { titulo })); toast("Título actualizado"); }
    catch (e) { console.error(e); toast("No se pudo cambiar el título", true); }
  }

  async function borrarApunte(a) {
    const notas = entradasDe(a.id);
    if (!confirm(`¿Eliminar el apunte "${a.titulo}"${notas.length ? ` y sus ${notas.length} nota(s)` : ""}? No se puede deshacer.`)) return;
    try {
      await sinEsperarDeMas(store.lote([
        ...notas.map(e => ({ op: "delete", col: "apuntesEntradas", id: e.id })),
        { op: "delete", col: "apuntes", id: a.id }
      ]));
      toast("Apunte eliminado");
    } catch (e) {
      console.error(e);
      toast("No se pudo eliminar", true);
    }
  }

  seccion.querySelectorAll("[data-filtro-p]").forEach(b => b.addEventListener("click", () => {
    filtroPreguntas = b.dataset.filtroP;
    seccion.querySelectorAll("[data-filtro-p]").forEach(x => x.setAttribute("aria-pressed", x === b));
    renderPreguntas();
  }));
  q("form-pregunta").addEventListener("submit", ev => { ev.preventDefault(); agregarEntrada(ID_PREGUNTAS, q("nueva-pregunta")); });
  q("form-apunte").addEventListener("submit", crearApunte);
  q("buscar").addEventListener("input", renderApuntes);
  q("form-editar").addEventListener("submit", guardarEdicion);
  q("e-cancelar").addEventListener("click", () => q("dlg").close());

  return {
    id: "apuntes",
    titulo: "Apuntes",
    icono: "📝",
    seccion,

    iniciar(ctx) {
      store = ctx.store;
      alCambiar = ctx.alCambiar;
      return [
        store.escuchar("apuntes", (docs, { desdeCache }) => {
          apuntes = docs;
          // El apunte fijo se crea una sola vez (con la respuesta del servidor, para no duplicarlo).
          if (!desdeCache && ctx.puedeEditar && !docs.some(a => a.id === ID_PREGUNTAS)) {
            store.lote([{ op: "set", col: "apuntes", id: ID_PREGUNTAS, data: { titulo: "Preguntas al pastor", fijo: true, actualizadoEn: Date.now() } }])
              .catch(console.error);
          }
          render();
        }),
        store.escuchar("apuntesEntradas", docs => { entradas = docs; render(); })
      ];
    },

    generarReporte(p) {
      const titulos = new Map(apuntes.map(a => [a.id, a.titulo]));
      const delPeriodo = entradas
        .filter(e => e.fecha.startsWith(p.prefijo))
        .sort((a, b) => (titulos.get(a.apunteId) || "").localeCompare(titulos.get(b.apunteId) || "", "es") || a.fecha.localeCompare(b.fecha));
      const preguntasPend = pendientes();
      return {
        titulo: "Apuntes",
        subtitulo: p.etiqueta,
        resumen: [
          ["Notas escritas en el periodo", String(delPeriodo.length)],
          ["Preguntas al pastor pendientes (hoy)", String(preguntasPend.length)]
        ],
        tablas: [
          {
            titulo: "Preguntas al pastor pendientes",
            columnas: [{ titulo: "Fecha" }, { titulo: "Pregunta" }],
            filas: preguntasPend.map(e => [fechaLegible(e.fecha), e.texto])
          },
          {
            titulo: "Notas del periodo",
            columnas: [{ titulo: "Apunte" }, { titulo: "Fecha" }, { titulo: "Nota" }, { titulo: "Estado / respuesta" }],
            filas: delPeriodo.map(e => [
              titulos.get(e.apunteId) || "—", fechaLegible(e.fecha), e.texto,
              e.apunteId === ID_PREGUNTAS ? (e.hecho ? `Respondida${e.respuesta ? `: ${e.respuesta}` : ""}` : "Pendiente") : ""
            ])
          }
        ]
      };
    },

    resumen() {
      const n = apuntes.filter(a => a.id !== ID_PREGUNTAS).length;
      const pend = pendientes().length;
      return {
        valor: `${n} apunte${n === 1 ? "" : "s"}`,
        detalle: pend ? `${pend} pregunta(s) pendiente(s) al pastor` : "Sin preguntas pendientes al pastor"
      };
    }
  };
}
