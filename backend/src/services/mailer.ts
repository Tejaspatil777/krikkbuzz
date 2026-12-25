import nodemailer from 'nodemailer'

export interface OtpEmailPayload {
  to: string
  otp: string
  expiresMinutes: number
}

export type OtpEmailSender = (payload: OtpEmailPayload) => Promise<void>

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim())
}

/**
 * Sends a clean 6-digit OTP email via SMTP (Gmail App Password by default).
 * Never logs or exposes the OTP code in stdout/logs.
 */
export async function sendOtpEmail(payload: OtpEmailPayload): Promise<void> {
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS?.trim()
  if (!user || !pass) {
    throw new Error('SMTP_NOT_CONFIGURED')
  }

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const port = Number(process.env.SMTP_PORT || 465)
  const from = process.env.SMTP_FROM?.trim() || `"Krikbuzz Live" <${user}>`

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  })

  await transporter.sendMail({
    from,
    to: payload.to,
    subject: `${payload.otp} is your Krikbuzz Live verification code`,
    text: [
      `Your Krikbuzz Live one-time verification code is: ${payload.otp}`,
      '',
      `This code expires in ${payload.expiresMinutes} minutes and can only be used once.`,
      'If you did not request this code, you can safely ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:460px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;color:#0f172a">
        <div style="font-size:16px;font-weight:800;color:#1677C8;margin-bottom:12px">Krikbuzz Live</div>
        <p style="font-size:14px;line-height:1.5;margin:0 0 16px">Use this one-time code to sign in or reset your password:</p>
        <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;background:#f1f5f9;border-radius:10px;color:#0f172a">${payload.otp}</div>
        <p style="font-size:12px;color:#64748b;margin:16px 0 0;line-height:1.5">
          This code expires in <strong>${payload.expiresMinutes} minutes</strong> and works only once.<br/>
          If you did not request this code, you can safely ignore this email.
        </p>
      </div>
    `,
  })
}
