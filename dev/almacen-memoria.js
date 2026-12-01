// Almacenamiento en memoria para pruebas y para el servidor de desarrollo.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function crearAlmacen(opciones = {}) {
  const juego = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'datos', 'casillas.json'), 'utf8')
  );
  const mem = new Map();
  const salas = new Map();
  const registros = [];
  let reloj = opciones.reloj || (() => Date.now());
  let azarFn = opciones.azar || ((max) => 1 + Math.floor(Math.random() * max));

  return {
    registros,
    salas,
    fijarReloj(fn) { reloj = fn; },
    fijarAzar(fn) { azarFn = fn; },
    ahora: () => reloj(),
    azar: (max) => azarFn(max),
    uuid: () => crypto.randomUUID(),
    leer: (k) => (mem.has(k) ? mem.get(k) : null),
    escribir: (k, v) => { mem.set(k, v); },
    leerVarios: (ks) => {
      const r = {};
      ks.forEach((k) => { if (mem.has(k)) r[k] = mem.get(k); });
      return r;
    },
    bloquear: (fn) => fn(),
    cargarJuego: () => juego,
    cargarSala: (c) => (salas.has(c) ? JSON.parse(salas.get(c)) : null),
    guardarSala: (e) => { salas.set(e.codigo, JSON.stringify(e)); },
    registrar: (r) => { registros.push(r); }
  };
}

module.exports = { crearAlmacen };
