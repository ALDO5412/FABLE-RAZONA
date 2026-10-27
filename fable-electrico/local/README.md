# FABLE ELÉCTRICO — aplicación sin secretos
Abra `index.html` en un navegador moderno, o sirva este directorio como archivos estáticos. No requiere API, Cloudflare, autenticación, base de datos ni instalación de dependencias.

**Alcance:** fichas jurídicas manuales, exportación e importación JSON. La información permanece solo en memoria de la pestaña hasta exportarla. Al cerrar o recargar se pierde lo no exportado. No hay análisis automático ni consulta a fuentes normativas.

**Aislamiento:** CSP con `connect-src 'none'`, sin almacenamiento persistente, sin scripts externos y sin enlaces a RAZONA. La exportación genera un archivo JSON **sin cifrar**: resguárdelo adecuadamente. Para asuntos reales o reservados, utilice un dispositivo administrado y controles físicos adecuados; la ausencia de secretos no equivale a seguridad de datos.

**Verificación:** abrir la página, crear ficha sintética, exportar, borrar, importar y confirmar que no existan solicitudes de red en el panel del navegador. Esta comprobación debe ejecutarse antes de uso real.
