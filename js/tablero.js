/*
 * Tablero en SVG: mapa del tesoro con 20 casillas, escaleras y fichas de los jugadores.
 */
var Tablero = (function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var W = 1000, H = 600;

  // Centro de cada casilla. El índice 0 es el puerto de inicio y el 20 la meta.
  var PUNTOS = [
    [95, 500], [172, 478], [252, 504], [332, 480], [412, 506], [492, 482], [572, 506],
    [652, 482], [732, 506], [812, 478], [868, 424], [818, 366], [738, 384], [658, 360],
    [578, 382], [498, 358], [424, 326], [398, 262], [474, 222], [566, 244], [668, 206]
  ];

  var COLORES = ['#c0392b', '#2e6fb5', '#2f8f4e', '#d68a1f', '#7b4aa8', '#17888e', '#c2578a'];

  function el(nombre, attrs, padre) {
    var n = document.createElementNS(NS, nombre);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (padre) padre.appendChild(n);
    return n;
  }

  function texto(padre, s, attrs) {
    var t = el('text', attrs, padre);
    t.textContent = s;
    return t;
  }

  function semilla(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Curva suave (Catmull-Rom convertida a Bézier) que pasa por todas las casillas.
  function curva(pts) {
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    var muestras = [pts[0]];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      var c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      var c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ' C' + c1[0].toFixed(1) + ',' + c1[1].toFixed(1) + ' ' + c2[0].toFixed(1) + ',' + c2[1].toFixed(1) +
        ' ' + p2[0] + ',' + p2[1];
      for (var t = 1; t <= 10; t++) {
        var u = t / 10, a = 1 - u;
        muestras.push([
          a * a * a * p1[0] + 3 * a * a * u * c1[0] + 3 * a * u * u * c2[0] + u * u * u * p2[0],
          a * a * a * p1[1] + 3 * a * a * u * c1[1] + 3 * a * u * u * c2[1] + u * u * u * p2[1]
        ]);
      }
    }
    return { d: d, muestras: muestras };
  }

  function lejos(x, y, lista, minimo) {
    for (var i = 0; i < lista.length; i++) {
      var dx = x - lista[i][0], dy = y - lista[i][1];
      if (dx * dx + dy * dy < minimo * minimo) return false;
    }
    return true;
  }

  function palma(padre, x, y, escala, rnd) {
    var g = el('g', { transform: 'translate(' + x + ',' + y + ') scale(' + escala + ')' }, padre);
    el('path', { d: 'M0,0 Q' + (3 + rnd() * 5) + ',-22 ' + (rnd() * 4) + ',-40', stroke: '#5e3f22', 'stroke-width': 4.5, fill: 'none', 'stroke-linecap': 'round' }, g);
    var cx = 2, cy = -40;
    [-150, -110, -70, -30, 10, 190].forEach(function (ang) {
      var r = ang * Math.PI / 180, lx = cx + Math.cos(r) * 26, ly = cy + Math.sin(r) * 18 + 6;
      el('path', {
        d: 'M' + cx + ',' + cy + ' Q' + ((cx + lx) / 2) + ',' + (cy - 14) + ' ' + lx + ',' + ly,
        stroke: rnd() > 0.5 ? '#2c6b2f' : '#3b8038', 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round'
      }, g);
    });
    return g;
  }

  function arbusto(padre, x, y, escala, rnd) {
    var g = el('g', { transform: 'translate(' + x + ',' + y + ') scale(' + escala + ')' }, padre);
    [[-9, 0, 11], [8, 1, 12], [0, -8, 12]].forEach(function (c) {
      el('circle', { cx: c[0], cy: c[1], r: c[2], fill: rnd() > 0.5 ? '#2f6b34' : '#3d7d3a' }, g);
    });
  }

  function escalera(padre, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var largo = Math.sqrt(dx * dx + dy * dy);
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    var g = el('g', { transform: 'translate(' + a[0] + ',' + a[1] + ') rotate(' + ang + ')', class: 'escalera-dibujo' }, padre);
    el('rect', { x: 0, y: -9, width: largo, height: 18, rx: 3, fill: 'rgba(40,25,10,.18)' }, g);
    [-7, 7].forEach(function (y) {
      el('line', { x1: 0, y1: y, x2: largo, y2: y, stroke: '#7a4a22', 'stroke-width': 3.5, 'stroke-linecap': 'round' }, g);
    });
    for (var x = 12; x < largo - 6; x += 15) {
      el('line', { x1: x, y1: -7, x2: x, y2: 7, stroke: '#a8713a', 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
    }
  }

  function crear(contenedor, casillas, titulos) {
    contenedor.innerHTML = '';
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Mapa del tesoro con 20 casillas', class: 'svg-tablero' }, contenedor);
    var rnd = semilla(7);
    var ruta = curva(PUNTOS);

    /* Definiciones */
    var defs = el('defs', null, svg);
    var f = el('filter', { id: 'rasgado', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.035', numOctaves: '3', seed: '5', result: 'ruido' }, f);
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'ruido', scale: '12', xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    var sombra = el('filter', { id: 'sombra', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
    el('feDropShadow', { dx: '0', dy: '2', stdDeviation: '1.6', 'flood-color': '#1b1008', 'flood-opacity': '.45' }, sombra);

    function degradado(id, x2, y2, paradas) {
      var g = el('linearGradient', { id: id, x1: 0, y1: 0, x2: x2, y2: y2 }, defs);
      paradas.forEach(function (p) { el('stop', { offset: p[0], 'stop-color': p[1] }, g); });
    }
    degradado('cielo', 0, 1, [[0, '#f2c98f'], [1, '#e8ad74']]);
    degradado('selva', 0, 1, [[0, '#5b8a3d'], [1, '#2e5a2c']]);
    degradado('agua', 0, 1, [[0, '#9fd6ea'], [1, '#4e9fc0']]);
    degradado('laguna', 0, 1, [[0, '#4d8f8a'], [1, '#2f6a68']]);
    degradado('roca', 0, 1, [[0, '#a79a89'], [1, '#6f6558']]);
    degradado('t-clave', 0, 1, [[0, '#f8e3b8'], [1, '#dcb678']]);
    degradado('t-trampa', 0, 1, [[0, '#efc0b2'], [1, '#c97a64']]);
    degradado('t-escalera', 0, 1, [[0, '#d9ecbd'], [1, '#98c07a']]);
    degradado('t-meta', 0, 1, [[0, '#f6cfc2'], [1, '#d9806b']]);

    /* Pergamino y fondo */
    el('rect', { x: 12, y: 12, width: W - 24, height: H - 24, fill: '#ecd9a6', stroke: '#b8975a', 'stroke-width': 3, filter: 'url(#rasgado)' }, svg);
    el('rect', { x: 28, y: 28, width: W - 56, height: H - 56, rx: 6, fill: 'url(#cielo)' }, svg);

    /* Volcán */
    var volcan = el('g', null, svg);
    el('path', { d: 'M120,250 L215,98 L250,98 L345,250 Z', fill: '#6c5848' }, volcan);
    el('path', { d: 'M215,98 L250,98 L236,135 L228,118 L220,132 Z', fill: '#3b2a22' }, volcan);
    el('path', { d: 'M165,190 L195,140 L205,170 L185,215 Z', fill: 'rgba(0,0,0,.14)' }, volcan);
    el('ellipse', { cx: 232, cy: 84, rx: 34, ry: 12, fill: 'rgba(255,255,255,.55)' }, volcan);
    el('ellipse', { cx: 250, cy: 66, rx: 24, ry: 9, fill: 'rgba(255,255,255,.4)' }, volcan);

    /* Selva (terreno) */
    el('path', { d: 'M28,215 C140,190 240,230 360,208 C500,184 640,222 780,196 C860,182 920,200 972,190 L972,572 L28,572 Z', fill: 'url(#selva)' }, svg);
    el('path', { d: 'M28,340 C150,320 230,360 340,340 L340,572 L28,572 Z', fill: 'rgba(20,50,25,.18)' }, svg);

    /* Cascada */
    var cascada = el('g', null, svg);
    el('rect', { x: 62, y: 190, width: 128, height: 150, rx: 6, fill: 'url(#roca)' }, cascada);
    el('rect', { x: 100, y: 190, width: 50, height: 150, fill: 'url(#agua)' }, cascada);
    [108, 122, 136].forEach(function (x) {
      el('line', { x1: x, y1: 194, x2: x, y2: 336, stroke: 'rgba(255,255,255,.65)', 'stroke-width': 3 }, cascada);
    });
    el('ellipse', { cx: 125, cy: 346, rx: 62, ry: 16, fill: 'url(#agua)' }, cascada);
    el('ellipse', { cx: 125, cy: 342, rx: 36, ry: 7, fill: 'rgba(255,255,255,.55)' }, cascada);

    /* Bahía del puerto */
    el('ellipse', { cx: 58, cy: 540, rx: 84, ry: 44, fill: 'url(#agua)' }, svg);
    el('ellipse', { cx: 52, cy: 534, rx: 50, ry: 14, fill: 'rgba(255,255,255,.28)' }, svg);

    /* Aldea */
    var aldea = el('g', null, svg);
    [[250, 372, 1], [292, 380, 0.85]].forEach(function (c) {
      var h = el('g', { transform: 'translate(' + c[0] + ',' + c[1] + ') scale(' + c[2] + ')' }, aldea);
      el('path', { d: 'M-24,0 L0,-34 L24,0 Z', fill: '#a8793f' }, h);
      el('path', { d: 'M-24,0 L0,-34 L0,0 Z', fill: '#8d6130' }, h);
      el('path', { d: 'M-7,0 L-7,-12 L7,-12 L7,0 Z', fill: '#3b2a18' }, h);
    });

    /* Laguna */
    var laguna = el('g', null, svg);
    el('ellipse', { cx: 296, cy: 428, rx: 116, ry: 26, fill: 'url(#laguna)' }, laguna);
    el('ellipse', { cx: 280, cy: 424, rx: 72, ry: 9, fill: 'rgba(255,255,255,.14)' }, laguna);
    [[240, 430], [338, 426]].forEach(function (c) {
      el('ellipse', { cx: c[0], cy: c[1], rx: 22, ry: 4.5, fill: '#2c5130' }, laguna);
      el('circle', { cx: c[0] + 16, cy: c[1] - 4, r: 2.4, fill: '#f5e9b8' }, laguna);
    });

    /* Ruinas */
    var ruinas = el('g', { transform: 'translate(742,448)' }, svg);
    [[-46, 0, 92, 12], [-38, -12, 76, 12], [-30, -24, 60, 12], [-22, -36, 44, 12], [-14, -48, 28, 12]].forEach(function (b) {
      el('rect', { x: b[0], y: b[1], width: b[2], height: b[3], fill: '#a39888', stroke: '#6f6558', 'stroke-width': 1 }, ruinas);
    });

    /* Peñón */
    el('path', { d: 'M884,356 C890,296 962,290 970,350 L970,372 L884,372 Z', fill: 'url(#roca)' }, svg);

    /* Templo y tesoro */
    var templo = el('g', { transform: 'translate(850,84)' }, svg);
    el('path', { d: 'M-95,128 C-90,40 90,28 100,128 Z', fill: 'url(#roca)' }, templo);
    el('rect', { x: -56, y: 62, width: 112, height: 6, fill: '#e6dccb' }, templo);
    el('path', { d: 'M-60,62 L0,34 L60,62 Z', fill: '#efe6d4', stroke: '#b9ae9a', 'stroke-width': 1 }, templo);
    [-46, -26, -6, 14, 34].forEach(function (x) {
      el('rect', { x: x, y: 68, width: 12, height: 46, fill: '#f2eadb', stroke: '#b9ae9a', 'stroke-width': 1 }, templo);
    });
    el('rect', { x: -56, y: 114, width: 112, height: 7, fill: '#e6dccb' }, templo);
    el('rect', { x: -4, y: 46, width: 8, height: 14, fill: '#9b2d20' }, templo);
    el('rect', { x: -9, y: 51, width: 18, height: 4, fill: '#9b2d20' }, templo);
    var cofre = el('g', { transform: 'translate(0,138)' }, templo);
    el('rect', { x: -24, y: -4, width: 48, height: 26, rx: 3, fill: '#8a5a24', stroke: '#4d300f', 'stroke-width': 2 }, cofre);
    el('path', { d: 'M-24,-4 Q0,-26 24,-4 Z', fill: '#d9a53a', stroke: '#4d300f', 'stroke-width': 2 }, cofre);
    el('rect', { x: -4, y: 2, width: 8, height: 10, fill: '#f6d36b' }, cofre);

    /* Vegetación (evita el camino y los elementos del paisaje) */
    var evitar = ruta.muestras.slice();
    var zonas = [[125, 270, 90], [250, 372, 40], [296, 428, 100], [742, 430, 60], [926, 340, 55], [850, 140, 120], [230, 160, 120], [668, 206, 40]];
    var plantas = el('g', null, svg);
    var intentos = 0, colocadas = 0;
    while (colocadas < 46 && intentos < 900) {
      intentos++;
      var x = 44 + rnd() * (W - 88), y = 214 + rnd() * 350;
      if (!lejos(x, y, evitar, 46)) continue;
      var ok = true;
      for (var z = 0; z < zonas.length; z++) {
        var dx = x - zonas[z][0], dy = y - zonas[z][1];
        if (dx * dx + dy * dy < zonas[z][2] * zonas[z][2]) { ok = false; break; }
      }
      if (!ok) continue;
      evitar.push([x, y]);
      if (rnd() > 0.38) palma(plantas, x, y, 0.8 + rnd() * 0.5, rnd);
      else arbusto(plantas, x, y, 0.8 + rnd() * 0.5, rnd);
      colocadas++;
    }

    /* Camino */
    el('path', { d: ruta.d, fill: 'none', stroke: '#8d6532', 'stroke-width': 36, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    el('path', { d: ruta.d, fill: 'none', stroke: '#dfc08a', 'stroke-width': 28, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    el('path', { d: ruta.d, fill: 'none', stroke: '#fbf0d2', 'stroke-width': 1.8, 'stroke-dasharray': '7 7', 'stroke-linecap': 'round' }, svg);

    /* Escaleras */
    casillas.forEach(function (c) {
      if (c.tipo === 'escalera' && Number(c.destino) > 0) escalera(svg, PUNTOS[c.id], PUNTOS[Number(c.destino)]);
    });

    /* Casillas */
    var claveNum = 0;
    var capaCasillas = el('g', null, svg);
    casillas.forEach(function (c) {
      var p = PUNTOS[c.id];
      var meta = c.id === 20;
      var grad = meta ? 't-meta' : (c.tipo === 'trampa' ? 't-trampa' : (c.tipo === 'escalera' ? 't-escalera' : 't-clave'));
      var borde = meta ? '#9b2d20' : (c.tipo === 'trampa' ? '#7b2d1b' : (c.tipo === 'escalera' ? '#2f6b3a' : '#7a4a22'));
      var etiqueta;
      if (meta) etiqueta = 'META';
      else if (c.tipo === 'trampa') etiqueta = 'TRAMPA';
      else if (c.tipo === 'escalera') etiqueta = 'ESCALERA';
      else { claveNum++; etiqueta = 'HV ' + claveNum; }
      var g = el('g', { class: 'casilla casilla-' + c.tipo, 'data-id': c.id }, capaCasillas);
      var r = meta ? 21 : 17;
      el('circle', { cx: p[0], cy: p[1], r: r, fill: 'url(#' + grad + ')', stroke: borde, 'stroke-width': 2.4, filter: 'url(#sombra)' }, g);
      if (meta) {
        el('line', { x1: p[0] - 9, y1: p[1] - 9, x2: p[0] + 9, y2: p[1] + 9, stroke: '#a3281c', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
        el('line', { x1: p[0] + 9, y1: p[1] - 9, x2: p[0] - 9, y2: p[1] + 9, stroke: '#a3281c', 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
      } else {
        texto(g, String(c.id), { x: p[0], y: p[1] + 5, 'text-anchor': 'middle', class: 'num-casilla' });
      }
      var ancho = etiqueta.length * 6.2 + 12;
      el('rect', { x: p[0] - ancho / 2, y: p[1] - r - 17, width: ancho, height: 13, rx: 3, class: 'etiqueta-fondo etiqueta-' + c.tipo }, g);
      texto(g, etiqueta, { x: p[0], y: p[1] - r - 7, 'text-anchor': 'middle', class: 'etiqueta-texto' });
    });

    /* Inicio: puerto */
    var puerto = el('g', null, svg);
    el('circle', { cx: PUNTOS[0][0], cy: PUNTOS[0][1], r: 17, fill: 'url(#t-clave)', stroke: '#7a4a22', 'stroke-width': 2.4, filter: 'url(#sombra)' }, puerto);
    el('path', { d: 'M' + (PUNTOS[0][0] - 5) + ',' + (PUNTOS[0][1] - 8) + ' L' + (PUNTOS[0][0] + 8) + ',' + PUNTOS[0][1] + ' L' + (PUNTOS[0][0] - 5) + ',' + (PUNTOS[0][1] + 8) + ' Z', fill: '#7a4a22' }, puerto);
    var barco = el('g', { transform: 'translate(46,518)' }, puerto);
    el('path', { d: 'M-24,0 L24,0 L16,12 L-16,12 Z', fill: '#e8dcc2', stroke: '#7a5a2e', 'stroke-width': 1.5 }, barco);
    el('line', { x1: 0, y1: 0, x2: 0, y2: -34, stroke: '#6b4a2a', 'stroke-width': 2 }, barco);
    el('path', { d: 'M2,-32 L22,-6 L2,-6 Z', fill: '#f6f0e0', stroke: '#9a8a6a', 'stroke-width': 1 }, barco);

    /* Nombres de lugares */
    var lugares = [
      ['PUERTO DE INICIO', 98, 556], ['CASCADA DE LAS MARIPOSAS', 126, 372], ['ALDEA DE LOS NATIVOS', 270, 398],
      ['PANTANO DE LOS COCODRILOS', 296, 456], ['RUINAS ANTIGUAS', 742, 466], ['PEÑÓN DEL VIGÍA', 928, 392],
      ['EL TESORO DE LA RESIDENCIA', 842, 250]
    ];
    lugares.forEach(function (l) { texto(svg, l[0], { x: l[1], y: l[2], 'text-anchor': 'middle', class: 'lugar' }); });

    /* Rótulo */
    el('rect', { x: 340, y: 40, width: 320, height: 62, fill: '#f3e5bf', stroke: '#8b6a38', 'stroke-width': 2 }, svg);
    el('rect', { x: 346, y: 46, width: 308, height: 50, fill: 'none', stroke: '#8b6a38', 'stroke-width': 1 }, svg);
    texto(svg, ((titulos && titulos.titulo) || 'Mapa del Tesoro').toUpperCase(), { x: 500, y: 71, 'text-anchor': 'middle', class: 'rotulo-titulo' });
    texto(svg, ((titulos && titulos.subtitulo) || 'Ruta hacia la residencia médica').toUpperCase(), { x: 500, y: 88, 'text-anchor': 'middle', class: 'rotulo-subtitulo' });

    /* Capas dinámicas */
    var capaResalte = el('g', { class: 'capa-resalte' }, svg);
    var capaFantasma = el('g', { class: 'capa-fantasma' }, svg);
    var capaFichas = el('g', { class: 'capa-fichas' }, svg);
    var fichas = {};

    function ficha(n, nombre) {
      if (fichas[n]) {
        fichas[n].texto.textContent = (nombre || '?').charAt(0).toUpperCase();
        return fichas[n];
      }
      var g = el('g', { class: 'peon' }, capaFichas);
      var inner = el('g', null, g);
      el('circle', { r: 11, fill: COLORES[n % COLORES.length], stroke: '#fff', 'stroke-width': 2.2, filter: 'url(#sombra)' }, inner);
      var t = texto(inner, (nombre || '?').charAt(0).toUpperCase(), { x: 0, y: 4, 'text-anchor': 'middle', class: 'peon-letra' });
      fichas[n] = { g: g, texto: t };
      return fichas[n];
    }

    function ranura(indice, total) {
      if (total === 1) return [15, -15];
      var ang = (-70 + indice * (360 / total)) * Math.PI / 180;
      return [Math.cos(ang) * 24, Math.sin(ang) * 24];
    }

    function actualizar(estado) {
      if (!estado) return;
      // Agrupa por casilla para repartir las fichas alrededor del número
      var porCasilla = {};
      estado.jugadores.forEach(function (j) {
        if (j.salio) return;
        (porCasilla[j.pos] = porCasilla[j.pos] || []).push(j);
      });
      estado.jugadores.forEach(function (j) {
        var f = ficha(j.n, j.nombre);
        if (j.salio) { f.g.style.display = 'none'; return; }
        f.g.style.display = '';
        var grupo = porCasilla[j.pos];
        var idx = grupo.indexOf(j);
        var o = ranura(idx, grupo.length);
        var p = PUNTOS[j.pos];
        f.g.style.transform = 'translate(' + (p[0] + o[0]) + 'px,' + (p[1] + o[1]) + 'px)';
        f.g.classList.toggle('peon-turno', estado.fase === 'juego' && estado.turno === j.n);
      });

      // Casilla de la tarjeta activa
      capaResalte.innerHTML = '';
      capaFantasma.innerHTML = '';
      if (estado.fase === 'juego' && estado.tirada && (estado.paso === 'carta' || estado.paso === 'resultado')) {
        var d = PUNTOS[estado.tirada.destino];
        el('circle', { cx: d[0], cy: d[1], r: 26, class: 'resalte' }, capaResalte);
        if (estado.paso === 'carta') {
          var gh = el('g', { transform: 'translate(' + (d[0] + 15) + ',' + (d[1] - 15) + ')', class: 'fantasma' }, capaFantasma);
          el('circle', { r: 11, fill: COLORES[estado.turno % COLORES.length], stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '3 2' }, gh);
        }
      }
    }

    return { actualizar: actualizar, svg: svg };
  }

  return { crear: crear, COLORES: COLORES, PUNTOS: PUNTOS };
})();
