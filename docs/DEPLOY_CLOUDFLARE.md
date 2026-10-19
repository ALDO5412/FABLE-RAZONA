# Despliegue seguro de FABLE RAZONA

Estado: preproducción. Sin expedientes reales.

1. En Cloudflare Workers & Pages, conectar el repositorio privado `ALDO5412/FABLE-RAZONA`.
2. Configurar como Worker, usar rama `main` y comando de despliegue `npx wrangler deploy` si el asistente lo requiere.
3. No habilitar almacenamiento ni importación de archivos todavía.
4. Configurar **Cloudflare Zero Trust → Access → Applications**, restringiendo acceso a la identidad del Fiscal Instructor y aplicando MFA.
5. Definir variables `ACCESS_TEAM_DOMAIN` (subdominio *.cloudflareaccess.com) y `ACCESS_AUD` (audiencia del Access Application).
6. El backend valida criptográficamente el JWT Access en cada ruta protegida. Si falta una variable, se rechaza el acceso.
7. No copiar `DEEPSEEK_API_KEY` desde Floot. Cuando proceda, conectar una credencial **independiente** como secreto cifrado de Cloudflare; el endpoint de análisis permanece deshabilitado.
8. Tras desplegar, verificar que `/api/health` indique `readyForCases: false` y que `/api/cases` responda 401 sin credenciales. No cargar documentos reservados hasta incorporar controles de datos, auditoría y pruebas de aislamiento.
9. La página raíz solo expone un mensaje estático de preparación, no contenidos del sumario.

Advertencia: el Worker en esta fase es un esqueleto técnico, **no sustituye** al runtime canónico FABLE v4.1.2 ni reproduce todavía todas sus funciones y pruebas.
