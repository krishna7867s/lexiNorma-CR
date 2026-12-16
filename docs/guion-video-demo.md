# Guion breve para presentar LexiNorma CR

Duración sugerida: 4–6 minutos. Usá únicamente las cuentas y los datos ficticios del entorno de prueba. No grabés contraseñas, tokens, identificaciones reales ni archivos de clientes.

## Recorrido

### 1. Acceso y separación por rol (30–45 s)

Abrí `http://127.0.0.1:5173/login`. Mostrá la identidad visual, el cambio entre tema claro y oscuro y las descripciones de Cliente, Colaborador, Auditor y Administrador. Explicá que la cuenta debe ser habilitada por Administración; el formulario no permite escoger un rol.

### 2. Cliente y permisos (45–60 s)

Entrá con una cuenta Cliente de prueba. Abrí **Expedientes** y enseñá que solo aparecen sus expedientes. Abrí uno, consultá un documento y usá **Rayos X** para llegar a la cláusula y a la versión citada. Si el entorno de prueba sigue conteniendo DEMO-001 y DEMO-002, se puede mostrar que María recibe `404` al intentar abrir el expediente de Diego por URL directa. El servidor verifica el propietario; ocultar un enlace en React no sustituye ese control.

### 3. Asistente jurídico y RAG (60–90 s)

Desde el expediente autorizado, preguntá algo que el contrato cargado realmente cubra, por ejemplo: **«Según la cláusula citada, ¿qué plazo establece este documento y desde qué fecha aplica?»** Mostrá la respuesta, la referencia al documento, la versión y la página o cláusula disponible. Abrí la cita en Rayos X.

Explicación: el backend primero limita la búsqueda a fuentes autorizadas para ese rol, expediente y fecha de vigencia. Después arma el contexto con los fragmentos recuperados. La respuesta debe citar ese contexto o abstenerse; el catálogo normativo es una extracción fechada de SINALEVI, no una consulta en vivo de todas las leyes.

### 4. Herramientas del equipo (60–90 s)

Como Colaborador, abrí **Agentes** y elegí un expediente asignado. Según los datos que haya en la cuenta, podés mostrar:

- **Detector de contradicciones:** compara una adenda con reglas contractuales limitadas; no es un detector universal de cualquier conflicto jurídico.
- **Lector de facturas:** usa el archivo ficticio `frontend/src/assets/factura-demo.xml`; enseña extracción, validaciones y el estado de revisión antes de confirmar.
- **Triaje de consultas:** registra el ticket y un borrador interno. Una persona debe revisar y publicar la respuesta al Cliente.
- **Contable multimoneda:** enseña el monto, la fecha y la fuente de la tasa de Hacienda guardada.
- **Asistente de privacidad:** aplica criterios basados en la Ley 8968; es una ayuda de revisión, no una certificación legal.
- **Generador de comunicados:** crea un borrador institucional que debe aprobar una persona.

Como Administrador o Auditor, enseñá **Bitácora de agentes** y el resumen de reportes. La bitácora registra actor, rol, estado y resumen de cada operación.

## Qué significa «ocho agentes»

Son ocho capacidades del producto, no ocho modelos independientes ni ocho llamadas a IA. El centro expone seis herramientas operativas, más el Asistente jurídico y el Detector de contradicciones en el contexto del expediente. La cantidad visible cambia por rol. Algunas tareas son cálculos SQL o reglas locales; el LLM es opcional para las funciones que lo admiten. El Detector de contradicciones y el Asistente de privacidad usan reglas acotadas, no DeepSeek.

| Capacidad | Para qué sirve | Naturaleza principal |
| --- | --- | --- |
| Asistente jurídico RAG | Responder sobre documentos permitidos con citas | Búsqueda SQL y síntesis opcional con IA |
| Detector de contradicciones | Comparar adenda con reglas específicas | Reglas locales y revisión humana |
| Lector de facturas | Extraer, validar y registrar un comprobante | Extracción, validaciones y consulta a Hacienda |
| Contable multimoneda | Calcular conversión trazable | Cálculo SQL con tipo de cambio fechado |
| Triaje de consultas | Registrar y clasificar solicitudes | Reglas locales y borrador opcional con IA |
| Analista de reportes | Calcular indicadores por período | SQL; resumen opcional con IA |
| Asistente de privacidad | Señalar posibles datos sensibles y criterios | Reglas locales basadas en la Ley 8968 |
| Generador de comunicados | Crear borrador institucional | Plantillas; IA opcional y aprobación humana |

## Cómo explicar la arquitectura en una frase

«React presenta el flujo según el rol; Express autentica y autoriza cada petición; PostgreSQL guarda expedientes, documentos, versiones y bitácoras; el RAG recupera solo fuentes permitidas antes de pedir una síntesis a la IA».

## Verificaciones locales disponibles

Desde la raíz del proyecto:

```powershell
npm.cmd test
npm.cmd run test:beta
npm.cmd run build
```

La última verificación local pasó con 36 pruebas unitarias, 1 recorrido beta con PostgreSQL aislado y compilación de producción. El inicio de Express y Vite se comprobó en `127.0.0.1`; para el video, abrí `/login` en Edge y usá las cuentas de prueba que ya están en Supabase.

## Límites que hay que presentar con honestidad

- Las siete exportaciones de n8n no prueban que una instancia esté conectada ni activa; este entorno no tiene acceso a la instancia.
- No se validó el envío de correo real ni una ejecución con adjuntos de Gmail.
- No se hizo una llamada facturable a DeepSeek durante esta revisión; las pruebas automatizadas aíslan la IA con respuestas simuladas.
- La consulta de tipo de cambio de Hacienda sí se probó; la consulta tributaria real aún necesita una identificación ficticia autorizada.
- La revisión visual disponible fue la pantalla de acceso en escritorio. La comprobación móvil, accesibilidad completa, carga y restauración siguen pendientes.

No presentés el sistema como asesoría legal automática, catálogo completo y actualizado en vivo, ni despliegue institucional de producción. Presentalo como una aplicación funcional con autorización por rol, trazabilidad y límites explícitos.
