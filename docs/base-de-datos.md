# Base de datos · LexiNorma CR (PostgreSQL)

El esquema está normalizado en tercera forma normal (3FN) y se ejecuta íntegramente en PostgreSQL mediante los scripts de [`backend/db/`](../backend/db/) en orden numérico:

1. `001_cuentas.sql`
2. `002_expedientes.sql`
3. `002b_tablas_sistema.sql`
4. `003_documentos_demo.sql`
5. `004_operacion_agentes.sql`
6. `005_fuente_validacion.sql`
7. `006_automatizaciones.sql`
8. `007_contrato_demo.sql`
9. `008_gobernanza_usuario.sql`
10. `009_indices_y_constraints.sql`
11. `010_contratos_pdf.sql`
12. `011_bloqueo_acceso.sql`
13. `012_rol_activo.sql`
14. `013_gestion_usuarios.sql`
15. `014_colaboradores_expediente.sql`
16. `015_formatos_contrato.sql`
17. `016_ciclo_vigencia_contratos.sql`
18. `017_borradores_contradicciones.sql`
19. `018_revision_comunicados.sql`
20. `019_anulacion_facturas.sql`
21. `020_ciclo_tickets.sql`
22. `021_hitos_firmas_expediente.sql`
23. `021_tareas_contradicciones.sql`
24. `022_recordatorios_contradicciones.sql`
25. `023_facturas_correo.sql`
26. `024_auditoria_general.sql`
27. `025_auditoria_decisiones.sql`
28. `026_catalogo_normativo.sql`
29. `027_bitacora_seguridad_solo_insercion.sql`
30. `028_hash_prompt_bitacora.sql`
31. `029_historial_respuestas_tickets.sql`
32. `030_aprobaciones_humanas.sql`

## Diagrama Entidad-Relación

```mermaid
erDiagram
    usuarios ||--o{ usuario_roles : "tiene"
    roles ||--o{ usuario_roles : "asigna"
    usuarios ||--o{ tokens_cuenta : "posee"
    usuarios ||--o{ consentimientos_usuario : "acepta"
    versiones_politicas ||--o{ consentimientos_usuario : "versiona"
    usuarios ||--o{ solicitudes_eliminacion_datos : "solicita"
    usuarios ||--o{ expedientes : "es_cliente"
    usuarios ||--o{ expedientes : "es_abogado"
    usuarios ||--o{ expediente_colaboradores : "colabora"
    expedientes ||--o{ expediente_colaboradores : "asigna"
    usuarios ||--o{ documentos : "sube"
    usuarios ||--o{ comunicados : "redacta"
    usuarios ||--o{ bitacoras_agentes : "ejecuta"
    usuarios ||--o{ aprobaciones : "decide"
    facturas ||--o{ aprobaciones : "se confirma"
    comunicados ||--o{ aprobaciones : "se revisa"
    expedientes ||--o{ documentos : "contiene"
    documentos ||--o{ fragmentos_rag : "divide_en"
    expedientes ||--o{ facturas : "asocia"
    proveedores_clientes_hacienda ||--o{ facturas : "emite"
    expedientes ||--o{ tickets_consultas : "recibe"
    usuarios ||--o{ tickets_consultas : "abre_o_responde"
```

## Diccionario de datos

| Tabla | Propósito | Clave primaria | Relaciones principales |
|---|---|---|---|
| `public.roles` | Catálogo de roles del sistema (`Cliente`, `Colaborador`, `Auditor`, `Administrador`). | `id_rol` | Referenciada por `usuario_roles` |
| `public.usuarios` | Cuentas de acceso, hash `bcrypt`, estado (`activo`, `inactivo`, `suspendido`). | `id_usuario` | Central para seguridad, expedientes y auditoría |
| `public.usuario_roles` | Relación N:M entre usuarios y roles. | `id_usuario_rol` | FK `id_usuario` -> `usuarios`, `id_rol` -> `roles` |
| `public.tokens_cuenta` | Hash SHA-256 de tokens de `sesion` y `recuperacion` con expiración y revocación (`usado_en`). | `id_token` | FK `id_usuario` -> `usuarios` |
| `public.versiones_politicas` | Versiones publicadas de `privacidad` y `terminos` (única por `tipo, version`). | `id_politica` | Referenciada por `consentimientos_usuario` |
| `public.consentimientos_usuario` | Registro auditable de aceptación de políticas y términos (Ley N.° 8968). | `id_consentimiento` | FK `id_usuario` -> `usuarios`, `id_politica` -> `versiones_politicas` |
| `public.solicitudes_eliminacion_datos` | Solicitudes de baja/anonimización con confirmación de identidad y detalle de retención legal. | `id_solicitud` | FK `id_usuario` -> `usuarios` |
| `public.expedientes` | Casos jurídicos con código único, cliente propietario y abogado responsable. | `id_expediente` | FK `id_cliente`, `id_abogado_responsable` -> `usuarios` |
| `lexinorma_private.expediente_colaboradores` | Asignaciones adicionales de Colaboradores. El responsable se registra en el expediente. | `id_expediente`, `id_usuario` | FK a `expedientes` y `usuarios` |
| `lexinorma_private.contratos_pdf` | Original privado de cada versión cargada como PDF, DOCX o TXT, con formato y huella SHA-256. | `id_documento` | FK a `documentos` |
| `lexinorma_private.borradores_contradicciones` | Comparación de preaviso pendiente de revisión, con resultado mínimo, fecha de referencia y fuente. | `id_bitacora` | FK a `bitacoras_agentes`, `expedientes` y `fragmentos_rag` |
| `public.documentos` | Versiones documentales por expediente con vigencia (`fecha_vigencia_inicio/fin`) y `nivel_acceso`. | `id_documento` | FK `id_expediente` -> `expedientes`, `subido_por` -> `usuarios` |
| `public.fragmentos_rag` | Secciones textuales indexables para recuperación contractual y citas en Modo Rayos X. | `id_fragmento` | FK `id_documento` -> `documentos` |
| `public.proveedores_clientes_hacienda` | Catálogo de emisores/contribuyentes consultados en Hacienda. | `id_entidad` | Referenciada por `facturas` |
| `public.tipos_cambio` | Lecturas diarias de compra/venta USD→CRC de la API pública de Hacienda (única por `fecha` y fuente). | `id_tipo_cambio` | Consultada por conversión y facturas USD |
| `public.tipos_cambio_bccr` | Historial legado de lecturas del BCCR. La aplicación actual no consulta esta tabla. | `id_tipo_cambio` | Conservación histórica |
| `public.facturas` | Facturas estructuradas asociadas a expediente, validación Hacienda y tipo de cambio aplicado. | `id_factura` | FK `id_entidad`, `id_expediente`, `confirmado_por` |
| `public.tickets_consultas` | Consultas de clientes con clasificación interna, borrador sugerido y respuesta publicada. | `id_ticket` | FK `id_usuario_cliente`, `id_expediente`, `respondido_por` |
| `public.respuestas_tickets` | Historial de respuestas publicadas de solo inserción, accesible mediante la autorización del expediente. | `id_respuesta` | FK `id_ticket` -> `tickets_consultas`, `id_usuario` -> `usuarios` |
| `public.aprobaciones` | Registro inmutable de confirmaciones de factura y decisiones de aprobación o descarte de comunicados, con justificación y actor. | `id_aprobacion` | FK opcional `id_factura` -> `facturas`, `id_comunicado` -> `comunicados`, `id_usuario` -> `usuarios` |
| `public.comunicados` | Borradores institucionales editables y su aprobación humana (con RLS). | `id_comunicado` | FK `autor` -> `usuarios` |
| `public.bitacoras_agentes` | Trazabilidad de ejecuciones de los 8 agentes (rol, estado, citas RAG y semáforo). | `id_bitacora` | FK `id_usuario` -> `usuarios` |
| `public.bitacoras_integraciones` | Auditoría HTTP de llamadas a Hacienda y webhooks de n8n. | `id_bitacora_integracion` | Independiente |
