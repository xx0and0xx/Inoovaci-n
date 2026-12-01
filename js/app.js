/*
 * Interfaz del juego: pantallas, sondeo del estado, dado, tarjetas y votación.
 */
(function () {
  'use strict';

  var COLORES = Tablero.COLORES;

  var S = {
    casillas: [], config: {}, tablero: null,
    sala: null, token: null, nombre: '',
    estado: null, v: -1, timer: null, enVuelo: false, fallos: 0,
    claveModal: null, tarjetaOculta: false, solucionVisible: false, checks: {},
    ultimaTirada: null, girando: false, giroInicio: 0, tGiro: null, ultimoDado: 1,
    pantalla: null
  };

  var $ = function (sel, raiz) { return (raiz || document).querySelector(sel); };
  var $$ = function (sel, raiz) { return Array.prototype.slice.call((raiz || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var ICONOS = {
    alerta: '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    destello: '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/><path d="M19 3v4M17 5h4"/></svg>',
    bombilla: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg>'
  };

  /* ---------- Utilidades ---------- */

  function mostrarPantalla(id) {
    ['inicio', 'sala', 'juego', 'fin'].forEach(function (n) {
      var el = $('#pantalla-' + n);
      if (el) el.hidden = (n !== id);
    });
    S.pantalla = id;
    window.scrollTo(0, 0);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3600);
  }

  function errorEn(idMensaje, msg) {
    var el = $('#' + idMensaje);
    if (!el) return toast(msg);
    el.textContent = msg;
    el.hidden = !msg;
  }

  function guardarSesion() {
    try {
      sessionStorage.setItem('mhv_sesion', JSON.stringify({ sala: S.sala, token: S.token, nombre: S.nombre }));
      localStorage.setItem('mhv_nombre', S.nombre);
    } catch (e) { /* almacenamiento no disponible */ }
  }
  function borrarSesion() {
    try { sessionStorage.removeItem('mhv_sesion'); } catch (e) { /* nada */ }
  }
  function leerSesion() {
    try { return JSON.parse(sessionStorage.getItem('mhv_sesion') || 'null'); } catch (e) { return null; }
  }

  function casilla(id) {
    for (var i = 0; i < S.casillas.length; i++) if (Number(S.casillas[i].id) === Number(id)) return S.casillas[i];
    return null;
  }

  function numeroClave(id) {
    var n = 0;
    for (var i = 0; i < S.casillas.length; i++) {
      if (S.casillas[i].tipo === 'clave') n++;
      if (Number(S.casillas[i].id) === Number(id)) return S.casillas[i].tipo === 'clave' ? n : null;
    }
    return null;
  }

  function numeroFase(nombre) {
    var vistas = [];
    S.casillas.forEach(function (c) { if (vistas.indexOf(c.fase) === -1) vistas.push(c.fase); });
    return vistas.indexOf(nombre) + 1;
  }

  function colorDe(n) { return COLORES[n % COLORES.length]; }
  function ficha(j) {
    return '<span class="ficha-color" style="background:' + colorDe(j.n) + '">' + esc(j.nombre.charAt(0).toUpperCase()) + '</span>';
  }

  /* ---------- Dado ---------- */

  var CARAS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function caraHtml(n) {
    return (CARAS[n] || CARAS[1]).map(function (p) {
      var fila = Math.ceil(p / 3), col = ((p - 1) % 3) + 1;
      return '<span class="punto" style="grid-area:' + fila + '/' + col + '"></span>';
    }).join('');
  }
  function pintarDado(n) { $('#dado').innerHTML = caraHtml(n); }

  function iniciarGiro() {
    clearInterval(S.tGiro);
    S.girando = true;
    S.giroInicio = Date.now();
    $('#dado').classList.add('rodando');
    S.tGiro = setInterval(function () { pintarDado(1 + Math.floor(Math.random() * 6)); }, 80);
  }
  function detenerGiro(final) {
    var espera = Math.max(0, 700 - (Date.now() - S.giroInicio));
    setTimeout(function () {
      clearInterval(S.tGiro);
      S.girando = false;
      $('#dado').classList.remove('rodando');
      if (final) { S.ultimoDado = final; }
      pintarDado(S.ultimoDado);
    }, espera);
  }

  /* ---------- Sondeo del estado ---------- */

  function programarSondeo(ms) {
    clearTimeout(S.timer);
    if (!S.sala || !S.token) return;
    var base = (window.CONFIG && CONFIG.INTERVALO_SONDEO_MS) || 2000;
    var espera = ms || (document.hidden ? base * 3 : base);
    if (S.fallos > 1) espera = Math.max(espera, 4000);
    S.timer = setTimeout(sondear, espera);
  }

  function sondear() {
    if (!S.sala || !S.token) return;
    if (S.enVuelo) { programarSondeo(); return; }
    S.enVuelo = true;
    Api.estado(S.sala, S.token, S.v).then(function (r) {
      S.fallos = 0;
      $('#aviso-conexion').hidden = true;
      if (!r.ok) { sesionPerdida(r.error); return; }
      if (r.igual) {
        if (S.estado) {
          S.estado.jugadores.forEach(function (j) { j.conectado = r.conectados.indexOf(j.n) !== -1; });
          renderJugadores();
          if (S.estado.fase === 'sala') renderSala();
        }
      } else {
        aplicarEstado(r.estado);
      }
    }).catch(function () {
      S.fallos++;
      if (S.fallos >= 2) $('#aviso-conexion').hidden = false;
    }).then(function () {
      S.enVuelo = false;
      programarSondeo();
    });
  }

  function sesionPerdida(msg) {
    clearTimeout(S.timer);
    S.sala = null; S.token = null; S.estado = null; S.v = -1; S.claveModal = null;
    borrarSesion();
    cerrarModal();
    mostrarPantalla('inicio');
    errorEn('inicio-mensaje', msg || 'Se perdió la conexión con la sala.');
  }

  function aplicarEstado(est) {
    var anterior = S.estado;
    S.estado = est;
    S.v = est.v;

    // Animación del dado cuando hay una tirada nueva
    var claveTirada = est.tirada ? [est.ronda, est.turno, est.tirada.desde, est.tirada.dado].join(':') : null;
    if (claveTirada && claveTirada !== S.ultimaTirada) {
      S.ultimaTirada = claveTirada;
      if (S.girando) {
        detenerGiro(est.tirada.dado);
      } else if (S.pantalla === 'juego' || (anterior && anterior.fase === 'juego')) {
        iniciarGiro();
        detenerGiro(est.tirada.dado);
      } else {
        S.ultimoDado = est.tirada.dado;
      }
    } else if (!claveTirada && est.fase === 'juego') {
      S.ultimaTirada = null;
    }

    if (est.fase === 'sala') {
      if (S.pantalla !== 'sala') mostrarPantalla('sala');
      renderSala();
      cerrarModal();
    } else if (est.fase === 'juego') {
      if (S.pantalla !== 'juego') { mostrarPantalla('juego'); montarTablero(); pintarDado(S.ultimoDado); }
      renderJuego();
    } else {
      if (S.pantalla !== 'fin') mostrarPantalla('fin');
      cerrarModal();
      renderFin();
    }
  }

  /* ---------- Acciones ---------- */

  function ejecutar(accion, extra) {
    return Api.accion(accion, S.sala, S.token, extra).then(function (r) {
      if (!r.ok) { toast(r.error || 'No se pudo completar la acción.'); return r; }
      aplicarEstado(r.estado);
      return r;
    }).catch(function () {
      toast('No hay conexión con el servidor. Intenta de nuevo.');
      return { ok: false };
    });
  }

  function lanzarDado() {
    var est = S.estado;
    if (!est || est.fase !== 'juego' || est.paso !== 'tirar' || est.turno !== est.yo || S.girando) return;
    iniciarGiro();
    Api.accion('tirar', S.sala, S.token).then(function (r) {
      if (!r.ok) { toast(r.error || 'No se pudo lanzar el dado.'); detenerGiro(null); return; }
      aplicarEstado(r.estado);
    }).catch(function () {
      detenerGiro(null);
      toast('No hay conexión con el servidor. Intenta de nuevo.');
    });
  }

  function entrar(r, nombre) {
    S.sala = r.sala || r.estado.codigo;
    S.token = r.token;
    S.nombre = nombre;
    S.v = -1;
    S.claveModal = null;
    S.ultimaTirada = null;
    guardarSesion();
    aplicarEstado(r.estado);
    programarSondeo();
  }

  function confirmar(texto, aceptar) {
    abrirVentana('<div class="carta carta-clave" role="dialog" aria-modal="true">' +
      '<h2>Confirmar</h2><div class="filete"></div><p class="carta-texto">' + esc(texto) + '</p>' +
      '<div class="fila-botones"><button class="boton boton-secundario" data-accion="cerrar-ventana">Cancelar</button>' +
      '<button class="boton boton-marron" data-accion="confirmar-ok">Aceptar</button></div></div>');
    confirmar.fn = aceptar;
  }

  /* ---------- Ventanas auxiliares (reglas, confirmaciones) ---------- */

  function abrirVentana(html) {
    cerrarVentana();
    var d = document.createElement('div');
    d.id = 'ventana';
    d.className = 'velo';
    d.style.zIndex = 50;
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('click', function (ev) { if (ev.target === d) cerrarVentana(); });
  }
  function cerrarVentana() { var d = $('#ventana'); if (d) d.remove(); }

  function mostrarReglas() {
    abrirVentana('<div class="carta carta-clave" role="dialog" aria-modal="true" aria-label="Cómo se juega">' +
      '<button class="carta-cerrar" data-accion="cerrar-ventana" aria-label="Cerrar">&times;</button>' +
      '<h2>Cómo se juega</h2><div class="filete"></div>' +
      '<ol class="reglas">' +
      '<li>Cada jugador abre su propia hoja de vida y la comparte en pantalla durante la llamada de Meet cuando le toque demostrar.</li>' +
      '<li>En tu turno lanzas el dado y avanzas esa cantidad de casillas. Cada casilla trae un criterio de la hoja de vida en formato ATS.</li>' +
      '<li>Muestra tu documento y demuestra cada criterio de la tarjeta. Los demás jugadores votan si cumple o no cumple; decide la mayoría y, si hay empate, no cumple.</li>' +
      '<li>Si cumple, te quedas en la casilla y ganas la clave. En las casillas de escalera, además, subes a la casilla indicada.</li>' +
      '<li>Si no cumple, pierdes el turno y vuelves a la casilla donde estabas. Corrige tu documento y lanza de nuevo en tu próximo turno.</li>' +
      '<li>Gana quien llega primero a la casilla 20 y supera la prueba final. Al terminar, cada jugador recibe la lista de criterios que le quedaron pendientes.</li>' +
      '</ol>' +
      '<div class="carta-nota"><b>Qué es un ATS</b>Es el sistema de seguimiento de candidatos que convierte tu documento a texto, ubica cada sección y permite buscar por palabras clave antes de que lo lea una persona.</div>' +
      '<div class="carta-pie"><button class="boton boton-marron" data-accion="cerrar-ventana">Entendido</button></div></div>');
  }

  /* ---------- Pantalla de sala ---------- */

  function renderSala() {
    var est = S.estado;
    $('#sala-codigo').textContent = est.codigo;
    $('#sala-cuenta').textContent = est.jugadores.length;
    var soyAnfitrion = est.yo === est.anfitrion;
    $('#sala-jugadores').innerHTML = est.jugadores.map(function (j) {
      var etiquetas = [];
      if (j.n === est.anfitrion) etiquetas.push('Anfitrión');
      if (j.n === est.yo) etiquetas.push('Tú');
      return '<li class="' + (j.conectado ? '' : 'desconectado') + '">' + ficha(j) + '<span>' + esc(j.nombre) + '</span>' +
        '<span class="etiqueta">' + etiquetas.join(' · ') + (j.conectado ? '' : (etiquetas.length ? ' · ' : '') + 'sin conexión') + '</span></li>';
    }).join('');
    $('#boton-iniciar').hidden = !soyAnfitrion;
    $('#sala-espera').hidden = soyAnfitrion;
    $('#sala-mensaje').hidden = true;
  }

  /* ---------- Pantalla de juego ---------- */

  function montarTablero() {
    S.tablero = Tablero.crear($('#tablero'), S.casillas, S.config);
  }

  function renderJuego() {
    var est = S.estado;
    if (!S.tablero) montarTablero();
    S.tablero.actualizar(est);
    renderJugadores();
    renderBarra();
    renderModal();
  }

  function renderJugadores() {
    var est = S.estado;
    if (!est || est.fase !== 'juego') return;
    $('#jugadores').innerHTML = est.jugadores.filter(function (j) { return !j.salio; }).map(function (j) {
      var clases = ['chip-jugador'];
      if (j.n === est.turno) clases.push('es-turno');
      if (j.n === est.yo) clases.push('es-yo');
      if (!j.conectado) clases.push('desconectado');
      if (j.llegada) clases.push('llego');
      var dato = j.llegada ? 'En la meta (puesto ' + j.llegada + ')' : 'Casilla ' + j.pos + ' · ' + j.claves + (j.claves === 1 ? ' clave' : ' claves');
      return '<div class="' + clases.join(' ') + '">' + ficha(j) + '<div><div class="chip-nombre">' + esc(j.nombre) + '</div><div class="chip-dato">' + dato + '</div></div></div>';
    }).join('');
  }

  function renderBarra() {
    var est = S.estado;
    var soyAnfitrion = est.yo === est.anfitrion;
    var activo = est.jugadores[est.turno];
    var yo = est.jugadores[est.yo];
    var etiqueta = '', texto = '';

    if (est.paso === 'tirar') {
      if (est.turno === est.yo) { etiqueta = 'Listo para lanzar'; texto = 'Es tu turno. Haz clic en el dado para lanzar.'; }
      else { etiqueta = 'Turno de ' + activo.nombre; texto = esc(activo.nombre) + ' va a lanzar el dado.'; }
    } else if (est.paso === 'carta') {
      var c = casilla(est.tirada.destino);
      etiqueta = activo.nombre + ' sacó ' + est.tirada.dado;
      texto = 'Cayó en la casilla ' + est.tirada.destino + ': ' + esc(c ? c.titulo : '') + '. ' +
        (est.turno === est.yo ? 'Muestra tu hoja de vida en pantalla compartida.' : 'Revisa su documento y vota.');
    } else if (est.paso === 'resultado') {
      var r = est.resultado;
      etiqueta = r.ok ? 'Cumple' : 'No cumple';
      texto = esc(r.nombre) + (r.ok ? ' demostró ' : ' no demostró ') + '"' + esc(r.titulo) + '".';
    }
    $('#barra-etiqueta').textContent = etiqueta;
    $('#barra-texto').innerHTML = texto;
    $('#avance-valor').textContent = 'Casilla ' + yo.pos + '/' + est.meta + ' · Claves ' + yo.claves;

    var dado = $('#dado');
    var puedeLanzar = est.paso === 'tirar' && est.turno === est.yo;
    dado.disabled = !puedeLanzar;
    dado.setAttribute('aria-label', puedeLanzar ? 'Lanzar el dado' : 'Dado (no es tu turno)');
    if (!S.girando) pintarDado(S.ultimoDado);

    $('#boton-tarjeta').hidden = !(S.tarjetaOculta && (est.paso === 'carta' || est.paso === 'resultado'));
    $('#boton-saltar').hidden = !soyAnfitrion;
    $('#boton-terminar').hidden = !soyAnfitrion;
  }

  /* ---------- Tarjeta (ventana modal de la casilla) ---------- */

  function cerrarModal() {
    var m = $('#modal-root');
    m.innerHTML = '';
    S.claveModal = null;
  }

  function renderModal() {
    var est = S.estado;
    var root = $('#modal-root');
    if (est.fase !== 'juego' || !(est.paso === 'carta' || est.paso === 'resultado') || !est.tirada) {
      cerrarModal();
      S.tarjetaOculta = false;
      return;
    }
    var clave = [est.paso, est.ronda, est.turno, est.tirada.destino].join(':');
    var html = est.paso === 'carta' ? htmlCarta : htmlResultado;
    if (clave !== S.claveModal) {
      // Tarjeta nueva: se reinician los estados locales y se muestra de nuevo
      S.claveModal = clave;
      S.tarjetaOculta = false;
      S.solucionVisible = false;
      root.innerHTML = html();
    } else if (!S.tarjetaOculta && !root.querySelector('.velo')) {
      root.innerHTML = html();            // la tarjeta se había ocultado y se volvió a abrir
    }
    if (S.tarjetaOculta) { root.innerHTML = ''; return; }
    var dinamica = $('#zona-dinamica');
    if (dinamica) dinamica.innerHTML = est.paso === 'carta' ? htmlVoto() : htmlContinuar();
  }

  function htmlCarta() {
    var est = S.estado;
    var c = casilla(est.tirada.destino);
    var tipo = c.tipo;
    var etiqueta, claseTipo = 'carta-' + tipo;
    var numClave = numeroClave(c.id);
    if (tipo === 'trampa') etiqueta = 'Trampa de formato';
    else if (tipo === 'escalera') etiqueta = 'Escalera de avance';
    else etiqueta = (c.id === 20 ? 'Prueba final' : 'Clave HV ' + numClave);
    var num = ('0' + c.id).slice(-2);
    var criterios = (c.criterios || []).map(function (t, i) {
      return '<li><label><input type="checkbox" data-criterio="' + i + '"><span>' + esc(t) + '</span></label></li>';
    }).join('');
    var extraEscalera = tipo === 'escalera'
      ? '<div class="carta-nota"><b>Recompensa</b>Si demuestras este criterio, subes por la escalera hasta la casilla ' + esc(c.destino) + '.</div>' : '';

    return '<div class="velo"><div class="carta ' + claseTipo + '" role="dialog" aria-modal="true" aria-label="' + esc(c.titulo) + '">' +
      '<button class="carta-cerrar" data-accion="ocultar-tarjeta" aria-label="Cerrar la tarjeta">&times;</button>' +
      '<div class="carta-cabecera"><div class="carta-numero">' + num + '</div><div>' +
      '<div class="carta-etiqueta">' + esc(etiqueta) + '</div>' +
      '<div class="carta-fase">Fase ' + numeroFase(c.fase) + ' · ' + esc(c.fase) + '</div></div></div>' +
      '<h2>' + esc(c.titulo) + '</h2><div class="filete"></div>' +
      '<div class="carta-bloque-etiqueta" style="margin-top:0">El dilema</div>' +
      '<p class="carta-pregunta">' + esc(c.pregunta) + '</p>' +
      '<div class="carta-nota"><b>Nota de expedición</b>' + esc(c.nota) + '</div>' +
      extraEscalera +
      '<div class="carta-bloque-etiqueta">Criterios que debe mostrar el documento</div>' +
      '<ul class="criterios">' + criterios + '</ul>' +
      '<button class="boton-solucion" data-accion="solucion" id="boton-solucion" aria-expanded="false">' + ICONOS.bombilla + '<span>Solución</span></button>' +
      '<div class="solucion" id="caja-solucion" hidden><b>Solución</b>' + esc(c.solucion) + '</div>' +
      '<div class="zona-voto" id="zona-dinamica"></div>' +
      '</div></div>';
  }

  function htmlVoto() {
    var est = S.estado;
    var activo = est.jugadores[est.turno];
    var votaron = est.votantes.filter(function (n) { return est.votos[n]; }).length;
    var total = est.votantes.length;

    if (est.turno === est.yo) {
      var h = '<p>Es tu turno de demostrar. Comparte tu pantalla en Meet y muestra, en tu hoja de vida, cada criterio de esta tarjeta.</p>';
      if (total === 0) {
        h += '<p class="estado-voto">No hay otros jugadores conectados. Puedes validar tú mismo para practicar.</p>' +
          '<div class="botones-voto"><button class="boton-voto boton-cumple" data-accion="resolver" data-ok="1">Cumple</button>' +
          '<button class="boton-voto boton-nocumple" data-accion="resolver" data-ok="0">No cumple</button></div>';
      } else {
        h += '<p class="estado-voto">Han votado ' + votaron + ' de ' + total + ' jugadores. Se necesitan ' + est.necesarios + ' votos iguales para decidir.</p>';
      }
      return h;
    }

    var h2 = '<p>Mira la hoja de vida de <b>' + esc(activo.nombre) + '</b> y vota si demuestra los criterios de esta tarjeta.</p>' +
      '<div class="botones-voto">' +
      '<button class="boton-voto boton-cumple' + (est.miVoto === 'si' ? ' elegido' : '') + '" data-accion="votar" data-voto="si">Cumple</button>' +
      '<button class="boton-voto boton-nocumple' + (est.miVoto === 'no' ? ' elegido' : '') + '" data-accion="votar" data-voto="no">No cumple</button></div>' +
      '<p class="estado-voto" style="margin-top:10px">' + (est.miVoto ? 'Tu voto quedó registrado. ' : '') +
      'Han votado ' + votaron + ' de ' + total + '. Con ' + est.necesarios + ' votos iguales se decide.</p>';
    if (est.arbitro === est.yo) {
      h2 += '<div class="arbitro"><b>Árbitro</b><p>Puedes cerrar la votación ahora si falta algún voto o hay empate.</p>' +
        '<div class="botones-voto"><button class="boton-voto boton-cumple" data-accion="resolver" data-ok="1">Dar por cumplido</button>' +
        '<button class="boton-voto boton-nocumple" data-accion="resolver" data-ok="0">Dar por no cumplido</button></div></div>';
    }
    return h2;
  }

  function puedeContinuar(est) {
    return est.yo === est.turno || est.yo === est.anfitrion || est.yo === est.arbitro;
  }

  function htmlResultado() {
    var est = S.estado;
    var r = est.resultado;
    var c = casilla(r.casilla);
    var claseTipo, icono, etiqueta, titulo, texto, caja, claseCaja;
    var pos = est.jugadores[r.jugador];

    if (r.ok && r.llego) {
      claseTipo = 'carta-exito'; icono = ICONOS.destello; etiqueta = 'El tesoro de la residencia';
      titulo = '¡' + r.nombre + ' llegó al tesoro!';
      texto = 'Superó la prueba final y completó la ruta de la hoja de vida.';
      caja = 'Puesto ' + (pos && pos.llegada ? pos.llegada : '') + ' en la meta'; claseCaja = 'caja-ok';
    } else if (r.ok && r.escalera) {
      claseTipo = 'carta-escalera'; icono = ICONOS.destello; etiqueta = 'Escalera de avance';
      titulo = '¡Rotación de Excelencia!';
      texto = r.nombre + ' demostró "' + r.titulo + '". Un documento bien estructurado abre camino rápidamente por la selva académica.';
      caja = '¡Avanzamos a la Casilla ' + r.hasta + '!'; claseCaja = 'caja-ok';
    } else if (r.ok) {
      claseTipo = 'carta-exito'; icono = ICONOS.destello;
      etiqueta = c && c.tipo === 'trampa' ? 'Trampa esquivada' : 'Clave validada';
      titulo = c && c.tipo === 'trampa' ? '¡Trampa esquivada!' : '¡Clave validada!';
      texto = r.nombre + ' demostró "' + r.titulo + '" con ' + (r.motivo === 'votos' ? 'la mayoría de los votos.' : 'la decisión del árbitro.');
      caja = 'Te quedas en la casilla ' + r.hasta + ' y sumas una clave.'; claseCaja = 'caja-ok';
    } else {
      claseTipo = 'carta-fallo'; icono = ICONOS.alerta;
      etiqueta = c && c.tipo === 'trampa' ? 'Trampa de formato' : 'Requisito no demostrado';
      titulo = c && c.tipo === 'trampa' ? c.titulo : 'Requisito no demostrado';
      var porque = r.motivo === 'empate' ? 'Los votos quedaron empatados, así que el criterio no se considera demostrado.'
        : (r.motivo === 'arbitro' ? 'El árbitro decidió que el criterio no se cumple.'
          : 'La mayoría de los jugadores votó que el documento no cumple este criterio.');
      texto = porque + (c ? ' Qué corregir: ' + c.solucion : '');
      caja = 'Pierdes este turno y ' + (r.desde === 0 ? 'vuelves al puerto de inicio' : 'vuelves a la casilla ' + r.desde) +
        '. Revisa tu documentación y lanza de nuevo en tu próximo turno.';
      claseCaja = 'caja-mal';
    }

    return '<div class="velo"><div class="carta ' + claseTipo + '" role="dialog" aria-modal="true" aria-label="Resultado">' +
      '<button class="carta-cerrar" data-accion="ocultar-tarjeta" aria-label="Cerrar la tarjeta">&times;</button>' +
      '<div class="carta-centro"><div class="carta-icono">' + icono + '</div>' +
      '<div class="carta-etiqueta">' + esc(etiqueta) + '</div>' +
      '<h2 style="margin-top:6px">' + esc(titulo) + '</h2><div class="filete"></div>' +
      '<p class="carta-texto">' + esc(texto) + '</p>' +
      '<div class="caja-resultado ' + claseCaja + '">' + esc(caja) + '</div></div>' +
      '<div class="carta-pie" id="zona-dinamica"></div></div></div>';
  }

  function htmlContinuar() {
    var est = S.estado;
    if (puedeContinuar(est)) {
      return '<button class="boton boton-marron" data-accion="continuar">Continuar la expedición</button>';
    }
    return '<p class="estado-voto">Esperando a ' + esc(est.jugadores[est.turno].nombre) + ' o al anfitrión para continuar.</p>';
  }

  /* ---------- Pantalla final ---------- */

  function renderFin() {
    var est = S.estado;
    var soyAnfitrion = est.yo === est.anfitrion;
    var yo = est.jugadores[est.yo];

    var podio = est.ranking.map(function (n, i) {
      var j = est.jugadores[n];
      var detalle = (j.llegada ? 'Llegó a la meta · ' : 'Casilla ' + j.pos + ' · ') + j.claves + (j.claves === 1 ? ' clave' : ' claves');
      return '<li class="' + (i === 0 && j.llegada ? 'primero' : '') + '"><span class="puesto">' + (i + 1) + '</span>' + ficha(j) +
        '<span>' + esc(j.nombre) + '</span><span class="detalle">' + detalle + '</span></li>';
    }).join('');

    var revision = '';
    if (yo) {
      var pendientes = 0;
      var items = S.casillas.map(function (c) {
        var ok = yo.validadas.indexOf(Number(c.id)) !== -1;
        var fallo = yo.falladas.indexOf(Number(c.id)) !== -1;
        if (!ok) pendientes++;
        return '<li class="' + (ok ? 'ok' : 'revisar') + '"><span class="num">' + c.id + '</span><span>' + esc(c.titulo) + '</span>' +
          '<span class="estado">' + (ok ? 'Validada' : (fallo ? 'No demostrada' : 'Por revisar')) + '</span></li>';
      }).join('');
      revision = '<h2 class="subtitulo-seccion">Tu revisión, ' + esc(yo.nombre) + '</h2>' +
        '<p class="ayuda" style="margin-top:0">' + (pendientes
          ? 'Tienes ' + pendientes + ' criterios por revisar antes de enviar tu hoja de vida. Las escaleras y los turnos perdidos hacen que no todos se hayan jugado.'
          : 'Validaste todos los criterios. Tu hoja de vida está lista para enviar.') + '</p>' +
        '<ul class="lista-revision">' + items + '</ul>';
    }

    $('#fin-contenido').innerHTML =
      '<p class="sobretitulo">Fin de la partida</p>' +
      '<h1 class="titulo-juego titulo-menor">Resultados de la expedición</h1><div class="filete"></div>' +
      '<ol class="podio" style="list-style:none">' + podio + '</ol>' + revision +
      '<div class="fila-botones">' +
      (soyAnfitrion ? '<button class="boton boton-principal" data-accion="reiniciar">Nueva partida con los mismos jugadores</button>' : '<p class="ayuda">El anfitrión puede abrir una nueva partida.</p>') +
      '<button class="boton boton-peligro" data-accion="salir">Salir</button></div>';
  }

  /* ---------- Eventos ---------- */

  function copiarEnlace() {
    var u = new URL(location.href);
    u.search = '';
    u.searchParams.set('sala', S.sala);
    var api = new URLSearchParams(location.search).get('api');
    if (api) u.searchParams.set('api', api);
    var enlace = u.toString();
    var listo = function () { toast('Enlace copiado. Pégalo en el chat de Meet.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(enlace).then(listo, function () { prompt('Copia este enlace:', enlace); });
    } else {
      prompt('Copia este enlace:', enlace);
    }
  }

  function salirDeLaSala() {
    var sala = S.sala, token = S.token;
    clearTimeout(S.timer);
    Api.accion('salir', sala, token).catch(function () { /* se sale igualmente */ });
    S.sala = null; S.token = null; S.estado = null; S.v = -1; S.claveModal = null; S.tablero = null;
    borrarSesion();
    cerrarModal();
    cerrarVentana();
    mostrarPantalla('inicio');
    history.replaceState(null, '', location.pathname + location.search.replace(/[?&]sala=[A-Za-z]{4}/, ''));
  }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-accion]');
    if (!b) return;
    var a = b.getAttribute('data-accion');
    switch (a) {
      case 'reglas': mostrarReglas(); break;
      case 'cerrar-ventana': cerrarVentana(); break;
      case 'confirmar-ok': cerrarVentana(); if (confirmar.fn) confirmar.fn(); break;
      case 'copiar-enlace': copiarEnlace(); break;
      case 'iniciar': ejecutar('iniciar').then(function (r) { if (r && !r.ok) errorEn('sala-mensaje', r.error); }); break;
      case 'salir':
        if (S.estado && S.estado.fase === 'juego') confirmar('Si sales, tu ficha se retira de la partida. ¿Quieres salir?', salirDeLaSala);
        else salirDeLaSala();
        break;
      case 'saltar': confirmar('Se saltará el turno de ' + S.estado.jugadores[S.estado.turno].nombre + '. ¿Continuar?', function () { ejecutar('saltar'); }); break;
      case 'terminar': confirmar('Se terminará la partida para todos los jugadores. ¿Continuar?', function () { ejecutar('terminar'); }); break;
      case 'reiniciar': ejecutar('reiniciar'); break;
      case 'ver-tarjeta': S.tarjetaOculta = false; renderModal(); renderBarra(); break;
      case 'ocultar-tarjeta': S.tarjetaOculta = true; $('#modal-root').innerHTML = ''; renderBarra(); break;
      case 'solucion':
        S.solucionVisible = !S.solucionVisible;
        $('#caja-solucion').hidden = !S.solucionVisible;
        $('#boton-solucion span').textContent = S.solucionVisible ? 'Ocultar solución' : 'Solución';
        $('#boton-solucion').setAttribute('aria-expanded', String(S.solucionVisible));
        break;
      case 'votar': ejecutar('votar', { voto: b.getAttribute('data-voto') }); break;
      case 'resolver': ejecutar('resolver', { ok: b.getAttribute('data-ok') }); break;
      case 'continuar': ejecutar('continuar'); break;
      default: break;
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if ($('#ventana')) cerrarVentana();
      else if ($('#modal-root .velo')) { S.tarjetaOculta = true; $('#modal-root').innerHTML = ''; if (S.estado) renderBarra(); }
    }
  });

  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.sala) sondear(); });

  $('#dado').addEventListener('click', lanzarDado);

  $('#unirse-codigo').addEventListener('input', function (ev) {
    ev.target.value = ev.target.value.replace(/[^A-Za-z]/g, '').toUpperCase();
  });

  $('#form-crear').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nombre = $('#crear-nombre').value.trim();
    errorEn('inicio-mensaje', '');
    Api.crear(nombre).then(function (r) {
      if (!r.ok) return errorEn('inicio-mensaje', r.error);
      entrar(r, nombre);
    }).catch(function () { errorEn('inicio-mensaje', 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.'); });
  });

  $('#form-unirse').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var nombre = $('#unirse-nombre').value.trim();
    var codigo = $('#unirse-codigo').value.trim().toUpperCase();
    errorEn('inicio-mensaje', '');
    Api.unirse(codigo, nombre).then(function (r) {
      if (!r.ok) return errorEn('inicio-mensaje', r.error);
      entrar(r, nombre);
    }).catch(function () { errorEn('inicio-mensaje', 'No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.'); });
  });

  /* ---------- Arranque ---------- */

  function arrancar() {
    var params = new URLSearchParams(location.search);
    var apiUrl = params.get('api') || (window.CONFIG && CONFIG.API_URL) || '';
    Api.iniciar({ apiUrl: apiUrl }).then(function () {
      return Api.config();
    }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Sin configuración');
      S.casillas = r.casillas;
      S.config = r.config || {};
      if (Api.esLocal()) $('#aviso-local').hidden = false;

      var codigo = (params.get('sala') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      if (codigo) $('#unirse-codigo').value = codigo;
      try {
        var guardado = localStorage.getItem('mhv_nombre');
        if (guardado) { $('#crear-nombre').value = guardado; $('#unirse-nombre').value = guardado; }
      } catch (e) { /* nada */ }

      var sesion = leerSesion();
      if (sesion && sesion.sala && sesion.token) {
        S.sala = sesion.sala; S.token = sesion.token; S.nombre = sesion.nombre;
        return Api.estado(S.sala, S.token, -1).then(function (e) {
          if (e.ok) { aplicarEstado(e.estado); programarSondeo(); }
          else { S.sala = null; S.token = null; borrarSesion(); mostrarPantalla('inicio'); }
        });
      }
      mostrarPantalla('inicio');
    }).catch(function (e) {
      mostrarPantalla('inicio');
      errorEn('inicio-mensaje', 'No se pudo cargar el juego (' + (e && e.message ? e.message : 'error de conexión') + '). Revisa la dirección del servidor en js/config.js.');
    });
  }

  arrancar();
})();
