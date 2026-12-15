export const GOVERNANCE_VERSION = '2026-12-01'

export const legalDocuments = {
  version: GOVERNANCE_VERSION,
  law: 'Ley N.° 8968 — Protección de la Persona frente al tratamiento de sus datos personales (Costa Rica)',
  privacyPolicy: {
    title: 'Política de Privacidad y Tratamiento de Datos Personales',
    version: GOVERNANCE_VERSION,
    updatedAt: '2026-12-01',
    sections: [
      {
        heading: '1. Datos personales que recopilamos',
        body: 'Recopilamos nombre completo, correo electrónico, rol asignado, hash criptográfico de contraseña, registros de sesión, documentos o consultas asociadas a sus expedientes y consentimientos otorgados.',
      },
      {
        heading: '2. Finalidad del tratamiento',
        body: 'Los datos se utilizan exclusivamente para autenticar el acceso según rol, gestionar expedientes legales y facturas, ejecutar herramientas de análisis contractual y cumplir con obligaciones de auditoría y trazabilidad.',
      },
      {
        heading: '3. Compartición con terceros, proveedores de IA y APIs externas',
        body: 'Cuando el entorno utiliza un proveedor de Inteligencia Artificial configurado (por ejemplo Gemini, OpenAI o DeepSeek), los textos se enmascaran previamente para suprimir cédulas, correos, teléfonos y cuentas IBAN antes de su envío. Para validación tributaria y cambiaria, el servidor consulta la API pública del Ministerio de Hacienda y transmite únicamente los parámetros necesarios para la operación. Las tasas cambiarias se guardan con fecha y fuente para mostrar su procedencia.',
      },
      {
        heading: '4. Medidas de seguridad y plazo de conservación',
        body: 'Las contraseñas se almacenan con bcrypt, las sesiones operan con cookies HttpOnly y revocación en base de datos, y los accesos están restringidos por rol y pertenencia de expediente. Los datos de perfil se conservan mientras la cuenta permanezca activa; tras la baja, se anonimizan los datos de contacto y se conservan únicamente registros contables, facturas confirmadas y bitácoras de auditoría por el plazo legal tributario y probatorio vigente (hasta 5 años).',
      },
      {
        heading: '5. Derechos de acceso, rectificación y supresión',
        body: 'Toda persona usuaria puede solicitar la baja y anonimización de su cuenta directamente desde su perfil tras confirmar su identidad mediante contraseña, dejando constancia auditable en base de datos y notificación de resolución.',
      },
    ],
  },
  termsAndConditions: {
    title: 'Términos y Condiciones de Uso',
    version: GOVERNANCE_VERSION,
    updatedAt: '2026-12-01',
    sections: [
      {
        heading: '1. Alcance del servicio',
        body: 'LexiNorma CR provee herramientas de consulta documental, gestión de expedientes, triaje de consultas, facturación y asistencia automatizada para equipos legales y sus clientes.',
      },
      {
        heading: '2. Uso aceptable de los agentes de IA',
        body: 'Las personas usuarias se comprometen a ingresar únicamente información autorizada en los expedientes asignados a su cuenta y a no intentar eludir controles de acceso, vigencias documentales o validaciones de rol.',
      },
      {
        heading: '3. Límites de responsabilidad de la Inteligencia Artificial',
        body: 'Las respuestas generadas por los agentes automatizados (incluidos resúmenes, detección de contradicciones, borradores de comunicados, clasificación de tickets y revisiones de privacidad) constituyen apoyo operativo y no sustituyen el criterio profesional ni la asesoría jurídica definitiva. Toda confirmación de factura, publicación de respuesta o aprobación de comunicado exige revisión y confirmación humana expresa.',
      },
      {
        heading: '4. Privacidad y baja de cuenta',
        body: 'El uso de la plataforma implica la aceptación explícita de estos Términos y de la Política de Privacidad. La persona usuaria puede solicitar la baja de su cuenta desde la sección Mi Perfil en cualquier momento.',
      },
    ],
  },
}
