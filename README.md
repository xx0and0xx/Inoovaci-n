# Mapa del Tesoro: ruta hacia la residencia médica

Juego de mesa virtual para hasta 7 jugadores. Cada jugador entra desde su propio dispositivo y la sesión se comunica por una llamada de Meet. Se lanza el dado, se avanza por 20 casillas y cada casilla plantea una pregunta sobre la hoja de vida (formato ATS). El jugador que cae en la casilla muestra su documento en la llamada y los demás votan si cumple o no.

- Front-end estático (HTML, CSS y JavaScript sin dependencias), publicado con GitHub Pages.
- Base de datos: Google Sheets, conectada mediante una aplicación web de Google Apps Script.

## Reglas

1. En su turno, el jugador lanza el dado y avanza. El máximo es la casilla 20.
2. Todos ven la tarjeta de la casilla. El jugador muestra su hoja de vida en la llamada y demuestra cada criterio.
3. Los demás jugadores votan "Cumple" o "No cumple". Decide la mayoría estricta; el empate cuenta como "No cumple". El anfitrión (o el árbitro designado) puede forzar el resultado.
4. Si cumple: se queda en la casilla, suma la clave y las escaleras lo hacen subir a su destino (7 a 13, 15 a 19).
5. Si no cumple: pierde el turno y vuelve a la casilla donde estaba para tirar de nuevo.
6. Quien llega primero a la casilla 20 y supera la prueba final gana. Al terminar se muestra el ranking y una lista personal de criterios pendientes.

## Base de datos en Google Sheets

Hoja: [Mapa del Tesoro - Base de datos](https://docs.google.com/spreadsheets/d/1K0F0IkQ-u1iyQdfbHMWwyDslZP-vb-8e6GpyLHt4eng/edit)

| Pestaña | Contenido |
|---|---|
| Casillas | Las 20 tarjetas: id, tipo (clave, trampa, escalera), fase, titulo, pregunta, nota, criterios (separados por `|`), solucion, destino (solo escaleras). |
| Config | Título y subtítulo del juego. |
| Partidas | Estado guardado de cada sala (lo escribe el script). |
| Registro | Historial de resultados por casilla (lo escribe el script). |

Puedes editar los textos de la pestaña Casillas cuando quieras. No agregues ni borres filas: el tablero tiene 20 casillas. Después de editar, abre el menú **Mapa del Tesoro > Refrescar contenido** en el script, o espera 10 minutos a que caduque la caché.

## Puesta en marcha

### 1. Publicar el backend (Google Apps Script)

1. Abre la hoja de Google Sheets de arriba.
2. Ve a **Extensiones > Apps Script**.
3. Crea cuatro archivos con el contenido de la carpeta `apps-script/` de este repositorio: `Code.gs`, `Motor.gs`, `Servidor.gs` y `appsscript.json` (en Configuración del proyecto activa "Mostrar el archivo de manifiesto appsscript.json").
4. Pulsa **Implementar > Nueva implementación > Aplicación web**, con estas opciones:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
5. Autoriza los permisos y copia la URL que termina en `/exec`.

### 2. Conectar el front-end

Edita `js/config.js` y pega la URL:

```js
window.CONFIG = {
  API_URL: 'https://script.google.com/macros/s/XXXXXXXX/exec',
  INTERVALO_SONDEO_MS: 2000
};
```

### 3. Desplegar en GitHub Pages

1. Sube los cambios a la rama `main`.
2. En el repositorio ve a **Settings > Pages**.
3. En "Build and deployment" elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`.
4. La página queda en `https://xx0and0xx.github.io/inoovaci-n/`.

### 4. Jugar

1. El anfitrión abre la página, crea la sala y comparte el código en el chat de Meet.
2. Cada jugador entra con el código y su nombre (máximo 7).
3. El anfitrión inicia la partida.

## Pruebas y desarrollo local

```bash
node --test test/juego.test.js     # pruebas del motor y del servidor
node dev/servidor.js 8080          # servidor local con API simulada
# abrir http://localhost:8080/?api=/api
```

Sin `API_URL` el juego funciona en modo de ensayo: las salas viven en el navegador y se simulan varios jugadores abriendo varias pestañas.

Si modificas `js/motor.js` o `js/servidor.js`, copia los cambios al script de Google (una prueba verifica que sean idénticos):

```bash
cp js/motor.js apps-script/Motor.gs && cp js/servidor.js apps-script/Servidor.gs
```

## Estructura

```
index.html, css/, js/     Front-end
datos/                    Copia de las casillas (JSON y CSV)
apps-script/              Backend para Google Apps Script
dev/                      Servidor local de pruebas
test/                     Pruebas automáticas
```
