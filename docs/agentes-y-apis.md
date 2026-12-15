# Agentes de IA, APIs Externas y Workflows de n8n

## 1. Agentes (8 capacidades en `backend/src/services/`)

LexiNorma implementa ocho capacidades de agente; no son ocho modelos separados. El backend comparte un cliente de IA configurable. Las capacidades que lo usan lo hacen de forma opcional cuando hay un proveedor configurado; de lo contrario, aplican la alternativa local descrita abajo. Express valida los roles y registra las ejecuciones en `public.bitacoras_agentes`. Antes de enviar contexto compatible a un LLM, el cliente enmascara identificaciones, correos, teléfonos e IBAN. Es una capa de protección, no una garantía para todo dato personal posible.

En **Centro de agentes** aparecen las seis herramientas generales que habilita el rol activo. El Asistente Jurídico y el Detector de Contradicciones también se muestran cuando hay un expediente disponible, aunque sus rutas viven en la consola jurídica. Por eso la cantidad visible depende del rol: Administrador puede ver ocho capacidades, Colaborador siete, Auditor tres y Cliente dos.

| # | Identificador / nombre | Roles | Qué hace | IA y límites |
|---|---|---|---|---|
| 1 | `asistente_juridico` · Asistente jurídico RAG | Cliente, Colaborador, Administrador por expediente; Normativa para cualquier rol autenticado | Recupera cláusulas y artículos según permiso, fecha y vigencia; devuelve citas, trazabilidad o abstención. | Puede sintetizar con LLM y valida la cita. La lectura exacta de cláusula y la regla compatible de preaviso son locales. El catálogo de leyes es un snapshot, no una consulta en vivo. |
| 2 | `contradicciones` · Detector de contradicciones | Colaborador, Administrador | Compara una adenda con cláusulas vigentes; guarda semáforo, cita y borrador pendiente de revisión. | Esta ruta usa reglas locales para plazos de preaviso, pago y entrega; no llama al LLM. No detecta de forma general cualquier contradicción jurídica. |
| 3 | `facturas` · Lector de facturas | Operación: Colaborador y Administrador; Cliente solo lectura de facturas autorizadas | Recibe los campos extraídos de un comprobante, valida importes, consulta Hacienda y guarda borrador o revisión pendiente. | La extracción del archivo es un paso aparte. La observación de IA es opcional. Solo Colaborador puede confirmar; esto no presenta la factura ante Hacienda. |
| 4 | `conversion` · Contable multimoneda | Colaborador, Auditor, Administrador | Convierte USD a CRC con tasa, fecha y fuente registradas. | PostgreSQL hace el cálculo exacto; un LLM puede añadir una explicación breve. |
| 5 | `consultas` · Triaje de consultas | Cliente, Colaborador, Administrador | Registra un ticket por expediente, categoría, prioridad y borrador interno. | Clasificación y sugerencia por LLM son opcionales; si no, aplica reglas locales. La respuesta al Cliente necesita publicación humana. |
| 6 | `reportes` · Analista de reportes | Auditor, Administrador | Calcula cuatro indicadores de facturación y atención en SQL para un período. | El LLM, si está configurado, solo redacta el resumen de cifras ya calculadas. |
| 7 | `privacidad` · Asistente de privacidad | Colaborador, Auditor, Administrador | Señala campos potencialmente sensibles y ofrece referencias a la Ley N.° 8968. | Usa reglas y palabras clave locales; no llama a una IA externa ni determina por sí solo el cumplimiento legal. |
| 8 | `comunicados` · Generador de comunicados | Colaborador, Administrador | Crea un borrador institucional editable. | Parte de plantillas locales y puede usar LLM si está configurado y no detecta identificadores. Aprobar o descartar exige confirmación humana. |

### Anulación interna de facturas (RF-17)

`POST /api/agentes/facturas/anular` requiere cookie de sesión y origen permitido. Recibe `expediente`, `id` (folio como texto), `confirmar: true` y `motivo` (1 a 500 caracteres). El Administrador y el Colaborador asignado reciben `200` con el folio y el estado `anulada`. Devuelve `400` si falta la confirmación o el motivo, `403` por rol, `404` por expediente inaccesible y `409` si el expediente está cerrado o la factura ya no se puede anular.

### Bitácora de agentes (RF-21)

`GET /api/agentes/bitacora` requiere rol de Administrador o Auditor. Acepta `desde`, `hasta`, `estado`, `agente` (identificador de la tabla anterior) y `folio` (entero positivo como texto). Combina los filtros antes de devolver hasta 100 ejecuciones en orden descendente de folio. Un agente o folio inválido devuelve 400.

## 2. APIs Externas (`backend/src/services/providers.js`)

- **Ministerio de Hacienda (RF-20):** `POST /api/integraciones/hacienda` acepta `identificacion` y `tipo_identificacion` opcional (`fisica`, `juridica`, `dimex` o `nite`). Administrador y Colaborador pueden consultar. El resultado incluye fuente, fecha y situación tributaria disponible. Un formato incorrecto devuelve 400. Un fallo del proveedor devuelve 503 y queda como pendiente en la bitácora, sin guardar el número consultado en ese registro. Las respuestas exitosas y los 404 se conservan 15 minutos en una caché temporal en memoria del backend para reducir llamadas repetidas; los errores de proveedor no se almacenan. [API oficial](https://api.hacienda.go.cr/docs).
- **Tipo de cambio (RF-19):** consulta `GET https://api.hacienda.go.cr/indicadores/tc/dolar`, endpoint público sin clave que devuelve compra, venta y fecha. El backend limita la espera a cinco segundos, valida la respuesta, registra la llamada y guarda una lectura por fecha en `public.tipos_cambio`. No requiere suscripción al BCCR.
- `GET /api/integraciones/tipo-cambio` solo lee la última tasa guardada; `POST /api/automatizaciones/tipo-cambio` actualiza la lectura desde el flujo diario n8n. Si la API falla, se conserva y etiqueta la última lectura; si nunca hubo una, se informa no disponible.
- Con `LEXI_DEMO_PROVIDERS=true`, la tasa se etiqueta `Hacienda simulado`. La tabla anterior `public.tipos_cambio_bccr` se conserva para el historial antiguo, pero la app ya no la consulta.

## 3. Workflows de n8n (`n8n/*.json`)

Todos usan credenciales de servicio `Bearer` independientes y de larga duración (no JWT de usuario) contra `/api/automatizaciones/*`:

1. **`n8n/recepcion-facturas.json`:** Disparador `Webhook POST /lexinorma-5-facturas` → llama `POST /api/automatizaciones/facturas` con `N8N_INVOICE_TOKEN` → registra factura idempotente y marca aviso simulado.
2. **`n8n/sincronizacion-tipo-cambio.json`:** Disparador `Schedule 08:00 America/Costa_Rica` (y manual) → llama `POST /api/automatizaciones/tipo-cambio` con `N8N_EXCHANGE_TOKEN` → consulta Hacienda y actualiza `tipos_cambio`.
3. **`n8n/procesamiento-bajas.json`:** Disparador `Webhook POST /lexinorma-5-bajas` → llama `POST /api/automatizaciones/bajas` con `N8N_REMOVAL_TOKEN` → resuelve solicitudes confirmadas, revoca sesiones e inactiva la cuenta. Además, la ruta `POST /api/cuenta/baja` puede notificar opcionalmente `N8N_REMOVAL_WEBHOOK_URL`.
