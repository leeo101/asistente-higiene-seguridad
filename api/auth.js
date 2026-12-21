import forgotPassword from './_forgot-password.js';
import sendPasswordChangedEmail from './_send-password-changed-email.js';
import welcomeEmail from './_welcome-email.js';
import adminUsers from './_admin-users.js';
import { cancelGatewaySubscriptionForUid } from './subscription-handler.js';
import { setCorsHeaders, verifyToken } from './_verifyToken.js';
import admin from 'firebase-admin';
import crypto from 'crypto';

const ADMIN_EMAILS = ['enzorodriguez31@gmail.com'];

function ensureFirebaseAdmin() {
  if (!admin.apps.length && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    try {
      let rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
      if (rawKey.startsWith("'") && rawKey.endsWith("'")) rawKey = rawKey.slice(1, -1);
      const sa = JSON.parse(rawKey);
      if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
      admin.initializeApp({ credential: admin.credential.cert(sa) });
    } catch (e) {
      console.error('Firebase Admin init error in auth.js:', e.message);
    }
  }
}

async function handleDeleteAccount(req, res) {
  const corsOk = setCorsHeaders(req, res);
  if (!corsOk) return;
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method Not Allowed' });

  const user = await verifyToken(req, res);
  if (!user || !user.uid) return;

  ensureFirebaseAdmin();
  if (!admin.apps.length) {
    return res.status(500).json({ error: 'Servidor de administración no disponible.' });
  }

  const uid = user.uid;
  try {
    // Cancelar suscripción activa en la pasarela antes de borrar los datos y el usuario
    try {
      await cancelGatewaySubscriptionForUid(uid);
    } catch (subErr) {
      console.warn(`[DELETE ACCOUNT] Subscription cancel warning for ${uid}:`, subErr.message);
    }
    try {
      const db = admin.firestore();
      await db.recursiveDelete(db.collection('users').doc(uid));
    } catch (fsErr) {
      console.warn(`[DELETE ACCOUNT] Firestore warning for ${uid}:`, fsErr.message);
    }
    try {
      const bucket = admin.storage().bucket(process.env.FIREBASE_STORAGE_BUCKET);
      await bucket.deleteFiles({ prefix: `users/${uid}/` });
    } catch (stErr) {
      console.warn(`[DELETE ACCOUNT] Storage warning for ${uid}:`, stErr.message);
    }
    await admin.auth().deleteUser(uid);
    return res.status(200).json({ success: true, message: 'Cuenta eliminada completamente.' });
  } catch (err) {
    console.error(`[DELETE ACCOUNT] Error for ${uid}:`, err.message);
    return res.status(500).json({ error: 'Error al eliminar la cuenta.' });
  }
}

async function handleRegisterRequest(req, res) {
  const corsOk = setCorsHeaders(req, res);
  if (!corsOk) return;
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  ensureFirebaseAdmin();
  if (!admin.apps.length) return res.status(500).json({ error: 'Firestore no inicializado' });

  const { name, email, profession, phone } = req.body || {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
    return res.status(400).json({ error: 'Formato de correo electrónico no válido.' });
  }

  try {
    const clean = (val, max) => (typeof val === 'string' ? val.replace(/<[^>]*>/g, '').trim().slice(0, max) : '');
    const normalizedEmail = String(email).toLowerCase().trim();
    // Deduplicación por hash de email para evitar inundación/spam en registration_requests
    const docId = crypto.createHash('sha256').update(normalizedEmail).digest('hex').slice(0, 32);
    const docRef = admin.firestore().collection('registration_requests').doc(docId);
    await docRef.set({
      name: clean(name, 100),
      email: normalizedEmail,
      profession: clean(profession, 150),
      phone: clean(phone, 30),
      status: 'pending',
      date: new Date().toISOString()
    }, { merge: true });
    return res.status(201).json({ message: 'Solicitud enviada correctamente' });
  } catch (err) {
    console.error('Error saving registration request:', err.message);
    return res.status(500).json({ error: 'Error al conectar con la base de datos' });
  }
}

async function handleAdminRequests(req, res, url) {
  const corsOk = setCorsHeaders(req, res);
  if (!corsOk) return;
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = await verifyToken(req, res);
  if (!user) return;
  const userEmail = (user.email || '').toLowerCase().trim();
  const isAuthorizedAdmin = user.isAdmin === true || (user.email_verified === true && ADMIN_EMAILS.includes(userEmail));
  if (!isAuthorizedAdmin) {
    return res.status(403).json({ error: 'Acceso denegado: solo administradores.' });
  }

  ensureFirebaseAdmin();
  if (!admin.apps.length) return res.status(500).json({ error: 'Firestore no inicializado' });
  const db = admin.firestore();

  try {
    if (req.method === 'GET') {
      const snapshot = await db.collection('registration_requests').orderBy('date', 'desc').get();
      return res.status(200).json(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }

    if (req.method === 'DELETE') {
      const parts = url.split('/');
      const id = parts[parts.length - 1] || req.query?.id;
      if (!id || id === 'requests') return res.status(400).json({ error: 'ID requerido' });
      await db.collection('registration_requests').doc(id).delete();
      return res.status(200).json({ message: 'Solicitud eliminada' });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    console.error('[ADMIN REQUESTS] Error:', err.message);
    return res.status(500).json({ error: 'Error interno al gestionar solicitudes.' });
  }
}

async function handleSignatureAttestation(req, res) {
  const corsOk = setCorsHeaders(req, res);
  if (!corsOk) return;
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const forwardedFor = req.headers['x-forwarded-for'];
  const vercelForwardedFor = req.headers['x-vercel-forwarded-for'];
  const rawIp =
    (typeof req.headers['x-real-ip'] === 'string' ? req.headers['x-real-ip'].trim() : '') ||
    (typeof vercelForwardedFor === 'string' ? vercelForwardedFor.split(',')[0].trim() : '') ||
    (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0].trim() : '') ||
    req.socket?.remoteAddress ||
    'unknown';
  const ipAddress = String(rawIp).replace(/^::ffff:/, '');
  const now = new Date();

  return res.status(200).json({
    serverTimestamp: now.toISOString(),
    serverTimeMs: now.getTime(),
    ipAddress,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
  });
}

export default async function handler(req, res) {
  // Extraer el path limpio sin query strings
  const url = (req.url || '').split('?')[0].replace(/\/$/, '');

  // Usar comparación exacta para evitar falsos positivos con url.includes()
  if (url === '/api/signature-attestation') return handleSignatureAttestation(req, res);
  if (url === '/api/send-password-changed-email') return sendPasswordChangedEmail(req, res);
  if (url === '/api/welcome-email') return welcomeEmail(req, res);
  if (url === '/api/forgot-password') return forgotPassword(req, res);
  if (url === '/api/admin/users') return adminUsers(req, res);
  if (url === '/api/delete-account') return handleDeleteAccount(req, res);
  if (url === '/api/register-request') return handleRegisterRequest(req, res);
  if (url === '/api/admin/requests' || url.startsWith('/api/admin/requests/')) return handleAdminRequests(req, res, url);

  // Fallback: ruta no reconocida
  return res.status(404).json({ error: 'Endpoint no encontrado.' });
}
