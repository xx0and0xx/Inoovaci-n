/*
 * Motor del juego "Mapa del Tesoro: ruta hacia la residencia médica".
 *
 * Lógica pura y sin dependencias. El mismo archivo se usa en:
 *   - el navegador (modo local de ensayo),
 *   - Node (pruebas y servidor simulado),
 *   - Google Apps Script (servidor real; copia en apps-script/Motor.gs).
 *
 * Reglas:
 *   - Cada jugador lanza el dado y cae en una casilla que trae un criterio de la hoja de vida.
 *   - Los demás jugadores votan "Cumple" o "No cumple" mientras ven el documento por Meet.
 *   - Si cumple: se queda en la casilla (en las escaleras sube a su destino) y gana la clave.
 *   - Si no cumple: pierde el turno y vuelve a la casilla donde estaba.
 *   - Gana quien llega primero a la casilla 20 (la prueba final).
 */
var Motor = (function () {
  'use strict';

  var META = 20;
  var MAX_JUGADORES = 7;
  var CARAS_DADO = 6;
  var LOG_MAX = 40;

  function err(msg) {
    var e = new Error(msg);
    e.esMotor = true;
    return e;
  }

  function nombreLimpio(n) {
    n = String(n === null || n === undefined ? '' : n).replace(/\s+/g, ' ').trim();
    if (!n) throw err('Escribe tu nombre.');
    return n.slice(0, 18);
  }

  function log(e, ahora, txt) {
    e.log.push({ t: ahora, txt: txt });
    while (e.log.length > LOG_MAX) e.log.shift();
  }

  function nuevoJugador(n, token, nombre) {
    return {
      n: n, token: token, nombre: nombreLimpio(nombre),
      pos: 0, validadas: [], falladas: [], llegada: null, salio: false
    };
  }

  function jugadorPorToken(e, token) {
    for (var i = 0; i < e.jugadores.length; i++) {
      if (e.jugadores[i].token === token) return e.jugadores[i];
    }
    throw err('No perteneces a esta sala. Vuelve a unirte.');
  }

  function casillaPorId(casillas, id) {
    for (var i = 0; i < casillas.length; i++) {
      if (Number(casillas[i].id) === Number(id)) return casillas[i];
    }
    throw err('Falta la casilla ' + id + ' en la hoja Casillas.');
  }

  function exigirAnfitrion(e, token) {
    var j = jugadorPorToken(e, token);
    if (j.n !== e.anfitrion) throw err('Solo el anfitrión puede hacer esto.');
    return j;
  }

  function esta(lista, n) { return lista.indexOf(n) !== -1; }

  /* ---------- Sala ---------- */

  function nuevaSala(codigo, token, nombre, ahora) {
    var e = {
      v: 1, codigo: codigo, fase: 'sala', creada: ahora, anfitrion: 0,
      jugadores: [], turno: 0, ronda: 1, paso: 'tirar',
      tirada: null, votos: {}, resultado: null, llegadas: 0, log: []
    };
    e.jugadores.push(nuevoJugador(0, token, nombre));
    log(e, ahora, e.jugadores[0].nombre + ' creó la sala.');
    return e;
  }

  // presentes: arreglo con los n de los jugadores conectados en este momento.
  function unirse(e, token, nombre, presentes, ahora) {
    var nom = nombreLimpio(nombre);
    var i, j;
    for (i = 0; i < e.jugadores.length; i++) {
      j = e.jugadores[i];
      if (j.nombre.toLowerCase() === nom.toLowerCase()) {
        if (esta(presentes, j.n)) throw err('Ya hay un jugador conectado con ese nombre.');
        j.salio = false;
        log(e, ahora, j.nombre + ' volvió a la partida.');
        e.v++;
        return { estado: e, token: j.token };
      }
    }
    if (e.fase !== 'sala') throw err('La partida ya empezó. Pide al anfitrión que la reinicie para unirte.');
    if (e.jugadores.length >= MAX_JUGADORES) {
      throw err('La sala está llena (máximo ' + MAX_JUGADORES + ' jugadores).');
    }
    e.jugadores.push(nuevoJugador(e.jugadores.length, token, nom));
    log(e, ahora, nom + ' se unió a la sala.');
    e.v++;
    return { estado: e, token: token };
  }

  // Reasigna los n (posición en la sala) y ubica de nuevo al anfitrión por su token.
  function reindexar(e, anfitrionToken) {
    for (var i = 0; i < e.jugadores.length; i++) e.jugadores[i].n = i;
    e.anfitrion = 0;
    for (i = 0; i < e.jugadores.length; i++) {
      if (e.jugadores[i].token === anfitrionToken) e.anfitrion = i;
    }
  }

  function iniciar(e, token, ahora) {
    exigirAnfitrion(e, token);
    if (e.fase !== 'sala') throw err('La partida ya empezó.');
    e.fase = 'juego';
    e.turno = 0;
    e.ronda = 1;
    e.paso = 'tirar';
    e.tirada = null;
    e.votos = {};
    e.resultado = null;
    log(e, ahora, 'Comenzó la partida. Turno de ' + e.jugadores[0].nombre + '.');
    e.v++;
    return e;
  }

  /* ---------- Turnos ---------- */

  function tirar(e, token, azar, casillas, ahora) {
    var j = jugadorPorToken(e, token);
    if (e.fase !== 'juego') throw err('La partida no está en juego.');
    if (e.paso !== 'tirar') throw err('Ahora no se puede lanzar el dado.');
    if (j.n !== e.turno) throw err('No es tu turno.');
    var dado = Math.max(1, Math.min(CARAS_DADO, Math.floor(Number(azar)) || 1));
    var destino = Math.min(j.pos + dado, META);
    var c = casillaPorId(casillas, destino);
    e.tirada = { dado: dado, desde: j.pos, destino: destino };
    e.votos = {};
    e.resultado = null;
    e.paso = 'carta';
    log(e, ahora, j.nombre + ' sacó ' + dado + ' y cayó en la casilla ' + destino + ': ' + c.titulo + '.');
    e.v++;
    return e;
  }

  // Jugadores que pueden votar: todos menos el que está en turno.
  function votantes(e, presentes) {
    var res = [];
    for (var i = 0; i < e.jugadores.length; i++) {
      var k = e.jugadores[i];
      if (k.n === e.turno || k.salio) continue;
      if (esta(presentes, k.n) || e.votos[k.n]) res.push(k.n);
    }
    return res;
  }

  // Árbitro: el anfitrión, o el primer jugador conectado si el anfitrión está jugando.
  function arbitro(e, presentes) {
    var orden = [e.anfitrion], i;
    for (i = 0; i < e.jugadores.length; i++) if (i !== e.anfitrion) orden.push(i);
    for (i = 0; i < orden.length; i++) {
      var n = orden[i];
      if (n !== e.turno && !e.jugadores[n].salio && esta(presentes, n)) return n;
    }
    return -1;
  }

  function contarVotos(e, lista) {
    var si = 0, no = 0;
    for (var i = 0; i < lista.length; i++) {
      var v = e.votos[lista[i]];
      if (v === 'si') si++;
      else if (v === 'no') no++;
    }
    return { si: si, no: no };
  }

  function cerrar(e, casillas, ok, motivo, presentes, ahora) {
    var j = e.jugadores[e.turno];
    var t = e.tirada;
    var c = casillaPorId(casillas, t.destino);
    var cuenta = contarVotos(e, votantes(e, presentes));
    var hasta = t.desde, llego = false, escalera = false;

    if (ok) {
      hasta = t.destino;
      if (c.tipo === 'escalera' && Number(c.destino) > t.destino) {
        hasta = Math.min(Number(c.destino), META);
        escalera = true;
      }
      j.pos = hasta;
      if (!esta(j.validadas, c.id)) j.validadas.push(Number(c.id));
      j.falladas = j.falladas.filter(function (id) { return id !== Number(c.id); });
      if (hasta >= META && j.llegada === null) {
        e.llegadas++;
        j.llegada = e.llegadas;
        llego = true;
      }
    } else if (!esta(j.falladas, c.id) && !esta(j.validadas, c.id)) {
      j.falladas.push(Number(c.id));
    }

    e.resultado = {
      ok: ok, motivo: motivo, jugador: j.n, nombre: j.nombre,
      casilla: Number(c.id), tipo: c.tipo, titulo: c.titulo,
      dado: t.dado, desde: t.desde, hasta: hasta,
      escalera: escalera, llego: llego, si: cuenta.si, no: cuenta.no
    };
    e.paso = 'resultado';

    var txt;
    if (ok && llego) txt = j.nombre + ' llegó al tesoro de la residencia.';
    else if (ok && escalera) txt = j.nombre + ' demostró "' + c.titulo + '" y subió a la casilla ' + hasta + '.';
    else if (ok) txt = j.nombre + ' demostró "' + c.titulo + '".';
    else txt = j.nombre + ' no demostró "' + c.titulo + '" y vuelve a la casilla ' + t.desde + '.';
    log(e, ahora, txt);
    e.v++;
  }

  // Revisa si los votos ya deciden el resultado. Devuelve true si cerró la votación.
  function evaluar(e, casillas, presentes, ahora) {
    var vs = votantes(e, presentes);
    if (!vs.length) return false;
    var c = contarVotos(e, vs);
    var necesarios = Math.floor(vs.length / 2) + 1;
    if (c.si >= necesarios) { cerrar(e, casillas, true, 'votos', presentes, ahora); return true; }
    if (c.no >= necesarios) { cerrar(e, casillas, false, 'votos', presentes, ahora); return true; }
    if (c.si + c.no === vs.length) { cerrar(e, casillas, false, 'empate', presentes, ahora); return true; }
    return false;
  }

  function votar(e, token, voto, casillas, presentes, ahora) {
    var j = jugadorPorToken(e, token);
    if (e.fase !== 'juego' || e.paso !== 'carta') throw err('No hay una votación abierta.');
    if (j.n === e.turno) throw err('No puedes votar tu propia casilla.');
    if (voto !== 'si' && voto !== 'no') throw err('Voto no válido.');
    e.votos[j.n] = voto;
    e.v++;
    evaluar(e, casillas, presentes, ahora);
    return e;
  }

  // Decisión del árbitro (o validación propia cuando el jugador está solo).
  function resolver(e, token, ok, casillas, presentes, ahora) {
    var j = jugadorPorToken(e, token);
    if (e.fase !== 'juego' || e.paso !== 'carta') throw err('No hay una votación abierta.');
    var arb = arbitro(e, presentes);
    var solo = votantes(e, presentes).length === 0;
    if (!(j.n === arb || (solo && j.n === e.turno))) throw err('Solo el árbitro puede resolver la votación.');
    cerrar(e, casillas, !!ok, solo ? 'solo' : 'arbitro', presentes, ahora);
    return e;
  }

  function avanzarTurno(e, ahora) {
    var n = e.jugadores.length;
    for (var i = 1; i <= n; i++) {
      var idx = (e.turno + i) % n;
      var k = e.jugadores[idx];
      if (!k.salio && k.llegada === null) {
        if (idx <= e.turno) e.ronda++;
        e.turno = idx;
        e.paso = 'tirar';
        e.tirada = null;
        e.votos = {};
        e.resultado = null;
        log(e, ahora, 'Turno de ' + k.nombre + '.');
        e.v++;
        return;
      }
    }
    e.fase = 'fin';
    e.paso = 'tirar';
    e.tirada = null;
    e.votos = {};
    log(e, ahora, 'Todos los jugadores terminaron la ruta.');
    e.v++;
  }

  function continuar(e, token, presentes, ahora) {
    var j = jugadorPorToken(e, token);
    if (e.fase !== 'juego' || e.paso !== 'resultado') throw err('No hay nada que continuar.');
    var arb = arbitro(e, presentes);
    if (j.n !== e.turno && j.n !== e.anfitrion && j.n !== arb) {
      throw err('Solo el jugador en turno o el anfitrión pueden continuar.');
    }
    avanzarTurno(e, ahora);
    return e;
  }

  function saltar(e, token, ahora) {
    exigirAnfitrion(e, token);
    if (e.fase !== 'juego') throw err('La partida no está en juego.');
    log(e, ahora, 'El anfitrión saltó el turno de ' + e.jugadores[e.turno].nombre + '.');
    avanzarTurno(e, ahora);
    return e;
  }

  function terminar(e, token, ahora) {
    exigirAnfitrion(e, token);
    if (e.fase === 'fin') return e;
    e.fase = 'fin';
    e.paso = 'tirar';
    e.tirada = null;
    e.votos = {};
    log(e, ahora, 'El anfitrión terminó la partida.');
    e.v++;
    return e;
  }

  function reiniciar(e, token, ahora) {
    exigirAnfitrion(e, token);
    e.jugadores = e.jugadores.filter(function (j) { return !j.salio || j.token === token; });
    reindexar(e, token);
    e.jugadores.forEach(function (j) {
      j.salio = false;
      j.pos = 0; j.validadas = []; j.falladas = []; j.llegada = null;
    });
    e.fase = 'sala';
    e.turno = 0;
    e.ronda = 1;
    e.paso = 'tirar';
    e.tirada = null;
    e.votos = {};
    e.resultado = null;
    e.llegadas = 0;
    log(e, ahora, 'El anfitrión abrió una nueva partida.');
    e.v++;
    return e;
  }

  function salir(e, token, ahora) {
    var j = jugadorPorToken(e, token);
    var eraTurno = e.fase === 'juego' && j.n === e.turno;
    if (e.fase === 'sala') {
      var tokenAnfitrion = e.jugadores[e.anfitrion].token;
      e.jugadores = e.jugadores.filter(function (k) { return k.token !== token; });
      // Si se va el anfitrión, el anfitrión pasa al jugador que lleva más tiempo en la sala.
      if (tokenAnfitrion === token && e.jugadores.length) tokenAnfitrion = e.jugadores[0].token;
      reindexar(e, tokenAnfitrion);
    } else {
      j.salio = true;
      if (j.n === e.anfitrion) {
        for (var i = 0; i < e.jugadores.length; i++) {
          if (!e.jugadores[i].salio) { e.anfitrion = i; break; }
        }
      }
      if (eraTurno) avanzarTurno(e, ahora);
    }
    log(e, ahora, j.nombre + ' salió de la partida.');
    e.v++;
    return e;
  }

  /* ---------- Vista pública (sin tokens ni votos individuales) ---------- */

  function vista(e, token, conectados) {
    var yo = -1, i;
    for (i = 0; i < e.jugadores.length; i++) if (e.jugadores[i].token === token) yo = i;

    var vs = (e.fase === 'juego' && e.paso === 'carta') ? votantes(e, conectados) : [];
    var votosPublicos = {};
    for (var k in e.votos) if (Object.prototype.hasOwnProperty.call(e.votos, k)) votosPublicos[k] = true;

    var jugadores = e.jugadores.map(function (j) {
      return {
        n: j.n, nombre: j.nombre, pos: j.pos,
        claves: j.validadas.length,
        validadas: j.validadas.slice(), falladas: j.falladas.slice(),
        llegada: j.llegada, salio: j.salio,
        conectado: esta(conectados, j.n)
      };
    });

    var ranking = jugadores.slice().sort(function (a, b) {
      var la = a.llegada === null ? 999 : a.llegada;
      var lb = b.llegada === null ? 999 : b.llegada;
      if (la !== lb) return la - lb;
      if (b.claves !== a.claves) return b.claves - a.claves;
      return b.pos - a.pos;
    }).map(function (j) { return j.n; });

    return {
      v: e.v, codigo: e.codigo, fase: e.fase, anfitrion: e.anfitrion,
      turno: e.turno, ronda: e.ronda, paso: e.paso,
      tirada: e.tirada, resultado: e.resultado,
      votos: votosPublicos,
      miVoto: yo >= 0 && e.votos[yo] ? e.votos[yo] : null,
      votantes: vs,
      necesarios: vs.length ? Math.floor(vs.length / 2) + 1 : 0,
      arbitro: e.fase === 'juego' ? arbitro(e, conectados) : -1,
      yo: yo, meta: META, llegadas: e.llegadas,
      jugadores: jugadores, ranking: ranking,
      log: e.log.slice(-14)
    };
  }

  return {
    META: META, MAX_JUGADORES: MAX_JUGADORES, CARAS_DADO: CARAS_DADO,
    error: err,
    nuevaSala: nuevaSala, unirse: unirse, iniciar: iniciar, tirar: tirar,
    votar: votar, resolver: resolver, continuar: continuar, saltar: saltar,
    terminar: terminar, reiniciar: reiniciar, salir: salir,
    vista: vista, jugadorPorToken: jugadorPorToken
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Motor;
