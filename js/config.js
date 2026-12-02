/*
 * Configuración del juego.
 *
 * API_URL: dirección de la aplicación web de Google Apps Script (termina en /exec).
 * Se obtiene al implementar el script en tu hoja de Google Sheets (ver README.md).
 *
 * Mientras API_URL esté vacío, el juego funciona en "modo de ensayo": las salas viven en
 * el navegador y se pueden probar abriendo varias pestañas del mismo navegador.
 * También puedes probar otra API sin editar este archivo con ?api=URL en la dirección.
 */
window.CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbwZ9q4kN5wZzKOtO4oUxayi7qvYjbPhsJSIOzwNJbklaozoOj-HUm9L67QUhfLWnF8Iqw/exec',
  INTERVALO_SONDEO_MS: 2000
};
