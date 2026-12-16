# LexiNorma CR

Copiloto jurídico para cooperativas y bufetes costarricenses. Express usa la base PostgreSQL del proyecto Supabase `mwheuzdolvnopiadeijq` y conserva la autenticación propia con bcrypt y JWT.

La portada pública está en `http://127.0.0.1:5173/`. Desde ahí, **Iniciar sesión** abre `/login`. El área privada empieza en `/panel` y requiere una sesión válida.

Usá **Claro** u **Oscuro** en el encabezado. La preferencia se guarda en el navegador y se comparte entre la portada, el acceso y el panel. **Rayos X** está disponible desde las citas de los expedientes autorizados.

Para una instalación institucional, configurá una base Supabase separada, aplicá las migraciones y aprovisioná las cuentas autorizadas. Usá `NODE_ENV=production`, `LEXI_DEMO_PROVIDERS=false`, un origen HTTPS y `COOKIE_SECURE=true`. Hacienda ofrece el tipo de cambio público sin clave; las respuestas generativas requieren una clave de Gemini, OpenAI o DeepSeek, y el correo real requiere configurar un proveedor. Las cuentas y expedientes de ejemplo corresponden al entorno de pruebas.

En producción, Express valida esas opciones de sesión y comprueba la conexión a PostgreSQL antes de escuchar. `GET /api/health` comprueba que Express esté en ejecución; `GET /api/health/ready` comprueba además PostgreSQL y devuelve `503` si la base no responde. La respuesta de readiness no expone detalles de conexión.

Este repositorio contiene un prototipo funcional de LexiNorma CR. Incluye rutas protegidas, datos ficticios de prueba y conectores cuya operación real depende de las credenciales y servicios del entorno; todavía no es un despliegue institucional listo para producción. El estado y los criterios usados para estimar el avance están en [docs/estado-del-proyecto.md](docs/estado-del-proyecto.md).

Para usar DeepSeek, configurá `AI_PROVIDER=deepseek` y `DEEPSEEK_API_KEY` en `backend/.env`. Dejá `AI_MODEL` vacío para usar `deepseek-flash` y reiniciá Express. El backend limita DeepSeek a 768 tokens de salida por consulta y a 30 intentos diarios por proceso (hora de Costa Rica). Ajustá `DEEPSEEK_DAILY_REQUEST_LIMIT` o usá `0` para pausar las llamadas y conservar las funciones locales. El contador se reinicia al reiniciar Express y cada instancia tiene su propio contador. El costo también depende del texto de entrada y del modelo.

## Configuración local en Windows

Desde PowerShell, en la raíz del proyecto, con Node.js 22.13 o posterior:

```powershell
npm.cmd ci
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
notepad backend/.env
```

1. Abrí el [panel de conexión del proyecto](https://supabase.com/dashboard/project/mwheuzdolvnopiadeijq?showConnect=true) y copiá la URI PostgreSQL. Para una red IPv4, elegí **Session pooler** (puerto 5432). [Guía de conexión de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres).
2. Sustituí el marcador de contraseña de la URI por la contraseña de la base y guardala como `DATABASE_URL='postgresql://…'` en `backend/.env`. Codificá los caracteres reservados de la contraseña para una URI, por ejemplo `@` como `%40`. La URL completa se queda en ese archivo ignorado por Git.
3. Si `JWT_SECRET` está vacío, generá un valor con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` y guardalo en el mismo archivo. Express verifica TLS; para hosts de Supabase usa el certificado raíz oficial incluido en `backend/certs/prod-ca-2021.crt`. En otro proveedor, podés indicar el certificado con `DATABASE_CA_FILE`. [Configuración TLS de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres#connecting-with-ssl).
4. Si cambiás `PORT` en `backend/.env`, copiá solo el puerto a `.env` en la raíz para que el proxy de Vite use el mismo valor.

## Despliegue gratuito en Render

El archivo `render.yaml` configura un único servicio Node.js gratuito: compila React/Vite y luego Express sirve `frontend/dist` y la API desde el mismo origen. Los datos y documentos permanecen en Supabase; Render no crea otra base ni guarda los archivos en su disco efímero.

1. Subí este repositorio a GitHub y abrí el [panel de Render](https://dashboard.render.com/).
2. Elegí **New → Blueprint**, conectá el repositorio `krishna7867s/lexiNorma-CR` y seleccioná la rama `main`. Render leerá `render.yaml`; conservá el plan **Free**.
3. Cuando Render solicite `DATABASE_URL`, pegá la URI PostgreSQL de **Session pooler** de Supabase en el formulario privado. No la pongás en `render.yaml`, en GitHub ni en el chat. Render genera `JWT_SECRET` automáticamente. El backend usa la CA pública incluida en el repositorio y valida el certificado del servidor.
4. Creá el Blueprint y esperá a que termine el primer despliegue. Abrí la URL `https://<nombre-del-servicio>.onrender.com`; comprobá también `/api/health/ready`.

El origen público se toma automáticamente de `RENDER_EXTERNAL_URL`; si después configurás un dominio propio, definí `APP_ORIGIN` con su origen HTTPS exacto en Render. El servicio gratuito se suspende tras 15 minutos sin tráfico y puede tardar en despertar. Es adecuado para presentar o probar, no para operación institucional. Revisá en Supabase que la URI y el usuario de base tengan permisos para las consultas actuales. Si el servicio queda en `Deploy failed`, revisá **Logs** antes de compartir el mensaje y ocultá URI, contraseña y secretos.

La app usa PostgreSQL en Supabase. Para levantar una base nueva desde cero, ejecutá en orden los scripts numerados de [`backend/db/`](backend/db/). Las migraciones `031` y `032` corresponden a correcciones del catálogo normativo y al registro idempotente de importaciones desde Drive. Las migraciones `035` y `036` crean el almacenamiento privado para el tipo de cambio público de Hacienda y cierran la lectura directa del catálogo normativo mediante las claves públicas de Supabase. La `037` registra los restablecimientos de credenciales de demo en las bitácoras; la `038` agrega índices a claves foráneas que no los tenían. El diagrama entidad-relación y diccionario de datos están en [docs/base-de-datos.md](docs/base-de-datos.md), y la ficha técnica de agentes, APIs y n8n en [docs/agentes-y-apis.md](docs/agentes-y-apis.md).

## Generador de comunicados (RF-15, HU-15, RF-33)

Entrá como Colaborador o Administrador y abrí **Agentes → Generador de comunicados**. Escribí el tema, la audiencia y el contexto. El generador elige una plantilla local y guarda un borrador para que lo edite su autor. Evitá incluir nombres y referencias a expedientes al editarlo.

Elegí **Guardar** para seguir editando más adelante. Para **Aprobar** o **Descartar**, agregá el comentario de revisión y marcá la confirmación. La decisión cierra la edición y registra quién revisó, cuándo y por qué (RF-29). La aprobación queda registrada dentro de LexiNorma CR.

## Centro de agentes (RF-16, HU-16)

Abrí **Agentes** y elegí un expediente para las herramientas jurídicas. Como Cliente podés abrir el **Asistente jurídico** de tus expedientes. Como Colaborador podés usar el **Asistente jurídico** y abrir directamente el formulario del **Detector de contradicciones** para los expedientes asignados. El Administrador tiene ambas herramientas. Las demás tarjetas se muestran según el catálogo autorizado por Express.

## Revisión visual de facturas (RF-17, HU-17)

En **Agentes → Lector de facturas**, elegí el expediente e importá un comprobante. Compará el original con los campos editables antes de guardar. En pantallas estrechas, el comprobante aparece encima del formulario. La vista previa es temporal y el historial conserva los campos registrados. Para confirmar un borrador como Colaborador, marcá **Revisé los importes**.

Aplicá [019_anulacion_facturas.sql](backend/db/019_anulacion_facturas.sql) después de la migración 018. En el lector, abrí **Anular en LexiNorma**, escribí el motivo y confirmá. La anulación es interna, queda registrada y excluye la factura de los totales. El Cliente ve el estado **Anulada** si la factura se había publicado en su expediente.

## Biblioteca de normativa costarricense

En el panel, abrí **Normativa** y buscá una ley o un tema en el catálogo importado de SINALEVI. Cada resultado muestra el fragmento coincidente, su estado según la extracción, la fecha de extracción y el enlace a la fuente oficial. Esa fecha no significa que SINALEVI se haya consultado en vivo; comprobá cambios posteriores en la ficha oficial.

`backend/db/026_catalogo_normativo.sql` crea las tablas. El importador acepta el ZIP de LawCodex/SINALEVI en Markdown. Primero validalo sin escribir en la base y luego aplicalo:

```sh
cd backend
node --env-file-if-exists=.env scripts/importarCatalogoLeyes.js "RUTA_AL_ZIP"
node --env-file-if-exists=.env scripts/importarCatalogoLeyes.js "RUTA_AL_ZIP" --aplicar
```

La actualización automática se prepara mediante `n8n/sincronizacion-catalogo-normativo-drive.json`: los triggers vigilan archivos nuevos y modificados en la carpeta compartida de Drive, descargan ZIP y lo envían a `POST /api/automatizaciones/catalogo-normativo`. El workflow se importa inactivo. En n8n asigná la credencial OAuth de Google Drive a ambos triggers y al nodo de descarga, y una credencial **Header Auth** al nodo HTTP con nombre `Authorization` y valor `Bearer <N8N_LAW_CATALOG_TOKEN>`. Configurá `LEXINORMA_API_URL` para que n8n alcance el backend (si n8n está en la nube, `127.0.0.1` no funciona; usá una URL HTTPS del backend). Activá el workflow solo después de cargar y probar estas credenciales.

En `backend/.env`, generá `N8N_LAW_CATALOG_TOKEN` como secreto independiente con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`; no lo pegues en el chat. El token dedicado ya está generado en el `.env` local de este equipo, ignorado por Git. Configurá ese mismo valor en la credencial de n8n y reiniciá Express. La migración [032_importaciones_catalogo_normativo.sql](backend/db/032_importaciones_catalogo_normativo.sql) ya está aplicada en el Supabase configurado en este equipo; aplicala también en cualquier otro entorno. El endpoint acepta ZIP de hasta 100 MB, valida la estructura, al menos 20.000 leyes y 100.000 fragmentos, fecha de extracción de cada ficha y antigüedad máxima de 45 días. Cada importación reemplaza el catálogo en una transacción, conserva el ZIP por su hash para evitar duplicados y revierte todo ante errores. Podés ajustar el máximo en `LAW_CATALOG_MAX_AGE_DAYS` (1 a 365); no lo subás para presentar datos viejos como actuales.

Para comprobar el flujo: subí un ZIP reciente a la carpeta compartida, verificá que el nodo HTTP retorne `201` (carga nueva) o `200` con `sin_cambios` (duplicado), y consultá `public.importaciones_catalogo_normativo` para confirmar hash, cantidad y fechas. Un ZIP viejo devuelve `422` sin modificar el catálogo. Esta integración sincroniza snapshots de archivos: Google Drive no provee por sí solo una colección oficial actualizada de todas las normas; se necesita colocar en esa carpeta un ZIP reciente de LawCodex/SINALEVI.

**Estado revisado el 15 de diciembre de 2026:** el catálogo se conserva intencionalmente en la extracción de SINALEVI del 13 de octubre de 2026 (21.263 fichas y 137.366 fragmentos), según lo acordado. La interfaz muestra la fecha de extracción y no afirma que el catálogo sea una consulta en vivo. El workflow de actualización desde Drive queda exportado pero inactivo; la actualización del catálogo no forma parte del trabajo pendiente acordado.

La migración [031_corregir_estado_codigo_penal_1880.sql](backend/db/031_corregir_estado_codigo_penal_1880.sql) clasifica la ficha SCIJ 7306 como derogada según la colección oficial NOVIGEN de SINALEVI. El texto se conserva para consultas históricas. Esta corrección ya fue aplicada en Supabase.

### Referencias normativas en la consola jurídica

`POST /api/juridico/:code/consulta` conserva la cita contractual en `cita` y busca los artículos pedidos en `catalogo_leyes` y `catalogo_articulos` con consultas parametrizadas. La consulta exacta de ley y artículo devuelve el texto, estado, versión, fuente oficial y fecha de extracción sin enviarlo a la IA para interpretarlo.

En Rayos X, el resultado muestra el rol, la fecha, el folio y las fuentes autorizadas recuperadas. Distingue cuáles respaldaron una afirmación y explica el método empleado. Para recuperar texto sin un modelo externo, preguntá «¿Qué dice la cláusula 4?». Si el número coincide con varias fuentes vigentes para esa fecha, se muestran para revisión. El resumen del prompt describe los componentes usados en la consulta con modelo, y la bitácora conserva los IDs recuperados.

En preguntas abiertas con un modelo configurado, el RAG recupera hasta dos fragmentos contractuales permitidos para el usuario y la fecha, y hasta dos artículos del catálogo marcados vigentes. PostgreSQL busca primero todos los términos y luego puede ampliar a coincidencias parciales. El estado, fecha de extracción y enlace SINALEVI viajan con cada artículo; las afirmaciones de IA deben citar un pasaje literal. Si no hay fragmentos que respalden la pregunta, el sistema se abstiene. La fecha de vigencia legal es la de la extracción del catálogo, no una consulta en vivo ni una reconstrucción histórica.

La sección **Normativa** también ofrece una consulta jurídica general independiente de los expedientes. `GET /api/normativa/estado` muestra cobertura, fecha de extracción, última importación y antigüedad; `POST /api/normativa/consulta` recupera artículos de SINALEVI, ensambla el prompt con rol y fuentes, valida que cada afirmación cite texto literal y registra el folio de trazabilidad. Si el proveedor de IA no está configurado, solo presenta fragmentos y enlaces. Las normas recuperadas no se envían a IA cuando su extracción supera `LAW_CATALOG_MAX_AGE_DAYS` (45 días por defecto); la vista informa la fecha y se abstiene mientras el catálogo esté desactualizado. La búsqueda directa permite abrir la ficha de SINALEVI para cualquier resultado del catálogo.

Si una respuesta al Cliente tiene respaldo parcial o insuficiente, elegí **Preparar consulta**. Se abre el Triaje con la pregunta, la fecha y el folio en un borrador editable del mismo expediente. El ticket se registra al pulsar **Registrar consulta**.

En la consola de DEMO-001, probá con la fecha `2026-07-01` y la pregunta «¿Cuántos días de preaviso exige el contrato vigente? ¿Qué dice el artículo 28 del Código de Trabajo?». La respuesta contractual abre la cláusula de preaviso en Rayos X y la referencia normativa abre la ficha de la Ley 2, artículo 28. Probá «¿Qué dice la Ley 8968, artículo 5?» para consultar solo la biblioteca.

## Alineación con los mockups de Stitch

La referencia del portal es el export original `stitch_lexinorma_cr_legaltech_ui.zip`, con las pantallas `portal_de_clientes_vip_lexinorma_cr_modo_oscuro` y `portal_clientes_vip_lexinorma_cr_m_vil_oscuro`. El trabajo se divide en dos entregas.

1. **Portal y expedientes.** La portada del cliente usa la cabecera editorial, los indicadores, la columna de expedientes y los accesos secundarios del diseño oscuro. La navegación se agrupa en la barra lateral de escritorio y pasa al pie en pantallas estrechas. Los indicadores se calculan a partir de los expedientes autorizados. El Centro de agentes solo enlaza a la consola jurídica cuando hay un expediente disponible. Corresponde a RF-04, RF-06 y RF-16.
2. **Herramientas y operación.** Alinear consola, Rayos X, detector, administración, auditoría y conectores con sus mockups. Contrastar cada acción con los requisitos y verificar las integraciones reales en el entorno previsto para el despliegue.

El diseño de referencia muestra identidad y sellos notariales ilustrativos. La aplicación muestra únicamente funciones habilitadas y estados respaldados por sus datos.

## Requisitos del anteproyecto y del documento de levantamiento

El anteproyecto define RF-01 a RF-28 y RNF-01 a RNF-08. El levantamiento amplía la lista con RF-29 a RF-38 y RNF-09 a RNF-16. Para verificar el proyecto, se trabaja en entregas con pruebas por requisito.

| Entrega | Avance y pendientes de aceptación |
| --- | --- |
| Acceso y seguridad | RF-02 usa 30 minutos de sesión por defecto. RF-03 emite enlaces de 30 minutos y limita la recuperación a tres solicitudes por correo normalizado en una ventana de una hora. Una vez configurado el proveedor, una solicitud aceptada devuelve el mismo mensaje aunque el correo no exista o el envío falle. Los límites HTTP de RNF-09 están implementados en Express. RF-38 implementa el bloqueo persistente y el desbloqueo administrativo. RF-37 implementa la selección de rol activo y el cambio de rol con rotación de sesión. |
| Expedientes, documentos y gobierno | RF-05 gestiona cuentas y roles; RF-06 permite administrar y cerrar expedientes; RF-30 registra auditoría general; RF-35 gestiona asignaciones adicionales. Hay versiones privadas, citas y control de propietario. Pendientes: definir y probar retención y eliminación de datos de acuerdo con la política institucional, y terminar los criterios de aceptación del levantamiento. |
| Agentes e integraciones | Hay ocho capacidades de agente, RAG contractual y normativo con fuentes, y workflows n8n exportados con pruebas aisladas. El endpoint público de tipo de cambio de Hacienda se consultó desde el backend y registró una lectura real en Supabase. El workflow diario de n8n y los flujos de correo todavía requieren validar su ejecución con las credenciales configuradas en esa instancia. |
| Verificación del producto | Faltan una comparación completa de todas las pantallas contra Stitch y las verificaciones de accesibilidad, desempeño, respaldo, restauración y despliegue de los RNF. |

En una base existente, aplicá la migración `backend/db/035_tipos_cambio_hacienda.sql`. Las nuevas lecturas de tipo de cambio se guardan separadas del historial antiguo del BCCR y tienen acceso restringido a la conexión de servicio del backend. Para fijar la aplicación a la fuente sin costo, no hace falta configurar credenciales cambiarias; n8n llama una vez al día al backend, que consulta Hacienda, guarda la fecha/fuente y sirve la última lectura almacenada si el proveedor falla. Respetá los límites publicados por Hacienda y evitá consultas repetidas.

Los límites HTTP actuales se mantienen por proceso. Express usa la IP de su conexión directa. Detrás de un proxy, hay que configurar controles por IP también en el proxy o verificar expresamente qué intermediarios son de confianza antes de usar la IP reenviada. Para una instancia existente, revisá si `backend/.env` tiene valores anteriores de `SESSION_TTL_SECONDS` o `LOGIN_RATE_LIMIT_MAX`. Los valores documentados son `1800` segundos y `10` solicitudes por minuto para cada endpoint de autenticación protegido por el limitador.

### Auditoría general (RF-30)

Aplicá `024_auditoria_general.sql` y `025_auditoria_decisiones.sql` antes de iniciar el backend actualizado. Registra accesos, intentos fallidos, revocaciones al salir y aperturas de citas autorizadas. También registra cambios de rol, desactivaciones administrativas, aprobaciones de factura y comunicado, y bajas solicitadas desde el perfil. La tabla privada guarda actor (si se conoce), acción, identificador del recurso, IP directa de Express y fecha. El esquema bloquea las modificaciones y eliminaciones de eventos mediante SQL ordinario.

En **Agentes → Auditoría general**, Administrador y Auditor pueden consultar hasta 100 eventos recientes y filtrar por acción, folio y fechas de Costa Rica. La vista usa `GET /api/agentes/auditoria-general`, con filtros opcionales `accion`, `folio`, `desde` y `hasta`.

### Bloqueos de acceso (RF-38)

Aplicá [011_bloqueo_acceso.sql](backend/db/011_bloqueo_acceso.sql) en la base de pruebas después de la migración 010 y antes de reiniciar Express. Cinco contraseñas incorrectas dentro de una ventana móvil de 15 minutos bloquean nuevos inicios de sesión durante 15 minutos. La API mantiene la respuesta genérica de login (`401`). Un Administrador puede abrir **Panel → Bloqueos de acceso** y restablecer el acceso antes del vencimiento.

- `GET /api/gestion/acceso/bloqueos` lista los bloqueos vigentes para el Administrador.
- `POST /api/gestion/acceso/bloqueos/:userId/desbloquear` devuelve `204` tras desbloquear, `404` si el bloqueo ya venció o se retiró y `403` para otro rol.

La bitácora de seguridad registra el bloqueo, el desbloqueo manual con su actor y el vencimiento en el siguiente intento de acceso de la cuenta. Los eventos incluyen identificadores y fecha. Para verificar este recorrido en PostgreSQL aislado ejecutá `node --test backend/test/contracts.beta.integration.js`.

### Rol activo (RF-37)

Aplicá [012_rol_activo.sql](backend/db/012_rol_activo.sql) después de la migración 011 antes de reiniciar Express. Una cuenta con un solo rol entra directamente. Con varios roles, después de verificar las credenciales, el login pide elegir uno. En **Mi perfil → Cambiar rol activo** podés cambiarlo. El JWT solo contiene el rol elegido. Express comprueba que siga asignado a la cuenta en cada solicitud.

`POST /api/auth/login` devuelve `200` con `{ roles: [...] }` cuando falta elegir entre varios roles. Repetí el login con el campo `rol` para obtener el `204` y la cookie. `GET /api/auth/session` muestra el rol activo en `roles` y, cuando hay varios, los roles asignados en `availableRoles`. `POST /api/auth/session/rol` acepta `{ rol }`, rota la cookie y registra los dos roles en la bitácora. El vencimiento original se conserva y la cookie anterior queda revocada. Pasar a un rol que la cuenta no tiene asignado devuelve `403`.

La prueba con PostgreSQL aislado se ejecuta con `node --test backend/test/unit/allAgentsE2E.test.js`. Las sesiones anteriores a RF-37 conservan el acceso si la cuenta tiene un único rol. En cuentas con varios roles deben iniciar sesión de nuevo.

### Usuarios y roles (RF-05, HU-05)

Aplicá [013_gestion_usuarios.sql](backend/db/013_gestion_usuarios.sql) después de la migración 012. Con el rol activo **Administrador**, abrí **Usuarios y roles** en el menú del panel. En una base de pruebas, buscá una cuenta por nombre o correo, filtrá por estado, asignale un rol y retiralo. Probá la desactivación con una cuenta descartable. Cada cambio guarda el actor y el estado y roles anteriores y posteriores en `lexinorma_private.bitacora_seguridad`.

Asignar un rol actualiza las opciones en la siguiente solicitud. Quitar un rol revoca las sesiones de esa cuenta y requiere iniciar sesión de nuevo. La desactivación bloquea el acceso y revoca los enlaces de recuperación pendientes. Para conservar el acceso administrativo, la pantalla impide que el Administrador se desactive o se quite su propio rol.

| Método y ruta | Solicitud y respuesta |
| --- | --- |
| `GET /api/gestion/usuarios` | Filtros opcionales `buscar` y `estado` (`activo`, `inactivo` o `suspendido`). Devuelve `usuarios`, `cuentaActual` y el cursor `siguiente`. Para continuar, enviá el cursor como `desde` con los mismos filtros. |
| `POST /api/gestion/usuarios/:id/asignar` y `POST /api/gestion/usuarios/:id/retirar` | JSON con `rol` (Administrador, Auditor, Cliente o Colaborador). Devuelve `estado` y `roles` actualizados. |
| `POST /api/gestion/usuarios/:id/desactivar` | Devuelve el estado `inactivo` y los roles de la cuenta. |

Las rutas requieren la cookie de sesión y el rol activo Administrador. Las solicitudes POST exigen el origen configurado. Una sesión ausente o revocada recibe 401, un rol activo distinto recibe 403 y una cuenta inexistente recibe 404 al intentar modificarla. Ejecutá `npm.cmd test` para verificar permisos, revocación y auditoría en PostgreSQL aislado.

## Pruebas unitarias

Desde la raíz ejecutá:

```powershell
npm.cmd test
```

Las pruebas unitarias en `backend/test/unit/*.test.js` no requieren base de datos ni credenciales externas.

## Bloque 4 · Documentos de expedientes

El proyecto Supabase configurado ya contiene la carga ficticia de **DEMO-001** y **DEMO-002**. Para repetirla en otra base con el mismo esquema y ambos expedientes, ejecutá [003_documentos_demo.sql](backend/db/003_documentos_demo.sql) en el editor SQL de Supabase. El script se puede volver a ejecutar sin duplicar la carga.

La carga inicial incluye dos versiones de un protocolo ficticio por expediente. La versión 1 va del 1 de enero al 31 de mayo de 2026 y la versión 2 comienza el 1 de junio de 2026, con vigencia abierta. Cada versión del protocolo tiene dos secciones de texto. En **Mis expedientes**, abrí **DEMO-001** y elegí una versión desde **Documentos del expediente**.

El detalle del expediente devuelve los metadatos de los documentos del cliente. La ruta `GET /api/expedientes/:code/documentos/:documentId` devuelve su contenido. Express exige una sesión con rol Cliente y comprueba en PostgreSQL que el expediente pertenece al usuario, que el documento corresponde a ese expediente y que su nivel de acceso es `cliente`. Las versiones históricas autorizadas también están disponibles. María puede abrir la [versión 2 de DEMO-001](http://127.0.0.1:5173/panel/expedientes/DEMO-001/documentos/2). La [versión 2 de DEMO-002](http://127.0.0.1:5173/panel/expedientes/DEMO-002/documentos/4) devuelve `404` en la API con la sesión de María.

### Datos para indexación posterior

Cada fila de `public.documentos` representa una versión. Los protocolos de la carga inicial tienen `estado_indexacion = 'pendiente'`. `ruta_archivo` identifica la fuente ficticia de forma estable. El texto se guarda en PostgreSQL por sección en `public.fragmentos_rag`, mediante `id_documento`, `id_fragmento`, `numero_seccion` y `contenido_texto`. La búsqueda léxica del contrato usa ese texto y los metadatos de vigencia, versión y acceso. Los campos de embeddings quedan vacíos.

### Demo del contrato, Modo Rayos X y contradicciones

El [script 007_contrato_demo.sql](backend/db/007_contrato_demo.sql) ya se ejecutó en el Supabase configurado. Aplicalo en el editor SQL para reproducir la carga en otra base que tenga DEMO-001. Es repetible. La cláusula 4 de la versión 1 exige **10 días** del 1 de enero al 31 de mayo de 2026. La versión 2 exige **30 días** desde el 1 de junio de 2026.

1. Con María, abrí **DEMO-001 → Consultar contrato**. Usá `2026-07-01` y preguntá «¿Cuántos días de preaviso exige el contrato vigente?». La respuesta muestra **30 días**. Abrí **Modo Rayos X** para leer la cláusula 4 exacta de la versión 2. Repetí con `2026-05-31` para comprobar los **10 días** en la versión 1.
2. Preguntá «¿Cuál es la penalidad por terminación anticipada?». El asistente se abstiene e indica que falta una cláusula autorizada que responda a esa pregunta.
3. Ingresá como `colaborador5@lexinorma.example`, asignado a DEMO-001 en la demo. En el centro abrí **Asistente jurídico y detector de contradicciones**, seleccioná el detector y compará «La adenda propone un preaviso de 10 días.» con fecha `2026-07-01`. Vas a ver ambos pasajes, el semáforo rojo y una redacción con 30 días pendiente de revisión humana.
4. Copiá el enlace de una cita válida de María y abrilo como Diego. Express devuelve `404` tanto para esa cita como para la consulta a DEMO-001. María recibe el mismo rechazo al consultar DEMO-002.

Con Express activo y las cuentas ficticias preparadas, configurá `TEST_DEMO_PASSWORD` y `DEMO_STAFF_PASSWORD` y ejecutá `node --test backend/test/legal.integration.js`. Si Diego usa una contraseña distinta a la de María, configurá también `TEST_DIEGO_PASSWORD`.

PostgreSQL limita primero las secciones contractuales por expediente, rol, nivel de acceso, estado de indexación y vigencia. En preguntas abiertas, el RAG recupera hasta dos fragmentos autorizados del contrato y hasta dos artículos vigentes del catálogo SINALEVI; el modelo configurado solo puede responder con citas textuales verificables y se abstiene cuando falta evidencia. Las consultas exactas de ley y artículo devuelven la ficha normativa sin interpretación generativa. Rayos X vuelve a comprobar el acceso a las citas y registra los IDs recuperados. La búsqueda legal usa el último catálogo importado, no una consulta en vivo ni una reconstrucción histórica. La comparación de adendas disponible se limita a los criterios implementados y requiere revisión humana.

## Beta privada · Carga de contratos PDF, DOCX y TXT

La [guía del entorno de pruebas](docs/beta-privada.md) explica el arranque desde una base vacía, el recorrido manual y las verificaciones de GitHub Actions.

### Crear y asignar expedientes

Entrá como Administrador y abrí **Crear expediente**. Ingresá un código único y un título, y elegí un Cliente y un Colaborador responsable activos. Después de guardar, el Cliente verá el expediente en **Mis expedientes** y el Colaborador podrá seleccionarlo en las herramientas jurídicas.

En **Gestionar expedientes** (RF-06, HU-06), el Administrador puede crear, editar y cambiar el cliente o el responsable. El Colaborador ve únicamente los expedientes a su cargo y puede editar su código, título, descripción y estado. Un Cliente conserva el acceso de lectura a sus propios expedientes. En una base de pruebas, creá un expediente como Administrador, cambialo a **En trámite** como responsable y pasalo a **Cerrado** al final. Al cerrarlo, permanece disponible para consulta y se bloquean la edición, las cargas y publicaciones de contratos y los cambios de facturas y tickets vinculados.

| Método y ruta | Contrato |
| --- | --- |
| `GET /api/gestion/expedientes` | Lista expedientes con su ID, código, título, descripción, estado, cliente y responsable. Requiere Administrador o Colaborador y aplica el alcance correspondiente. |
| `GET /api/gestion/expedientes/asignables` | Lista cuentas activas habilitadas como Cliente o Colaborador. Requiere Administrador. |
| `POST /api/gestion/expedientes` | Crea con `codigo`, `titulo`, `descripcion` opcional, `cliente` y `colaborador` como identificadores de cadena, y `estado` opcional. Requiere Administrador y devuelve 201. |
| `PUT /api/gestion/expedientes/:id` | Guarda `codigo`, `titulo`, `descripcion` y `estado`. El Administrador también puede enviar `cliente` y `colaborador`. Devuelve 200 con el expediente actualizado. |

Los estados que se pueden guardar son `Abierto`, `En trámite` y `Cerrado`. Las escrituras requieren el origen de la app. La API devuelve 400 para datos inválidos, 403 para un rol no habilitado, 404 para un expediente fuera de alcance y 409 para un código duplicado o un expediente cerrado. Cambiar el código cambia las URLs que lo contienen. Ejecutá `npm.cmd run test:beta` para verificar permisos y transiciones con PostgreSQL aislado.

### Colaboradores adicionales (RF-35)

Aplicá [014_colaboradores_expediente.sql](backend/db/014_colaboradores_expediente.sql) después de la migración 013 antes de iniciar Express. En **Gestionar expedientes**, abrí un expediente como Administrador y seleccioná un Colaborador activo en **Colaboradores adicionales**. Las asignaciones se guardan en una tabla privada con una fila por expediente y cuenta.

Para verificarlo en pruebas, iniciá sesión con el Colaborador asignado, abrí **Consulta jurídica** y guardá la URL de una cita de Rayos X. Retirá su acceso desde el panel del Administrador y volvé a abrir esa URL con la misma sesión. La API devuelve 404 y el expediente desaparece de su lista. El responsable conserva su acceso. Las asignaciones se pueden administrar también en expedientes cerrados, cuyo contenido sigue siendo de solo lectura.

| Método y ruta | Contrato |
| --- | --- |
| `GET /api/gestion/expedientes/:id/colaboradores` | Devuelve `colaboradores`, una lista de identificadores de cuenta como cadenas. |
| `PUT /api/gestion/expedientes/:id/colaboradores/:userId` | Asigna un Colaborador activo. Devuelve 204 incluso si ya estaba asignado y 409 si ya es el responsable. |
| `DELETE /api/gestion/expedientes/:id/colaboradores/:userId` | Retira la asignación adicional. Devuelve 204 incluso si ya se había retirado. |

Las tres rutas requieren el rol activo Administrador. Las escrituras verifican el origen configurado. Al convertir a un colaborador adicional en responsable, su asignación adicional se elimina. El cambio de permisos rige en la siguiente solicitud a Express. El sistema no puede retirar el texto que ya se mostró en un dispositivo.

En una base PostgreSQL con las migraciones aplicadas hasta la 014, ejecutá [015_formatos_contrato.sql](backend/db/015_formatos_contrato.sql) antes de arrancar Express. La migración conserva las versiones previas y registra su formato como PDF. La conexión de Express debe usar el rol que aplica la migración o un rol de servidor con los permisos correspondientes.

1. Ingresá como el Colaborador asignado a DEMO-001. Desde el Centro de agentes, abrí **Asistente jurídico y detector de contradicciones** y buscá **Nueva versión de contrato**.
2. Elegí el contrato existente, indicá una fecha posterior al inicio de la última versión y seleccioná un PDF con texto seleccionable, un DOCX o un TXT en UTF-8 de hasta 10 MiB. Para la demo, poné «Cláusula 4. Para terminar el contrato, se exige un preaviso de 45 días.» como párrafo propio.
3. Ingresá como María. En DEMO-001, abrí el contrato y su **Historial de versiones**. Rayos X muestra la cláusula y, para PDF, la página de referencia. En **Consultar contrato**, preguntá por el preaviso el día anterior al inicio y el día de inicio. Cada consulta cita la versión que correspondía a esa fecha.
4. El extractor indexa las cláusulas numeradas con encabezados `Cláusula N`. Admite PDF de hasta 80 páginas, DOCX con un máximo de 2 000 entradas y 4 MiB por pieza XML que procesa, y hasta 250 000 caracteres extraídos por documento. Si falla la extracción o falta una cláusula 4 identificable, la versión queda **Pendiente de revisión** y se conserva el intervalo anterior.
5. Desde **Consulta jurídica**, usá **Reintentar indexación** para procesar de nuevo el archivo privado de la última versión pendiente. Si vuelve a fallar, el aviso sigue visible. Si el archivo tiene texto pero no se identificó la cláusula 4, también podés cotejarla y publicarla con el formulario de revisión manual.
5. Para ensayar la revisión manual, subí el [contrato escaneado de DEMO-001](output/pdf/contrato-demo-001-escaneado.pdf). En **Revisar versión**, ingresá `Cláusula 4. Para terminar el contrato, se exige un preaviso de 45 días.`, indicá la página 1, confirmá el cotejo y seleccioná **Publicar versión revisada**. Como María, consultá el preaviso en la fecha asignada a la nueva versión y abrí la cita en Rayos X. Para una fecha anterior, la consulta usa la versión previa.

La publicación manual usa `POST /api/juridico/:code/contratos/:version/publicar` con `texto`, `confirmar: true` y, para PDF, `pagina`. El reintento usa `POST /api/juridico/:code/contratos/:version/reindexar` sin cuerpo y devuelve el estado actualizado. Ambos requieren el origen de la app y una sesión de Administrador o de Colaborador asignado. Express devuelve `409` si se intenta reindexar una versión publicada, sustituida por otra publicación posterior o perteneciente a un expediente cerrado.

Express guarda el archivo original como `bytea` en `lexinorma_private.contratos_pdf`, con el formato y la huella SHA-256. Guarda los metadatos, la vigencia anterior y las cláusulas en la misma transacción. Para cargar el archivo, usá el cuerpo binario y el tipo correspondiente: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` o `text/plain`.

| Solicitud | Resultado |
| --- | --- |
| `GET /api/juridico/:code/contratos` | Lista de versiones base para el Administrador o Colaborador asignado. |
| `POST /api/juridico/:code/contratos?base=<id>&desde=AAAA-MM-DD` | Cuerpo binario con uno de los tres tipos admitidos. Responde `201` con el ID, número de versión y estado de indexación. |
| Errores de carga | `401` sin sesión, `403` sin rol u origen permitido, `404` sin expediente o contrato autorizado, `409` con base desactualizada, archivo duplicado o fecha incompatible, `413` si excede el límite y `415` si el contenido no corresponde al tipo. |

Para repetir la prueba con Express, PDF.js y una instancia PostgreSQL aislada en memoria, ejecutá:

```powershell
npm.cmd ci
node --test backend/test/contracts.beta.integration.js
```

La prueba crea las cuentas y los contratos ficticios en memoria y verifica permisos, rechazo de duplicados, fechas antes y después de una versión futura, Rayos X, revisión pendiente, privacidad del PDF y reversión completa ante una falla de almacenamiento.

### Ciclo de vida de versiones (RF-31, HU-07)

Aplicá [016_ciclo_vigencia_contratos.sql](backend/db/016_ciclo_vigencia_contratos.sql) después de la migración 015. Desde **Consulta jurídica → Historial de vigencia**, el Administrador o Colaborador asignado puede consultar las versiones, derogar una a partir de una fecha o retirarla de las consultas.

- Al publicar una nueva versión, Express marca como sustituida la anterior que cubría el cambio y fija su último día de vigencia en el día previo al inicio de la nueva. Si la anterior ya tenía una fecha de fin más temprana, el historial señala el hueco.
- Una derogación fija el primer día sin vigencia. Rayos X conserva la cita para las fechas anteriores incluidas en su intervalo.
- El retiro excluye la versión de todas las consultas, incluidas las históricas, y conserva el archivo original en almacenamiento privado. El historial señala los huecos y solapes entre intervalos de versiones indexadas. Los expedientes cerrados siguen siendo de solo lectura.

`GET /api/juridico/:code/contratos/historial` devuelve intervalos y `validityAlert` con `hueco`, `solape` o `null`. `POST /api/juridico/:code/contratos/:version/vigencia` recibe `accion` (`derogar` o `retirar`), `confirmar: true` y, para derogación, `fecha` como primer día sin vigencia. La escritura exige el origen configurado y rechaza con `409` los cambios incompatibles con el estado o la vigencia registrada.

Para probarlo, publicá dos versiones consecutivas en una base de pruebas, adelantá la derogación de la primera y verificá el hueco. Abrí una cita anterior a la derogación y comprobá que sigue disponible. Retirá la segunda y repetí con su cita archivada. La suite `npm.cmd run test:beta` cubre ese recorrido y un solape en datos ya existentes.

### Comparar una cita histórica con la vigencia actual (RF-32, HU-08)

La consulta abre con la fecha actual de Costa Rica. Cambiá **Fecha de referencia** para consultar una versión histórica o futura. En **Modo Rayos X**, usá **Verificar vigencia hoy** para comprobar el estado de la versión citada. Si hay una única versión vigente autorizada del mismo contrato, se muestra su número y se ofrece abrir la cláusula equivalente cuando es inequívoca. Cuando hay solapes, el panel pide revisar el historial.

`GET /api/juridico/:code/citas/:fragment/vigencia-actual?fecha=AAAA-MM-DD` valida el acceso a la cita en la fecha suministrada y vuelve a filtrar la versión actual por expediente, rol y nivel de acceso. Devuelve la fecha de Costa Rica, `estado`, `solape`, `documentoVigente` y `citaVigente`. Una cita fuera del alcance o de la fecha solicitada devuelve `404`. El Administrador, el Colaborador asignado y el Cliente propietario conservan su alcance actual. Queda pendiente definir cómo se autoriza al Auditor a consultar expedientes específicos.

### Respuestas con respaldo parcial (RF-08, HU-08)

La consulta contractual devuelve el nivel de `respaldo`, las `afirmaciones` con cita y extracto, y los puntos `sin_respaldo` cuando solo puede responder una parte. Conserva `cita` como acceso al primer fragmento. Para respuestas asistidas, Express acepta únicamente identificadores de fragmentos recuperados para ese rol, expediente y fecha, y comprueba que el extracto exista en la fuente. Cada cita se puede abrir en Rayos X. Sin evidencia documental, la respuesta contractual muestra «Evidencia documental insuficiente».

### Tareas de revisión contractual

Aplicá [021_tareas_contradicciones.sql](backend/db/021_tareas_contradicciones.sql). Compará una adenda, elegí una fecha límite y pulsá **Asignar revisión**. La tarea se registra para el responsable activo del expediente. El responsable o un Administrador pueden cerrarla. Cada folio admite una tarea.

Los endpoints requieren sesión de Administrador o Colaborador con acceso al expediente.

- `GET /api/juridico/:code/tareas-contradicciones` lista las tareas del expediente.
- `POST /api/juridico/:code/contradicciones/:folio/tarea` recibe `{"vence":"AAAA-MM-DD"}` y devuelve `204`. Una asignación duplicada devuelve `409`.
- `POST /api/juridico/:code/contradicciones/:folio/tarea/cerrar` devuelve `204` al cerrar la tarea.

### Borradores del detector de contradicciones (RF-09, HU-09)

El detector también compara **plazos de pago** desde la recepción de la factura y **plazos de entrega** desde la recepción de la orden de compra. Para obtener rojo o verde, el contrato debe contener una única cláusula vigente y autorizada con el mismo evento de inicio y un plazo en días naturales. Las condiciones, las coincidencias múltiples y los cambios de evento o unidad quedan en amarillo para revisión humana.

Aplicá [017_borradores_contradicciones.sql](backend/db/017_borradores_contradicciones.sql) después de la migración 016. Abrí DEMO-001 como Administrador o Colaborador asignado y elegí **Detector de contradicciones**. Con referencia `2026-07-01`, probá `La adenda propone un preaviso de 10 días.` El resultado rojo muestra el plazo propuesto, la cláusula fuente y una redacción sugerida. Con 30 días da verde. Si hay condiciones, plazos ambiguos o falta una fuente inequívoca, da amarillo.

Express compara el preaviso localmente. Guarda el fragmento mínimo del plazo, el resultado y la referencia a la fuente como borrador privado pendiente de revisión. El borrador completo, los nombres y las identificaciones del texto ingresado quedan fuera del registro y de las llamadas a proveedores. Desde **Borradores recientes**, el Administrador puede abrir los borradores del expediente y el Colaborador puede abrir los propios mientras siga asignado. Si la cláusula deja de estar autorizada, el borrador se abre sin cita ni sugerencia. El Auditor queda pendiente de una política de acceso por expediente.

`POST /api/juridico/:code/contradicciones` recibe `adenda` y `fecha` y devuelve el borrador con folio. `GET /api/juridico/:code/contradicciones` lista hasta 20 borradores autorizados y `GET /api/juridico/:code/contradicciones/:folio` reabre uno. Un rol sin permiso recibe `403` y un expediente o folio fuera del alcance devuelve `404`.

## Arrancar y probar

En terminales separadas, desde la raíz:

```powershell
npm.cmd run dev:backend
```

```powershell
npm.cmd run dev:frontend
```

1. Abrí [la pantalla de acceso](http://127.0.0.1:5173/login) e ingresá con `cliente@lexinorma.example` y la contraseña de la cuenta ficticia de Supabase.
2. En **Mis expedientes**, abrí **DEMO-001** y volvé al listado.
3. Con la sesión de María, abrí [DEMO-002 por URL directa](http://127.0.0.1:5173/panel/expedientes/DEMO-002). La página muestra acceso restringido y la API devuelve `404`, igual que para un código inexistente.
4. Cerrá sesión e intentá abrir el detalle propio otra vez. La API devuelve `401` y la app te lleva al acceso.

Para verificar el flujo por HTTP, iniciá Express con una duración corta de sesión:

```powershell
$env:SESSION_TTL_SECONDS = '10'
npm.cmd run dev:backend
```

En otra terminal:

```powershell
node --test backend/test/auth.integration.js
npm.cmd run build
```

Configurá `TEST_DEMO_PASSWORD` en la terminal de pruebas con la contraseña de María Demo. Usá `TEST_API_URL` y `APP_ORIGIN` si cambiaste el puerto o el origen del frontend. Si cargaste los datos en otra base, configurá `TEST_DEMO_002_DOCUMENT_ID` con el ID de un documento existente de DEMO-002 (en el proyecto configurado se usa `4`). Al terminar, detené Express y quitá el valor temporal con `Remove-Item Env:SESSION_TTL_SECONDS` antes de volver a iniciarlo.

Si Windows restringe la carga de la configuración de Vite durante el build, usá `npm.cmd run build --workspace frontend -- --configLoader native`. Para iniciar Vite con ese cargador, usá `npm.cmd run dev --workspace frontend -- --configLoader native`.

## Bloque 5 · Agentes, integraciones y automatizaciones

Los permisos y la trazabilidad siguen el anteproyecto `Anteproyecto_LexiNorma_CR (3).docx`. El centro conserva la paleta oscura, las tipografías Newsreader y Hanken Grotesk y las acciones en burdeos del libro de marca.

El centro incluye los seis agentes operativos de este bloque y el acceso del personal a la demo jurídica de DEMO-001. La clasificación, los borradores y la revisión de privacidad usan reglas y plantillas locales.

### Importar una factura XML, PDF, JPG o PNG (RF-10, HU-10)

En **Agentes → Lector de facturas**, elegí un expediente y cargá una factura de hasta 10 MiB. Revisá los campos extraídos y guardá la factura. La moneda debe ser CRC o USD.

- **XML:** acepta factura electrónica costarricense UTF-8 con raíz `FacturaElectronica` y los espacios de nombres admitidos de las versiones 4.3 y 4.4. Podés usar el [XML ficticio de ejemplo](frontend/src/assets/factura-demo.xml).
- **PDF:** extrae texto seleccionable de hasta 20 páginas. Para un PDF escaneado, cargá la página de la factura como JPG o PNG.
- **JPG y PNG:** lee el texto con OCR local en español, sin enviar el archivo a un proveedor externo. El modelo se instala junto con las dependencias de Node. Admite imágenes de hasta 12 megapíxeles, con cada lado de hasta 8000 píxeles.

Para PDF e imágenes, los rótulos como `Emisor:`, `Número de factura:`, `Fecha de emisión:` y `Total:` orientan la extracción. Cuando un campo falta o tiene valores contradictorios, queda vacío con un aviso. Cotejá el resultado contra el original antes de guardar.

`POST /api/agentes/facturas/:code/extraer` recibe el cuerpo binario con `Content-Type: application/xml`, `text/xml`, `application/pdf`, `image/jpeg` o `image/png`. Devuelve `campos` y `avisos`. Requiere el origen de la app y el rol Administrador o Colaborador asignado. Rechaza archivos con formato incompatible, XML mal formado, declaraciones DOCTYPE y campos XML duplicados. El servidor procesa el archivo en memoria y descarta el original.

Al guardar el formulario, Express consulta a Hacienda por el emisor. Si Hacienda no responde, la factura queda pendiente de verificación. El ejemplo usa un emisor ficticio que reproduce ese caso con `LEXI_DEMO_PROVIDERS=true`. La verificación de emisor es independiente de la firma y la aceptación oficial del comprobante.

### Totales y tasas registradas por factura (RF-11, HU-11)

En **Agentes → Contable multimoneda**, elegí un período y, si hace falta, indicá el código del expediente. El resumen calcula en PostgreSQL los totales de facturas confirmadas por expediente y moneda. La tabla de detalle muestra el folio y, para facturas en dólares, la tasa, la fecha y la fuente registradas al procesar cada factura. Los equivalentes se leen del registro y se conservan aunque se actualice la tabla diaria de Hacienda. Las facturas sin equivalente quedan identificadas.

En esa misma pantalla, **Consultar tipo de cambio** muestra compra y venta en colones por dólar desde la API pública de Hacienda. Si Hacienda falla y hay una lectura guardada, aparece **Dato del dd/mm/aaaa** con la fecha original y un aviso. Si no hay lectura, la interfaz indica que no está disponible; los valores simulados llevan una etiqueta explícita.

`GET /api/agentes/conversion/resumen` recibe `desde` y `hasta` en formato `AAAA-MM-DD` y acepta `expediente` y el cursor `despues` como filtros opcionales. Devuelve `grupos`, hasta 50 `facturas` y el cursor `siguiente` para continuar. Los totales cubren todo el período filtrado, independientemente de la página del detalle.

Administración y Auditoría tienen visibilidad institucional de este resumen. El Colaborador ve sus expedientes asignados. La consulta es de solo lectura y no incluye nombres de emisores ni identificaciones. El resumen se calcula localmente sin enviar facturas a un modelo. La calculadora individual de USD a CRC sigue disponible en la misma pantalla.

### Clasificación y borrador de consultas (RF-12, HU-12)

En **Agentes → Triaje de consultas**, el Cliente selecciona su expediente y registra un asunto y un mensaje. Express guarda el ticket con una prioridad propuesta —baja, media o alta—, una categoría y un borrador interno. La bandeja del personal ordena primero los tickets pendientes por prioridad. Los registros antiguos con prioridad `normal` se muestran como `media`.

`POST /api/agentes/consultas` crea el ticket en **Nuevo**. En **Agentes → Triaje de consultas**, el personal autorizado elige **Iniciar atención**, edita el borrador y confirma antes de publicar. Después puede **Cerrar ticket**. El Cliente ve los estados y la respuesta publicada en sus propios tickets. La prioridad, la categoría y el borrador son internos.

`POST /api/agentes/consultas/estado` recibe `expediente`, `id` y `accion` (`iniciar`, `continuar` o `cerrar`). Requiere sesión de Administrador o Colaborador asignado y origen permitido. Las transiciones fuera de orden devuelven 409. `POST /api/agentes/consultas/responder` publica desde **En atención** y exige confirmación explícita.

Probá crear tres consultas como Cliente con un vencimiento inmediato, una solicitud ordinaria y una consulta sin prisa. Abrí la bandeja con el Colaborador asignado y verificá el orden. Después publicá una respuesta, continuá la atención para agregar otra y revisá el historial desde la cuenta del Cliente.

### Historial de respuestas de tickets

Aplicá [029_historial_respuestas_tickets.sql](backend/db/029_historial_respuestas_tickets.sql). La migración traslada la última respuesta ya registrada y crea un historial de solo inserción. El Cliente solo consulta los mensajes de sus propios expedientes; prioridad y borradores continúan visibles únicamente para personal autorizado.

Después de publicar una respuesta, el personal puede cerrar el ticket o elegir **Continuar atención y agregar respuesta**. El nuevo mensaje se añade al historial y el anterior se conserva. El recorrido se verifica en `node --test backend/test/unit/allAgentsE2E.test.js`.

### Registro de decisiones humanas

Aplicá [030_aprobaciones_humanas.sql](backend/db/030_aprobaciones_humanas.sql) después de la migración 029. Crea un registro de solo inserción para confirmaciones de facturas y aprobación o descarte de comunicados, conserva las decisiones existentes como historial inicial y bloquea cambios o eliminaciones ordinarias. Confirmar una factura ahora requiere una justificación escrita.

El historial se consulta desde **Agentes → Analista de reportes** y está disponible solo para Administración y Auditoría. La API `GET /api/agentes/aprobaciones` aplica el mismo permiso en Express. Cada entrada identifica el recurso, responsable, fecha y justificación; los Clientes y Colaboradores reciben `403`. El recorrido de permisos, la justificación y el bloqueo de edición se comprueban en `node --test backend/test/unit/allAgentsE2E.test.js`.

### Reportes con indicadores verificables (RF-13, HU-13)

En **Agentes → Analista de reportes**, Administración y Auditoría eligen un período y los indicadores que quieren incluir. Cada cifra del resumen enlaza al indicador, que muestra su criterio de cálculo. **Recalcular indicador** repite la misma consulta para el mismo período. Si el registro cambió desde que se generó el reporte, la pantalla muestra el nuevo valor junto al original.

`POST /api/agentes/reportes` recibe `desde`, `hasta` e `indicadores` opcionales. Si se omiten, se calculan los cuatro indicadores. Cada valor proviene de PostgreSQL. Cuando se usa IA, recibe únicamente el período y los agregados seleccionados. Express inserta las cifras calculadas en las frases que cumplen el formato y usa texto local para las demás.

`GET /api/agentes/reportes/indicadores/:indicator?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` vuelve a calcular un indicador autorizado. Los rangos de tickets incluyen ambos días según la zona horaria de Costa Rica. Los reportes y la comprobación omiten nombres, identificaciones y contenido de tickets.

### Asistente de privacidad (RF-14, HU-14)

En **Agentes → Asistente de privacidad**, Administración, Colaboración y Auditoría pueden revisar un texto o los campos de un formulario. Usá datos ficticios o valores enmascarados para probar. Cada hallazgo muestra el campo, el nivel sugerido, el riesgo, una acción de revisión y enlaces a la [Ley N.º 8968](https://www.tse.go.cr/pdf/normativa/leydeprotecciondelapersona.pdf) y a la sección pertinente de la política interna de LexiNorma CR. La salida queda pendiente de revisión humana.

`POST /api/agentes/privacidad` recibe `formulario` de hasta 4 000 caracteres. Los hallazgos se obtienen mediante reglas locales. La respuesta devuelve categorías y fuentes predefinidas, y la bitácora registra solo el tipo de operación y su estado. El texto original y sus valores personales quedan fuera de la respuesta, de la bitácora y de llamadas a modelos externos.

### Preparar la demo

En el proyecto de Supabase configurado ya se aplicaron las migraciones. Al preparar otra base con el esquema previo, ejecutá en orden [004_operacion_agentes.sql](backend/db/004_operacion_agentes.sql), [005_fuente_validacion.sql](backend/db/005_fuente_validacion.sql) y [006_automatizaciones.sql](backend/db/006_automatizaciones.sql) en el editor SQL. La primera agrega estados y metadatos de facturas y tickets y guarda los comunicados en una tabla con RLS. La segunda identifica la fuente tributaria. La tercera agrega marcas de aviso simulado y aísla las solicitudes ficticias. Las restricciones existentes de emisor y número de factura y de fecha del tipo de cambio garantizan unicidad.

Para la demo, agregá estas opciones a `backend/.env` con los valores de prueba de tu entorno.

| Variable | Configuración de demo |
| --- | --- |
| `LEXI_DEMO_PROVIDERS` | `false` para consultar proveedores reales. La simulación y los endpoints ficticios solo se habilitan fuera de producción con `true`. |
| `LEXI_SIMULATE_EXCHANGE_FAILURE` | `false` al iniciar. En modo de proveedores simulados, usá `true` para probar la última lectura guardada. |
| `N8N_INVOICE_TOKEN`, `N8N_EXCHANGE_TOKEN`, `N8N_REMOVAL_TOKEN` | Tres secretos distintos. Generá cada valor con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. |
| `N8N_DEMO_DESTINATION` | `buzon5@lexinorma.example`. Buzón simulado. |

Prepará las cuentas de prueba usando una contraseña que podás ingresar después en el login. La asignación de DEMO-001 al Colaborador de la demo se hace si aún está libre.

```powershell
$env:DEMO_STAFF_PASSWORD = Read-Host 'Contraseña de las cuentas de personal ficticias'
Push-Location backend
node --env-file=.env scripts/demo5.js
$env:DEMO_BAJA_SERIE = 'recorrido'
$bajas = node --env-file=.env scripts/demoBajas.js | ConvertFrom-Json
Pop-Location
$bajas
```

Arrancá Express y Vite como arriba. Abrí el [Centro de agentes](http://127.0.0.1:5173/panel/agentes) después del login.

| Cuenta | Qué abrir y qué esperar |
| --- | --- |
| `cliente@lexinorma.example` · María | Abrí DEMO-001, sus documentos y sus facturas confirmadas. El Centro muestra **Triaje de consultas**. Creá un ticket y consultá su estado. Una vez publicado, vas a ver el texto aprobado. La URL directa de DEMO-002 devuelve `404` en Express. |
| `colaborador5@lexinorma.example` | En **Lector de facturas**, cargá el [JSON de prueba](frontend/src/assets/factura-demo.json). Con proveedores simulados, la factura de USD 113 queda en borrador. Marcá la revisión para confirmarla y consultala como María. Reenviar el mismo número y emisor devuelve `409`. En **Triaje**, abrí el ticket de María, revisá el borrador y publicalo. En **Asistente de privacidad**, ingresá los nombres de los campos de un formulario de prueba. En **Generador de comunicados**, editá, guardá o aprobá el borrador. |
| `auditor5@lexinorma.example` | En **Contable multimoneda**, convertí USD 113 para el 1 de junio de 2026 con la tasa de venta ficticia de 510,75. Vas a ver CRC 57.714,75, la fecha y la fuente. En **Analista de reportes**, seleccioná el periodo y cotejá el número y el total en colones de facturas confirmadas y los conteos de tickets. El **Centro de agentes** muestra la bitácora saneada. |
| `admin5@lexinorma.example` | En **Lector de facturas**, usá el panel de Hacienda. `0000000000` devuelve encontrado, `0000000001` devuelve sin resultado y `0000000002` simula indisponibilidad. Una factura de los dos últimos emisores queda pendiente. |

El Colaborador usa solo expedientes asignados en los agentes. El Administrador tiene alcance institucional en esos flujos. El Auditor ve agregados institucionales y lecturas, con acceso de lectura a la bitácora. En modo demo la tasa para el 1 de junio se carga con `demo5.js`. Las facturas en USD conservan la tasa de venta, su fecha, la fuente y el equivalente aplicado.

### Recordatorios internos de revisión

Aplicá [022_recordatorios_contradicciones.sql](backend/db/022_recordatorios_contradicciones.sql) después de 021. Configurá `N8N_CONTRACT_REMINDER_TOKEN` con un secreto propio de al menos 32 caracteres y reiniciá Express. Importá [Recordatorios contractuales](n8n/recordatorios-contractuales.json) y configurá ese token en el nodo HTTP con Header Auth, `Authorization: Bearer <token>`.

Al publicarlo, el flujo corre a las 08:00 de Costa Rica. También podés ejecutarlo manualmente. `POST /api/automatizaciones/recordatorios-contractuales` registra un aviso interno para cada tarea abierta vencida o que vence a más tardar mañana. Devuelve el conteo `recordatorios_registrados`. Repetir la ejecución sin nuevas tareas elegibles devuelve cero. El responsable y el administrador ven el aviso en el detector. El flujo funciona sin correo y sin DeepSeek.

RF-26 fija las 08:00 (hora de Costa Rica) para la actualización diaria del tipo de cambio desde Hacienda. Reimportá o actualizá el horario si habías publicado la versión de las 07:15.

### Recepción XML por correo (RF-25, HU-25)

Aplicá `023_facturas_correo.sql` y configurá `N8N_INVOICE_EMAIL_TOKEN` (al menos 32 caracteres) y `N8N_INVOICE_EMAIL_CASE` (código del expediente receptor con Colaborador responsable activo). El receptor de Express requiere proveedores en modo real.

`POST /api/automatizaciones/facturas-correo` acepta el XML binario de hasta 2 MiB con `Content-Type: application/xml`, `Authorization: Bearer <token>` e `Idempotency-Key` igual al SHA-256 hexadecimal del adjunto. Responde `201` con `{id, creada: true}` al registrar una factura o `200` con el mismo ID para un adjunto repetido. Importá [el flujo de recepción por correo](n8n/recepcion-facturas-correo.json) y configurá un buzón IMAP dedicado, Header Auth con el token del backend y credenciales SMTP. Sustituí las direcciones `example.invalid` antes de publicar. Habilitá solo `crypto` mediante `NODE_FUNCTION_ALLOW_BUILTIN=crypto` en el proceso o runner JavaScript de n8n. Ajustá la URL de Express si n8n usa otro host.

Probá con un XML ficticio enviado dos veces. Solo un registro nuevo dispara el aviso con el folio. Los archivos sin extensión XML, vacíos o mayores a 2 MiB se omiten. Si falla SMTP después del registro, revisá y reenviá el aviso por separado. El reenvío del adjunto conserva la factura existente y no dispara otro correo.

### Importar n8n y ensayar reintentos

Importá los JSON con **Import from File**. Cada nodo **Consultar Express** usa una credencial genérica **Header Auth** con nombre `Authorization` y valor `Bearer <token del flujo>`. Si n8n está en otro host o contenedor, ajustá la URL con el host de Express alcanzable por n8n. Para los dos nodos **Recibir evento**, elegí una credencial **Header Auth** de entrada independiente, por ejemplo `X-LexiNorma-Demo` con otro secreto. Usá la URL de prueba que muestra n8n al seleccionar **Listen for test event**. Los JSON se importan inactivos. Los webhooks de facturas y bajas devuelven el estado HTTP y el cuerpo JSON de Express. Si Express no responde, devuelven `502` con un mensaje general.

| Flujo | Demo |
| --- | --- |
| [Recepción de facturas](n8n/recepcion-facturas.json) | Enviá al webhook el [JSON de factura](frontend/src/assets/factura-demo.json) con `numero` igual a `N8N-DEMO-001`. El primer envío registra el borrador y el aviso simulado. Repetí el mismo cuerpo y verificá el mismo ID con `creado: false` y `aviso_registrado: false`. Si el monto cambia con el mismo número, Express devuelve `409`. |
| [Sincronización de tipo de cambio](n8n/sincronizacion-tipo-cambio.json) | Ejecutá manualmente dos veces. Ambas ejecuciones devuelven la misma fecha y la segunda devuelve `creada: false`. El horario exportado es 08:00 de Costa Rica al publicar el flujo. |
| [Procesamiento de bajas](n8n/procesamiento-bajas.json) | Enviá `{"id":"<folio confirmado>"}` usando el ID que imprimió `demoBajas.js`. El flujo revoca el acceso de la cuenta ficticia, resuelve la solicitud y registra el aviso simulado. El reintento conserva el folio y devuelve `resuelta_ahora: false` y `aviso_registrado: false`. El folio pendiente devuelve `409` desde Express. Para una primera resolución nueva, generá otra serie ficticia. |

Quedan pendientes la solicitud y confirmación de identidad por el usuario (RF-24/HU-24), las reglas de retención y el canal de correo real. La baja de demo solo admite folios marcados como ficticios y conserva el registro para auditoría. Los comunicados aprobados y los avisos de n8n quedan en el entorno de demo.

### Pruebas de Express

Con Express en modo demo y con una sesión normal, configurá `TEST_DEMO_PASSWORD` y `DEMO_STAFF_PASSWORD` en la terminal de pruebas y ejecutá desde la raíz. Las pruebas usan cuentas ficticias y guardan los resultados de la demo en Supabase.

```powershell
node --test backend/test/agents.integration.js
node --test backend/test/integrations.integration.js
```

Para probar la caída del tipo de cambio en modo simulado, reiniciá Express con `LEXI_SIMULATE_EXCHANGE_FAILURE=true` y seteá también `$env:LEXI_SIMULATE_EXCHANGE_FAILURE = 'true'` en la terminal que ejecuta la prueba. Volvé al modo normal después. Para probar 5C, cargá en la terminal de pruebas los tres tokens configurados para Express y ejecutá lo siguiente con los folios del script.

```powershell
$env:TEST_BAJA_CONFIRMADA = $bajas.confirmada.id
$env:TEST_BAJA_PENDIENTE = $bajas.pendiente.id
node --test backend/test/automation.integration.js
```

Se verificó Express contra PostgreSQL en Supabase para documentos, permisos, confirmaciones, reportes, bitácoras y reintentos concurrentes. En una instancia local de n8n 2.38.6 se importaron tres workflows, se ejecutó manualmente la sincronización y se probaron dos webhooks, incluido el reintento de una factura. La API pública de Hacienda entrega compra y venta USD/CRC sin clave; se consultó su endpoint y la respuesta incluyó fecha y ambos valores. La disponibilidad desde el entorno de despliegue se debe monitorear y respetar sus límites de consumo. [Documentación API de Hacienda](https://api.hacienda.go.cr/docs).

## Trazabilidad

- **RF-02/HU-02.** Express verifica bcrypt y JWT. La cookie es HttpOnly y PostgreSQL guarda el hash del token en `public.tokens_cuenta`. Cerrar sesión marca el token como usado.
- **RF-04/HU-04 y RF-06/HU-06.** Las consultas parametrizadas del listado y del detalle usan el identificador del Cliente autenticado como filtro de propietario.
- **RNF-03 y RNF-08.** El acceso mantiene etiquetas visibles, foco de teclado y avisos textuales.
- **RF-07/HU-07.** El detalle del expediente muestra las versiones autorizadas y abre el texto de cada sección con su intervalo de vigencia.
- **RF-08/HU-08, RF-09/HU-09 y RF-28/HU-28.** Recuperación por vigencia, abstención, comparación de preaviso y Rayos X con cita y folio.
- **RF-10/HU-10 y RF-17/HU-17.** Lectura de factura ficticia estructurada, borrador, confirmación de Colaborador y deduplicación.
- **RF-11/HU-11 y RF-19/HU-19.** Conversión, trazabilidad de la tasa de Hacienda y última lectura disponible ante fallas. La fuente cambiaria implementada es Hacienda, no BCCR.
- **RF-12/HU-12 y RF-18/HU-18.** Clasificación, borrador interno, publicación humana y consulta del ticket propio.
- **RF-13/HU-13, RF-14/HU-14 y RF-15/HU-15.** Reporte por periodo, revisión de campos con referencias y comunicados editables.
- **RF-16/HU-16 y RF-21/HU-21.** Centro según rol y bitácora de ejecución visible para Administrador y Auditor.
- **RF-20/HU-20.** Validación tributaria con estado y fuente identificables.
- **RF-25/HU-25, RF-26/HU-26 y RF-27/HU-27.** Flujos importables, autenticación independiente y reintentos sobre registros únicos.

### Perfil y huellas de trazabilidad

En **Mi perfil**, cada cuenta puede editar su nombre y teléfono. El correo y el rol se muestran como datos de solo lectura; Express limita la actualización a la cuenta de la sesión y valida el teléfono.

Rayos X muestra el SHA-256 del PDF y la versión exacta cuando la fuente es un contrato subido. En respuestas generadas con IA, también conserva el SHA-256 del prompt con los datos personales enmascarados. Las consultas de reglas locales no tienen hash de prompt porque no se envía texto a un modelo. Antes de iniciar Express actualizado, aplicá `backend/db/028_hash_prompt_bitacora.sql`; la migración agrega una columna nullable a la bitácora.

### Acceso administrado y rediseño del login

La pantalla `/login` sigue la jerarquía del mockup Stitch adaptada a la paleta oscura de LexiNorma CR: cabecera institucional, perfiles informativos y formulario con panel de permisos. Los perfiles no son un selector; Express determina los roles de cada cuenta. En `/registro`, cualquiera puede solicitar una cuenta de Cliente y aceptar las políticas. La cuenta queda en estado `pendiente`, sin rol ni acceso a login, expedientes o agentes.

Con sesión de **Administrador**, abrí **Panel → Usuarios y roles**, filtrá por `Pendiente de revisión` y elegí **Revisar solicitud**. **Aprobar como Cliente** activa la cuenta y asigna exclusivamente el rol Cliente; **Rechazar solicitud** deja el estado `rechazado`, sin rol ni acceso. Ambas decisiones se registran en bitácora. La cuenta aprobada usa la contraseña que eligió al solicitarla. Administración también puede crear cuentas de personal y asignar uno de los cuatro roles; Express cifra sus contraseñas con bcrypt y las bitácoras registran la acción. Para una base existente que ya aplicó las migraciones hasta la 032, aplicá `backend/db/033_solicitudes_registro.sql`. Si todavía no tenés la migración de creación administrativa 026, aplicala después de 025 y continuá las siguientes migraciones numeradas antes de la 033. La 033 ya está aplicada en el Supabase local configurado y se puede volver a ejecutar.

Verificación de esta actualización: `npm run build`, `npm test` y un recorrido PostgreSQL aislado que cubre solicitud, bloqueo de acceso previo a aprobación, aprobación y asignación exclusiva de Cliente, rechazo, alta administrativa e inicio de sesión. El proyecto Supabase local también recibió la migración 033 mediante TLS verificado.

#### Restablecer el acceso de Administración

Si existe una cuenta Administrador activa pero no se conoce su contraseña y el correo transaccional no está configurado, se puede cambiar sin guardar la contraseña en el repositorio ni en el historial de comandos. Aplicá `backend/db/034_restaurar_acceso_admin.sql` en Supabase. En PowerShell, desde `backend/`, ejecutá `npm.cmd run admin:reset-password`; ingresá el correo de la cuenta Administrador activa y escribí dos veces la nueva contraseña en el prompt oculto. El script solo funciona en terminal interactiva, actualiza el hash bcrypt directamente en Supabase, revoca sus sesiones y tokens pendientes y deja constancia de la acción. Nunca imprime ni escribe la contraseña.
