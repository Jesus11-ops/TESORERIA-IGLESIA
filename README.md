# Tesorería Iglesia

App web instalable (PWA) para la tesorería de la IPUC Central Sahagún – Distrito 27.

## Qué hace

**Inicio**: arriba están los recuadros de cada módulo y abajo la **Caja general**.

- **Caja general**: el dinero total del fondo. Suma todos los ingresos y resta todos los egresos, incluidos los que vienen de los módulos.
  - El saldo cambia de color: **verde** si llega a la meta de "fondo suficiente", **naranja** si es positivo pero menor, y **rojo** si está en cero o en negativo. La meta se cambia con ⚙.
  - Se pueden registrar ingresos y egresos sueltos, y crear conceptos nuevos.
  - Lo que viene de un módulo aparece con la etiqueta "Desde …" y se borra desde ese módulo.
- **🙏 Ofrendas por culto**: registra la ofrenda de cada culto (fecha, nombre editable, directiva y monto) y la compara con el presupuesto:
  - "¡Excelente!" si llega o supera el presupuesto, "Casi llega" si queda entre el 80 % y el 99 %, y "No llegó al presupuesto, hay que aumentar" si queda por debajo.
  - Muestra el resumen del mes y una tabla por directiva.
  - En **⚙ Cultos y presupuestos** se edita cada culto fijo (nombre, día, horario, directiva y presupuesto) y se pueden agregar otros.
  - Cada ofrenda entra sola a la Caja general como ingreso "Ofrendas".
  - **📲 WhatsApp**: después de registrar una ofrenda (y en cada ofrenda de la lista) hay un botón que abre WhatsApp con el informe listo para enviarlo al grupo: fecha, culto, directiva, ofrenda, presupuesto, cumplimiento y resultado (sin emojis, porque el enlace de WhatsApp los daña).
- **🗓 Votos mensuales**: una fila por creyente, de enero a diciembre.
  - Verde: pagado. Naranja: no ha pagado y ya pasó la mitad del mes. Rojo: el mes ya pasó sin pago.
  - Muestra cuántos meses debe cada creyente y cuánto dinero es, lo recogido por mes y por año, y el total por cobrar.
  - Cada pago entra solo a la Caja general como ingreso "Votos".

- **📅 Compromisos**: envíos de dinero y tareas con fecha mínima y máxima, que se repiten cada mes (del día X al Y) o son de una sola vez.
  - Muestra arriba **lo más urgente** y cuánto tiempo queda, la lista **Por atender** (vencidos, en plazo y próximos), el avance del mes y el registro mes a mes.
  - Lo que no se marca como realizado sigue saliendo como **vencido** hasta que se haga. El Inicio avisa cuando hay algo vencido o por vencer en 3 días.
  - Al marcarlo realizado se puede registrar el egreso en la Caja general.
  - Botón **Google Calendar** para que el celular recuerde cada mes.
- **💾 Respaldo** (en ⚙ Ajustes, solo editores): un **PDF** con la Caja general y todos los módulos, año por año (se guarda con "Guardar como PDF"). Abajo hay un enlace para bajar también la copia `.json`, que es la que sirve para recuperar los datos. Conviene hacerlo una vez al mes y guardarlo en Drive o en el correo; la Caja general lo recuerda si pasa más de un mes. Al crear un módulo nuevo hay que sumar sus colecciones a `COLECCIONES` en `js/app.js`.
- **🪑 Sillas**: lista de los creyentes que se comprometieron a dar sillas ($200.000 cada una, el valor se puede cambiar por persona).
  - De cada uno: cuántas sillas va a dar, cuántas ya quedaron pagadas, el total, lo abonado, lo que falta, la fecha del último abono y la fecha en que pagó completo.
  - Se puede pagar completo o por abonos, y cada abono dice si fue en **efectivo** o en **cuenta**. No deja abonar más de lo que falta.
  - **Dónde está el dinero**: cuánto hay en efectivo y cuánto en la cuenta. Los botones "Saqué de la cuenta" y "Consigné a la cuenta" pasan la plata de un lado al otro, y "Registrar gasto" la descuenta (por ejemplo, el pago al proveedor).
  - 📲 Comprobante de cada abono y estado de cuenta por WhatsApp (si tiene celular, le llega directo al creyente).
  - Cada abono entra a la **Caja general** como ingreso "Sillas" y cada gasto sale como egreso. Los traslados entre efectivo y cuenta no cambian el total. Solo lo ven los editores.
- **📝 Apuntes**: notas con título a las que se les agregan entradas con fecha cuando haga falta (por ejemplo, "Ofrenda por Nequi martes"). Incluye el apunte fijo **Preguntas al pastor**, donde cada pregunta se marca como respondida y se le puede anotar la respuesta.
- **💡 Para mejorar** (en la Caja general, Ofrendas y Votos): observaciones automáticas en verde, naranja o rojo, por ejemplo el porcentaje de la meta, la comparación con el mes anterior, a quién visitar, la directiva que no llegó a su presupuesto, el mayor gasto y para cuántos meses alcanza el fondo.
- **Votos: metas**: meta del mes (la suma de los votos de quienes ya empezaron), meta del año, porcentaje recogido con barra y gráfica mes a mes.
- **📄 Reportes** (en la Caja general y en cada módulo): se elige por mes o por año, y luego:
  - **Imprimir o guardar PDF**: hoja limpia con logo, resumen y tablas. En la ventana de impresión se elige "Guardar como PDF".
  - **Descargar Excel**: un archivo `.xlsx` con una hoja de resumen y una hoja por cada tabla, con los montos como números en formato $.
  - Los módulos nuevos tienen reportes con solo definir `generarReporte(periodo)` (ver `js/reportes.js`).

Funciona sin internet y sincroniza los datos cuando vuelve la conexión. El Excel necesita internet la primera vez que se usa en cada dispositivo.

## Firebase

- Proyecto: **`tesoreria-iglesia-ipuc`**, creado en la cuenta de Google **samircastellano11@gmail.com**.
- Consola: <https://console.firebase.google.com/project/tesoreria-iglesia-ipuc>
- Usuarios de la app (inicio de sesión con correo y contraseña):
  - **Editores** (ven y modifican todo): **tesoreria@gmail.com** (tesorero y pastor) y **castellano11jesus@gmail.com** (respaldo).
  - **Solo lectura**: **informe@gmail.com**. Solo ve **Ofrendas por culto** y **Votos mensuales** (con sus reportes) y no puede cambiar nada. La Caja general, los Compromisos y los Apuntes son internos: solo los ven los editores (las reglas tampoco dejan que el lector los lea).
- Las reglas de [`firestore.rules`](firestore.rules) son las que protegen los datos: los lectores no pueden escribir aunque intenten saltarse la pantalla. En [`js/firebase-config.js`](js/firebase-config.js) están las mismas listas (`EDITORES` y `LECTORES`), y la app las usa para esconder los botones de edición.

Para dar acceso a otra persona (por ejemplo, un pastor o un auxiliar de tesorería):

1. Consola → **Authentication → Usuarios → Agregar usuario** con su correo y una contraseña.
2. Agrega su correo a `editor()` o a `lector()` en `firestore.rules`, y a `EDITORES` o `LECTORES` en `js/firebase-config.js`.
3. Publica las reglas (`firebase deploy --only firestore:rules --project tesoreria-iglesia-ipuc`) y sube el cambio a GitHub.

## Instalar en el celular

- **Android (Chrome)**: abre la página y toca **Instalar app**, o el menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari)**: botón Compartir → *Agregar a pantalla de inicio*.

## Estructura

```
index.html                Página: login, inicio (recuadros + Caja general)
css/styles.css            Estilos
js/app.js                 Caja general, recuadros de inicio y navegación entre módulos
js/util.js                Funciones compartidas (formato de dinero, fechas, avisos)
js/reportes.js            Reportes: imprimir / PDF y Excel (lo usan todas las pantallas)
js/store.js               Datos: Firebase (Auth + Firestore) o modo de prueba
js/modulos/ofrendas.js    Módulo Ofrendas por culto
js/modulos/votos.js       Módulo Votos mensuales
js/modulos/apuntes.js     Módulo Apuntes (incluye Preguntas al pastor)
js/modulos/compromisos.js Módulo Compromisos (pagos y tareas con plazo)
js/firebase-config.js     Configuración de Firebase y nombre de la iglesia
manifest.webmanifest      Datos para instalar como app
sw.js                     Funcionamiento sin internet (subir CACHE en cada cambio)
firestore.rules           Reglas de seguridad de la base de datos
```

### Agregar un módulo nuevo

1. Crea `js/modulos/<nombre>.js` con una función que devuelva `{ id, titulo, icono, seccion, iniciar(ctx), resumen() }` (copia la forma de `ofrendas.js`). Si los lectores deben verlo, agrega `paraLectores: true` y permite `read` con `puedeVer()` en las reglas.
2. Súmalo a la lista `MODULOS` en `js/app.js`, al archivo `sw.js` y a `firestore.rules`.
3. Si el módulo mueve dinero, escribe su registro y su movimiento en la Caja general con `store.lote([...])`. El movimiento lleva `origen: "<id>"` y su id es `<id>_<idRegistro>`.

### Colecciones en Firestore

- `movimientos`: `{ tipo: "ingreso"|"egreso", monto, categoria, descripcion, fecha: "AAAA-MM-DD", origen?, refId? }`
- `conceptos`: `{ tipo, nombre }`
- `cultos`: `{ nombre, dia (0 = domingo), horario, directiva, presupuesto, orden }`
- `ofrendas`: `{ cultoId, nombre, directiva, fecha, presupuesto, monto }`
- `creyentes`: `{ nombre, voto, inicio: "AAAA-MM" }`
- `votosPagos/<creyenteId>_<año>_<mes>`: `{ creyenteId, nombre, anio, mes (1-12), monto, fecha }`
- `apuntes`: `{ titulo, fijo, actualizadoEn }` (el fijo tiene id `preguntas-pastor`)
- `apuntesEntradas`: `{ apunteId, texto, fecha, hecho, respuesta? }`
- `compromisos`: `{ nombre, tipo: "mensual"|"unico", diaMin, diaMax, desde, fechaMin, fechaMax, monto, detalle, activo }`
- `compromisosCumplidos/<compromisoId>_<AAAA-MM | unico>`: `{ compromisoId, nombre, periodo, fecha, monto, nota, conEgreso }`
- `ajustes/general`: `{ umbralVerde }`

## Probar en el computador

```
npx serve .
```

Abre la dirección que muestra la consola. Si le agregas `?demo` (por ejemplo `http://localhost:3000/?demo`), la app funciona en **modo de prueba**: guarda los datos solo en ese navegador y no toca los datos reales.
