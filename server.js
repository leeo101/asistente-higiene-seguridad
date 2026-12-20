import crypto from 'crypto';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import helmet from 'helmet';
import compression from 'compression';
import { MercadoPagoConfig, Preference, Payment, PreApproval } from 'mercadopago';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { Resend } from 'resend';
import Stripe from 'stripe';
import { sendAppMail } from './api/_mailer.js';
import { getLiveUsdToArsRate } from './api/_subscription-handler.js';
import { createPaypalCheckout, verifyPaypalPayment, cancelPaypalSubscription } from './api/_paypal.js';
import { GEMINI_FLASH_MODELS } from './api/_geminiModels.js';

dotenv.config();

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

// Validate critical environment variables
function validateEnv() {
    const requiredVars = [
        'MP_ACCESS_TOKEN',
        'GEMINI_API_KEY',
        'RESEND_API_KEY',
        'ADMIN_API_KEY',
        'FIREBASE_SERVICE_ACCOUNT_KEY'
    ];
    const missing = requiredVars.filter(v => !process.env[v]);
    if (missing.length > 0) {
        console.error(`\x1b[31m[CRITICAL SECURITY WARNING] Faltan las siguientes variables de entorno requeridas: ${missing.join(', ')}\x1b[0m`);
    }
    if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        try {
            JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
        } catch (e) {
            console.error('\x1b[31m[CRITICAL SECURITY WARNING] FIREBASE_SERVICE_ACCOUNT_KEY no es un JSON válido\x1b[0m');
        }
    }
}
validateEnv();

// Require Firebase Admin (already in dependencies)
import admin from 'firebase-admin';

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) {
    try {
        if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
            const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
            if (serviceAccount.private_key) {
                serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
            }
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
        }
    } catch (error) {
        console.error("Firebase Admin initialization error:", error);
    }
}

const db = admin.apps.length ? admin.firestore() : null;

// Constants
// ==========================================
// UNIFIED SERVER (API + STATIC) 
// ==========================================
const app = express();
app.set('trust proxy', 1);

app.use(compression());

// Force HTTPS Redirection in production
app.use((req, res, next) => {
    if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] === 'http' && process.env.NODE_ENV === 'production') {
        return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
    next();
});

// Additional Security & Isolation Headers Middleware (XSS & HTTPS enforcement)
app.use((req, res, next) => {
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    next();
});

// ==========================================
// SECURITY HEADERS (HELMET)
// ==========================================
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            "default-src": ["'self'"],
            "script-src": ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://www.gstatic.com", "https://firebase.googleapis.com", "https://apis.google.com"],
            "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            "font-src": ["'self'", "https://fonts.gstatic.com"],
            "img-src": ["'self'", "data:", "https:", "blob:"],
            "connect-src": ["'self'", "https://firebase.googleapis.com", "https://firestore.googleapis.com", "https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com", "wss:", "ws:", "https://generativelanguage.googleapis.com", "https://dolarapi.com", "https://api.bluelytics.com.ar"],
            "media-src": ["'self'", "blob:"],
            "object-src": ["'none'"],
            "base-uri": ["'self'"],
            "form-action": ["'self'", "https:"],
            "upgrade-insecure-requests": []
        }
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" }
}));


// CORS — estricto en producción (dev/LAN solo fuera de producción)
function isOriginAllowed(origin) {
    if (!origin) return true;
    const prodOrigins = [
        'https://asistentehs.com',
        'https://www.asistentehs.com',
        'https://asistentehs-b594e.web.app',
        'https://asistentehs-b594e.firebaseapp.com',
        'http://localhost',
        'https://localhost',
        'capacitor://localhost'
    ];
    if (prodOrigins.includes(origin)) return true;
    if (process.env.NODE_ENV === 'production') return false;

    const devOrigins = ['http://localhost:5173', 'http://localhost:4173'];
    return (
        devOrigins.includes(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:') ||
        origin.startsWith('http://[::1]:') ||
        /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
        /^http:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
        /^http:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin)
    );
}

app.use(cors({
    origin: function (origin, callback) {
        if (isOriginAllowed(origin)) {
            return callback(null, true);
        }
        console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
        return callback(new Error('Origen no autorizado.'), false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Key']
}))

// Limit general API JSON/URLencoded payloads to 1mb to prevent DoS
app.use((req, res, next) => {
    const fileUploadRoutes = [
        '/api/analyze-image',
        '/api/analyze-contractor-doc',
        '/api/analyze-extinguisher',
        '/api/analyze-training-sheet',
        '/api/analyze-general-risks',
        '/api/vision-ats'
    ];
    if (fileUploadRoutes.includes(req.path)) {
        return next();
    }
    express.json({ limit: '1mb' })(req, res, (err) => {
        if (err) return res.status(400).json({ error: 'Payload demasiado grande o inválido.' });
        express.urlencoded({ limit: '1mb', extended: true })(req, res, next);
    });
});

// ==========================================
// RATE LIMITING CONFIGURATION
// ==========================================

// General API limiter - 100 requests per minute
const generalLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // 100 requests per minute
    message: { error: 'Demasiadas peticiones, intenta de nuevo en un minuto.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Strict limiter for authentication endpoints - 5 requests per minute
const authLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 5, // 5 requests per minute
    message: { error: 'Demasiados intentos. Por seguridad, espera 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { ip: false },
    keyGenerator: (req) => req.body?.email || ipKeyGenerator(req.ip || 'unknown')
});

// AI endpoints limiter - 20 requests per minute (to control costs)
const aiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 20, // 20 requests per minute
    message: { error: 'Has excedido el límite de peticiones a la IA. Espera un minuto.' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { ip: false },
    keyGenerator: (req) => {
        // Use verified UID from Firebase token (set by verifyFirebaseToken middleware).
        // This cannot be spoofed by the client unlike req.body.uid.
        return req.user?.uid || ipKeyGenerator(req.ip || 'unknown');
    }
});

// Email endpoints limiter - 3 requests per minute (prevent spam)
const emailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 3, // 3 requests per 15 minutes
    message: { error: 'Demasiados emails solicitados. Espera 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
    validate: { ip: false },
    keyGenerator: (req) => req.body?.email || ipKeyGenerator(req.ip || 'unknown')
});

// Admin endpoints limiter - 10 requests per minute
const adminLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 10, // 10 requests per minute
    message: { error: 'Demasiadas peticiones administrativas.' },
    standardHeaders: true,
    legacyHeaders: false
});

// Apply general limiter to all API routes
app.use('/api', generalLimiter);

// Extra Security Middleware
app.use((req, res, next) => {
    // No cachear respuestas de API
    if (req.path.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }
    next();
});


process.on('unhandledRejection', (reason, promise) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason);
});
process.on('uncaughtException', (err) => {
    console.error("Uncaught Exception:", err);
});

const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });

// Admin Authentication Middleware (accepts X-Admin-Key OR verified Admin Firebase Token)
const ADMIN_EMAILS = ['enzorodriguez31@gmail.com'];

const isAdmin = async (req, res, next) => {
    const adminKey = req.headers['x-admin-key'];
    if (typeof adminKey === 'string' && process.env.ADMIN_API_KEY) {
        const a = Buffer.from(adminKey, 'utf8');
        const b = Buffer.from(process.env.ADMIN_API_KEY, 'utf8');
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
            return next();
        }
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ') && admin.apps.length) {
        try {
            const token = authHeader.split('Bearer ')[1];
            const decoded = await admin.auth().verifyIdToken(token, true);
            const email = (decoded.email || '').toLowerCase().trim();
            if (decoded.isAdmin === true || (decoded.email_verified === true && ADMIN_EMAILS.includes(email))) {
                req.user = decoded;
                return next();
            }
        } catch (err) {
            console.warn(`[SECURITY] Invalid admin bearer token from ${req.ip}: ${err.message}`);
        }
    }

    console.warn(`[SECURITY] Unauthorized admin access attempt from ${req.ip}`);
    return res.status(401).json({ error: 'No autorizado' });
};

// Firebase Auth Verification Middleware
const verifyFirebaseToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.warn(`[SECURITY] Blocked unauthenticated AI API request from ${req.ip}`);
        return res.status(401).json({ error: 'Falta el token de autenticación (Unauthorized)' });
    }

    const token = authHeader.split('Bearer ')[1];
    try {
        if (!admin.apps.length) throw new Error("Firebase Admin no inicializado en servidor");
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = decodedToken; // Guardamos los datos del usuario verificado en la petición
        next();
    } catch (error) {
        console.error('[SECURITY] Invalid Firebase Token:', error.message);
        return res.status(403).json({ error: 'Token inválido o expirado (Forbidden)' });
    }
};

const requirePro = async (req, res, next) => {
    const PERMANENT_PRO_EMAILS = ['arielalaniz9@gmail.com'];

    if (req.user && req.user.email && req.user.email_verified === true) {
        const email = req.user.email.toLowerCase();
        if (ADMIN_EMAILS.includes(email) || PERMANENT_PRO_EMAILS.includes(email)) {
            return next();
        }
    }
    if (req.user && req.user.isPro) {
        const proExpiry = Number(req.user.proExpiry || 0);
        if (!proExpiry || proExpiry > Date.now()) {
            return next();
        }
    }
    try {
        const subDoc = await admin.firestore().collection('users').doc(req.user.uid).collection('data').doc('subscriptionData').get();
        if (subDoc.exists) {
            const data = subDoc.data() || {};
            const expiry = Number(data.expiry || 0);
            if (data.status === 'active' && (!expiry || expiry > Date.now())) {
                const userRecord = await admin.auth().getUser(req.user.uid);
                const existingClaims = userRecord.customClaims || {};
                await admin.auth().setCustomUserClaims(req.user.uid, {
                    ...existingClaims,
                    isPro: true,
                    ...(expiry ? { proExpiry: expiry } : {})
                });
                return next();
            }
        }
    } catch (e) {}
    return res.status(403).json({ error: 'Se requiere suscripción PRO (Forbidden)' });
};

// Middlewares de validación y sanitización defensiva
const validateEmail = (req, res, next) => {
    const email = req.body?.email;
    if (!email) {
        return res.status(400).json({ error: 'El correo electrónico es requerido.' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Formato de correo electrónico no válido.' });
    }
    req.body.email = email.toLowerCase().trim();
    next();
};

const validateStringInput = (field, maxLength = 1000) => {
    return (req, res, next) => {
        const value = req.body?.[field];
        if (value !== undefined && value !== null) {
            if (typeof value !== 'string') {
                return res.status(400).json({ error: `El campo ${field} debe ser una cadena de texto.` });
            }
            if (value.length > maxLength) {
                return res.status(400).json({ error: `El campo ${field} excede el límite de ${maxLength} caracteres.` });
            }
            // Sanitización básica eliminando etiquetas HTML
            req.body[field] = value.replace(/<[^>]*>/g, '').trim();
        }
        next();
    };
};


// ==========================================
// MODULAR DOMAIN ROUTES
// ==========================================
import { registerPaymentRoutes } from './server/routes/payments.js';
import { registerAiRoutes } from './server/routes/ai.js';
import { registerAuthAndAdminRoutes } from './server/routes/authAndAdmin.js';

registerPaymentRoutes(app, { admin, db, stripe, client, adminLimiter, verifyFirebaseToken, isOriginAllowed });
registerAiRoutes(app, { aiLimiter, adminLimiter, verifyFirebaseToken, requirePro, isAdmin, validateStringInput });
registerAuthAndAdminRoutes(app, { admin, db, authLimiter, adminLimiter, emailLimiter, verifyFirebaseToken, isAdmin, validateEmail, validateStringInput });

// ==========================================
// START SERVER
// ==========================================
const PORT = process.env.PORT || 3001;

// Inicializar tareas programadas en segundo plano (Cron Jobs)
import('./cron.js').then(module => {
    module.initCronJobs();
}).catch(err => console.error("[CRON] Error cargando cron.js", err));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});

