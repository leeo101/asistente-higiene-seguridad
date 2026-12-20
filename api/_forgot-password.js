import { sendAppMail } from './_mailer.js';
import { setCorsHeaders } from './_cors.js';
import crypto from 'crypto';
import admin from 'firebase-admin';

const GENERIC_OK_MSG = 'Si el correo ingresado se encuentra registrado, recibirás un enlace.';

function ensureAdmin() {
    if (!admin.apps.length && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        try {
            let rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
            if (rawKey.startsWith("'") && rawKey.endsWith("'")) rawKey = rawKey.slice(1, -1);
            const sa = JSON.parse(rawKey);
            if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
            admin.initializeApp({ credential: admin.credential.cert(sa) });
        } catch (e) {
            console.error('[forgot-password] Firebase Admin init error:', e.message);
        }
    }
}

async function checkPersistentRateLimit(key, maxRequests, windowMs) {
    ensureAdmin();
    if (!admin.apps.length) return true;
    const db = admin.firestore();
    const docId = crypto.createHash('sha256').update(key).digest('hex').slice(0, 40);
    const ref = db.collection('rate_limits').doc(`fp_${docId}`);
    const now = Date.now();
    try {
        return await db.runTransaction(async (tx) => {
            const snap = await tx.get(ref);
            const data = snap.exists ? snap.data() : null;
            if (!data || now > (data.resetAt || 0)) {
                tx.set(ref, { count: 1, resetAt: now + windowMs, updatedAt: now });
                return true;
            }
            if ((data.count || 0) >= maxRequests) {
                return false;
            }
            tx.update(ref, { count: (data.count || 0) + 1, updatedAt: now });
            return true;
        });
    } catch (e) {
        console.warn('[forgot-password] Rate limit fallback:', e.message);
        return true;
    }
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

    try {
        const rawEmail = req.body?.email;
        const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'El correo electrónico es requerido.' });
        }

        const clientIp =
            (typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'].trim() : '') ||
            (typeof req.headers['x-vercel-forwarded-for'] === 'string' ? req.headers['x-vercel-forwarded-for'].split(',')[0].trim() : '') ||
            (typeof req.headers['x-forwarded-for'] === 'string' ? req.headers['x-forwarded-for'].split(',')[0].trim() : '') ||
            req.socket?.remoteAddress ||
            'unknown';

        // Rate limit persistente en Firestore: máx 3/hora por email y 10/hora por IP
        const [emailAllowed, ipAllowed] = await Promise.all([
            checkPersistentRateLimit(`email:${email}`, 3, 60 * 60 * 1000),
            checkPersistentRateLimit(`ip:${clientIp}`, 10, 60 * 60 * 1000)
        ]);
        if (!emailAllowed || !ipAllowed) {
            return res.status(429).json({ error: 'Demasiadas solicitudes. Intentá nuevamente más tarde.' });
        }

        // Generar enlace de reseteo usando Firebase Admin SDK (evita fallo de returnOobLink sin OAuth)
        ensureAdmin();
        let firebaseLink = null;
        try {
            if (admin.apps.length) {
                firebaseLink = await admin.auth().generatePasswordResetLink(email);
            } else if (process.env.VITE_FIREBASE_API_KEY) {
                const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${process.env.VITE_FIREBASE_API_KEY}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        requestType: 'PASSWORD_RESET',
                        email: email,
                        returnOobLink: true
                    })
                });
                const data = await response.json();
                if (!response.ok) {
                    if (data.error?.message === 'EMAIL_NOT_FOUND') {
                        return res.status(200).json({ message: GENERIC_OK_MSG });
                    }
                    throw new Error(data.error?.message || 'Identity Toolkit Error');
                }
                firebaseLink = data.oobLink;
            } else {
                throw new Error('Firebase auth not configured');
            }
        } catch (authErr) {
            // 🛡️ Anti-enumeración: ante usuario inexistente devolver respuesta genérica 200
            if (authErr?.code === 'auth/user-not-found' || authErr?.message === 'EMAIL_NOT_FOUND') {
                return res.status(200).json({ message: GENERIC_OK_MSG });
            }
            console.error('[forgot-password] Error generating reset link:', authErr?.message || authErr);
            return res.status(200).json({ message: GENERIC_OK_MSG });
        }

        if (!firebaseLink) {
            return res.status(200).json({ message: GENERIC_OK_MSG });
        }

        // Parse the link to extract the oobCode, then build our custom app URL.
        // Build the reset link using the request origin (validated by CORS) or the production domain.
        // Never use req.headers.host directly — it can be spoofed.
        const urlObj = new URL(firebaseLink);
        const oobCode = urlObj.searchParams.get('oobCode');
        const PRODUCTION_URL = 'https://asistentehs.com';
        const requestOrigin = req.headers.origin;
        const ALLOWED = ['https://asistentehs.com', 'https://www.asistentehs.com', 'http://localhost:5173', 'http://localhost:4173'];
        const baseUrl = (requestOrigin && ALLOWED.includes(requestOrigin)) ? requestOrigin : PRODUCTION_URL;
        const resetLink = `${baseUrl}/reset-password?oobCode=${oobCode}`;

        await sendAppMail({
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
                            Podés ignorar este correo de forma segura. El enlace es de un solo uso y expirará pronto.
                        </p>
                    </div>

                    <div style="background-color: #F8FAFC; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0;">
                        <p style="color: #64748B; font-size: 12px; margin: 0;">
                            © 2026 Asistente HYS · Soporte: asistente.hs.soporte@gmail.com
                        </p>
                    </div>
                </div>
            `
        });

        return res.status(200).json({
            message: 'Si el correo ingresado se encuentra registrado, recibirás un enlace.'
        });

    } catch (error) {
        console.error('[forgot-password] Mail/Internal error:', error?.message || error);
        return res.status(500).json({
            error: 'Error al procesar la solicitud.'
        });
    }
}
