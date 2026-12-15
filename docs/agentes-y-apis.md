# Agentes de IA, APIs Externas y Workflows de n8n

## 1. Agentes de IA (8 capacidades en `backend/src/services/`)

Todos los agentes validan el rol en el servidor, registran su ejecución en `public.bitacoras_agentes` y aplican enmascaramiento de datos personales (`maskPersonalData` en `backend/src/services/aiClient.js`: cédulas, correos, teléfonos y cuentas IBAN) antes de enviar contexto a un proveedor LLM externo (`GEMINI_API_KEY` o `OPENAI_API_KEY`). Si no hay proveedor externo configurado, operan con reglas deterministas locales.

| # | Identificador / Nombre | Roles autorizados | Entradas | Salida esperada | Modo IA y protección de datos |
|---|---|---|---|---|---|
| 1 | `asistente_juridico` (Asistente jurídico RAG) | `Cliente`, `Colaborador`, `Administrador` | `pregunta`, `fecha`, `codigo_caso` | Respuesta fundada con cita (`clausula`, `documento`, `version`, `folio`) o `evidencia_insuficiente` | Recupera fragmentos autorizados y vigentes en PostgreSQL; sintetiza con LLM enmascarando PII (o regla de preaviso en modo local). |
| 2 | `contradicciones` (Detector de contradicciones) | `Colaborador`, `Administrador` | `adenda`, `fecha`, `codigo_caso` | Semáforo (`rojo`/`verde`/`amarillo`), pasajes comparados, sugerencia y `pendiente_revision` | Compara la adenda enmascarada contra fragmentos vigentes del contrato mediante LLM o comparación numérica local. |
| 3 | `facturas` (Lector de facturas) | `Colaborador`, `Administrador` (confirmar: `Colaborador`) | JSON estructurado de factura + `expediente` | Borrador/pendiente validado y convertido con datos de Hacienda + `analisis_ia` opcional | Valida emisor e importes, consulta la API pública de Hacienda para emisor y tipo de cambio, y opcionalmente genera observación fiscal sin PII. |
| 4 | `conversion` (Contable multimoneda) | `Colaborador`, `Auditor`, `Administrador` | `monto`, `operacion` (`compra`/`venta`), `fecha` | Conversión USD→CRC exacta en PostgreSQL + tasa, fecha, fuente y `nota_ia` opcional | Sin PII; cálculo exacto en SQL y explicación opcional con LLM. |
| 5 | `consultas` (Triaje de consultas) | `Cliente`, `Colaborador`, `Administrador` | `expediente`, `asunto`, `mensaje` | Ticket `nuevo` con `categoria`, `prioridad` y `respuesta_sugerida_ia` (oculta al cliente) | Clasifica y redacta borrador con LLM usando texto enmascarado (o regex local); publicación requiere confirmación humana. |
| 6 | `reportes` (Analista de reportes) | `Auditor`, `Administrador` | `desde`, `hasta` | Totales agregados de facturas confirmadas y tickets + `resumen_ejecutivo` opcional | Solo envía métricas agregadas (cero datos personales) al LLM. |
| 7 | `privacidad` (Asistente de privacidad) | `Colaborador`, `Auditor`, `Administrador` | `formulario` | Hallazgos de cumplimiento Ley N.° 8968 y referencias legales (`revisión humana`) | Reglas Ley N.° 8968 + análisis LLM sobre descripción enmascarada del formulario. |
| 8 | `comunicados` (Generador de comunicados) | `Colaborador`, `Administrador` | `tema`, `audiencia`, `contexto` | Borrador persistido en `public.comunicados` | Selecciona una plantilla local sin copiar el texto de entrada. El autor guarda, aprueba o descarta. Las decisiones finales requieren confirmación y comentario, y registran autor y fecha. |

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
