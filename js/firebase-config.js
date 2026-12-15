// Configuración de Firebase.
// Proyecto: tesoreria-iglesia-ipuc (cuenta samircastellano11@gmail.com).
// Si apiKey dijera "PEGAR_AQUI" la app funcionaría en MODO DE PRUEBA:
// los datos se guardarían solo en este dispositivo.
export const firebaseConfig = {
  apiKey:            "AIzaSyBaNa9HaaNjprwqz675-qoUhqLAOxAm1dc",
  authDomain:        "tesoreria-iglesia-ipuc.firebaseapp.com",
  projectId:         "tesoreria-iglesia-ipuc",
  storageBucket:     "tesoreria-iglesia-ipuc.firebasestorage.app",
  messagingSenderId: "1008921049162",
  appId:             "1:1008921049162:web:8d027b2f176cce8cfb4eb3"
};

export const NOMBRE_IGLESIA = "Iglesia Pentecostal Unida de Colombia";

// Saldo a partir del cual el fondo se muestra en VERDE (se puede cambiar desde Ajustes).
export const UMBRAL_VERDE_INICIAL = 1000000;
