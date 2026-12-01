/*
 * Servidor del juego: recibe las acciones (action=crear, tirar, votar...) y las aplica con el Motor.
 *
 * No depende de ningún almacenamiento concreto. Quien lo use entrega un objeto "alm" con:
 *   ahora()                    -> milisegundos actuales
 *   azar(max)                  -> entero entre 1 y max
 *   uuid()                     -> texto único (token del jugador)
 *   leer(clave)                -> texto o null
 *   escribir(clave, texto, ttlSegundos)
 *   leerVarios(claves)         -> objeto { clave: texto }
 *   bloquear(fn)               -> ejecuta fn con exclusión mutua y devuelve su resultado
 *   cargarJuego(refrescar)     -> { config, casillas }
 *   cargarSala(codigo)         -> estado o null
 *   guardarSala(estado)
 *   registrar(objeto)          -> bitácora (opcional)
 *
 * Se usa en Google Apps Script (alm con CacheService y Google Sheets), en el navegador
 * (alm con localStorage, modo de ensayo) y en Node (alm en memoria, pruebas).
 */
var Servidor = (function () {
  'use strict';

  var PRESENCIA_MS = 25000;
  var ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

  function motor() {
    return (typeof Motor !== 'undefined') ? Motor : require('./motor.js');
  }

  function crear(alm) {
    var M = motor();

    function claveSala(codigo) { return codigo; }

    function marcarPresencia(token) {
      if (token) alm.escribir('pr_' + token, String(alm.ahora()), 300);
    }

    function conectados(e) {
      var claves = e.jugadores.map(function (j) { return 'pr_' + j.token; });
      var datos = alm.leerVarios(claves) || {};
      var ahora = alm.ahora();
      var res = [];
      e.jugadores.forEach(function (j) {
        var t = Number(datos['pr_' + j.token]);
        if (t && ahora - t < PRESENCIA_MS) res.push(j.n);
      });
      return res;
    }

    function codigoNuevo() {
      for (var intento = 0; intento < 50; intento++) {
        var c = '';
        for (var i = 0; i < 4; i++) c += ALFABETO.charAt(alm.azar(ALFABETO.length) - 1);
        if (!alm.cargarSala(c)) return c;
      }
      throw M.error('No se pudo crear la sala. Intenta de nuevo.');
    }

    function respuesta(e, token, extra) {
      var cn = conectados(e);
      var r = { ok: true, estado: M.vista(e, token, cn) };
      if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) r[k] = extra[k];
      return r;
    }

    function cargar(p) {
      var codigo = String(p.sala || '').toUpperCase().replace(/[^A-Z]/g, '');
      if (codigo.length !== 4) throw M.error('El código de sala tiene 4 letras.');
      var e = alm.cargarSala(claveSala(codigo));
      if (!e) throw M.error('No existe una sala con el código ' + codigo + '.');
      return e;
    }

    // Aplica una acción que modifica la sala, bajo bloqueo, y devuelve la vista del jugador.
    function mutar(p, fn) {
      return alm.bloquear(function () {
        var e = cargar(p);
        var token = String(p.token || '');
        M.jugadorPorToken(e, token);            // valida que pertenece a la sala
        marcarPresencia(token);
        var cn = conectados(e);
        var pasoAntes = e.paso;
        var casillas = alm.cargarJuego(false).casillas;
        fn(e, token, casillas, cn, alm.ahora());
        alm.guardarSala(e);
        if (pasoAntes === 'carta' && e.paso === 'resultado' && alm.registrar) {
          var r = e.resultado;
          alm.registrar({
            fecha: new Date(alm.ahora()).toISOString(), sala: e.codigo, jugador: r.nombre,
            casilla: r.casilla, titulo: r.titulo, tipo: r.tipo,
            resultado: r.ok ? 'Cumple' : 'No cumple', si: r.si, no: r.no, motivo: r.motivo
          });
        }
        return respuesta(e, token);
      });
    }

    function despachar(p) {
      p = p || {};
      var accion = String(p.action || '');

      if (accion === 'ping') return { ok: true, hora: alm.ahora() };

      if (accion === 'config') {
        var juego = alm.cargarJuego(p.refrescar === '1');
        return { ok: true, config: juego.config, casillas: juego.casillas };
      }

      if (accion === 'crear') {
        return alm.bloquear(function () {
          var token = alm.uuid();
          var e = M.nuevaSala(codigoNuevo(), token, p.nombre, alm.ahora());
          marcarPresencia(token);
          alm.guardarSala(e);
          return respuesta(e, token, { token: token, sala: e.codigo });
        });
      }

      if (accion === 'unirse') {
        return alm.bloquear(function () {
          var e = cargar(p);
          var r = M.unirse(e, alm.uuid(), p.nombre, conectados(e), alm.ahora());
          marcarPresencia(r.token);
          alm.guardarSala(r.estado);
          return respuesta(r.estado, r.token, { token: r.token, sala: e.codigo });
        });
      }

      if (accion === 'estado') {
        var e = cargar(p);
        var token = String(p.token || '');
        M.jugadorPorToken(e, token);
        marcarPresencia(token);
        if (String(e.v) === String(p.v)) {
          return { ok: true, igual: true, v: e.v, conectados: conectados(e) };
        }
        return respuesta(e, token);
      }

      switch (accion) {
        case 'iniciar':
          return mutar(p, function (e, t, c, cn, ahora) { M.iniciar(e, t, ahora); });
        case 'tirar':
          return mutar(p, function (e, t, c, cn, ahora) { M.tirar(e, t, alm.azar(M.CARAS_DADO), c, ahora); });
        case 'votar':
          return mutar(p, function (e, t, c, cn, ahora) { M.votar(e, t, p.voto, c, cn, ahora); });
        case 'resolver':
          return mutar(p, function (e, t, c, cn, ahora) { M.resolver(e, t, p.ok === '1' || p.ok === 'si', c, cn, ahora); });
        case 'continuar':
          return mutar(p, function (e, t, c, cn, ahora) { M.continuar(e, t, cn, ahora); });
        case 'saltar':
          return mutar(p, function (e, t, c, cn, ahora) { M.saltar(e, t, ahora); });
        case 'terminar':
          return mutar(p, function (e, t, c, cn, ahora) { M.terminar(e, t, ahora); });
        case 'reiniciar':
          return mutar(p, function (e, t, c, cn, ahora) { M.reiniciar(e, t, ahora); });
        case 'salir':
          return mutar(p, function (e, t, c, cn, ahora) { M.salir(e, t, ahora); });
        default:
          throw M.error('Acción no reconocida.');
      }
    }

    // Envuelve despachar para que los errores del juego lleguen como { ok:false, error }.
    function atender(p) {
      try {
        return despachar(p);
      } catch (err) {
        if (err && err.esMotor) return { ok: false, error: err.message };
        return { ok: false, error: 'Error del servidor: ' + (err && err.message ? err.message : err) };
      }
    }

    return { despachar: despachar, atender: atender };
  }

  return { crear: crear, PRESENCIA_MS: PRESENCIA_MS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Servidor;
