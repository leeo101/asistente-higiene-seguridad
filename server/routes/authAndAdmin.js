import { Resend } from 'resend';
import { sendAppMail } from '../../api/_mailer.js';
import adminUsersHandler from '../../api/_admin-users.js';

export function registerAuthAndAdminRoutes(app, deps) {
    const { admin, db, authLimiter, adminLimiter, emailLimiter, verifyFirebaseToken, isAdmin, validateEmail, validateStringInput } = deps;

// ==========================================
// PASSWORD RESET API
// ==========================================

// Email config (Use environment variables in production!)
// Resend config
const resend = new Resend(process.env.RESEND_API_KEY);

// Verify connection on startup
console.log('[RESEND] Configuración de correo mediante API inicializada');
if (!process.env.RESEND_API_KEY) {
    console.warn('[RESEND] ADVERTENCIA: RESEND_API_KEY no está configurada. El sistema de correos no funcionará.');
}

// Verify Resend on startup
if (process.env.RESEND_API_KEY) {
    console.log(`[RESEND] API Key detectada (comienza con: ${process.env.RESEND_API_KEY.substring(0, 5)}...)`);
    console.log('[RESEND] Listo para enviar mensajes vía API');
} else {
    console.error('[RESEND] ERROR: RESEND_API_KEY no encontrada en el .env');
}

// Password reset - strict limiter (security critical)
app.post('/api/forgot-password', authLimiter, validateEmail, async (req, res) => {
    const { email } = req.body;

    try {
        // Use Firebase Admin SDK to generate the native reset link
        if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
            throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_KEY env var. Cannot generate Firebase token.");
        }

        // By omitting actionCodeSettings, we bypass the "Domain not allowlisted" check
        let firebaseLink;
        try {
            firebaseLink = await admin.auth().generatePasswordResetLink(email);
        } catch (authErr) {
            console.error("Error generating Firebase link locally:", authErr);
            if (authErr.code === 'auth/user-not-found') {
                // 🛡️ Anti-enumeración: no revelar si el email existe o no
                return res.json({
                    message: 'Si el correo ingresado se encuentra registrado, recibirás un enlace de recuperación.'
                });
            }
            return res.status(400).json({
                error: "Error interno en el sistema de autenticación."
            });
        }

        const urlObj = new URL(firebaseLink);
        const oobCode = urlObj.searchParams.get('oobCode');
        const PRODUCTION_URL = 'https://asistentehs.com';
        const requestOrigin = req.headers.origin;
        const ALLOWED_RESET_ORIGINS = ['https://asistentehs.com', 'https://www.asistentehs.com', 'http://localhost:5173', 'http://localhost:4173'];
        const baseUrl = (requestOrigin && ALLOWED_RESET_ORIGINS.includes(requestOrigin)) ? requestOrigin : PRODUCTION_URL;
        const resetLink = `${baseUrl}/reset-password?oobCode=${oobCode}`;

        console.log(`[PASSWORD RESET] Reset link generated for ${email}. Sending email...`);

        const mailOptions = {
            from: { name: 'Asistente HYS', address: 'asistente.hs.soporte@gmail.com' },
            to: email,
            subject: 'Restablecer Contraseña - Asistente HYS',
            html: `
                <div style="font-family: Inter, 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; border-radius: 8px; overflow: hidden; background-color: #ffffff; border: 1px solid #e2e8f0;">
                    <div style="background-color: #0F172A; border-bottom: 4px solid #F59E0B; padding: 28px 24px; text-align: center;">
                        <img src="https://asistentehs.com/logo.png" alt="Asistente HYS" style="width: 64px; height: auto; margin-bottom: 12px;">
                        <div style="font-family: 'Courier New', monospace; font-size: 11px; font-weight: 700; color: #F59E0B; letter-spacing: 1.2px; text-transform: uppercase; margin-bottom: 4px;">SEGURIDAD DE CUENTA</div>
                        <h1 style="color: #F8FAFC; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.3px;">Asistente HYS</h1>
                    </div>

                    <div style="padding: 32px 28px; background-color: #ffffff;">
                        <h2 style="color: #0F172A; margin: 0 0 12px 0; font-size: 18px; font-weight: 700;">Restablecer contraseña</h2>
                        <p style="color: #475569; line-height: 1.6; font-size: 15px; margin: 0 0 24px 0;">
                            Recibimos una solicitud para cambiar o restablecer la contraseña de tu cuenta en <strong>Asistente HYS</strong>. Hacé clic en el botón de abajo para definir tu nueva clave:
                        </p>

                        <div style="text-align: center; margin: 28px 0;">
                            <a href="${resetLink}" style="display: inline-block; padding: 13px 28px; background-color: #F59E0B; color: #0B0D10; text-decoration: none; border-radius: 8px; font-weight: 800; font-size: 15px; border: 1px solid #D97706;">Restablecer contraseña</a>
                        </div>

                        <p style="color: #64748B; font-size: 12px; line-height: 1.5; margin: 20px 0 0 0;">
                            Si el botón no funciona, copiá y pegá este enlace en tu navegador:<br>
                            <a href="${resetLink}" style="color: #0F172A; word-break: break-all;">${resetLink}</a>
                        </p>

                        <p style="color: #64748B; font-size: 13px; line-height: 1.5; border-top: 1px solid #e2e8f0; padding-top: 18px; margin-top: 24px; margin-bottom: 0;">
                            <strong>¿No solicitaste este cambio?</strong><br>
                            Podés ignorar este correo de forma segura. El enlace es de un solo uso y expirará en 1 hora.
                        </p>
                    </div>

                    <div style="background-color: #F8FAFC; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
                        <p style="color: #64748B; font-size: 12px; margin: 0;">
                            © 2026 Asistente HYS · Soporte: asistente.hs.soporte@gmail.com
                        </p>
                    </div>
                </div>
            `
        };

        // Send email via centralized mailer
        console.log(`[PASSWORD RESET] Sending email via Gmail SMTP to ${email}...`);

        try {
            await sendAppMail({
                to: email,
                subject: 'Restablecer Contraseña - Asistente HYS',
                html: mailOptions.html
            });

            console.log(`[PASSWORD RESET] Email sent successfully via Gmail SMTP to ${email}`);
            return res.json({
                message: 'Email de recuperación enviado con éxito. Por favor, revisa tu bandeja de entrada.'
            });
        } catch (err) {
            console.error('[PASSWORD RESET] Error sending email via Gmail SMTP:', err);
            return res.status(500).json({
                error: 'No se pudo enviar el email de recuperación.'
            });
        }

    } catch (error) {
        // 🛡️ Anti-enumeración: nunca revelar errores internos en este endpoint
        console.error('[PASSWORD RESET] Unexpected error:', error.message);
        return res.json({
            message: 'Si el correo ingresado se encuentra registrado, recibirás un enlace de recuperación.'
        });
    }
});

// ==========================================
// REGISTRATION REQUESTS API (Firestore)
// ==========================================

app.post('/api/register-request', validateEmail, validateStringInput('name', 100), validateStringInput('profession', 150), validateStringInput('phone', 30), async (req, res) => {
    try {
        const { name, email, profession, phone } = req.body;

        if (!db) {
            console.error('[DATABASE] Firestore not initialized.');
            return res.status(500).json({ error: 'Error interno en la base de datos.' });
        }

        const newRequest = {
            name,
            email,
            profession: profession || '',
            phone: phone || '',
            status: 'pending',
            date: new Date().toISOString()
        };

        const docRef = await db.collection('registration_requests').add(newRequest);
        res.status(201).json({ message: 'Solicitud enviada correctamente', id: docRef.id });
    } catch (error) {
        console.error("Error saving registration request to Firestore:", error);
        res.status(500).json({ error: 'Error al conectar con la base de datos' });
    }
});

app.get('/api/admin/requests', adminLimiter, isAdmin, async (req, res) => {
    try {
        if (!db) return res.status(500).json({ error: 'Firestore no inicializado' });
        
        const snapshot = await db.collection('registration_requests')
            .orderBy('date', 'desc')
            .get();
        
        const requests = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        res.json(requests);
    } catch (error) {
        console.error("Error reading registration requests from Firestore:", error.message);
        res.status(500).json({ error: 'Error al leer las solicitudes' });
    }
});

app.delete('/api/admin/requests/:id', adminLimiter, isAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        if (!db) return res.status(500).json({ error: 'Firestore no inicializado' });
        
        await db.collection('registration_requests').doc(id).delete();
        res.json({ message: 'Solicitud eliminada' });
    } catch (error) {
        console.error("Error deleting registration request from Firestore:", error);
        res.status(500).json({ error: 'Error al eliminar la solicitud' });
    }
});

// Admin Users Panel API (delegates to _admin-users.js handler)
app.all('/api/admin/users', adminLimiter, async (req, res) => {
    return adminUsersHandler(req, res);
});


const escapeHtmlEmail = (str) =>
    String(str || '')
        .slice(0, 100)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

// Password changed notification email (authenticated only — prevents open relay & HTML injection)
app.post('/api/send-password-changed-email', verifyFirebaseToken, emailLimiter, async (req, res) => {
    const recipientEmail = req.user?.email;
    if (!recipientEmail) {
        return res.status(400).json({ success: false, error: 'Cuenta sin email asociado' });
    }
    const safeName = escapeHtmlEmail(req.body?.name || req.user?.name || '');

    console.log(`[PASSWORD CHANGED] Sending notification for uid=${req.user.uid}...`);

    const now = new Date();
    const timestamp = now.toLocaleString('es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
    const greeting = safeName ? `Hola, ${safeName}` : 'Hola';

    try {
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

        console.log(`[PASSWORD CHANGED] Notification sent for uid=${req.user.uid}.`);
        return res.json({ success: true });
    } catch (err) {
        console.error('[PASSWORD CHANGED] Error:', err.message);
        return res.status(500).json({ success: false, error: 'Error al enviar notificación.' });
    }
});

// Welcome email - authenticated only (prevent open relay & HTML injection)
app.post('/api/welcome-email', verifyFirebaseToken, emailLimiter, async (req, res) => {
    const recipientEmail = req.user?.email;
    if (!recipientEmail) {
        return res.status(400).json({ success: false, error: 'Cuenta sin email asociado' });
    }
    const safeName = escapeHtmlEmail(req.body?.name || req.user?.name || 'Profesional');

    console.log(`[WELCOME EMAIL] Preparing email for uid=${req.user.uid}...`);

    const mailOptions = {
        from: { name: 'Asistente HYS', address: 'soporte@asistentehs.com' },
        to: recipientEmail,
        subject: '¡Bienvenido al Asistente HYS!',
        html: `
            <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border-radius: 16px; overflow: hidden; background-color: #f8fafc; border: 1px solid #e2e8f0;">
                <div style="background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 40px 20px; text-align: center;">
                    <img src="https://asistentehs.com/logo.png" alt="Asistente HYS" style="width: 80px; height: auto; margin-bottom: 20px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.1));">
                    <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Asistente HYS</h1>
                </div>
                
                <div style="padding: 40px 30px; background-color: #ffffff;">
                    <h2 style="color: #0f172a; margin-top: 0; font-size: 20px; font-weight: 700;">¡Hola, ${safeName}!</h2>
                    <p style="color: #475569; line-height: 1.6; font-size: 16px;">
                        Es un gusto saludarte. Gracias por unirte a nuestra comunidad de profesionales de Higiene y Seguridad Laboral.
                    </p>
                    <p style="color: #475569; line-height: 1.6; font-size: 16px;">
                        Ya puedes empezar a potenciar tu trabajo con nuestras herramientas inteligentes de campo:
                    </p>
                    
                    <div style="margin: 30px 0; padding: 20px; background-color: #f1f5f9; border-radius: 12px;">
                        <ul style="margin: 0; padding-left: 20px; color: #334155; font-size: 15px;">
                            <li style="margin-bottom: 10px;"><strong>Cámara de Riesgos IA:</strong> Detección automática de EPP y peligros.</li>
                            <li style="margin-bottom: 10px;"><strong>Asesor de Seguridad:</strong> Consultas técnicas con IA basadas en normativa argentina.</li>
                            <li style="margin-bottom: 10px;"><strong>Gestión de Reportes:</strong> Generación de ATS, informes y cálculo de carga de fuego.</li>
                        </ul>
                    </div>

                    <div style="text-align: center; margin: 40px 0;">
                        <a href="https://asistentehs.com" style="display: inline-block; padding: 16px 32px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.25);">Entrar al Panel</a>
                    </div>

                    <p style="color: #94a3b8; font-size: 14px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 25px; margin-top: 35px; text-align: center;">
                        Este es un correo automático (v2.5 - Dominio Oficial), por favor no respondas a esta dirección.<br>
                        &copy; 2026 Asistente de Higiene y Seguridad.
                    </p>
                </div>
            </div>
        `
    };

    try {
        await sendAppMail({
            to: recipientEmail,
            subject: '¡Bienvenido al Asistente HYS!',
            html: mailOptions.html
        });

        console.log(`[WELCOME EMAIL] Sent successfully for uid=${req.user.uid}.`);
        res.json({ success: true, message: 'Correo de bienvenida enviado' });
    } catch (err) {
        console.error('[WELCOME EMAIL] Error:', err.message);
        res.status(500).json({ success: false, message: 'No se pudo enviar el correo, pero el registro fue exitoso.' });
    }
});

// ==========================================
// DELETE ACCOUNT — Limpieza completa de datos
// ==========================================

/**
 * DELETE /api/delete-account
 * Elimina completamente una cuenta de usuario:
 *   1. Datos de Firestore (colección y subcolecciones)
 *   2. Archivos de Storage (carpeta users/{uid}/)
 *   3. Cuenta de Firebase Auth
 *
 * Requiere token válido de Firebase → solo el propio usuario puede eliminar su cuenta.
 */
app.delete('/api/delete-account', verifyFirebaseToken, async (req, res) => {
    const uid = req.user?.uid;

    if (!uid) {
        return res.status(401).json({ error: 'No autorizado.' });
    }

    try {
        console.log(`[DELETE ACCOUNT] Iniciando eliminación completa para uid: ${uid}`);

        // 1. Eliminar datos de Firestore recursivamente
        try {
            const db = admin.firestore();
            await db.recursiveDelete(db.collection('users').doc(uid));
            console.log(`[DELETE ACCOUNT] Firestore data deleted for uid: ${uid}`);
        } catch (firestoreErr) {
            console.error(`[DELETE ACCOUNT] Firestore deletion error for uid ${uid}:`, firestoreErr.message);
            // No fatal — continuar con Storage y Auth
        }

        // 2. Eliminar archivos de Storage (carpeta users/{uid}/)
        try {
            const bucket = admin.storage().bucket(process.env.FIREBASE_STORAGE_BUCKET);
            await bucket.deleteFiles({ prefix: `users/${uid}/` });
            console.log(`[DELETE ACCOUNT] Storage files deleted for uid: ${uid}`);
        } catch (storageErr) {
            // Si no hay archivos o el bucket no está configurado, no es fatal
            console.warn(`[DELETE ACCOUNT] Storage deletion warning for uid ${uid}:`, storageErr.message);
        }

        // 3. Eliminar usuario de Firebase Auth (operación final)
        await admin.auth().deleteUser(uid);
        console.log(`[DELETE ACCOUNT] Firebase Auth user deleted: ${uid}`);

        return res.json({ success: true, message: 'Cuenta eliminada completamente.' });

    } catch (err) {
        console.error(`[DELETE ACCOUNT] Critical error for uid ${uid}:`, err.message);
        return res.status(500).json({ error: 'Error al eliminar la cuenta. Por favor contactá soporte.' });
    }
});

// ==========================================
// SIGNATURE LEGAL ATTESTATION (Timestamp servidor + IP)
// ==========================================
app.all('/api/signature-attestation', (req, res) => {
    if (req.method !== 'GET' && req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const forwardedFor = req.headers['x-forwarded-for'];
    const rawIp =
        (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : '') ||
        (typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'].trim() : '') ||
        req.ip ||
        req.socket?.remoteAddress ||
        'unknown';
    const ipAddress = String(rawIp).replace(/^::ffff:/, '');
    const now = new Date();

    return res.json({
        serverTimestamp: now.toISOString(),
        serverTimeMs: now.getTime(),
        ipAddress,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
    });
});
}
