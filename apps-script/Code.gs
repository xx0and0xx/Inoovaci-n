/**
 * Mapa del Tesoro: servidor en Google Apps Script con Google Sheets como base de datos.
 *
 * Pestañas de la hoja de cálculo:
 *   Config    : clave | valor        (título del juego, etc.)
 *   Casillas  : contenido de las 20 casillas (se edita aquí, sin tocar el código)
 *   Partidas  : estado de cada sala (lo escribe el juego)
 *   Registro  : bitácora de cada votación (lo escribe el juego)
 *
 * Archivos del proyecto: Code.gs (este), Motor.gs y Servidor.gs (copias de js/motor.js y js/servidor.js).
 */

var HOJA_CONFIG = 'Config';
var HOJA_CASILLAS = 'Casillas';
var HOJA_PARTIDAS = 'Partidas';
var HOJA_REGISTRO = 'Registro';

var ENCABEZADOS_CASILLAS = ['id', 'tipo', 'fase', 'titulo', 'pregunta', 'nota', 'criterios', 'solucion', 'destino'];
var ENCABEZADOS_PARTIDAS = ['codigo', 'estado_json', 'actualizada', 'jugadores'];
var ENCABEZADOS_REGISTRO = ['fecha', 'sala', 'jugador', 'casilla', 'titulo', 'tipo', 'resultado', 'votos_cumple', 'votos_no_cumple', 'motivo'];

function doGet(e) {
  var servidor = Servidor.crear(almacenSheets());
  var salida = servidor.atender((e && e.parameter) || {});
  return ContentService.createTextOutput(JSON.stringify(salida)).setMimeType(ContentService.MimeType.JSON);
}

/** Menú dentro de la hoja de cálculo. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Mapa del Tesoro')
    .addItem('Preparar hojas', 'prepararHojas')
    .addItem('Borrar partidas guardadas', 'borrarPartidas')
    .addItem('Refrescar contenido del juego', 'refrescarContenido')
    .addToUi();
}

function hoja(nombre, encabezados) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    if (encabezados) {
      h.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold');
      h.setFrozenRows(1);
    }
  }
  return h;
}

/** Crea las pestañas que falten. El contenido de Casillas ya viene cargado en la hoja. */
function prepararHojas() {
  var c = hoja(HOJA_CONFIG, ['clave', 'valor']);
  if (c.getLastRow() < 2) {
    c.getRange(2, 1, 2, 2).setValues([['titulo', 'Mapa del Tesoro'], ['subtitulo', 'Ruta hacia la residencia médica']]);
  }
  hoja(HOJA_CASILLAS, ENCABEZADOS_CASILLAS);
  hoja(HOJA_PARTIDAS, ENCABEZADOS_PARTIDAS);
  hoja(HOJA_REGISTRO, ENCABEZADOS_REGISTRO);
  SpreadsheetApp.getActiveSpreadsheet().toast('Hojas listas.');
}

function borrarPartidas() {
  var h = hoja(HOJA_PARTIDAS, ENCABEZADOS_PARTIDAS);
  if (h.getLastRow() > 1) h.getRange(2, 1, h.getLastRow() - 1, h.getLastColumn()).clearContent();
  SpreadsheetApp.getActiveSpreadsheet().toast('Partidas borradas.');
}

function refrescarContenido() {
  CacheService.getScriptCache().remove('juego');
  SpreadsheetApp.getActiveSpreadsheet().toast('El juego leerá de nuevo las hojas Config y Casillas.');
}

function leerJuegoDeHojas() {
  var config = {};
  var hc = hoja(HOJA_CONFIG, ['clave', 'valor']);
  if (hc.getLastRow() > 1) {
    hc.getRange(2, 1, hc.getLastRow() - 1, 2).getValues().forEach(function (f) {
      if (f[0]) config[String(f[0]).trim()] = String(f[1]);
    });
  }
  var h = hoja(HOJA_CASILLAS, ENCABEZADOS_CASILLAS);
  var casillas = [];
  if (h.getLastRow() > 1) {
    h.getRange(2, 1, h.getLastRow() - 1, ENCABEZADOS_CASILLAS.length).getValues().forEach(function (f) {
      if (!f[0]) return;
      casillas.push({
        id: Number(f[0]),
        tipo: String(f[1]).trim().toLowerCase(),
        fase: String(f[2]),
        titulo: String(f[3]),
        pregunta: String(f[4]),
        nota: String(f[5]),
        criterios: String(f[6]).split('|').map(function (t) { return t.trim(); }).filter(function (t) { return t; }),
        solucion: String(f[7]),
        destino: f[8] === '' ? '' : Number(f[8])
      });
    });
  }
  casillas.sort(function (a, b) { return a.id - b.id; });
  return { config: config, casillas: casillas };
}

function almacenSheets() {
  var cache = CacheService.getScriptCache();
  return {
    ahora: function () { return Date.now(); },
    azar: function (max) { return 1 + Math.floor(Math.random() * max); },
    uuid: function () { return Utilities.getUuid(); },
    leer: function (k) { return cache.get(k); },
    escribir: function (k, v, ttl) { cache.put(k, v, Math.min(ttl || 21600, 21600)); },
    leerVarios: function (ks) { return cache.getAll(ks); },
    bloquear: function (fn) {
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try { return fn(); } finally { lock.releaseLock(); }
    },
    cargarJuego: function (refrescar) {
      if (refrescar) cache.remove('juego');
      var guardado = cache.get('juego');
      if (guardado) return JSON.parse(guardado);
      var juego = leerJuegoDeHojas();
      try { cache.put('juego', JSON.stringify(juego), 600); } catch (e) { /* demasiado grande: se lee siempre */ }
      return juego;
    },
    cargarSala: function (codigo) {
      var s = cache.get('sala_' + codigo);
      if (s) return JSON.parse(s);
      var h = hoja(HOJA_PARTIDAS, ENCABEZADOS_PARTIDAS);
      var fila = filaDeSala(h, codigo);
      if (!fila) return null;
      var json = h.getRange(fila, 2).getValue();
      if (!json) return null;
      cache.put('sala_' + codigo, json, 21600);
      return JSON.parse(json);
    },
    guardarSala: function (e) {
      var json = JSON.stringify(e);
      cache.put('sala_' + e.codigo, json, 21600);
      var h = hoja(HOJA_PARTIDAS, ENCABEZADOS_PARTIDAS);
      var fila = filaDeSala(h, e.codigo) || (h.getLastRow() + 1);
      var nombres = e.jugadores.map(function (j) { return j.nombre; }).join(', ');
      h.getRange(fila, 1, 1, 4).setValues([[e.codigo, json, new Date(), nombres]]);
    },
    registrar: function (r) {
      hoja(HOJA_REGISTRO, ENCABEZADOS_REGISTRO).appendRow([
        r.fecha, r.sala, r.jugador, r.casilla, r.titulo, r.tipo, r.resultado, r.si, r.no, r.motivo
      ]);
    }
  };
}

function filaDeSala(h, codigo) {
  var ultima = h.getLastRow();
  if (ultima < 2) return 0;
  var codigos = h.getRange(2, 1, ultima - 1, 1).getValues();
  for (var i = 0; i < codigos.length; i++) if (codigos[i][0] === codigo) return i + 2;
  return 0;
}
