# Estado del proyecto

Revisión realizada el 15 de diciembre de 2026 sobre `main`. Se contrastó el código con el anteproyecto, el levantamiento RF/RNF y el libro de marca entregados por la estudiante, y se revisaron permisos de Supabase. El porcentaje es una estimación técnica, no una nota ni una garantía de operación en producción.

## Avance estimado

La guía general del curso propone pesos por área. Se calificó cada área según evidencia en código y pruebas, no según lo que afirma la documentación. El avance de código (seguridad, funcionalidad, arquitectura, datos, agentes, APIs, n8n y pruebas) queda en **83%**. Al sumar GitHub y documentación, el avance ponderado total queda en **81%**.

| Área de la guía | Peso | Evaluación | Evidencia y límite principal |
| --- | ---: | ---: | --- |
| Seguridad | 25% | 92% | JWT exige secreto; sesión revocable en base de datos; permisos por rol; límites, validación, consultas parametrizadas y cabeceras defensivas. Se corrigieron RLS y permisos públicos del catálogo en Supabase. Revisión estática, no auditoría profesional ni pentest. |
| Funcionalidad real | 20% | 80% | Pantallas conectadas a rutas y recorrido de agentes probado con PostgreSQL aislado. Datos de demostración existen y algunos proveedores tienen modo simulado. |
| Stack y arquitectura | 6% | 95% | React/Vite y Express separados; config, models, controllers, routes, middlewares, services y tests están en uso. |
| Base de datos | 6% | 80% | PostgreSQL relacional, migraciones, datos y diccionario presentes. Faltan evidencias de recuperación desde respaldo y de instalación limpia por otra persona. |
| Agentes de IA | 10% | 75% | Ocho capacidades están implementadas y cubiertas por una prueba de recorrido local. El proveedor real requiere configuración y el set de evaluación exigido para medir citas, abstenciones y contradicciones no está completo. |
| APIs externas | 4% | 85% | Hacienda aporta consulta tributaria y un endpoint público de tipo de cambio sin clave. El backend consultó la tasa real del 15/12/2026, la guardó en Supabase y registró HTTP 200; aún falta una consulta tributaria de extremo a extremo en el entorno desplegado. |
| n8n | 5% | 55% | Hay más de tres workflows exportados y rutas protegidas. No se verificó en esta sesión una ejecución en la instancia real con credenciales de producción. |
| Pruebas | 4% | 85% | `npm test`: 36/36 pruebas unitarias pasan; `npm run test:beta` pasa y `npm run build` compila el frontend. `npm audit` no reportó vulnerabilidades conocidas en las 291 dependencias analizadas. Faltan evaluación de carga, auditoría de accesibilidad y recorridos con servicios externos reales. |
| GitHub | 10% | 65% | `main` está presente en origin y se verificó que el remoto refleja el último cambio publicado. Solo se encontró `main`; no se verificó flujo de PR con `develop` ni revisión por pares. |
| Anteproyecto y documentación | 10% | 75% | Hay README, diccionario, ficha de agentes/APIs y trazabilidad RF/HU/RNF. Los documentos fuente y mockups se entregaron fuera del repositorio, y falta la evidencia visual y operativa de aceptación de todas las pantallas. |

El 83% de código es el subtotal ponderado de las primeras ocho áreas (66,55 puntos de 80). El 81% total suma también GitHub y documentación (80,55 puntos de 100). Las áreas tienen puntuación de revisión, así que no equivalen al porcentaje de requisitos de negocio aprobados.

## Funciones del anteproyecto revisadas aparte

El anteproyecto define RF-01 a RF-28 y RNF-01 a RNF-08; el levantamiento agrega RF-29 a RF-38 y RNF-09 a RNF-16. No sumé estos identificadores de negocio de nuevo al porcentaje de la guía general para evitar doble conteo. El código cubre una parte amplia de acceso, cuatro roles, expedientes, versiones, RAG contractual y normativo, Rayos X, ocho agentes, operación de facturas y consultas, auditoría, perfil, consentimiento y solicitud de cuenta.

El snapshot de SINALEVI del 13/10/2026 se mantiene como una limitación aceptada y no se cuenta como trabajo abierto.

Los pendientes que impiden marcar otros requisitos como cerrados son:

1. **RF-19/20 y RNF-04:** la fuente cambiaria es Hacienda; ya se validó una lectura real. Hace falta revisar errores y límites desde el entorno desplegado; la consulta tributaria también requiere una comprobación con una identificación ficticia válida.
2. **RF-25/26/27 y RF-34:** activar y ejecutar los workflows reales con OAuth, URL HTTPS alcanzable y secretos de servicio correctos. Los JSON y las rutas existen; no basta con tenerlos exportados.
3. **RF-03/24, RNF-06:** terminar de comprobar el correo real, la notificación final de baja y la política institucional de retención, eliminación y anonimización con asesoría del responsable de datos.
4. **RNF-02/03/08/12/13/14/15/16:** medir p95 y concurrencia, revisar navegación móvil/teclado/contraste con herramienta de accesibilidad, probar compatibilidad de navegadores y documentar respaldo y restauración. La compilación no reemplaza estas verificaciones.
5. **Comparación visual de Stitch:** recorrer y comparar todas las pantallas de escritorio y móvil; el libro de marca confirma paleta, Newsreader, Hanken Grotesk, voz y estilo, pero no se ejecutó una revisión visual completa en esta sesión.

## Evidencia comprobada en esta revisión

- `npm test`: 36 pruebas unitarias pasan; incluye recorrido de los ocho agentes en PostgreSQL aislado, validaciones del importador de leyes y controles de privacidad para la consulta a Hacienda.
- `npm audit`: 291 dependencias analizadas; no se reportaron vulnerabilidades conocidas en el momento de esta consulta.
- `npm run build`: pasó al repetirlo con permisos para que esbuild leyera las dependencias del workspace. La primera ejecución bajo el sandbox fue bloqueada al leer `../../..`; no era un error de compilación del frontend.
- La ingesta desde Drive sí tiene código: workflow `n8n/sincronizacion-catalogo-normativo-drive.json`, endpoint autenticado `/api/automatizaciones/catalogo-normativo` y pruebas de sus triggers, tipos de contenido y ZIP. El workflow está deliberadamente inactivo; faltan OAuth, token válido, backend accesible y un ZIP actualizado.
- Supabase reportó RLS deshabilitado para `public.catalogo_leyes` y `public.catalogo_articulos`. Se aplicó `036_catalogo_normativo_rls.sql`: ambos tienen RLS, las claves `anon` y `authenticated` no tienen lectura, y `service_role` mantiene acceso backend. El chequeo de seguridad de Supabase quedó sin hallazgos críticos.
- `public.tipos_cambio` almacena tasas reales de Hacienda con RLS y permisos restringidos. El 15/12/2026 el backend recibió compra ₡438,78 y venta ₡445,11, lo registró en Supabase y dejó el evento de integración con HTTP 200. `public.tipos_cambio_bccr` permanece como tabla histórica y ya no se usa para lecturas nuevas.
- La guía de marca especifica obsidiana `#131317`, grafito `#1F1F23`, burdeos `#8B1E32`, plata `#C3C7CD`, marfil `#E4E1E7`, Newsreader y Hanken Grotesk. La UI ya usa la dirección visual oscura y las tipografías del manual.
- El panel tiene un enlace de teclado para saltar la navegación y enfocar el contenido principal. La revisión completa de contraste, lector de pantalla y pantallas responsivas sigue pendiente; el navegador local no estuvo disponible en esta revisión.
- El historial local de archivos revisado no muestra `.env` rastreado; `.gitignore` excluye `.env`, dependencias y compilaciones y conserva `.env.example`. No se imprimieron valores de configuración.

## Orden sugerido para cerrar el trabajo

1. Completar credenciales de n8n y hacer recorridos de extremo a extremo para catálogo, tipo de cambio de Hacienda y facturas, verificando idempotencia y bitácoras.
2. Revisar por rol el aislamiento de los datos en Supabase y comprobar la consulta tributaria con una identificación de prueba.
3. Probar desde una cuenta Cliente, Colaborador, Administrador y Auditor; guardar capturas de móvil y escritorio contra Stitch.
4. Completar pruebas de aceptación RF/RNF, accesibilidad y carga, además de respaldo y restauración.
5. Repetir compilación y pruebas en CI y conservar evidencia del cierre.

La carpeta de Drive contiene una fuente de catálogo, pero ni Google Drive ni un RAG garantizan por sí solos que estén incluidas y actualizadas todas las leyes. Cada importación debe conservar procedencia y fecha; una norma que no esté en el catálogo debe consultarse en SINALEVI antes de presentarla como vigente.

## Verificación adicional de cierre (15 de diciembre de 2026)

- `npm test`: 36/36 pruebas pasan. `npm run test:beta`: 1/1 recorrido pasa con PostgreSQL aislado. `npm run build --workspace frontend`: compilación correcta con `--configLoader native`.
- Se probó en el Supabase configurado el inicio de sesión, lectura de sesión y cierre para Administrador, Colaborador, Auditor, María Demo y Diego Demo. Los dos Clientes pudieron abrir su expediente propio y recibieron `404` para el ajeno; las sesiones usadas quedaron revocadas.
- Se ejecutó una actualización real del tipo de cambio desde Hacienda: HTTP 200 y lectura guardada para 2026-12-15 (compra ₡438,78; venta ₡445,11). No usa BCCR ni una clave de pago.
- Se validó instalación reproducible desde un archivo limpio del commit: `npm ci`, `npm test` (36/36), `npm run test:beta` (1/1) y `npm run build` pasaron sin `.env` ni `node_modules` del workspace. El workflow `.github/workflows/beta-ci.yml` ahora corre también al hacer push a `main`, además de pull requests y ejecución manual; GitHub Actions completó el último push con resultado exitoso.
- Los asesores de Supabase no reportan hallazgos de salud. El aviso informativo de RLS sin políticas se contrastó con permisos: `anon` y `authenticated` no tienen `SELECT` sobre las tablas inspeccionadas. Se corrigieron las 16 claves foráneas sin índice con `038_indices_foraneas.sql`; quedan avisos informativos de índices sin uso, que requieren tráfico representativo antes de decidir si se eliminan.
- DeepSeek está configurado en el backend, pero no se hizo una llamada facturable durante esta verificación para respetar el presupuesto limitado de la cuenta. Las pruebas de IA usan respuestas simuladas.
- Las exportaciones de n8n están en el repositorio, pero los siete workflows permanecen inactivos. No hay URL ni API key de la instancia n8n accesibles desde este entorno y el puerto local 5678 no responde; tampoco están configurados SMTP ni un proveedor de correo. No se ejecutaron flujos que pudieran enviar mensajes reales.
- No se hizo una consulta tributaria en vivo porque no hay una identificación de prueba autorizada que se haya confirmado como ficticia. La lógica de la API está cubierta por pruebas con proveedor simulado; el ejemplo de Hacienda no se trató como identificador ficticio.
- Sigue pendiente la comparación visual de todas las pantallas, la auditoría de accesibilidad, las mediciones de carga y un ensayo documentado de restauración. La instalación limpia y CI sí se verificaron después; no se ejecutaron pruebas de carga ni restauración contra el proyecto productivo porque requieren un entorno de pruebas y criterios definidos.

El estimado general del 81% de este documento no se recalculó con esta revisión. Los resultados anteriores amplían la evidencia técnica, pero no reemplazan las integraciones, revisiones y pruebas pendientes indicadas arriba.

## Verificación posterior para preparar la presentación

- Se restauraron las dependencias con `npm ci` en el workspace. Express y Vite quedaron levantados localmente; `GET /api/health` y la portada respondieron HTTP 200.
- Se abrió `/login` en Edge y se verificó visualmente en escritorio: logo, paleta oscura, selector claro/oscuro, cuatro roles, formulario etiquetado y explicación de permisos. No se ingresaron credenciales durante esta revisión. La vista móvil sigue pendiente.
- Tras la instalación, `npm test` volvió a pasar (36/36), `npm run test:beta` pasó (1/1) y `npm run build` compiló. Tanto `npm audit --omit=dev` como `npm audit` consultaron npm y reportaron cero vulnerabilidades.
- Se añadió [guion-video-demo.md](guion-video-demo.md), con un recorrido de 4–6 minutos, prompts prudentes, alcance real de cada una de las ocho capacidades y límites que deben explicarse.
- n8n continúa sin verificación en vivo: no hay URL ni API key disponibles aquí, y los workflows exportados no llevan vínculos de credenciales. No se activaron workflows ni se enviaron correos.

## Mejora de salud del servicio

- `GET /api/health` se conserva como comprobación de liveness de Express, sin depender de PostgreSQL.
- `GET /api/health/ready` ejecuta una consulta de disponibilidad en la base configurada y devuelve `503` si no está configurada o no responde. La respuesta informa únicamente el estado de la dependencia y no incluye mensajes internos ni secretos.
- Se añadieron pruebas unitarias para ambas respuestas. En la verificación actual pasan `npm test` (38/38), `npm run test:beta` (1/1) y `npm run build`; el backend local respondió `200` en liveness y readiness con PostgreSQL disponible. Esto mejora la supervisión del backend, pero no reemplaza la instalación, respaldo/restauración, accesibilidad, pruebas de carga ni verificación de n8n pendientes arriba.

## Ajuste de navegación en pantallas angostas

- Bajo 38 rem, la navegación del panel usa una cuadrícula que muestra las opciones en una o dos filas, según el rol y la ruta, en vez de dejar todas en una única fila horizontal desplazable.
- Se aumentó el espacio inferior para que la barra fija no cubra el contenido del panel y se mantienen en cuenta los márgenes seguros de dispositivos móviles.
- El cambio está compilado; todavía falta una inspección visual en un dispositivo móvil real y revisar foco, contraste y lector de pantalla.

## Integridad de los workflows exportados

- La suite unitaria comprueba los siete JSON de n8n: estructura parseable, nombres e IDs únicos, conexiones que apuntan a nodos existentes y estado inactivo al importar.
- Es una protección de integridad del repositorio. No confirma OAuth, credenciales, acceso de red, activación ni ejecución en la instancia real de n8n.
