// Capa de datos: Firebase (Auth + Firestore) o modo de prueba con localStorage.
import { firebaseConfig, UMBRAL_VERDE_INICIAL } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.7.1";

export const configurado = Boolean(firebaseConfig.apiKey) && firebaseConfig.apiKey !== "PEGAR_AQUI";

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

  const colMovs   = fs.collection(db, "movimientos");
  const colConceptos = fs.collection(db, "conceptos");
  const docAjuste = fs.doc(db, "ajustes", "general");

  return {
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

    escucharMovimientos(cb, onError) {
      return fs.onSnapshot(colMovs, snap => {
        cb(snap.docs.map(d => {
          const data = d.data({ serverTimestamps: "estimate" });
          return { id: d.id, ...data, creadoEn: data.creadoEn ? data.creadoEn.toMillis() : 0 };
        }));
      }, onError);
    },
    agregarMovimiento(mov) {
      return fs.addDoc(colMovs, {
        ...mov,
        creadoEn: fs.serverTimestamp(),
        creadoPor: auth.currentUser?.email || ""
      });
    },
    eliminarMovimiento(id) {
      return fs.deleteDoc(fs.doc(db, "movimientos", id));
    },

    escucharConceptos(cb) {
      return fs.onSnapshot(colConceptos, snap => {
        cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, () => cb([]));
    },
    agregarConcepto(tipo, nombre) {
      return fs.addDoc(colConceptos, { tipo, nombre, creadoEn: fs.serverTimestamp() });
    },

    escucharAjustes(cb) {
      return fs.onSnapshot(docAjuste, snap => {
        cb({ umbralVerde: UMBRAL_VERDE_INICIAL, ...(snap.exists() ? snap.data() : {}) });
      }, () => cb({ umbralVerde: UMBRAL_VERDE_INICIAL }));
    },
    guardarAjustes(ajustes) {
      return fs.setDoc(docAjuste, ajustes, { merge: true });
    }
  };
}

function crearStoreDemo() {
  const K_MOVS = "tesoreria-demo-movimientos";
  const K_AJUSTES = "tesoreria-demo-ajustes";
  const K_CONCEPTOS = "tesoreria-demo-conceptos";
  const oyentesMovs = new Set();
  const oyentesConceptos = new Set();
  const oyentesAjustes = new Set();

  const leer = (k, def) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; }
  };
  const escribir = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ }
  };
  const avisarMovs = () => { const m = leer(K_MOVS, []); oyentesMovs.forEach(cb => cb(m)); };
  const avisarAjustes = () => {
    const a = { umbralVerde: UMBRAL_VERDE_INICIAL, ...leer(K_AJUSTES, {}) };
    oyentesAjustes.forEach(cb => cb(a));
  };

  return {
    modo: "demo",

    onAuth(cb) { cb({ email: "modo de prueba" }); return () => {}; },
    async login() {},
    async logout() {},
    async recuperarClave() {},

    escucharMovimientos(cb) {
      oyentesMovs.add(cb); avisarMovs();
      return () => oyentesMovs.delete(cb);
    },
    async agregarMovimiento(mov) {
      const movs = leer(K_MOVS, []);
      movs.push({ ...mov, id: crypto.randomUUID(), creadoEn: Date.now(), creadoPor: "modo de prueba" });
      escribir(K_MOVS, movs); avisarMovs();
    },
    async eliminarMovimiento(id) {
      escribir(K_MOVS, leer(K_MOVS, []).filter(m => m.id !== id)); avisarMovs();
    },

    escucharConceptos(cb) {
      oyentesConceptos.add(cb); cb(leer(K_CONCEPTOS, []));
      return () => oyentesConceptos.delete(cb);
    },
    async agregarConcepto(tipo, nombre) {
      const conceptos = leer(K_CONCEPTOS, []);
      conceptos.push({ id: crypto.randomUUID(), tipo, nombre });
      escribir(K_CONCEPTOS, conceptos);
      oyentesConceptos.forEach(cb => cb(conceptos));
    },

    escucharAjustes(cb) {
      oyentesAjustes.add(cb); avisarAjustes();
      return () => oyentesAjustes.delete(cb);
    },
    async guardarAjustes(ajustes) {
      escribir(K_AJUSTES, { ...leer(K_AJUSTES, {}), ...ajustes }); avisarAjustes();
    }
  };
}
