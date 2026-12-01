/*
 * Capa de comunicación. Dos modos con la misma interfaz:
 *   - remoto: llama a la aplicación web de Google Apps Script (Google Sheets como base de datos).
 *   - local:  ejecuta el mismo servidor dentro del navegador con localStorage (modo de ensayo;
 *             varias pestañas del mismo navegador actúan como jugadores distintos).
 */
var Api = (function () {
  'use strict';

  var urlRemota = '';
  var servidorLocal = null;
  var juegoLocal = null;

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  function almacenLocal(juego) {
    var P = 'mhv:';
    return {
      ahora: function () { return Date.now(); },
      azar: function (max) { return 1 + Math.floor(Math.random() * max); },
      uuid: uuid,
      leer: function (k) { return localStorage.getItem(P + k); },
      escribir: function (k, v) { localStorage.setItem(P + k, v); },
      leerVarios: function (ks) {
        var r = {};
        ks.forEach(function (k) { var v = localStorage.getItem(P + k); if (v !== null) r[k] = v; });
        return r;
      },
      bloquear: function (fn) { return fn(); },
      cargarJuego: function () { return juego; },
      cargarSala: function (c) {
        var s = localStorage.getItem(P + 'sala_' + c);
        return s ? JSON.parse(s) : null;
      },
      guardarSala: function (e) { localStorage.setItem(P + 'sala_' + e.codigo, JSON.stringify(e)); },
      registrar: function () {}
    };
  }

  function remoto(params) {
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    var url = urlRemota + (urlRemota.indexOf('?') >= 0 ? '&' : '?') + qs;
    var control = ('AbortController' in window) ? new AbortController() : null;
    var temporizador = control ? setTimeout(function () { control.abort(); }, 20000) : null;
    return fetch(url, { method: 'GET', redirect: 'follow', signal: control ? control.signal : undefined })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) { if (temporizador) clearTimeout(temporizador); return d; },
        function (e) { if (temporizador) clearTimeout(temporizador); throw e; });
  }

  function local(params) {
    return new Promise(function (resolve) {
      resolve(servidorLocal.atender(params));
    });
  }

  function llamar(params) {
    return servidorLocal ? local(params) : remoto(params);
  }

  function iniciar(opciones) {
    if (opciones.apiUrl) {
      urlRemota = opciones.apiUrl;
      servidorLocal = null;
      return Promise.resolve('remoto');
    }
    return fetch('datos/casillas.json').then(function (r) { return r.json(); }).then(function (juego) {
      juegoLocal = juego;
      servidorLocal = Servidor.crear(almacenLocal(juego));
      return 'local';
    });
  }

  return {
    iniciar: iniciar,
    esLocal: function () { return !!servidorLocal; },
    config: function () { return llamar({ action: 'config' }); },
    crear: function (nombre) { return llamar({ action: 'crear', nombre: nombre }); },
    unirse: function (sala, nombre) { return llamar({ action: 'unirse', sala: sala, nombre: nombre }); },
    estado: function (sala, token, v) { return llamar({ action: 'estado', sala: sala, token: token, v: v }); },
    accion: function (nombre, sala, token, extra) {
      var p = { action: nombre, sala: sala, token: token };
      if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
      return llamar(p);
    }
  };
})();
