# Estado del proyecto

Revisión estática realizada el 15 de diciembre de 2026 sobre `main`, commit `8b7f9ab`, contrastando el código con el anteproyecto, el levantamiento RF/RNF y el libro de marca entregados por la estudiante. El porcentaje es una estimación técnica, no una nota ni una garantía de operación en producción.

## Avance estimado

La guía general del curso propone pesos por área. Se calificó cada área según evidencia en código y pruebas, no según lo que afirma la documentación. El avance de código (seguridad, funcionalidad, arquitectura, datos, agentes, APIs, n8n y pruebas) queda en **81%**. Al sumar GitHub y documentación, el avance ponderado total queda en **79%**.

| Área de la guía | Peso | Evaluación | Evidencia y límite principal |
| --- | ---: | ---: | --- |
| Seguridad | 25% | 90% | JWT exige secreto; sesión revocable en base de datos; permisos por rol; límites, validación, consultas parametrizadas y cabeceras defensivas. Revisión estática, no auditoría profesional ni pentest. |
| Funcionalidad real | 20% | 80% | Pantallas conectadas a rutas y recorrido de agentes probado con PostgreSQL aislado. Datos de demostración existen y algunos proveedores tienen modo simulado. |
| Stack y arquitectura | 6% | 95% | React/Vite y Express separados; config, models, controllers, routes, middlewares, services y tests están en uso. |
| Base de datos | 6% | 80% | PostgreSQL relacional, migraciones, datos y diccionario presentes. Faltan evidencias de recuperación desde respaldo y de instalación limpia por otra persona. |
| Agentes de IA | 10% | 75% | Ocho capacidades están implementadas y cubiertas por una prueba de recorrido local. El proveedor real requiere configuración y el set de evaluación exigido para medir citas, abstenciones y contradicciones no está completo. |
| APIs externas | 4% | 55% | Hay clientes backend para BCCR y Hacienda y visualización de sus estados. No se verificó una llamada real desde el entorno de despliegue. |
| n8n | 5% | 55% | Hay más de tres workflows exportados y rutas protegidas. No se verificó en esta sesión una ejecución en la instancia real con credenciales de producción. |
| Pruebas | 4% | 85% | `npm test`: 35/35 pruebas unitarias pasan y `npm run build` compila el frontend. Faltan evaluación de carga, accesibilidad y recorridos con servicios externos reales. |
| GitHub | 10% | 65% | `main` está presente en origin y el último commit local coincide con origin al iniciar la revisión. Solo se encontró `main`; no se verificó flujo de PR con `develop` ni revisión por pares. |
| Anteproyecto y documentación | 10% | 75% | Hay README, diccionario, ficha de agentes/APIs y trazabilidad RF/HU/RNF. Los documentos fuente y mockups se entregaron fuera del repositorio, y falta la evidencia visual y operativa de aceptación de todas las pantallas. |

El 81% de código es el subtotal ponderado de las primeras ocho áreas (64,85 puntos de 80). El 79% total suma también GitHub y documentación (78,85 puntos de 100). Las áreas tienen puntuación de revisión, así que no equivalen al porcentaje de requisitos de negocio aprobados.

## Funciones del anteproyecto revisadas aparte

El anteproyecto define RF-01 a RF-28 y RNF-01 a RNF-08; el levantamiento agrega RF-29 a RF-38 y RNF-09 a RNF-16. No sumé estos identificadores de negocio de nuevo al porcentaje de la guía general para evitar doble conteo. El código cubre una parte amplia de acceso, cuatro roles, expedientes, versiones, RAG contractual y normativo, Rayos X, ocho agentes, operación de facturas y consultas, auditoría, perfil, consentimiento y solicitud de cuenta.

Los pendientes que impiden marcar esos requisitos como cerrados son:

1. **RF-07/08, RF-31/32 y RNF-11:** el catálogo cargado corresponde a una extracción de SINALEVI del 13/10/2026; la consulta muestra su fecha y se abstiene si excede el umbral configurado. Aún falta cargar un snapshot oficial más reciente y ejecutar una evaluación representativa de citas, abstención y contradicciones.
2. **RF-19/20 y RNF-04:** probar BCCR y Hacienda con credenciales y conectividad del entorno real; conservar los estados de error y contingencia que ya implementa el backend.
3. **RF-25/26/27 y RF-34:** activar y ejecutar los workflows reales con OAuth, URL HTTPS alcanzable y secretos de servicio correctos. Los JSON y las rutas existen; no basta con tenerlos exportados.
4. **RF-03/24, RNF-06:** terminar de comprobar el correo real, la notificación final de baja y la política institucional de retención, eliminación y anonimización con asesoría del responsable de datos.
5. **RNF-02/03/08/12/13/14/15/16:** medir p95 y concurrencia, revisar navegación móvil/teclado/contraste con herramienta de accesibilidad, probar compatibilidad de navegadores y documentar respaldo y restauración. La compilación no reemplaza estas verificaciones.
6. **Comparación visual de Stitch:** recorrer y comparar todas las pantallas de escritorio y móvil; el libro de marca confirma paleta, Newsreader, Hanken Grotesk, voz y estilo, pero no se ejecutó una revisión visual completa en esta sesión.

## Evidencia comprobada en esta revisión

- `npm test`: 35 pruebas unitarias pasan; incluye recorrido de los ocho agentes en PostgreSQL aislado y validaciones del importador de leyes.
- `npm run build`: pasó al repetirlo con permisos para que esbuild leyera las dependencias del workspace. La primera ejecución bajo el sandbox fue bloqueada al leer `../../..`; no era un error de compilación del frontend.
- La ingesta desde Drive sí tiene código: workflow `n8n/sincronizacion-catalogo-normativo-drive.json`, endpoint autenticado `/api/automatizaciones/catalogo-normativo` y pruebas de sus triggers, tipos de contenido y ZIP. El workflow está deliberadamente inactivo; faltan OAuth, token válido, backend accesible y un ZIP actualizado.
- La guía de marca especifica obsidiana `#131317`, grafito `#1F1F23`, burdeos `#8B1E32`, plata `#C3C7CD`, marfil `#E4E1E7`, Newsreader y Hanken Grotesk. La UI ya usa la dirección visual oscura y las tipografías del manual.
- El historial local de archivos revisado no muestra `.env` rastreado; `.gitignore` excluye `.env`, dependencias y compilaciones y conserva `.env.example`. No se imprimieron valores de configuración.

## Orden sugerido para cerrar el trabajo

1. Actualizar el ZIP del catálogo en Drive con una extracción reciente y ejecutar importación completa; confirmar cantidad, hashes, fecha y búsqueda de artículos desde la app.
2. Completar credenciales de n8n y hacer recorridos de extremo a extremo para catálogo, BCCR y facturas, verificando idempotencia y bitácoras.
3. Probar desde una cuenta Cliente, Colaborador, Administrador y Auditor; guardar capturas de móvil y escritorio contra Stitch.
4. Completar pruebas de aceptación RF/RNF, accesibilidad y carga, además de respaldo y restauración.
5. Repetir compilación y pruebas en CI y conservar evidencia del cierre.

La carpeta de Drive contiene una fuente de catálogo, pero ni Google Drive ni un RAG garantizan por sí solos que estén incluidas y actualizadas todas las leyes. Cada importación debe conservar procedencia y fecha; una norma que no esté en el catálogo debe consultarse en SINALEVI antes de presentarla como vigente.
