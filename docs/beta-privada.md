# Entorno de pruebas de LexiNorma CR

## Verificación automática

Usá Node.js 24 y ejecutá desde la raíz:

```sh
npm ci
npm test
npm run test:beta
npm run build
```

La prueba beta arranca Express contra PostgreSQL aislado en memoria mediante PGlite. Aplica todos los scripts de `backend/db` por nombre, prepara cuentas ficticias y verifica los permisos de creación, el almacenamiento privado de PDFs, la revisión manual, los intervalos de vigencia y las citas de Rayos X. Corre sin credenciales de Supabase. El [workflow de GitHub Actions](../.github/workflows/beta-ci.yml) ejecuta estos mismos comandos en cada pull request.

## Prueba manual con React y Express

1. Prepará un proyecto de Supabase exclusivo para pruebas. Aplicá los scripts SQL en este orden desde su editor SQL. [Guía de migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations).

   `001_cuentas` → `002_expedientes` → `002b_tablas_sistema` → `003_documentos_demo` → `004_operacion_agentes` → `005_fuente_validacion` → `006_automatizaciones` → `007_contrato_demo` → `008_gobernanza_usuario` → `009_indices_y_constraints` → `010_contratos_pdf`.

   Los scripts `003` y `007` agregan datos a expedientes de demo existentes. En una base vacía, ejecutalos otra vez después de crear los expedientes. El script `010` crea el almacenamiento privado del PDF original.
2. Cargá las variables en la terminal de Express o en su `backend/.env` local. Si ya usás ese archivo para otro ambiente, definí los valores de prueba en una terminal separada.

   | Variable | Valor de prueba |
   | --- | --- |
   | `DATABASE_URL` | URI del PostgreSQL de pruebas con TLS. |
   | `DATABASE_CA_FILE` | Ruta al certificado raíz si lo requiere la conexión. |
   | `JWT_SECRET` | Secreto exclusivo de este entorno, de al menos 32 bytes. Podés generarlo con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. |
   | `HOST`, `PORT`, `APP_ORIGIN` | `127.0.0.1`, `3000`, `http://127.0.0.1:5173`. Si cambiás el puerto, usá el mismo `PORT` en la terminal de Vite para su proxy. |
   | `COOKIE_SECURE` | `false` para HTTP en localhost. |
   | `LEXI_DEMO_PROVIDERS`, `AI_PROVIDER` | `true`, `local`. Dejá vacías las credenciales de correo y automatización y sus URLs externas. |

   Las credenciales se quedan en variables locales o en el archivo ignorado por Git.
3. Arrancá Express con `npm run dev:backend` y React con `npm run dev:frontend` en terminales separadas. Abrí `http://127.0.0.1:5173/registro` y registrá dos clientes con nombres y correos ficticios. En la terminal configurada para la base de pruebas, definí `DEMO_STAFF_PASSWORD` y ejecutá `cd backend` seguido de `node --env-file-if-exists=.env scripts/demo5.js` para preparar el Administrador y el Colaborador.
4. Como Administrador, creá `DEMO-001` y asignalo al primer cliente y al Colaborador. Volvé a ejecutar `007_contrato_demo.sql` para agregar el historial inicial. Como Colaborador, subí el [PDF escaneado](../output/pdf/contrato-demo-001-escaneado.pdf) y publicá la revisión manual de la cláusula 4, página 1. Como primer cliente, consultá los 45 días de preaviso desde la fecha de la nueva versión y abrí la cita en Rayos X. Como segundo cliente, intentá abrir la misma URL de cita y comprobá el rechazo `404` de Express.

## Pruebas detrás de HTTPS

Compilá con `npm ci` y `npm run build`. En el servicio de pruebas, iniciá Express con `npm run start --workspace backend` y configurá:

| Variable | Valor |
| --- | --- |
| `SERVE_WEB` | `true` para servir React compilado y la API desde Express. |
| `APP_ORIGIN` | Origen HTTPS público del ambiente, por ejemplo `https://beta.example.test`, sin barra final. |
| `COOKIE_SECURE` | `true` cuando el proxy entrega HTTPS al navegador. |
| `HOST`, `PORT` | Dirección y puerto internos del servicio. Si el proxy está en la misma máquina, mantené Express en `127.0.0.1`. |

Configurá el proxy HTTPS para reenviar todas las rutas a Express. Conservá la base, el secreto de sesión y el modo de proveedores del entorno de pruebas. Verificá `/api/health`, abrí `/login` directamente y repetí el recorrido manual.
