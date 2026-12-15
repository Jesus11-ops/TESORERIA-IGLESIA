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

Sin Firebase configurado, la app funciona en **modo de prueba**: los datos se guardan solo en ese dispositivo.

## Conectar Firebase (una sola vez)

Hazlo con la cuenta **castellano11jesus@gmail.com**.

1. Entra a <https://console.firebase.google.com> y crea un proyecto (por ejemplo `tesoreria-iglesia`). Google Analytics no es necesario.
2. **Authentication** → Comenzar → **Correo electrónico/contraseña** → Habilitar.
3. **Authentication → Usuarios → Agregar usuario**: crea `castellano11jesus@gmail.com` con una contraseña. Con ese correo y esa contraseña se entra a la app.
4. **Authentication → Configuración → Dominios autorizados → Agregar dominio**: `jesus11-ops.github.io`.
5. **Firestore Database** → Crear base de datos → modo de producción → ubicación `southamerica-east1` o `us-central1`.
6. **Firestore → Reglas**: borra lo que hay, pega el contenido de [`firestore.rules`](firestore.rules) y dale **Publicar**.
7. **Configuración del proyecto (⚙) → Tus apps → Web (`</>`)**: registra la app y copia los valores de `firebaseConfig` en [`js/firebase-config.js`](js/firebase-config.js), en lugar de `PEGAR_AQUI` y los campos vacíos.
8. Sube el cambio a GitHub. En un par de minutos la app pide iniciar sesión y guarda todo en Firebase.

Para dar acceso a otra persona (por ejemplo, un pastor o un auxiliar de tesorería), créale un usuario en Authentication y agrega su correo a la lista de `firestore.rules`.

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
