import Stripe from 'stripe';
import { getGoogleAccessToken, setFirebaseCustomClaims, getFirebaseUidByEmail } from './_googleAuth.js';
import { getPaypalAccessToken } from './_paypal.js';

function getProjectId() {
  let rawKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!rawKey) return null;
  if (rawKey.startsWith("'") && rawKey.endsWith("'")) rawKey = rawKey.slice(1, -1);
  return JSON.parse(rawKey).project_id || null;
}

async function readRawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
  if (req.rawBody && Buffer.isBuffer(req.rawBody)) return req.rawBody;
  // Intentar leer stream si bodyParser no consumió el request
  if (typeof req.on === 'function' && !req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length > 0) return Buffer.concat(chunks);
  }
  return Buffer.from(JSON.stringify(req.body || {}), 'utf8');
}

async function claimLedger(projectId, accessToken, provider, eventId, uid) {
  const safeId = `${provider}_${String(eventId)}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/processedPayments?documentId=${encodeURIComponent(safeId)}`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          provider: { stringValue: provider },
          paymentId: { stringValue: String(eventId) },
          uid: { stringValue: String(uid) },
          processedAt: { integerValue: String(Date.now()) }
        }
      })
    }
  );
  if (res.status === 409) return { alreadyProcessed: true };
  if (!res.ok) throw new Error(`Ledger error (${res.status})`);
  return { alreadyProcessed: false };
}

async function revokeProForUid(uid, reason) {
  const projectId = getProjectId();
  if (!uid || !projectId) return;
  const accessToken = await getGoogleAccessToken();
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}/data/subscriptionData?updateMask.fieldPaths=status&updateMask.fieldPaths=autoRenew&updateMask.fieldPaths=expiry&updateMask.fieldPaths=revokeReason&updateMask.fieldPaths=updatedAt`;
  await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        status: { stringValue: 'inactive' },
        autoRenew: { stringValue: 'false' },
        expiry: { stringValue: '0' },
        revokeReason: { stringValue: String(reason).slice(0, 100) },
        updatedAt: { integerValue: String(Date.now()) }
      }
    })
  });
  await setFirebaseCustomClaims(uid, { isPro: false, proExpiry: 0 });
  console.log(`[Webhook] PRO revocado para uid=${uid} (${reason})`);
}

async function extendProForUid(uid, provider, eventId, subscriptionId) {
  const projectId = getProjectId();
  if (!uid || !projectId) return;
  const accessToken = await getGoogleAccessToken();
  const ledger = await claimLedger(projectId, accessToken, provider, eventId, uid);
  if (ledger.alreadyProcessed) return;

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}/data/subscriptionData`;
  let currentExpiry = 0;
  try {
    const docRes = await fetch(baseUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (docRes.ok) {
      const doc = await docRes.json();
      currentExpiry = parseInt(doc.fields?.expiry?.stringValue || '0', 10) || 0;
    }
  } catch {
    // ignore
  }

  const baseDate = currentExpiry > Date.now() ? new Date(currentExpiry) : new Date();
  baseDate.setMonth(baseDate.getMonth() + 1);
  const newExpiry = baseDate.getTime();

  const patchUrl = `${baseUrl}?updateMask.fieldPaths=status&updateMask.fieldPaths=expiry&updateMask.fieldPaths=provider&updateMask.fieldPaths=lastPaymentId&updateMask.fieldPaths=autoRenew&updateMask.fieldPaths=subscriptionId&updateMask.fieldPaths=updatedAt`;
  await fetch(patchUrl, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        status: { stringValue: 'active' },
        expiry: { stringValue: String(newExpiry) },
        provider: { stringValue: provider },
        lastPaymentId: { stringValue: String(eventId) },
        autoRenew: { stringValue: 'true' },
        subscriptionId: { stringValue: String(subscriptionId || eventId) },
        updatedAt: { integerValue: String(Date.now()) }
      }
    })
  });
  await setFirebaseCustomClaims(uid, { isPro: true, proExpiry: newExpiry });
  console.log(`[Webhook] PRO extendido para uid=${uid} vía ${provider} hasta ${new Date(newExpiry).toISOString()}`);
}

export async function handleStripeWebhook(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!webhookSecret || !stripeKey) {
    console.error('[SECURITY] STRIPE_WEBHOOK_SECRET o STRIPE_SECRET_KEY faltante (fail-closed).');
    return res.status(503).json({ error: 'Webhook de Stripe no configurado.' });
  }

  const sig = req.headers['stripe-signature'];
  if (!sig || typeof sig !== 'string') {
    return res.status(400).json({ error: 'Falta firma de Stripe.' });
  }

  const stripe = new Stripe(stripeKey);
  let event;
  try {
    const rawBody = await readRawBody(req);
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.warn('[SECURITY] Firma Stripe inválida:', err.message);
    return res.status(400).json({ error: 'Firma inválida.' });
  }

  try {
    const obj = event.data?.object || {};
    let uid = obj.metadata?.uid || obj.client_reference_id || null;
    const email = obj.customer_email || obj.receipt_email || obj.billing_details?.email || null;
    if ((!uid || uid === 'guest') && email) {
      uid = await getFirebaseUidByEmail(email);
    }

    if (
      event.type === 'customer.subscription.deleted' ||
      event.type === 'charge.refunded' ||
      event.type === 'charge.dispute.created'
    ) {
      if (uid) await revokeProForUid(uid, `stripe:${event.type}`);
    } else if (event.type === 'invoice.paid' && obj.billing_reason === 'subscription_cycle') {
      if (uid && Number(obj.amount_paid || 0) >= 90) {
        await extendProForUid(uid, 'stripe', obj.id || event.id, obj.subscription);
      }
    }
    return res.status(200).json({ received: true });
  } catch (err) {
    console.error('[Stripe Webhook] Processing error:', err.message);
    return res.status(500).json({ error: 'Error procesando webhook.' });
  }
}

export async function handlePaypalWebhook(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const webhookId = (process.env.PAYPAL_WEBHOOK_ID || '').trim();
  if (!webhookId || !process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET) {
    console.error('[SECURITY] PAYPAL_WEBHOOK_ID o credenciales PayPal faltantes (fail-closed).');
    return res.status(503).json({ error: 'Webhook de PayPal no configurado.' });
  }

  const transmissionId = req.headers['paypal-transmission-id'];
  const transmissionTime = req.headers['paypal-transmission-time'];
  const certUrl = req.headers['paypal-cert-url'];
  const authAlgo = req.headers['paypal-auth-algo'];
  const transmissionSig = req.headers['paypal-transmission-sig'];

  if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
    return res.status(400).json({ error: 'Faltan cabeceras de firma de PayPal.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'JSON inválido.' });
    }
  }

  try {
    const { token, baseUrl } = await getPaypalAccessToken();
    const verifyRes = await fetch(`${baseUrl}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: webhookId,
        webhook_event: body
      })
    });

    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || verifyData.verification_status !== 'SUCCESS') {
      console.warn('[SECURITY] Firma PayPal inválida:', verifyData?.verification_status);
      return res.status(401).json({ error: 'Firma de PayPal inválida.' });
    }

    const eventType = String(body?.event_type || '');
    const resource = body?.resource || {};
    let uid = resource.custom_id || resource.custom || null;
    const payerEmail = resource.subscriber?.email_address || resource.payer?.email_address || null;
    if ((!uid || uid === 'guest') && payerEmail) {
      uid = await getFirebaseUidByEmail(payerEmail);
    }

    if (
      eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ||
      eventType === 'BILLING.SUBSCRIPTION.SUSPENDED' ||
      eventType === 'BILLING.SUBSCRIPTION.EXPIRED' ||
      eventType === 'PAYMENT.SALE.REFUNDED' ||
      eventType === 'CUSTOMER.DISPUTE.CREATED'
    ) {
      if (uid) await revokeProForUid(uid, `paypal:${eventType}`);
    } else if (eventType === 'PAYMENT.SALE.COMPLETED' && resource.billing_agreement_id) {
      const amount = Number(resource.amount?.total || resource.amount?.value || 0);
      if (uid && amount >= 0.9) {
        await extendProForUid(uid, 'paypal', resource.id || body.id, resource.billing_agreement_id);
      }
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    console.error('[PayPal Webhook] Processing error:', err.message);
    return res.status(500).json({ error: 'Error procesando webhook.' });
  }
}
