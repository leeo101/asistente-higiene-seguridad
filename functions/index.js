const { setGlobalOptions } = require("firebase-functions");
const { onRequest } = require("firebase-functions/https");
const logger = require("firebase-functions/logger");
// SECURITY: Only allow requests from our own domains
const cors = require("cors")({
    origin: [
        'https://asistentehs.com',
        'https://asistentehs-b594e.web.app',
        'https://asistentehs-b594e.firebaseapp.com',
        'http://localhost:5173',   // dev
        'http://localhost:4173'    // preview
    ]
});
const { MercadoPagoConfig, Preference } = require("mercadopago");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const GEMINI_FLASH_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"];
const nodemailer = require("nodemailer");
const admin = require("firebase-admin");
const { onSchedule } = require("firebase-functions/v2/scheduler");

admin.initializeApp();

setGlobalOptions({ 
    maxInstances: 10, 
    region: "us-central1",
    secrets: ["RESEND_API_KEY", "MP_ACCESS_TOKEN", "GEMINI_API_KEY"]
});

// ==========================================
// PRO SUBSCRIPTION VALIDATION HELPER
// ==========================================
const CF_ADMIN_EMAILS = ['enzorodriguez31@gmail.com', 'admin@asistentehs.com'];
const CF_PERMANENT_PRO_EMAILS = ['arielalaniz9@gmail.com'];

async function isProUser(decodedToken) {
    if (!decodedToken || !decodedToken.uid) return false;
    const email = (decodedToken.email || '').toLowerCase().trim();
    if (
        decodedToken.isAdmin === true ||
        (decodedToken.email_verified === true && (CF_ADMIN_EMAILS.includes(email) || CF_PERMANENT_PRO_EMAILS.includes(email)))
    ) {
        return true;
    }
    if (decodedToken.isPro === true) {
        const proExpiry = Number(decodedToken.proExpiry || 0);
        if (!proExpiry || proExpiry > Date.now()) return true;
    }
    try {
        const subDoc = await admin.firestore()
            .collection('users').doc(decodedToken.uid)
            .collection('data').doc('subscriptionData').get();
        if (subDoc.exists) {
            const data = subDoc.data() || {};
            const expiry = Number(data.expiry || 0);
            if (data.status === 'active' && (!expiry || expiry > Date.now())) {
                return true;
            }
        }
    } catch (err) {
        logger.warn('isProUser Firestore fallback error:', err.message);
    }
    return false;
}

// ==========================================
// RATE LIMITER FOR CLOUD FUNCTIONS
// ==========================================
const userRateLimits = new Map();
const RATE_LIMIT_MAX_PER_MINUTE = 10;
const RATE_WINDOW_MS = 60 * 1000;

function checkRateLimit(identifier) {
    const now = Date.now();
    const record = userRateLimits.get(identifier);
    if (!record || now > record.resetAt) {
        userRateLimits.set(identifier, { count: 1, resetAt: now + RATE_WINDOW_MS });
        return true;
    }
    if (record.count >= RATE_LIMIT_MAX_PER_MINUTE) {
        return false;
    }
    record.count += 1;
    return true;
}

// Clean old rate limit entries every 2 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, record] of userRateLimits.entries()) {
        if (now > record.resetAt) {
            userRateLimits.delete(key);
        }
    }
}, RATE_WINDOW_MS * 2);

// ==========================================
// MERCADO PAGO FUNCTION
// ==========================================
exports.createSubscription = onRequest((req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            const idToken = authHeader.split('Bearer ')[1];
            try {
                await admin.auth().verifyIdToken(idToken);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            const mpToken = process.env.MP_ACCESS_TOKEN;
            if (!mpToken) return res.status(500).json({ error: 'Configuración de pago no disponible' });

            const client = new MercadoPagoConfig({ accessToken: mpToken });
            const preference = new Preference(client);

            const response = await preference.create({
                body: {
                    items: [{
                        id: 'premium-sub',
                        title: 'Suscripción Mensual Asistente HS Premium',
                        quantity: 1,
                        unit_price: 10,
                        currency_id: 'USD'
                    }],
                    back_urls: {
                        success: 'https://asistentehs-b594e.web.app/subscribe?status=approved',
                        failure: 'https://asistentehs-b594e.web.app/subscribe',
                        pending: 'https://asistentehs-b594e.web.app/subscribe'
                    }
                }
            });

            res.json({ init_point: response.init_point });
        } catch (error) {
            logger.error("Error creating Mercado Pago preference", error);
            res.status(500).json({ error: 'Error al crear preferencia de pago' });
        }
    });
});

// ==========================================
// GEMINI AI FUNCTION
// ==========================================
exports.analyzeImage = onRequest({ timeoutSeconds: 300, memory: "1GiB" }, (req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            const idToken = authHeader.split('Bearer ')[1];
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(idToken);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }
            // 🛡️ Exigir suscripción PRO + Rate limit por usuario
            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            const uid = decodedToken.uid;
            if (!checkRateLimit(uid)) {
                return res.status(429).json({ error: 'Límite de 10 consultas por minuto alcanzado. Esperá un momento.' });
            }

            const { image } = req.body;
            if (!image || typeof image !== 'string') return res.status(400).json({ error: 'No se envió imagen' });

            // 🛡️ Límite máximo de imagen (4MB en base64)
            if (image.length > 4 * 1024 * 1024) {
                return res.status(413).json({ error: 'La imagen excede el límite máximo permitido (4MB).' });
            }

            const apiKey = process.env.GEMINI_API_KEY;
            if (!apiKey) return res.status(500).json({ error: 'Servicio de IA no disponible' });

            const genAI = new GoogleGenerativeAI(apiKey);
            const safetySettings = [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
            ];

            const base64Data = image.split(',')[1];
            if (!base64Data || base64Data.length < 10) {
                return res.status(400).json({ error: 'La imagen enviada no es válida o está vacía.' });
            }
            const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';

            const prompt = `Analiza detalladamente esta imagen de un entorno laboral. 
Tu tarea es verificar el uso de Elementos de Protección Personal (EPP) y detectar riesgos.
Devuelve ÚNICAMENTE un objeto JSON estricto, sin texto adicional, con el siguiente formato exacto:
{
    "personDetected": true/false,
    "helmetUsed": true/false,
    "shoesUsed": true/false,
    "glovesUsed": true/false,
    "clothingUsed": true/false,
    "ppeComplete": true/false,
    "foundRisks": ["Descripción del riesgo 1", "Riesgo 2"],
    "detections": [
        {"label": "Casco", "box_2d": [ymin, xmin, ymax, xmax]},
        {"label": "Calzado", "box_2d": [ymin, xmin, ymax, xmax]},
        {"label": "Guantes", "box_2d": [ymin, xmin, ymax, xmax]},
        {"label": "Riesgo: [Nombre]", "box_2d": [ymin, xmin, ymax, xmax]}
    ]
}
Importante: Las coordenadas [ymin, xmin, ymax, xmax] deben estar normalizadas de 0 a 1000.`;

            const imagePart = { inlineData: { data: base64Data, mimeType } };
            const models = GEMINI_FLASH_MODELS;

            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName, safetySettings });
                    result = await model.generateContent([prompt, imagePart]);
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }

            if (!result) throw new Error(lastError ? 'Todos los modelos fallaron: ' + lastError.message : 'Todos los modelos fallaron');

            const responseText = result.response.text();
            let cleanedJson = responseText.trim();
            if (cleanedJson.startsWith('```json')) {
                cleanedJson = cleanedJson.replace(/```json/, '').replace(/```$/, '').trim();
            } else if (cleanedJson.startsWith('```')) {
                cleanedJson = cleanedJson.replace(/```/, '').replace(/```$/, '').trim();
            }

            const parsedData = JSON.parse(cleanedJson);
            res.json(parsedData);
        } catch (error) {
            logger.error("Error analyzing image", error);
            res.status(500).json({ error: 'Error al analizar la imagen' });
        }
    });
});

// ==========================================
// PREDICTIVE ACCIDENTS AI
// ==========================================
exports.predictAccidents = onRequest((req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(authHeader.split('Bearer ')[1]);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            // 🛡️ Rate limit por usuario
            if (!checkRateLimit(decodedToken.uid)) {
                return res.status(429).json({ error: 'Límite de 10 consultas por minuto alcanzado. Esperá un momento.' });
            }

            const { historyData } = req.body;
            if (!historyData || !Array.isArray(historyData)) {
                return res.status(400).json({ error: 'historyData array requerido' });
            }

            // 🛡️ Limitar tamaño de datos para no desbordar tokens
            const safeHistory = historyData.slice(0, 30);

            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "dummy_key_for_build");

            const prompt = `
Sos un experto analista en higiene y seguridad laboral. Analizá el siguiente historial de accidentes de una empresa y hacé una predicción para el mes próximo.
Historial de accidentes provisto:
${JSON.stringify(historyData.slice(0, 50), null, 2)}

Devolvé tu análisis en formato JSON estricto con la siguiente estructura:
{
  "prediccionPrincipal": "Texto resumen de la predicción principal",
  "zonasRiesgo": ["Zona 1", "Zona 2"],
  "tareasCriticas": ["Tarea 1", "Tarea 2"],
  "recomendaciones": ["Rec 1", "Rec 2"]
}`;

            const models = GEMINI_FLASH_MODELS;
            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName });
                    result = await model.generateContent(prompt);
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }
            if (!result) throw new Error(lastError ? 'Todos los modelos fallaron: ' + lastError.message : 'Todos los modelos fallaron');
            const responseText = result.response.text();
            
            let cleanedJson = responseText.trim();
            if (cleanedJson.startsWith('```json')) {
                cleanedJson = cleanedJson.replace(/```json/, '').replace(/```$/, '').trim();
            } else if (cleanedJson.startsWith('```')) {
                cleanedJson = cleanedJson.replace(/```/, '').replace(/```$/, '').trim();
            }

            const parsedData = JSON.parse(cleanedJson);
            res.json(parsedData);
        } catch (error) {
            logger.error("Error predicting accidents", error);
            res.status(500).json({ error: 'Error al generar predicción' });
        }
    });
});

// ==========================================
// EMERGENCY CHATBOT
// ==========================================
exports.emergencyChat = onRequest((req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(authHeader.split('Bearer ')[1]);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            // 🛡️ Rate limit por usuario
            if (!checkRateLimit(decodedToken.uid)) {
                return res.status(429).json({ error: 'Límite de consultas alcanzado. Por favor aguardá un minuto.' });
            }

            const { message, context, companyContext } = req.body;
            if (!message || typeof message !== 'string' || !message.trim()) {
                return res.status(400).json({ error: 'Mensaje requerido' });
            }

            // 🛡️ Límite anti-abuso de tokens
            if (message.length > 2000) {
                return res.status(400).json({ error: 'El mensaje no puede superar los 2.000 caracteres.' });
            }

            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "dummy_key_for_build");

            let systemPrompt = `Sos EmergencyBot, un asistente virtual experto en emergencias, higiene y seguridad (H&S) para trabajadores en Argentina. Respondé de forma CLARA, DIRECTA y TRANQUILIZADORA.
Usa viñetas o listas numeradas si hay pasos a seguir.
Si es una emergencia crítica, remarcá primero "LLAMAR AL 911" o números locales (107 SAME, 100 Bomberos).`;

            if (companyContext) {
                systemPrompt += `\n\nATENCIÓN: Tenés acceso a la siguiente información específica de la empresa del usuario. Úsala para responder mejor a sus dudas sobre recursos internos (ej: dónde hay extintores, qué EPP tienen, accidentes previos):
${companyContext}`;
            }

            const prompt = `Contexto de la emergencia seleccionada por el usuario: ${context}
            
Mensaje del usuario: ${message}`;

            const models = GEMINI_FLASH_MODELS;
            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName });
                    result = await model.generateContent({
                        contents: [{ role: 'user', parts: [{ text: prompt }] }],
                        systemInstruction: { role: 'system', parts: [{ text: systemPrompt }] }
                    });
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }
            if (!result) throw new Error(lastError ? 'Todos los modelos fallaron: ' + lastError.message : 'Todos los modelos fallaron');
            
            res.json({ response: result.response.text() });
        } catch (error) {
            logger.error("Error emergency chat", error);
            res.status(500).json({ error: 'Error al procesar el mensaje' });
        }
    });
});

// ==========================================
// VISION ATS
// ==========================================
exports.visionAts = onRequest((req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(authHeader.split('Bearer ')[1]);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            // RATE LIMIT: max 10 calls per minute per user
            if (!checkRateLimit(decodedToken.uid)) {
                return res.status(429).json({ error: 'Demasiadas solicitudes. Esperá un minuto antes de reintentar.' });
            }

            const { imageBase64 } = req.body;
            if (!imageBase64) return res.status(400).json({ error: 'Imagen requerida' });
            if (typeof imageBase64 === 'string' && imageBase64.length > 4 * 1024 * 1024) {
                return res.status(413).json({ error: 'La imagen excede el límite máximo permitido (4MB).' });
            }

            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "dummy_key_for_build");

            const prompt = `Sos un prevencionista de riesgos laborales. Analizá esta imagen del lugar de trabajo y generá un Análisis de Trabajo Seguro (ATS).
Devolvé UNICAMENTE un JSON array válido con los pasos a seguir, donde cada objeto tenga esta estructura:
[
  { "paso": "Descripción del paso", "riesgo": "Riesgo asociado", "control": "Medida preventiva", "nivelRiesgo": "Bajo|Medio|Alto" }
]`;

            const imagePart = {
                inlineData: {
                    data: imageBase64.split(',')[1] || imageBase64,
                    mimeType: "image/jpeg"
                }
            };

            const models = GEMINI_FLASH_MODELS;
            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName });
                    result = await model.generateContent([prompt, imagePart]);
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }
            if (!result) throw new Error(lastError ? 'Todos los modelos fallaron: ' + lastError.message : 'Todos los modelos fallaron');
            const responseText = result.response.text();
            
            let cleanedJson = responseText.trim();
            if (cleanedJson.startsWith('```json')) {
                cleanedJson = cleanedJson.replace(/```json/, '').replace(/```$/, '').trim();
            } else if (cleanedJson.startsWith('```')) {
                cleanedJson = cleanedJson.replace(/```/, '').replace(/```$/, '').trim();
            }

            const parsedData = JSON.parse(cleanedJson);
            res.json(parsedData);
        } catch (error) {
            logger.error("Error vision ats", error);
            res.status(500).json({ error: 'Error al analizar la imagen para ATS' });
        }
    });
});

const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY || "dummy_key_for_build");

// In-memory rate limiter: max 3 requests per email per 10 minutes
const forgotPasswordRateLimit = new Map();

exports.forgotPassword = onRequest((req, res) => {
    return cors(req, res, async () => {
        const { email } = req.body;
        if (!email || typeof email !== 'string') return res.status(400).json({ error: 'Email requerido' });

        // Basic email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) return res.status(400).json({ error: 'Email inválido' });

        // SECURITY: Rate limiting - max 3 attempts per email per 10 minutes
        const now = Date.now();
        const key = email.toLowerCase();
        const attempts = forgotPasswordRateLimit.get(key) || [];
        const recentAttempts = attempts.filter(t => now - t < 10 * 60 * 1000);
        if (recentAttempts.length >= 3) {
            return res.status(429).json({ error: 'Demasiados intentos. Esperá 10 minutos.' });
        }
        recentAttempts.push(now);
        forgotPasswordRateLimit.set(key, recentAttempts);

        try {
            // SECURITY: Verify email belongs to a registered Firebase user
            let userRecord;
            try {
                userRecord = await admin.auth().getUserByEmail(email);
            } catch (e) {
                // Don't reveal if email exists or not (prevents user enumeration)
                logger.info(`forgotPassword: email not found or error: ${email}`);
                return res.json({ message: 'Si el correo está registrado, recibirás un código.' });
            }

            const code = require('crypto').randomInt(100000, 1000000).toString();
            const expiresAt = now + 10 * 60 * 1000; // 10 minutes

            // SECURITY: Store code server-side in Firestore with expiry
            await admin.firestore()
                .collection('passwordResetCodes')
                .doc(userRecord.uid)
                .set({ code, expiresAt, email: email.toLowerCase() });

            const { data, error } = await resend.emails.send({
                from: 'Asistente HYS <soporte@asistentehs.com>',
                to: email,
                subject: 'Código de Seguridad - Asistente HYS',
                html: `
                    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border-radius: 16px; overflow: hidden; background-color: #f8fafc; border: 1px solid #e2e8f0;">
                        <div style="background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 40px 20px; text-align: center;">
                            <img src="https://asistentehs.com/logo.png" alt="Asistente HYS" style="width: 80px; height: auto; margin-bottom: 20px;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800;">Asistente HYS</h1>
                        </div>
                        <div style="padding: 40px 30px; background-color: #ffffff;">
                            <h2 style="color: #0f172a; margin-top: 0;">Hola,</h2>
                            <p style="color: #475569; line-height: 1.6;">Has solicitado restablecer tu contraseña en el <strong>Asistente de Higiene y Seguridad</strong>.</p>
                            <div style="margin: 35px 0; text-align: center;">
                                <p style="color: #64748b; font-size: 14px; margin-bottom: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">Tu Código de Verificación</p>
                                <div style="background-color: #f1f5f9; padding: 20px; border-radius: 12px; display: inline-block; border: 1px dashed #cbd5e1;">
                                    <span style="font-size: 36px; font-weight: 800; color: #1e3a8a; letter-spacing: 8px; font-family: monospace;">${code}</span>
                                </div>
                                <p style="color: #ef4444; font-size: 13px; margin-top: 12px;">Expira en 10 minutos</p>
                            </div>
                            <p style="color: #94a3b8; font-size: 14px; border-top: 1px solid #f1f5f9; padding-top: 25px; margin-top: 35px;">
                                <strong>¿No solicitaste este cambio?</strong><br>Ignorá este correo. El código expira automáticamente.
                            </p>
                        </div>
                        <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
                            <p style="color: #64748b; font-size: 12px; margin: 0;">&copy; 2026 Asistente de Higiene y Seguridad.</p>
                        </div>
                    </div>
                `
            });

            if (error) throw error;
            res.json({ message: 'Si el correo está registrado, recibirás un código.' });
        } catch (error) {
            logger.error("Error sending forgot password email", error);
            res.status(500).json({ error: 'Error al enviar el correo' });
        }
    });
});

// ==========================================
// EXPIRY NOTIFICATIONS CRON JOB
// ==========================================
exports.checkExpirationsJob = onSchedule(
    {
        schedule: "0 8 * * *",
        timeZone: "America/Argentina/Buenos_Aires",
        secrets: [],
    },
    async (event) => {
    logger.info("Iniciando checkExpirationsJob (08:00 AM Argentina)...");

    // Fecha actual normalizada a medianoche en zona horaria Argentina (UTC-3)
    const arTodayStr = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Argentina/Buenos_Aires",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
    const todayArMs = new Date(`${arTodayStr}T12:00:00Z`).getTime();

    function getDaysLeft(dateStr, lifespanMonths) {
        if (!dateStr) return null;
        const normalized = String(dateStr).includes("T") ? String(dateStr).split("T")[0] : String(dateStr);
        const base = new Date(`${normalized}T12:00:00Z`);
        if (isNaN(base.getTime())) return null;
        if (lifespanMonths) {
            base.setUTCMonth(base.getUTCMonth() + Number(lifespanMonths));
        }
        return Math.round((base.getTime() - todayArMs) / (1000 * 60 * 60 * 24));
    }

    try {
        const isDueForPush = (daysLeft) =>
            daysLeft !== null && (daysLeft <= 0 || daysLeft === 1 || daysLeft === 3 || daysLeft === 7 || daysLeft === 15 || daysLeft === 30);
        const formatDueText = (daysLeft) =>
            daysLeft < 0
                ? `está VENCIDO hace ${Math.abs(daysLeft)} día(s)`
                : daysLeft === 0
                ? 'vence HOY'
                : `vence en ${daysLeft} día(s)`;

        // Obtener todos los UIDs que tengan tokens FCM registrados (collectionGroup evita depender de que exista el doc padre users/{uid})
        const allTokenDocs = await admin.firestore().collectionGroup("fcmTokens").get();
        const uidSet = new Set();
        allTokenDocs.docs.forEach((tDoc) => {
            const parentUser = tDoc.ref.parent && tDoc.ref.parent.parent;
            if (parentUser && parentUser.id) uidSet.add(parentUser.id);
        });
        const usersSnapshot = await admin.firestore().collection("users").get();
        usersSnapshot.docs.forEach((uDoc) => uidSet.add(uDoc.id));

        if (uidSet.size === 0) {
            logger.info("No hay usuarios con dispositivos registrados.");
            return;
        }

        let totalMessages = 0;

        for (const uid of uidSet) {
            // Buscar tokens del usuario
            const tokensSnapshot = await admin.firestore().collection("users").doc(uid).collection("fcmTokens").get();
            if (tokensSnapshot.empty) continue; // No tiene dispositivos registrados para push

            const tokenEntries = tokensSnapshot.docs
                .map((d) => ({ id: d.id, token: d.data().token }))
                .filter((entry) => Boolean(entry.token));
            if (tokenEntries.length === 0) continue;

            const tokens = tokenEntries.map((e) => e.token);
            const notificationsToSend = [];

            // 1. REVISAR EXTINTORES
            const extDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("extinguishers_inventory").get();
            if (extDoc.exists) {
                const items = extDoc.data().items || [];
                for (const ext of items) {
                    const recargaRaw = ext.vencimientoRecarga || ext.ultimaCarga;
                    if (recargaRaw) {
                        const daysLeft = getDaysLeft(recargaRaw, 12);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `ext-rec-${ext.id || ext.numero}`,
                                title: daysLeft <= 0 ? "🧯 ¡Extintor Vencido!" : "🧯 Extintor próximo a vencer",
                                body: `Extintor #${ext.numero || ext.chapa || ext.id} (${ext.ubicacion || 'sin ubicación'}) ${formatDueText(daysLeft)} (Recarga).`,
                                url: "/extintores"
                            });
                        }
                    }
                    const phRaw = ext.vencimientoPH || ext.ultimaPH;
                    if (phRaw) {
                        const daysLeft = getDaysLeft(phRaw, 60);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `ext-ph-${ext.id || ext.numero}`,
                                title: daysLeft <= 0 ? "🧯 ¡Prueba Hidráulica Vencida!" : "🧯 PH de Extintor por vencer",
                                body: `Extintor #${ext.numero || ext.chapa || ext.id} (${ext.ubicacion || 'sin ubicación'}) ${formatDueText(daysLeft)} (P. Hidráulica).`,
                                url: "/extintores"
                            });
                        }
                    }
                }
            }

            // 2. CONTRATISTAS
            const contractorsDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("contractors_data").get();
            if (contractorsDoc.exists) {
                const items = contractorsDoc.data().items || [];
                for (const c of items) {
                    const exp = c.documentExpiresAt || c.vencimiento;
                    if (exp) {
                        const daysLeft = getDaysLeft(exp, 0);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `ctr-${c.id}`,
                                title: daysLeft <= 0 ? "🏢 ¡Documentación Contratista Vencida!" : "🏢 Contratista próximo a vencer",
                                body: `Documentación de ${c.name || c.empresa} ${formatDueText(daysLeft)}.`,
                                url: "/contractors"
                            });
                        }
                    }
                }
            }

            // 3. PERSONAL DE CONTRATISTAS
            const workersDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("workers_data").get();
            if (workersDoc.exists) {
                const items = workersDoc.data().items || [];
                for (const w of items) {
                    if (w.artExpiresAt) {
                        const daysLeft = getDaysLeft(w.artExpiresAt, 0);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `wrk-art-${w.id}`,
                                title: daysLeft <= 0 ? "👷 ¡ART Vencida!" : "👷 ART próxima a vencer",
                                body: `La ART de ${w.name} ${formatDueText(daysLeft)}.`,
                                url: "/contractors"
                            });
                        }
                    }
                    if (w.lifeInsuranceExpiresAt) {
                        const daysLeft = getDaysLeft(w.lifeInsuranceExpiresAt, 0);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `wrk-ins-${w.id}`,
                                title: daysLeft <= 0 ? "👷 ¡Seguro de Vida Vencido!" : "👷 Seguro próximo a vencer",
                                body: `El Seguro de Vida de ${w.name} ${formatDueText(daysLeft)}.`,
                                url: "/contractors"
                            });
                        }
                    }
                }
            }

            // 4. ELEMENTOS DE PROTECCIÓN PERSONAL (EPP)
            const ppeDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ppe_items").get();
            if (ppeDoc.exists) {
                const items = ppeDoc.data().items || [];
                for (const ppe of items) {
                    const expDate = ppe.vencimiento || ppe.expirationDate;
                    const daysLeft = expDate ? getDaysLeft(expDate, 0) : (ppe.purchaseDate ? getDaysLeft(ppe.purchaseDate, ppe.lifeMonths || 12) : null);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `ppe-${ppe.id}`,
                            title: daysLeft <= 0 ? "🦺 ¡EPP Vencido!" : "🦺 EPP próximo a vencer",
                            body: `EPP ${ppe.type || ppe.name || 'Elemento'} (${ppe.responsible || ppe.assignedTo || 'Personal'}) ${formatDueText(daysLeft)}.`,
                            url: "/ppe-tracker"
                        });
                    }
                }
            }

            // 5. CAPACITACIONES
            const trainDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("training_history").get();
            if (trainDoc.exists) {
                const items = trainDoc.data().items || [];
                for (const t of items) {
                    const exp = t.nextTrainingDate || t.vencimiento;
                    const daysLeft = exp ? getDaysLeft(exp, 0) : (t.fecha ? getDaysLeft(t.fecha, 12) : null);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `trn-${t.id}`,
                            title: daysLeft <= 0 ? "🎓 ¡Capacitación Vencida!" : "🎓 Renovación de Capacitación",
                            body: `Capacitación "${t.topic || t.tema || 'Programada'}" ${formatDueText(daysLeft)}.`,
                            url: "/training-management"
                        });
                    }
                }
            }

            // 6. SIMULACROS
            const drillDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("drills_history").get();
            if (drillDoc.exists) {
                const items = drillDoc.data().items || [];
                for (const d of items) {
                    const daysLeft = d.vencimiento ? getDaysLeft(d.vencimiento, 0) : (d.fecha ? getDaysLeft(d.fecha, 12) : null);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `drill-${d.id}`,
                            title: daysLeft <= 0 ? "🚨 ¡Simulacro Anual Vencido!" : "🚨 Simulacro Anual Próximo",
                            body: `Simulacro en ${d.empresa || d.sector || 'establecimiento'} ${formatDueText(daysLeft)}.`,
                            url: "/drills"
                        });
                    }
                }
            }

            // 7. CALENDARIO DE SEGURIDAD
            const calendarDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("safety_calendar_events").get();
            if (calendarDoc.exists) {
                const items = calendarDoc.data().items || [];
                for (const ev of items) {
                    if (ev.date) {
                        const daysLeft = getDaysLeft(ev.date, 0);
                        if (daysLeft === 0 || daysLeft === 1) {
                            notificationsToSend.push({
                                tag: `cal-${ev.id || ev.date}`,
                                title: daysLeft === 0 ? "📅 ¡Evento de Hoy!" : "📅 Evento Mañana",
                                body: `${ev.title}${ev.time ? ` (${ev.time} hs)` : ''} — ${daysLeft === 0 ? 'Hoy' : 'Mañana'}.`,
                                url: "/calendar"
                            });
                        }
                    }
                }
            }

            // 8. APTITUDES MÉDICAS (Res. SRT 37/10)
            const medDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ehs_medical_db").get();
            if (medDoc.exists) {
                const items = medDoc.data().items || [];
                for (const m of items) {
                    const exp = m.expirationDate || m.vencimiento;
                    const daysLeft = getDaysLeft(exp, 0);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `med-${m.id}`,
                            title: daysLeft <= 0 ? "⚕️ ¡Aptitud Médica Vencida!" : "⚕️ Aptitud Médica por vencer",
                            body: `Aptitud médica de ${m.workerName || m.trabajador || 'Trabajador'} ${formatDueText(daysLeft)}.`,
                            url: "/medical"
                        });
                    }
                }
            }

            // 9. ACCIONES CAPA
            const capaDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ehs_capa_db").get();
            if (capaDoc.exists) {
                const items = capaDoc.data().items || [];
                for (const c of items) {
                    if (c.status === 'Cerrada' || c.status === 'closed') continue;
                    const exp = c.dueDate || c.targetDate || c.vencimiento || c.fechaLimite;
                    const daysLeft = getDaysLeft(exp, 0);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `capa-${c.id}`,
                            title: daysLeft <= 0 ? "🔧 ¡Acción CAPA Vencida!" : "🔧 Acción CAPA próxima a vencer",
                            body: `CAPA "${c.title || c.titulo || 'Acción Correctiva'}" ${formatDueText(daysLeft)}.`,
                            url: "/capa"
                        });
                    }
                }
            }

            // 10. AUDITORÍAS PROGRAMADAS
            const auditDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ehs_audits_db").get();
            if (auditDoc.exists) {
                const items = auditDoc.data().items || [];
                for (const a of items) {
                    if (a.status !== 'planned' && a.status !== 'Pendiente') continue;
                    const exp = a.scheduledDate || a.fecha;
                    const daysLeft = getDaysLeft(exp, 0);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `aud-${a.id}`,
                            title: daysLeft <= 0 ? "🔍 ¡Auditoría Pendiente!" : "🔍 Auditoría Programada",
                            body: `Auditoría "${a.title || a.titulo || 'Programada'}" ${formatDueText(daysLeft)}.`,
                            url: "/audit"
                        });
                    }
                }
            }

            // 11. PERMISOS DE TRABAJO
            const permitDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("work_permits_history").get();
            if (permitDoc.exists) {
                const items = permitDoc.data().items || [];
                for (const p of items) {
                    const exp = p.endDate || p.vencimiento || p.fechaFin;
                    const daysLeft = getDaysLeft(exp, 0);
                    if (daysLeft === 0 || daysLeft === 1) {
                        notificationsToSend.push({
                            tag: `pt-${p.id}`,
                            title: daysLeft <= 0 ? "🚧 Permiso de Trabajo vence hoy" : "🚧 Permiso de Trabajo por vencer",
                            body: `Permiso PT-${String(p.id).slice(-4)} (${p.spaceName || p.empresa || 'Obra'}) ${formatDueText(daysLeft)}.`,
                            url: "/work-permit"
                        });
                    }
                }
            }

            // 12. TABLERO DE CONTROL: TANQUES, HIDROGRÚAS, IZAJE, CHOFERES Y CALIBRACIONES
            const tanksDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ops_tanks_hydros_db").get();
            if (tanksDoc.exists) {
                const items = tanksDoc.data().items || [];
                for (const t of items) {
                    if (t.operationalState === 'fuera_de_servicio') continue;
                    const exp = t.expiryDate || t.hydraulicOrThicknessExpiry;
                    const daysLeft = getDaysLeft(exp, 0);
                    if (isDueForPush(daysLeft)) {
                        const kind = t.assetCategory === 'hidrogrua' ? 'Hidrogrúa' : 'Tanque Cisterna';
                        notificationsToSend.push({
                            tag: `ops-th-${t.id}`,
                            title: daysLeft <= 0 ? `🏗️ ¡Certificación de ${kind} Vencida!` : `🏗️ ${kind} próximo a vencer`,
                            body: `${kind} ${t.internalCode} (${t.plateOrSerial}) ${formatDueText(daysLeft)}.`,
                            url: "/operations-control"
                        });
                    }
                }
            }

            const riggingDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ops_rigging_gear_db").get();
            if (riggingDoc.exists) {
                const items = riggingDoc.data().items || [];
                for (const r of items) {
                    if (r.condition === 'baja_descarte') continue;
                    const daysLeft = getDaysLeft(r.expiryDate, 0);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `ops-rig-${r.id}`,
                            title: daysLeft <= 0 ? "⛓️ ¡Elemento de Izaje Vencido!" : "⛓️ Elemento de Izaje por vencer",
                            body: `Elemento de izaje Tag ${r.tagCode} (${r.wllTons} Tn · ${r.assignedUnit || ''}) ${formatDueText(daysLeft)}.`,
                            url: "/operations-control"
                        });
                    }
                }
            }

            const driversDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ops_hydro_drivers_db").get();
            if (driversDoc.exists) {
                const items = driversDoc.data().items || [];
                for (const d of items) {
                    if (d.suspended) continue;
                    const checks = [
                        { key: 'hydro', label: 'Carnet de Hidrogrúa', dt: d.hydroExpiryDate },
                        { key: 'linti', label: 'LINTI Cargas', dt: d.lintiExpiryDate },
                        { key: 'def', label: 'Manejo Defensivo', dt: d.defensiveDrivingExpiry },
                        { key: 'med', label: 'Apto Médico', dt: d.medicalFitExpiry }
                    ];
                    for (const c of checks) {
                        const daysLeft = getDaysLeft(c.dt, 0);
                        if (isDueForPush(daysLeft)) {
                            notificationsToSend.push({
                                tag: `ops-drv-${d.id}-${c.key}`,
                                title: daysLeft <= 0 ? "🪪 ¡Credencial de Chofer Vencida!" : "🪪 Habilitación de Chofer por vencer",
                                body: `${c.label} de ${d.fullName} ${formatDueText(daysLeft)}.`,
                                url: "/operations-control"
                            });
                        }
                    }
                }
            }

            const calDoc = await admin.firestore().collection("users").doc(uid).collection("data").doc("ops_calibration_eq_db").get();
            if (calDoc.exists) {
                const items = calDoc.data().items || [];
                for (const ins of items) {
                    if (ins.outOfService) continue;
                    const daysLeft = getDaysLeft(ins.expiryDate, 0);
                    if (isDueForPush(daysLeft)) {
                        notificationsToSend.push({
                            tag: `ops-cal-${ins.id}`,
                            title: daysLeft <= 0 ? "📟 ¡Calibración Vencida!" : "📟 Equipo de Medición por vencer",
                            body: `Calibración de ${ins.internalCode} (${ins.brandModel}) ${formatDueText(daysLeft)}.`,
                            url: "/operations-control"
                        });
                    }
                }
            }

            // Enviar notificaciones si hay alguna (con prioridad alta WebPush/APNs/Android y limpieza de tokens vencidos)
            if (notificationsToSend.length > 0) {
                const invalidTokenIds = new Set();
                for (const notif of notificationsToSend) {
                    const targetLink = `https://asistentehs.com${notif.url || "/"}`;
                    const message = {
                        notification: {
                            title: notif.title,
                            body: notif.body
                        },
                        data: {
                            url: notif.url || "/",
                            tag: notif.tag || `hys-push-${Date.now()}`
                        },
                        android: {
                            priority: "high",
                            notification: {
                                sound: "default",
                                tag: notif.tag || "hys-push"
                            }
                        },
                        apns: {
                            headers: {
                                "apns-priority": "10"
                            },
                            payload: {
                                aps: {
                                    sound: "default",
                                    badge: 1
                                }
                            }
                        },
                        webpush: {
                            headers: {
                                Urgency: "high",
                                TTL: "86400"
                            },
                            notification: {
                                icon: "https://asistentehs.com/apple-touch-icon.png",
                                badge: "https://asistentehs.com/favicon-32.png",
                                tag: notif.tag || "hys-push"
                            },
                            fcmOptions: {
                                link: targetLink
                            }
                        },
                        tokens: tokens
                    };

                    const response = await admin.messaging().sendEachForMulticast(message);
                    logger.info(`Notificaciones enviadas al usuario ${uid}: ${response.successCount} exitosas, ${response.failureCount} fallidas.`);
                    totalMessages += response.successCount;

                    response.responses.forEach((resp, idx) => {
                        if (!resp.success && resp.error) {
                            const code = resp.error.code;
                            if (
                                code === "messaging/registration-token-not-registered" ||
                                code === "messaging/invalid-registration-token"
                            ) {
                                invalidTokenIds.add(tokenEntries[idx].id);
                            }
                        }
                    });
                }

                // Limpiar tokens expirados para mantener entregas rápidas y limpias
                for (const badId of invalidTokenIds) {
                    await admin.firestore().collection("users").doc(uid).collection("fcmTokens").doc(badId).delete().catch(() => {});
                }
            }
        }

        logger.info(`checkExpirationsJob finalizado. Total mensajes enviados: ${totalMessages}`);
    } catch (error) {
        logger.error("Error en checkExpirationsJob", error);
    }
});

// ==========================================
// WEEKLY SUMMARY EMAIL CRON JOB
// ==========================================
exports.weeklySummaryEmail = onSchedule(
    {
        schedule: "0 9 * * 1",
        timeZone: "America/Argentina/Buenos_Aires",
    },
    async (event) => { // Todos los lunes 09:00 AM Argentina
    logger.info("Iniciando weeklySummaryEmail...");
    try {
        const usersSnapshot = await admin.firestore().collection("users").get();
        if (usersSnapshot.empty) return;

        let sentCount = 0;
        for (const userDoc of usersSnapshot.docs) {
            const uid = userDoc.id;
            const userData = userDoc.data();
            const email = userData.email;
            
            if (!email) continue;
            // Only send to pro users (if you track that, else to all for now)
            
            const { data, error } = await resend.emails.send({
                from: 'Asistente HYS <soporte@asistentehs.com>',
                to: email,
                subject: 'Tu Resumen Semanal de H&S',
                html: `
                    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background: #f8fafc; border-radius: 12px;">
                        <h2 style="color: #1e3a8a;">Resumen Semanal de Seguridad</h2>
                        <p>Hola,</p>
                        <p>Aquí tienes el resumen de tu gestión de Higiene y Seguridad de la última semana. Accede a la plataforma para ver más detalles y predicciones de riesgos actualizadas.</p>
                        <div style="margin-top: 20px; padding: 15px; background: #fff; border-radius: 8px; border: 1px solid #e2e8f0;">
                            <p style="margin:0;">✅ Entrá a tu <strong>Asistente HYS</strong> para revisar alertas críticas.</p>
                        </div>
                        <p style="font-size: 12px; color: #94a3b8; margin-top: 30px;">Asistente HYS - 2026</p>
                    </div>
                `
            });
            if (!error) sentCount++;
        }
        logger.info(`weeklySummaryEmail enviado a ${sentCount} usuarios.`);
    } catch (error) {
        logger.error("Error en weeklySummaryEmail", error);
    }
});

// ==========================================
// ANALYZE GENERAL RISKS
// ==========================================
exports.analyzeGeneralRisks = onRequest({ timeoutSeconds: 300, memory: "1GiB" }, (req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(authHeader.split('Bearer ')[1]);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            // RATE LIMIT: max 10 calls per minute per user
            if (!checkRateLimit(decodedToken.uid)) {
                return res.status(429).json({ error: 'Demasiadas solicitudes. Esperá un minuto antes de reintentar.' });
            }

            const { image } = req.body;
            if (!image) return res.status(400).json({ error: 'No se envió imagen' });
            if (typeof image === 'string' && image.length > 4 * 1024 * 1024) {
                return res.status(413).json({ error: 'La imagen excede el límite máximo permitido (4MB).' });
            }

            const apiKey = process.env.GEMINI_API_KEY || "dummy_key_for_build";
            const genAI = new GoogleGenerativeAI(apiKey);
            const models = GEMINI_FLASH_MODELS;
            
            const prompt = `Actúa como experto en higiene y seguridad. Analiza esta imagen y detecta riesgos laborales.
Devuelve ÚNICAMENTE un objeto JSON estricto con esta estructura:
{
  "detections": [
    { "box_2d": [ymin, xmin, ymax, xmax] } 
  ],
  "riskLevel": "Bajo|Medio|Alto|Crítico",
  "immediateAction": "acción a tomar",
  "applicableLegislation": ["Ley 19587", "etc"]
}
IMPORTANTE: box_2d contiene coordenadas normalizadas (0 a 1000). ymin, xmin, ymax, xmax son números enteros.`;

            const base64Data = image.split(',')[1] || image;
            const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
            const imagePart = { inlineData: { data: base64Data, mimeType } };

            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName });
                    result = await model.generateContent([prompt, imagePart]);
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }
            if (!result) throw new Error(lastError ? lastError.message : 'Todos los modelos fallaron');

            const responseText = result.response.text();
            let cleanedJson = responseText.trim().replace(/^```json/, '').replace(/```$/, '').trim();
            const parsedData = JSON.parse(cleanedJson);
            res.json(parsedData);
        } catch (error) {
            logger.error("Error analyzeGeneralRisks", error);
            res.status(500).json({ error: error.message });
        }
    });
});

// ==========================================
// ANALYZE EXTINGUISHER
// ==========================================
exports.analyzeExtinguisher = onRequest({ timeoutSeconds: 300, memory: "1GiB" }, (req, res) => {
    return cors(req, res, async () => {
        try {
            // SECURITY: Require authenticated user
            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ')) {
                return res.status(401).json({ error: 'No autorizado' });
            }
            let decodedToken;
            try {
                decodedToken = await admin.auth().verifyIdToken(authHeader.split('Bearer ')[1]);
            } catch (e) {
                return res.status(401).json({ error: 'Token inválido' });
            }

            if (!(await isProUser(decodedToken))) {
                return res.status(403).json({ error: 'Se requiere suscripción PRO.' });
            }
            // RATE LIMIT: max 10 calls per minute per user
            if (!checkRateLimit(decodedToken.uid)) {
                return res.status(429).json({ error: 'Demasiadas solicitudes. Esperá un minuto antes de reintentar.' });
            }

            const { image } = req.body;
            if (!image) return res.status(400).json({ error: 'No se envió imagen' });
            if (typeof image === 'string' && image.length > 4 * 1024 * 1024) {
                return res.status(413).json({ error: 'La imagen excede el límite máximo permitido (4MB).' });
            }

            const apiKey = process.env.GEMINI_API_KEY || "dummy_key_for_build";
            const genAI = new GoogleGenerativeAI(apiKey);
            const models = GEMINI_FLASH_MODELS;
            
            const prompt = `Actúa como un inspector estricto y certificado de extintores y protección contra incendios. Analiza detalladamente la imagen de este extintor (matafuegos) e inspecciona sus componentes críticos.
Devuelve ÚNICAMENTE un JSON estricto con esta estructura:
{
  "extinguisherDetected": true,
  "type": "ABC",
  "confidenceScore": 95,
  "confidence": 95,
  "capacity": "5kg",
  "status": "vigente",
  "lastCheck": "2023-10-15",
  "nextCheck": "2024-10-15",
  "phDate": "2028-10-15",
  "expirationDate": "2024-10-15",
  "manometerStatus": "zona_verde",
  "manometerMessage": "Manómetro en zona verde operativa (1.2 - 1.4 MPa)",
  "sealStatus": "intacto",
  "pinStatus": "presente",
  "hoseStatus": "bueno",
  "recommendations": ["rec1", "rec2"]
}
NOTAS CLAVE:
- manometerStatus puede ser: "zona_verde", "descargado", "sobrepresionado", o "no_aplica" (ej. CO2 o si no tiene manómetro).
- sealStatus puede ser: "intacto", "dañado", o "ausente".
- Si no se detecta un extintor, extinguisherDetected debe ser false y el resto de los campos con null/vacío.`;

            const base64Data = image.split(',')[1] || image;
            const mimeType = image.split(';')[0].split(':')[1] || 'image/jpeg';
            const imagePart = { inlineData: { data: base64Data, mimeType } };

            let result;
            let lastError;
            for (const modelName of models) {
                try {
                    const model = genAI.getGenerativeModel({ model: modelName });
                    result = await model.generateContent([prompt, imagePart]);
                    if (result) break;
                } catch (err) {
                    lastError = err;
                    continue;
                }
            }
            if (!result) throw new Error(lastError ? lastError.message : 'Todos los modelos fallaron');

            const responseText = result.response.text();
            let cleanedJson = responseText.trim().replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
            let parsedData;
            try {
                parsedData = JSON.parse(cleanedJson);
            } catch (_) {
                const firstBrace = cleanedJson.indexOf('{');
                const lastBrace = cleanedJson.lastIndexOf('}');
                if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
                    parsedData = JSON.parse(cleanedJson.substring(firstBrace, lastBrace + 1));
                } else {
                    throw new Error('Respuesta JSON inválida de la IA');
                }
            }
            res.json(parsedData);
        } catch (error) {
            logger.error("Error analyzeExtinguisher", error);
            res.status(500).json({ error: error.message });
        }
    });
});

/**
 * Endpoint /api/generate-pdf – Generación de PDF vectorial con motor Google Chrome Headless
 * Usa @sparticuz/chromium (optimizado para serverless) + puppeteer-core
 */
exports.generatePdf = onRequest({
    memory: "2GiB",
    timeoutSeconds: 60,
    cpu: 2
}, (req, res) => {
    return cors(req, res, async () => {
        if (req.method === 'OPTIONS') {
            return res.status(204).send('');
        }
        if (req.method !== 'POST') return res.status(405).send('Method Not Allowed');

        // SECURITY: Require authenticated user
        const authHeader = req.headers.authorization || '';
        if (!authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No autorizado: Se requiere token de autenticación' });
        }
        const idToken = authHeader.split('Bearer ')[1];
        let decodedToken;
        try {
            decodedToken = await admin.auth().verifyIdToken(idToken);
        } catch (e) {
            return res.status(401).json({ error: 'Token inválido o expirado' });
        }

        if (!(await isProUser(decodedToken))) {
            return res.status(403).json({ error: 'Se requiere suscripción PRO para exportar PDF.' });
        }

        // SECURITY: Rate limit per user
        if (!checkRateLimit(decodedToken.uid)) {
            return res.status(429).json({ error: 'Límite de solicitudes alcanzado. Por favor espere un minuto antes de generar otro PDF.' });
        }

        let browser = null;
        try {
            const { html, isLandscape, css } = req.body || {};
            if (!html || typeof html !== 'string') return res.status(400).json({ error: 'No html content provided' });
            if (html.length > 500_000 || (css && typeof css === 'string' && css.length > 100_000)) {
                return res.status(413).json({ error: 'El documento excede el tamaño máximo permitido para generar PDF.' });
            }

            const chromium = require('@sparticuz/chromium');
            const puppeteer = require('puppeteer-core');

            // Configuración de Chrome para Firebase Functions
            chromium.setHeadlessMode = true;
            chromium.setGraphicsMode = false;

            const executablePath = await chromium.executablePath();

            browser = await puppeteer.launch({
                args: [
                    ...chromium.args,
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-gpu',
                    '--font-render-hinting=none',
                    '--disable-features=VizDisplayCompositor'
                ],
                defaultViewport: chromium.defaultViewport,
                executablePath,
                headless: chromium.headless,
                ignoreHTTPSErrors: false,
            });

            const page = await browser.newPage();

            // SECURITY: Deshabilitar JavaScript en el documento y aplicar allowlist estricta de red (anti-SSRF)
            await page.setJavaScriptEnabled(false);
            await page.setRequestInterception(true);
            page.on('request', (interceptedReq) => {
                const rawUrl = interceptedReq.url();
                if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl === 'about:blank') {
                    return interceptedReq.continue();
                }
                try {
                    const parsed = new URL(rawUrl);
                    const allowedHosts = ['fonts.googleapis.com', 'fonts.gstatic.com'];
                    if (parsed.protocol === 'https:' && allowedHosts.includes(parsed.hostname)) {
                        return interceptedReq.continue();
                    }
                } catch {
                    // URL inválida -> bloquear
                }
                logger.warn(`[generatePdf] External/SSRF request blocked for URL: ${rawUrl.slice(0, 120)}`);
                interceptedReq.abort('accessdenied');
            });

            // Inyectar el HTML completo del documento
            const fullHtml = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; background: #ffffff; font-family: 'Inter', Arial, sans-serif; }
    ${typeof css === 'string' ? css : ''}
  </style>
</head>
<body>
  ${html}
</body>
</html>`;

            await page.setContent(fullHtml, {
                waitUntil: ['load', 'networkidle0'],
                timeout: 30000
            });

            // Generar PDF con el motor vectorial de Chrome — igual calidad que window.print()
            const pdfBuffer = await page.pdf({
                format: 'A4',
                landscape: !!isLandscape,
                printBackground: true,
                margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
                preferCSSPageSize: false,
                displayHeaderFooter: false
            });

            await browser.close();
            browser = null;

            // Devolver el PDF binario vectorial
            res.set('Content-Type', 'application/pdf');
            res.set('Content-Disposition', 'inline; filename="documento.pdf"');
            res.set('Content-Length', pdfBuffer.length);
            res.status(200).send(Buffer.from(pdfBuffer));

        } catch (err) {
            logger.error("Error generatePdf Chrome Headless", err);
            if (browser) {
                try { await browser.close(); } catch (_) {}
            }
            // Retornar 503 para que el cliente haga fallback al motor local Ultra HD
            res.status(503).json({ error: err.message });
        }
    });
});
