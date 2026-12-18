// Capa de datos genérica: Firebase (Auth + Firestore) o modo de prueba con localStorage.
// Todas las pantallas guardan "documentos" en "colecciones"; lote() escribe varios a la vez
// (por ejemplo, una ofrenda y su ingreso en la Caja general).
import { firebaseConfig } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.7.1";

// ?demo en la dirección fuerza el modo de prueba (útil para probar sin tocar los datos reales).
const forzarDemo = new URLSearchParams(location.search).has("demo");
export const configurado = !forzarDemo && Boolean(firebaseConfig.apiKey) && firebaseConfig.apiKey !== "PEGAR_AQUI";

export async function crearStore() {
  return configurado ? crearStoreFirebase() : crearStoreDemo();
}

async function crearStoreFirebase() {
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`)
  ]);

  const app  = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  // Caché local: la app sigue funcionando sin internet y sincroniza al volver.
  const db = fs.initializeFirestore(app, {
    localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
  });

  const normalizar = d => {
    const data = d.data({ serverTimestamps: "estimate" });
    return { id: d.id, ...data, creadoEn: data.creadoEn?.toMillis?.() ?? 0 };
  };

  const store = {
    modo: "firebase",

    onAuth(cb) {
      return authMod.onAuthStateChanged(auth, user => cb(user ? { email: user.email } : null));
    },
    login(email, password) {
      return authMod.signInWithEmailAndPassword(auth, email, password);
    },
    logout() {
      return authMod.signOut(auth);
    },
    recuperarClave(email) {
      auth.languageCode = "es";
      return authMod.sendPasswordResetEmail(auth, email);
    },

    // cb(docs, { desdeCache }) cada vez que cambia la colección.
    escuchar(col, cb, onError = console.error) {
      return fs.onSnapshot(fs.collection(db, col), { includeMetadataChanges: false }, snap => {
        cb(snap.docs.map(normalizar), { desdeCache: snap.metadata.fromCache });
      }, onError);
    },
    escucharDoc(col, id, cb) {
      return fs.onSnapshot(fs.doc(db, col, id), s => cb(s.exists() ? s.data() : null), () => cb(null));
    },
    nuevoId(col) {
      return fs.doc(fs.collection(db, col)).id;
    },
    // Lectura única de toda una colección (para el respaldo).
    async leerTodo(col) {
      const snap = await fs.getDocs(fs.collection(db, col));
      return snap.docs.map(normalizar);
    },

    // ops: [{ op: "set" | "merge" | "delete", col, id, data }]
    lote(ops) {
      const b = fs.writeBatch(db);
      for (const o of ops) {
        const ref = fs.doc(db, o.col, o.id);
        if (o.op === "set") b.set(ref, { ...o.data, creadoEn: fs.serverTimestamp(), creadoPor: auth.currentUser?.email || "" });
        else if (o.op === "merge") b.set(ref, o.data, { merge: true });
        else if (o.op === "delete") b.delete(ref);
      }
      return b.commit();
    }
  };
  return conAtajos(store);
}

function crearStoreDemo() {
  const clave = col => `tesoreria-demo:${col}`;
  const oyentes = new Map();

  const leer = col => {
    try { return JSON.parse(localStorage.getItem(clave(col))) ?? []; } catch { return []; }
  };
  const escribir = (col, docs) => {
    try { localStorage.setItem(clave(col), JSON.stringify(docs)); } catch { /* sin almacenamiento */ }
  };
  const avisar = col => (oyentes.get(col) || new Set()).forEach(cb => cb(leer(col)));
  const oir = (col, cb) => {
    if (!oyentes.has(col)) oyentes.set(col, new Set());
    oyentes.get(col).add(cb);
    return () => oyentes.get(col).delete(cb);
  };

  const store = {
    modo: "demo",

    onAuth(cb) { cb({ email: "modo de prueba" }); return () => {}; },
    async login() {},
    async logout() {},
    async recuperarClave() {},

    escuchar(col, cb) {
      const quitar = oir(col, docs => cb(docs, { desdeCache: false }));
      cb(leer(col), { desdeCache: false });
      return quitar;
    },
    escucharDoc(col, id, cb) {
      const enviar = docs => cb(docs.find(d => d.id === id) ?? null);
      const quitar = oir(col, enviar);
      enviar(leer(col));
      return quitar;
    },
    async leerTodo(col) {
      return leer(col);
    },
    nuevoId() {
      return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    },
    async lote(ops) {
      const tocadas = new Set();
      for (const o of ops) {
        const docs = leer(o.col).filter(d => d.id !== o.id);
        const previo = leer(o.col).find(d => d.id === o.id);
        if (o.op === "set") docs.push({ ...o.data, id: o.id, creadoEn: Date.now(), creadoPor: "modo de prueba" });
        else if (o.op === "merge") docs.push({ ...previo, ...o.data, id: o.id });
        escribir(o.col, docs);
        tocadas.add(o.col);
      }
      tocadas.forEach(avisar);
    }
  };
  return conAtajos(store);
}

function conAtajos(store) {
  return Object.assign(store, {
    crear(col, data, id = store.nuevoId(col)) {
      return store.lote([{ op: "set", col, id, data }]);
    },
    combinar(col, id, data) {
      return store.lote([{ op: "merge", col, id, data }]);
    },
    eliminar(col, id) {
      return store.lote([{ op: "delete", col, id }]);
    }
  });
}
