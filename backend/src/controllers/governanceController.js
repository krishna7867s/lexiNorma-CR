import bcrypt from 'bcryptjs'
import { cookieName } from '../middlewares/authMiddleware.js'
import { field, fail } from '../services/agentAccess.js'
import { legalDocuments } from '../services/governanceDocs.js'

const defaultRetentionDetail =
  'Acceso revocado y perfil personal anonimizado conforme a la Ley N.° 8968. Las facturas confirmadas y las bitácoras de auditoría se conservan sin datos personales de contacto por obligación legal y tributaria vigente.'

export function createGovernanceController({ accounts, mailer, secure, env = process.env, request = fetch }) {
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/api' }

  return {
    getLegalDocuments(_req, res) {
      res.json(legalDocuments)
    },

    async getProfile(_req, res) {
      const profile = await accounts.getGovernanceProfile(res.locals.session.userId)
      if (!profile) fail(404, 'No se encontró el perfil de la cuenta.')
      res.json({
        ...profile,
        roles: res.locals.session.profile.roles,
        emailNotificationsConfigured: Boolean(mailer?.isConfigured()),
      })
    },

    async updateProfile(req, res) {
      const name = field(req.body?.name, 160, 'nombre')
      const rawPhone = req.body?.phone ?? ''
      if (typeof rawPhone !== 'string' || (rawPhone && !/^\+?[0-9][0-9 -]{6,28}[0-9]$/.test(rawPhone.trim()))) {
        fail(400, 'Revisá el teléfono: usá entre 8 y 30 caracteres, solo números, espacios o guiones.')
      }
      const profile = await accounts.updateContactProfile(res.locals.session.userId, { name, phone: rawPhone.trim() || null })
      if (!profile) fail(404, 'No se encontró el perfil de la cuenta.')
      res.json(profile)
    },

    async deactivateAccount(req, res) {
      const userId = res.locals.session.userId
      const { password, reason } = req.validatedBody
      const credentials = await accounts.findCredentialsById(userId)
      if (!credentials || credentials.estado !== 'activo') {
        fail(409, 'La cuenta ya no está disponible para baja.')
      }

      const validPassword = await bcrypt.compare(password, credentials.password_hash)
      if (!validPassword) {
        return res.status(401).json({ error: { message: 'La contraseña actual no coincide.' } })
      }

      const originalEmail = credentials.correo
      const originalName = credentials.nombre_completo

      const record = await accounts.deactivateAccount({
        userId,
        reason,
        ip: req.ip,
        retentionDetail: defaultRetentionDetail,
      })

      let notification = { status: 'pendiente_configuracion_correo' }
      if (mailer?.isConfigured() && originalEmail && !originalEmail.endsWith('.invalid')) {
        const sent = await mailer.send({
          to: originalEmail,
          subject: 'Confirmación de baja de cuenta · LexiNorma CR',
          text: `Hola ${originalName},\n\nConfirmamos la resolución de tu solicitud de baja #${record.id} conforme a la Ley N.° 8968.\nTu acceso fue revocado y tus datos personales de perfil fueron anonimizados.\n\nDetalle de retención legal: ${defaultRetentionDetail}`,
        })
        notification = { status: sent.sent ? 'enviada' : 'error_envio', ...(sent.provider ? { provider: sent.provider } : {}) }
      }

      const webhookUrl = env.N8N_REMOVAL_WEBHOOK_URL?.trim()
      if (webhookUrl) {
        const headers = { 'Content-Type': 'application/json' }
        if (env.N8N_REMOVAL_WEBHOOK_SECRET) headers['X-LexiNorma-Secret'] = env.N8N_REMOVAL_WEBHOOK_SECRET
        await request(webhookUrl, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({ id: record.id, estado: record.estado, origen: 'perfil_usuario' }),
        }).catch(() => null)
      }

      res.clearCookie(cookieName, cookieOptions)
      res.json({
        solicitud: record,
        notificacion: notification,
        mensaje: notification.status === 'enviada'
          ? 'Tu cuenta fue dada de baja, se revocaron las sesiones y enviamos la confirmación a tu correo.'
          : 'Tu cuenta fue dada de baja y se revocaron las sesiones. El envío de correo no está configurado en este entorno.',
      })
    },
  }
}
