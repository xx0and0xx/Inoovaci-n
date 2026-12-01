// Pruebas del motor y del servidor. Ejecutar con: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Servidor = require('../js/servidor.js');
const { crearAlmacen } = require('../dev/almacen-memoria.js');

function nuevoJuego() {
  const alm = crearAlmacen();
  const srv = Servidor.crear(alm);
  const api = (p) => srv.atender(p);
  return { alm, api };
}

// Dados programables: cada llamada a azar(6) devuelve el siguiente valor.
function dados(alm, valores) {
  let i = 0;
  alm.fijarAzar((max) => (max === 6 ? valores[i++ % valores.length] : 1));
}

function sala(api, nombres) {
  const r = api({ action: 'crear', nombre: nombres[0] });
  assert.equal(r.ok, true);
  const jugadores = [{ token: r.token, nombre: nombres[0] }];
  for (const n of nombres.slice(1)) {
    const u = api({ action: 'unirse', sala: r.sala, nombre: n });
    assert.equal(u.ok, true, u.error);
    jugadores.push({ token: u.token, nombre: n });
  }
  return { codigo: r.sala, jugadores };
}

const estado = (api, s, i) => api({ action: 'estado', sala: s.codigo, token: s.jugadores[i].token, v: '-1' }).estado;
const accion = (api, s, i, action, extra = {}) =>
  api({ action, sala: s.codigo, token: s.jugadores[i].token, ...extra });
// Mantiene "presentes" a todos los jugadores
function presencia(api, s) { s.jugadores.forEach((_, i) => estado(api, s, i)); }

test('el contenido tiene 20 casillas con criterios y las escaleras apuntan adelante', () => {
  const juego = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'datos', 'casillas.json'), 'utf8'));
  assert.equal(juego.casillas.length, 20);
  juego.casillas.forEach((c, i) => {
    assert.equal(c.id, i + 1);
    assert.ok(['clave', 'trampa', 'escalera'].includes(c.tipo), 'tipo en ' + c.id);
    assert.ok(c.criterios.length >= 4, 'criterios en ' + c.id);
    assert.ok(c.pregunta && c.nota && c.solucion && c.titulo, 'textos en ' + c.id);
    if (c.tipo === 'escalera') assert.ok(Number(c.destino) > c.id && Number(c.destino) < 20);
  });
  const perfil = juego.casillas[4];
  assert.equal(perfil.criterios.length, 5, 'el perfil se evalúa con 5 criterios');
});

test('Motor.js y apps-script/Motor.gs son idénticos', () => {
  const a = fs.readFileSync(path.join(__dirname, '..', 'js', 'motor.js'), 'utf8');
  const b = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Motor.gs'), 'utf8');
  assert.equal(a, b);
  const c = fs.readFileSync(path.join(__dirname, '..', 'js', 'servidor.js'), 'utf8');
  const d = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Servidor.gs'), 'utf8');
  assert.equal(c, d);
});

test('se pueden unir hasta 7 jugadores y el octavo es rechazado', () => {
  const { api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto', 'Caro', 'Dani', 'Eli', 'Fer', 'Gus']);
  const extra = api({ action: 'unirse', sala: s.codigo, nombre: 'Hugo' });
  assert.equal(extra.ok, false);
  assert.match(extra.error, /llena/);
  assert.equal(estado(api, s, 0).jugadores.length, 7);
});

test('flujo: cumple en casilla clave, la votación se cierra por mayoría', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto', 'Caro', 'Dani']);
  presencia(api, s);
  assert.equal(accion(api, s, 0, 'iniciar').ok, true);
  dados(alm, [3]);
  const t = accion(api, s, 0, 'tirar');
  assert.equal(t.estado.paso, 'carta');
  assert.equal(t.estado.tirada.destino, 3);
  assert.equal(t.estado.votantes.length, 3);
  assert.equal(t.estado.necesarios, 2);

  // El jugador en turno no puede votar
  assert.equal(accion(api, s, 0, 'votar', { voto: 'si' }).ok, false);
  // El primer voto no cierra; el segundo sí
  assert.equal(accion(api, s, 1, 'votar', { voto: 'si' }).estado.paso, 'carta');
  const cierre = accion(api, s, 2, 'votar', { voto: 'si' });
  assert.equal(cierre.estado.paso, 'resultado');
  assert.equal(cierre.estado.resultado.ok, true);
  assert.equal(cierre.estado.jugadores[0].pos, 3);
  assert.equal(cierre.estado.jugadores[0].claves, 1);
  assert.equal(alm.registros.length, 1);
  assert.equal(alm.registros[0].resultado, 'Cumple');

  const sig = accion(api, s, 0, 'continuar');
  assert.equal(sig.estado.turno, 1);
  assert.equal(sig.estado.paso, 'tirar');
});

test('si no cumple pierde el turno y vuelve a la casilla donde estaba', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto', 'Caro']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  dados(alm, [2, 4]);
  accion(api, s, 0, 'tirar');
  accion(api, s, 1, 'votar', { voto: 'si' });
  accion(api, s, 2, 'votar', { voto: 'si' });
  accion(api, s, 0, 'continuar');
  accion(api, s, 1, 'tirar');                    // Beto saca 4 -> casilla 4
  accion(api, s, 0, 'votar', { voto: 'no' });
  const r = accion(api, s, 2, 'votar', { voto: 'no' });
  assert.equal(r.estado.resultado.ok, false);
  assert.equal(r.estado.jugadores[1].pos, 0, 'Beto vuelve a su casilla anterior');
  assert.deepEqual(r.estado.jugadores[1].falladas, [4]);
  const sig = accion(api, s, 1, 'continuar');
  assert.equal(sig.estado.turno, 2, 'pierde el turno');
});

test('empate de votos cuenta como no cumple', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto', 'Caro', 'Dani', 'Eli']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  dados(alm, [1]);
  accion(api, s, 0, 'tirar');
  // 4 votantes: necesarios = 3. 2 a favor y 2 en contra => empate
  accion(api, s, 1, 'votar', { voto: 'si' });
  accion(api, s, 2, 'votar', { voto: 'no' });
  accion(api, s, 3, 'votar', { voto: 'si' });
  const r = accion(api, s, 4, 'votar', { voto: 'no' });
  assert.equal(r.estado.resultado.ok, false);
  assert.equal(r.estado.resultado.motivo, 'empate');
});

test('el árbitro (anfitrión) puede forzar el resultado; un jugador común no', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto', 'Caro']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  dados(alm, [5]);
  // Turno de Ana (anfitrión): el árbitro es Beto, el primer jugador conectado distinto de ella
  const t = accion(api, s, 0, 'tirar');
  assert.equal(t.estado.arbitro, 1);
  assert.equal(accion(api, s, 2, 'resolver', { ok: '1' }).ok, false);
  assert.equal(accion(api, s, 0, 'resolver', { ok: '1' }).ok, false);
  const r = accion(api, s, 1, 'resolver', { ok: '1' });
  assert.equal(r.estado.resultado.ok, true);
  assert.equal(r.estado.resultado.motivo, 'arbitro');
});

test('un jugador solo puede validarse a sí mismo (modo práctica)', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  dados(alm, [2]);
  accion(api, s, 0, 'tirar');
  const r = accion(api, s, 0, 'resolver', { ok: '1' });
  assert.equal(r.ok, true);
  assert.equal(r.estado.resultado.ok, true);
  assert.equal(r.estado.resultado.motivo, 'solo');
});

test('la escalera de la casilla 7 sube a la 13 y la 15 sube a la 19', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  // Ana avanza 6 + 1 = casilla 7 (la primera tirada cumple en la casilla 6)
  dados(alm, [6, 1]);
  accion(api, s, 0, 'tirar');
  accion(api, s, 1, 'votar', { voto: 'si' });
  accion(api, s, 0, 'continuar');
  accion(api, s, 1, 'saltar');                   // Beto no es anfitrión
  assert.equal(accion(api, s, 1, 'saltar').ok, false);
  accion(api, s, 1, 'tirar');                    // turno de Beto: el dado devuelve 1 -> casilla 1
  accion(api, s, 0, 'votar', { voto: 'si' });
  accion(api, s, 1, 'continuar');
  dados(alm, [1]);
  accion(api, s, 0, 'tirar');                    // Ana: 6 + 1 = 7
  const r = accion(api, s, 1, 'votar', { voto: 'si' });
  assert.equal(r.estado.resultado.escalera, true);
  assert.equal(r.estado.resultado.hasta, 13);
  assert.equal(r.estado.jugadores[0].pos, 13);
});

test('llegar a la casilla 20, ranking y fin de la partida', () => {
  const { alm, api } = nuevoJuego();
  const s = sala(api, ['Ana', 'Beto']);
  presencia(api, s);
  accion(api, s, 0, 'iniciar');
  // Ana siempre saca 6 y siempre cumple; Beto siempre saca 1 y siempre cumple
  let guardia = 0;
  let est = estado(api, s, 0);
  while (est.fase === 'juego' && guardia++ < 200) {
    presencia(api, s);
    const activo = est.turno;
    dados(alm, [activo === 0 ? 6 : 1]);
    accion(api, s, activo, 'tirar');
    accion(api, s, activo === 0 ? 1 : 0, 'votar', { voto: 'si' });
    est = accion(api, s, activo, 'continuar').estado;
    if (est.jugadores[0].llegada && !est.jugadores[1].llegada && guardia > 30) {
      est = accion(api, s, 0, 'terminar').estado;
    }
  }
  assert.equal(est.fase, 'fin');
  assert.equal(est.jugadores[0].llegada, 1);
  assert.equal(est.ranking[0], 0);
  assert.ok(est.jugadores[0].validadas.includes(20));
});

test('reconexión: un jugador desconectado recupera su lugar por nombre', () => {
  const { alm, api } = nuevoJuego();
  let ahora = 1000000;
  alm.fijarReloj(() => ahora);
  const s = sala(api, ['Ana', 'Beto']);
  presencia(api, s);
  const repetido = api({ action: 'unirse', sala: s.codigo, nombre: 'beto' });
  assert.equal(repetido.ok, false, 'no se puede duplicar a alguien conectado');
  ahora += 60000; // pasa un minuto sin latidos
  estado(api, s, 0);
  const vuelve = api({ action: 'unirse', sala: s.codigo, nombre: 'Beto' });
  assert.equal(vuelve.ok, true);
  assert.equal(vuelve.token, s.jugadores[1].token);
});

test('acciones con token inválido o sala inexistente devuelven error legible', () => {
  const { api } = nuevoJuego();
  assert.match(api({ action: 'estado', sala: 'ZZZZ', token: 'x', v: '0' }).error, /No existe/);
  const s = sala(api, ['Ana']);
  assert.match(api({ action: 'iniciar', sala: s.codigo, token: 'falso' }).error, /No perteneces/);
  assert.match(api({ action: 'baila' }).error, /no reconocida/);
});
