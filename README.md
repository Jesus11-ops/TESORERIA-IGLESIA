# Tesorería Iglesia

App web instalable (PWA) para la tesorería de la iglesia. Por ahora:

- Registrar **ingresos** y **egresos** (monto, concepto, fecha, descripción).
- Ver el **saldo**, el total de ingresos y el total de egresos.
- El saldo cambia de color:
  - **Verde**: el saldo es igual o mayor a la meta de "fondo suficiente".
  - **Naranja**: el saldo es positivo pero menor a esa meta.
  - **Rojo**: el saldo está en cero o es negativo.
  - La meta se cambia desde el botón ⚙ (Ajustes).
- Se puede **instalar** en el celular o el computador y abrir sin internet. Los cambios se sincronizan cuando vuelve la conexión.

## Firebase

- Proyecto: **`tesoreria-iglesia-ipuc`**, creado en la cuenta de Google **samircastellano11@gmail.com**.
- Consola: <https://console.firebase.google.com/project/tesoreria-iglesia-ipuc>
- Usuarios de la app: **tesoreria@gmail.com** y **castellano11jesus@gmail.com** (inicio de sesión con correo y contraseña).
- Las reglas de [`firestore.rules`](firestore.rules) solo dejan leer y escribir a los correos de su lista.

Para dar acceso a otra persona (por ejemplo, un pastor o un auxiliar de tesorería):

1. Consola → **Authentication → Usuarios → Agregar usuario** con su correo y una contraseña.
2. Agrega su correo a la lista de `firestore.rules` y publica las reglas:
   `firebase deploy --only firestore:rules --project tesoreria-iglesia-ipuc`

## Instalar en el celular

- **Android (Chrome)**: abre la página y toca **Instalar app**, o el menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari)**: botón Compartir → *Agregar a pantalla de inicio*.

## Estructura

```
index.html              Página (login + tesorería)
css/styles.css          Estilos
js/app.js               Pantalla: formulario, totales, lista, colores
js/store.js             Datos: Firebase (Auth + Firestore) o modo de prueba
js/firebase-config.js   Configuración de Firebase y nombre de la iglesia
manifest.webmanifest    Datos para instalar como app
sw.js                   Funcionamiento sin internet
firestore.rules         Reglas de seguridad de la base de datos
```

En Firestore los datos quedan en dos colecciones:

- `movimientos`: `{ tipo: "ingreso"|"egreso", monto, categoria, descripcion, fecha: "AAAA-MM-DD", creadoEn, creadoPor }`
- `ajustes/general`: `{ umbralVerde }`

## Probar en el computador

```
npx serve .
```

Y abre la dirección que muestra la consola.
