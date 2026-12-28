import crypto from 'crypto';
import { MercadoPagoConfig, Preference, Payment, PreApproval } from 'mercadopago';
import { sendAppMail } from './_mailer.js';
import { getGoogleAccessToken, setFirebaseCustomClaims, getFirebaseUidByEmail } from './_googleAuth.js';
import { setCorsHeaders, verifyToken } from './_verifyToken.js';
import { isOriginAllowed } from './_cors.js';

function verifyMercadoPagoSignature(req, dataId) {
    const secret = process.env.MP_WEBHOOK_SECRET;
    if (!secret) {
        if (process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') {
            console.error('[SECURITY] MP_WEBHOOK_SECRET no configurado en producción. Webhook rechazado (fail-closed).');
            return false;
        }
        return true; // Solo permitido sin secreto en desarrollo local
    }
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'] || '';
    if (!xSignature || typeof xSignature !== 'string') return false;

    const parts = Object.fromEntries(
        xSignature.split(',').map((kv) => {
            const [k, ...v] = kv.trim().split('=');
            return [k, v.join('=')];
        })
    );
    const ts = parts.ts;
    const v1 = parts.v1;
    if (!ts || !v1) return false;

    // Validar frescura del timestamp (±5 minutos) para mitigar replay
    const tsNum = Number(ts);
    if (!Number.isFinite(tsNum)) return false;
    const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
    if (Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
        console.warn(`[SECURITY] Webhook MP rechazado por timestamp expirado (ts=${ts})`);
        return false;
    }

    const manifest = `id:${String(dataId).toLowerCase()};request-id:${xRequestId};ts:${ts};`;
    const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(v1), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });

// ── Cotización en vivo USD -> ARS (con caché de 30 min y doble fuente oficial) ──
let cachedUsdRate = null;
let cachedUsdRateExpiry = 0;

export async function getLiveUsdToArsRate() {
    const now = Date.now();
    if (cachedUsdRate && now < cachedUsdRateExpiry) {
        return cachedUsdRate;
    }

    const dollarType = (process.env.MP_DOLLAR_TYPE || 'oficial').toLowerCase(); // 'oficial', 'blue', 'bolsa', 'tarjeta'

    // Fuente 1: DolarApi.com
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`https://dolarapi.com/v1/dolares/${dollarType}`, { signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
            const data = await res.json();
            const venta = Number(data?.venta || data?.compra);
            if (venta && venta > 100) {
                cachedUsdRate = venta;
                cachedUsdRateExpiry = now + 30 * 60 * 1000;
                return venta;
            }
        }
    } catch (e) {
        console.warn('[ExchangeRate] DolarApi fallback:', e.message);
    }

    // Fuente 2: Bluelytics API
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3500);
        const res = await fetch('https://api.bluelytics.com.ar/v2/latest', { signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
            const data = await res.json();
            const rateObj = dollarType === 'blue' ? data?.blue : data?.oficial;
            const venta = Number(rateObj?.value_sell || rateObj?.value_avg);
            if (venta && venta > 100) {
                cachedUsdRate = venta;
                cachedUsdRateExpiry = now + 30 * 60 * 1000;
                return venta;
            }
        }
    } catch (e) {
        console.warn('[ExchangeRate] Bluelytics fallback:', e.message);
    }

    // Fallback seguro si ambas APIs externas no responden
    return cachedUsdRate || Number(process.env.MP_USD_FALLBACK_RATE) || 1600;
}

export default async function handler(req, res) {
    // 🔐 Enable secure CORS configuration
    const corsOk = setCorsHeaders(req, res);
    if (!corsOk) return;

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    const { query } = req;
    const topic = query.topic || query.type || req.body?.type || req.body?.topic || (req.body?.action && req.body.action.startsWith('payment') ? 'payment' : null);
    const webhookId = query.id || query['data.id'] || (req.body && req.body.data && req.body.data.id) || (req.body && req.body.id);

    // DISTINGUISH BETWEEN WEBHOOK AND CREATE SUBSCRIPTION / PREFERENCE
    if (webhookId || topic) {
        // --- WEBHOOK LOGIC (PAYMENTS & PREAPPROVAL SUBSCRIPTIONS) ---
        try {
            console.log(`Webhook received: Topic=${topic}, ID=${webhookId}`);
            if (!webhookId) {
                return res.status(200).send('No ID');
            }

            if (!verifyMercadoPagoSignature(req, webhookId)) {
                console.warn(`[SECURITY] Firma HMAC inválida en webhook MercadoPago (ID=${webhookId})`);
                return res.status(401).json({ error: 'Firma de webhook inválida' });
            }

            const topicStr = String(topic || '').toLowerCase();
            const isPreapprovalTopic = topicStr.includes('preapproval') || topicStr.includes('subscription_preapproval');
            const isPaymentTopic = !topic || topicStr.includes('payment');

            let approvedUserId = null;
            let payerEmail = null;
            let isAuthorized = false;
            let isAutoRenew = false;
            let mpSubscriptionId = '';
            let preapprovalStoppedStatus = null;

            const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();
            const minUsd = Date.now() <= CYBER_MONDAY_DEADLINE ? 0.99 : 2.00;
            const minExpectedArs = Math.floor(minUsd * (await getLiveUsdToArsRate()) * 0.85);
            // Para cobros recurrentes ya adheridos en ARS, el monto quedó fijado al tipo de cambio del alta
            // (o promo Cyber Monday), así que usamos un piso seguro para no rechazar renovaciones si sube el dólar.
            const minRecurringArs = Math.min(minExpectedArs, 900);

            if (isPreapprovalTopic) {
                const preApproval = new PreApproval(client);
                const preData = await preApproval.get({ id: webhookId });
                const preAmount = Number(preData.auto_recurring?.transaction_amount || 0);
                const preCurrency = String(preData.auto_recurring?.currency_id || '').toUpperCase();
                approvedUserId = preData.external_reference;
                payerEmail = preData.payer_email;
                mpSubscriptionId = String(preData.id || webhookId);

                if ((preData.status === 'authorized' || preData.status === 'active') && preCurrency === 'ARS' && preAmount >= minRecurringArs) {
                    isAuthorized = true;
                    isAutoRenew = true;
                } else if (preData.status === 'cancelled' || preData.status === 'paused') {
                    preapprovalStoppedStatus = preData.status;
                }
            } else if (isPaymentTopic) {
                const payment = new Payment(client);
                const paymentData = await payment.get({ id: webhookId });
                const paidAmount = Number(paymentData.transaction_amount || 0);
                const paidCurrency = String(paymentData.currency_id || '').toUpperCase();
                const opType = String(paymentData.operation_type || '');
                const isRecurringOp = opType === 'recurring_payment' || paymentData.point_of_interaction?.type === 'SUBSCRIPTIONS';
                const isValidOp = opType === 'regular_payment' || isRecurringOp;
                const requiredMinArs = isRecurringOp ? minRecurringArs : minExpectedArs;

                if (paymentData.status === 'approved' && isValidOp && paidCurrency === 'ARS' && paidAmount >= requiredMinArs) {
                    isAuthorized = true;
                    isAutoRenew = Boolean(paymentData.metadata?.auto_renew || isRecurringOp);
                    approvedUserId = paymentData.external_reference;
                    payerEmail = paymentData.payer?.email || paymentData.additional_info?.payer?.email;
                    mpSubscriptionId = String(
                        paymentData.metadata?.preapproval_id ||
                        paymentData.point_of_interaction?.transaction_data?.subscription_id ||
                        ''
                    );
                }
            }

            // Si el usuario canceló o pausó el débito desde la app de MercadoPago, reflejar autoRenew=false
            // sin quitarle los días ya pagados del período actual.
            if (preapprovalStoppedStatus) {
                let stoppedUid = approvedUserId;
                if ((!stoppedUid || stoppedUid === 'guest') && payerEmail) {
                    stoppedUid = await getFirebaseUidByEmail(payerEmail);
                }
                if (stoppedUid && stoppedUid !== 'guest' && process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
                    const projectId = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY).project_id;
                    const accessToken = await getGoogleAccessToken();
                    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${stoppedUid}/data/subscriptionData`;
                    const patchUrl = `${firestoreUrl}?updateMask.fieldPaths=autoRenew&updateMask.fieldPaths=updatedAt`;
                    await fetch(patchUrl, {
                        method: 'PATCH',
                        headers: {
                            'Authorization': `Bearer ${accessToken}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            fields: {
                                autoRenew: { stringValue: 'false' },
                                updatedAt: { integerValue: String(Date.now()) }
                            }
                        })
                    });
                    console.log(`[Webhook MP] Suscripción ${mpSubscriptionId} marcada como ${preapprovalStoppedStatus} (autoRenew=false) para uid=${stoppedUid}`);
                }
                return res.status(200).send('OK');
            }

            if (isAuthorized) {
                let userId = approvedUserId;
                console.log(`Authorized MP event for external_reference: ${userId}`);

                if (!userId || userId === 'guest') {
                    if (payerEmail) {
                        console.log(`Searching Firebase UID for payer email: ${payerEmail}`);
                        userId = await getFirebaseUidByEmail(payerEmail);
                        console.log(`Found UID: ${userId}`);
                    }
                }

                if (userId && userId !== 'guest') {
                    const projectId = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY).project_id;
                    const accessToken = await getGoogleAccessToken();
                    const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${userId}/data/subscriptionData`;
                    
                    // 1. Get current subscription data
                    const userDocRes = await fetch(firestoreUrl, { 
                        headers: { Authorization: `Bearer ${accessToken}` } 
                    });
                    
                    let currentExpiry = 0;
                    let lastPaymentId = null;
                    let existingSubId = '';
                    if (userDocRes.ok) {
                        const docData = await userDocRes.json();
                        if (docData.fields?.lastPaymentId?.stringValue) {
                            lastPaymentId = docData.fields.lastPaymentId.stringValue;
                        }
                        if (docData.fields?.expiry?.stringValue) {
                            currentExpiry = parseInt(docData.fields.expiry.stringValue, 10);
                        }
                        if (docData.fields?.subscriptionId?.stringValue) {
                            existingSubId = docData.fields.subscriptionId.stringValue;
                        }
                    }

                    // 🔒 IDEMPOTENCY GUARD + Ledger atómico anti-replay
                    if (lastPaymentId && String(lastPaymentId) === String(webhookId)) {
                        console.log(`[Webhook] El evento ID ${webhookId} ya fue procesado para el usuario ${userId}.`);
                        return res.status(200).send('Event already processed');
                    }
                    const ledgerKey = `${isPreapprovalTopic ? 'mp_preapproval' : 'mp_payment'}_${String(webhookId)}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
                    const ledgerRes = await fetch(
                        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/processedPayments?documentId=${encodeURIComponent(ledgerKey)}`,
                        {
                            method: 'POST',
                            headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                fields: {
                                    provider: { stringValue: 'mercadopago' },
                                    paymentId: { stringValue: String(webhookId) },
                                    uid: { stringValue: String(userId) },
                                    processedAt: { integerValue: String(Date.now()) }
                                }
                            })
                        }
                    );
                    if (ledgerRes.status === 409) {
                        console.log(`[Webhook] Replay bloqueado por ledger para evento ${webhookId}.`);
                        return res.status(200).send('Event already processed');
                    }
                    if (!ledgerRes.ok) {
                        console.error(`[Webhook] Error escribiendo ledger (${ledgerRes.status}) para evento ${webhookId}`);
                        return res.status(500).send('Ledger error');
                    }

                    // 2. Evitar doble acreditación (+2 meses) cuando MP dispara preapproval + primer recurring_payment juntos.
                    // Si ya se acreditó un mes completo recientemente (>25 días restantes en el ciclo actual), conservamos el expiry vigente.
                    const TWENTY_FIVE_DAYS_MS = 25 * 24 * 60 * 60 * 1000;
                    const recentlyCreditedSameCycle =
                        isAutoRenew &&
                        currentExpiry > Date.now() + TWENTY_FIVE_DAYS_MS;

                    let newExpiry;
                    if (recentlyCreditedSameCycle) {
                        newExpiry = String(currentExpiry);
                    } else {
                        const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                        baseDate.setMonth(baseDate.getMonth() + 1);
                        newExpiry = String(baseDate.getTime());
                    }

                    const effectiveSubId = mpSubscriptionId || existingSubId;

                    // 3. Update subscription data via REST (incluyendo subscriptionId para permitir cancelación real)
                    const maskFields = ['status', 'expiry', 'updatedAt', 'lastPaymentId', 'provider', 'autoRenew', 'paymentMethod'];
                    const fields = {
                        status: { stringValue: 'active' },
                        expiry: { stringValue: newExpiry },
                        updatedAt: { integerValue: String(Date.now()) },
                        lastPaymentId: { stringValue: String(webhookId) },
                        provider: { stringValue: 'mercadopago' },
                        autoRenew: { stringValue: isAutoRenew ? 'true' : 'false' },
                        paymentMethod: { stringValue: isAutoRenew ? 'card_auto_debit' : 'card' }
                    };
                    if (effectiveSubId) {
                        maskFields.push('subscriptionId');
                        fields.subscriptionId = { stringValue: effectiveSubId };
                    }
                    const patchUrl = `${firestoreUrl}?${maskFields.map((f) => `updateMask.fieldPaths=${f}`).join('&')}`;

                    await fetch(patchUrl, {
                        method: 'PATCH',
                        headers: {
                            'Authorization': `Bearer ${accessToken}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ fields })
                    });

                    // 4. Update Custom Claims in Firebase Auth (incluyendo proExpiry para corte exacto al finalizar el mes)
                    await setFirebaseCustomClaims(userId, { isPro: true, proExpiry: Number(newExpiry) });

                    console.log(`User ${userId} updated to PRO until ${new Date(parseInt(newExpiry, 10)).toLocaleDateString()} (subId=${effectiveSubId || 'none'})`);
                }
            }
            return res.status(200).send('OK');
        } catch (error) {
            console.error('Webhook error:', error);
            return res.status(200).send('Error processed');
        }
    } else {
        // --- CREATE SUBSCRIPTION (PREAPPROVAL AUTO-DEBIT OR CARD PREFERENCE IN ARS) ---
        if (req.method !== 'POST') {
            return res.status(405).json({ error: 'Method Not Allowed' });
        }

        // 🔐 Requiere autenticación de usuario para crear suscripción
        const user = await verifyToken(req, res);
        if (!user) return;

        try {
            const { planId, promo, billingMode = 'recurring' } = req.body || {};
            const userId = user.uid;
            const email = user.email || '';
            const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();
            const isCyberMonday = promo === 'cybermonday' && Date.now() <= CYBER_MONDAY_DEADLINE;

            // Conversión dinámica diaria de USD ($2.00 o $0.99 promo) a Pesos Argentinos (ARS)
            const usdAmount = isCyberMonday ? 0.99 : 2.00;
            const exchangeRate = await getLiveUsdToArsRate();
            const amountArs = Math.round(usdAmount * exchangeRate);

            let planTitle = isCyberMonday
                ? `Asistente HYS – Plan Profesional (USD $${usdAmount} / $${amountArs.toLocaleString('es-AR')} ARS)`
                : `Asistente HYS – Plan Profesional PRO (USD $${usdAmount.toFixed(2)} — Débito Mensual)`;

            if (planId === 'student') {
                planTitle = isCyberMonday ? 'Asistente HYS – Plan Estudiante (Oferta)' : 'Asistente HYS – Plan Estudiante (Débito Mensual)';
            } else if (planId === 'enterprise' || planId === 'consultora') {
                planTitle = isCyberMonday ? 'Asistente HYS – Plan Consultora (Oferta)' : 'Asistente HYS – Plan Consultora (Débito Mensual)';
            }

            const requestOrigin = req.headers.origin;
            const PRODUCTION_URL = 'https://asistentehs.com';
            const baseUrl = (requestOrigin && isOriginAllowed(requestOrigin)) ? requestOrigin : PRODUCTION_URL;

            let initPoint = null;
            let subId = null;

            // 1. Intentar crear Suscripción de Débito Automático con Tarjeta (PreApproval) si billingMode === 'recurring'
            if (billingMode !== 'single' && email) {
                try {
                    const preApproval = new PreApproval(client);
                    const preResult = await preApproval.create({
                        body: {
                            reason: planTitle,
                            external_reference: userId || 'guest',
                            payer_email: email,
                            auto_recurring: {
                                frequency: 1,
                                frequency_type: 'months',
                                transaction_amount: amountArs,
                                currency_id: 'ARS'
                            },
                            back_url: `${baseUrl}/subscribe?status=approved&provider=mercadopago`,
                            status: 'pending'
                        }
                    });
                    if (preResult && preResult.init_point) {
                        initPoint = preResult.init_point;
                        subId = preResult.id;
                    }
                } catch (preErr) {
                    console.warn('[MP PreApproval] Fallback a Checkout de Tarjeta en ARS:', preErr.message);
                }
            }

            // 2. Fallback o modo de 1 mes: Checkout con Tarjeta de Débito/Crédito en ARS
            if (!initPoint) {
                const preference = new Preference(client);
                const result = await preference.create({
                    body: {
                        items: [
                            {
                                id: planId || 'pro_subscription',
                                title: planTitle,
                                description: `Suscripción mensual con tarjeta de débito o crédito a ${planTitle}.`,
                                quantity: 1,
                                unit_price: amountArs,
                                currency_id: 'ARS',
                            }
                        ],
                        payment_methods: {
                            excluded_payment_types: [
                                { id: 'ticket' },
                                { id: 'atm' }
                            ],
                            installments: 1
                        },
                        back_urls: {
                            success: `${baseUrl}/subscribe?status=approved&provider=mercadopago`,
                            failure: `${baseUrl}/subscribe?status=failed`,
                            pending: `${baseUrl}/subscribe?status=pending`
                        },
                        external_reference: userId || 'guest',
                        notification_url: `${baseUrl}/api/mercadopago-webhook`,
                        auto_return: 'approved',
                        statement_descriptor: 'ASISTENTE HYS',
                    }
                });
                initPoint = result.init_point;
                subId = result.id;
            }

            if (email && user.email_verified === true) {
                try {
                    await sendAppMail({
                        to: email,
                        subject: '¡Casi eres PRO! - Asistente HYS',
                        html: `
                            <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; border-radius: 16px; overflow: hidden; background-color: #f8fafc; border: 1px solid #e2e8f0;">
                                <div style="background: linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); padding: 40px 20px; text-align: center;">
                                    <img src="https://asistentehs.com/logo.png" alt="Asistente HYS" style="width: 80px; height: auto; margin-bottom: 20px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.1));">
                                    <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">Asistente HYS PRO</h1>
                                </div>
                                <div style="padding: 40px 30px; background-color: #ffffff;">
                                    <h2 style="color: #0f172a; margin-top: 0; font-size: 20px; font-weight: 700;">¡Hola!</h2>
                                    <p style="color: #475569; line-height: 1.6; font-size: 16px;">
                                        Hemos notado que has iniciado el proceso para activar tu versión <strong>PRO</strong> del Asistente de Higiene y Seguridad. ¡Excelente decisión!
                                    </p>
                                    <div style="background-color: #f1f5f9; padding: 25px; border-radius: 12px; margin: 30px 0; border: 1px solid #e2e8f0;">
                                        <h3 style="color: #1e3a8a; margin-top: 0; font-size: 16px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">Beneficios que te esperan:</h3>
                                        <ul style="color: #475569; margin: 15px 0 0; padding-left: 20px; line-height: 1.8;">
                                            <li>Generación de informes ilimitados.</li>
                                            <li>Cámara IA para detección de riesgos avanzada.</li>
                                            <li>Descarga de PDFs profesionales con tu firma.</li>
                                            <li>Soporte prioritario.</li>
                                        </ul>
                                    </div>
                                    <p style="color: #475569; line-height: 1.6; font-size: 16px; text-align: center;">
                                        Si cerraste la ventana de pago, puedes volver a intentarlo haciendo clic en el siguiente botón:
                                    </p>
                                    <div style="text-align: center; margin: 30px 0;">
                                        <a href="${baseUrl}/subscribe" style="display: inline-block; padding: 16px 32px; background-color: #10b981; color: #ffffff; text-decoration: none; border-radius: 12px; font-weight: 700; font-size: 16px; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25);">Finalizar Suscripción</a>
                                    </div>
                                    <p style="color: #94a3b8; font-size: 14px; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 25px; margin-top: 35px;">
                                        Si ya completaste el pago, tu cuenta se activará automáticamente en unos momentos.<br>
                                        ¡Gracias por confiar en nosotros!
                                    </p>
                                </div>
                                <div style="background-color: #f8fafc; padding: 20px; text-align: center; border-top: 1px solid #e2e8f0;">
                                    <p style="color: #64748b; font-size: 12px; margin: 0;">© 2026 Asistente de Higiene y Seguridad.</p>
                                </div>
                            </div>
                        `
                    });
                } catch (err) {
                    console.error("Error sending subscription notification:", err);
                }
            }
            return res.status(200).json({
                id: subId,
                init_point: initPoint,
                usdAmount,
                exchangeRate,
                amountArs
            });
        } catch (error) {
            console.error("MP Error:", error);
            return res.status(500).json({ error: 'Error al crear la preferencia de pago.' });
        }
    }
}
