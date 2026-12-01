// Servidor de desarrollo: sirve el juego y simula la API de Apps Script en /api.
// Uso: node dev/servidor.js [puerto]   y abrir http://localhost:8080/?api=/api
const http = require('http');
const fs = require('fs');
const path = require('path');
const Servidor = require('../js/servidor.js');
const { crearAlmacen } = require('./almacen-memoria.js');

const raiz = path.join(__dirname, '..');
const puerto = Number(process.argv[2]) || 8080;
const alm = crearAlmacen();
const srv = Servidor.crear(alm);

const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png'
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api') {
    const salida = srv.atender(Object.fromEntries(url.searchParams));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(salida));
    return;
  }
  let ruta = path.normalize(path.join(raiz, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
  if (!ruta.startsWith(raiz) || ruta.includes(`${path.sep}.git${path.sep}`)) { res.writeHead(403); res.end(); return; }
  fs.readFile(ruta, (err, datos) => {
    if (err) { res.writeHead(404); res.end('No encontrado'); return; }
    res.writeHead(200, { 'Content-Type': tipos[path.extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(datos);
  });
}).listen(puerto, () => console.log(`Juego en http://localhost:${puerto}/?api=/api`));
