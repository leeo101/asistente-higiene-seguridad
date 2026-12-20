import { sendAppMail } from './_mailer.js';
import { setCorsHeaders } from './_cors.js';
import { verifyToken } from './_verifyToken.js';

function escapeHtml(str) {
    return String(str || '')
        .slice(0, 100)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export default async function handler(req, res) {
    // 🔐 Enable secure CORS configuration
    const corsOk = setCorsHeaders(req, res);
    if (!corsOk) return;

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // 🔐 Exigir token Firebase válido y enviar únicamente al email autenticado (previene open relay)
    const user = await verifyToken(req, res);
    if (!user) return;

    try {
        const recipientEmail = user.email;
        if (!recipientEmail) {
            return res.status(400).json({ error: 'Cuenta sin email asociado' });
        }

        // Timestamp en hora argentina
        const now = new Date();
        const timestamp = now.toLocaleString('es-AR', {
            timeZone: 'America/Argentina/Buenos_Aires',
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });

        const rawName = String(user.name || req.body?.name || '')
            .replace(/https?:\/\/\S+|www\.\S+|\S+\.\S+/gi, '')
            .replace(/[^\p{L}\p{N}\s.'-]/gu, '')
            .trim();
        const safeName = escapeHtml(rawName);
        const greeting = safeName ? `Hola, ${safeName}` : 'Hola';

        await sendAppMail({
            to: recipientEmail,
            subject: 'Tu contraseña ha sido actualizada - Asistente HYS',
            html: `
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border-radius: 16px; overflow: hidden; background-color: #f8fafc; border: 1px solid #e2e8f0;">
                    <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 40px 20px; text-align: center;">
                        <img src="https://asistentehs.com/logo.png" alt="Asistente HYS" style="width: 80px; height: auto; margin-bottom: 20px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.1));">
                        <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Seguridad de Cuenta</h1>
                    </div>
                    
                    <div style="padding: 40px 30px; background-color: #ffffff;">
                        <h2 style="color: #0f172a; margin-top: 0; font-size: 20px; font-weight: 700;">${greeting},</h2>
                        <p style="color: #475569; line-height: 1.6; font-size: 16px;">
                            Te informamos que la contraseña de tu cuenta en el <strong>Asistente de Higiene y Seguridad</strong> ha sido modificada exitosamente.
                        </p>
                        
                        <div style="margin: 25px 0; padding: 18px 20px; background-color: #f0fdf4; border-radius: 12px; border-left: 4px solid #10b981;">
                            <p style="color: #334155; margin: 0; font-size: 14px;">
                                🕐 <strong>Fecha y hora del cambio:</strong> ${timestamp} (hora Argentina)
                            </p>
                        </div>

                        <p style="color: #475569; line-height: 1.6; font-size: 16px;">
                            Ya podés iniciar sesión en cualquier momento utilizando tu nueva clave de acceso.
                        </p>

                        <p style="color: #94a3b8; font-size: 14px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 25px; margin-top: 35px;">
                            <strong>¿No fuiste vos quien hizo este cambio?</strong><br>
                            Si no autorizaste esta acción, contactanos de inmediato a <a href="mailto:soporte@asistentehs.com" style="color: #2563eb; text-decoration: none;">soporte@asistentehs.com</a> para proteger tu cuenta.
                        </p>
                    </div>
                    
                    <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
                        <p style="color: #64748b; font-size: 12px; margin: 0;">
                            © 2026 Asistente de Higiene y Seguridad. Todos los derechos reservados.
                        </p>
                    </div>
                </div>
            `
        });

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error("Error sending password changed notification:", error);
        return res.status(500).json({ error: 'Error al enviar notificación.' });
    }
}
