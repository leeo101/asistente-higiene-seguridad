import crypto from 'crypto';
import { Preference, Payment, PreApproval } from 'mercadopago';
import { getLiveUsdToArsRate } from '../../api/_subscription-handler.js';
import { createPaypalCheckout, verifyPaypalPayment, cancelPaypalSubscription } from '../../api/_paypal.js';

export function registerPaymentRoutes(app, deps) {
    const { admin, db, stripe, client, adminLimiter, verifyFirebaseToken, isOriginAllowed } = deps;

// Live USD -> ARS Exchange Rate Endpoint
app.get('/api/exchange-rate', async (req, res) => {
    try {
        const rate = await getLiveUsdToArsRate();
        return res.json({
            rate,
            usdPrice: 2.0,
            arsPrice: Math.round(2.0 * rate),
            promoUsdPrice: 0.99,
            promoArsPrice: Math.round(0.99 * rate),
            currency: 'ARS',
            updatedAt: new Date().toISOString()
        });
    } catch (e) {
        return res.json({
            rate: 1600,
            usdPrice: 2.0,
            arsPrice: 3200,
            promoUsdPrice: 0.99,
            promoArsPrice: 1584,
            currency: 'ARS',
            updatedAt: new Date().toISOString()
        });
    }
});

// Payment endpoint - Mercado Pago (Débito Automático con Tarjeta en ARS + Fallback Checkout Tarjeta)
app.post('/api/create-subscription', adminLimiter, verifyFirebaseToken, async (req, res) => {
    try {
        const { planId, promo, billingMode = 'recurring' } = req.body || {};
        const userId = req.user.uid;
        const email = req.user.email || req.body?.email;
        const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();
        const isCyberMonday = promo === 'cybermonday' && Date.now() <= CYBER_MONDAY_DEADLINE;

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
        const baseUrl = (requestOrigin && isOriginAllowed(requestOrigin)) ? requestOrigin : 'https://asistentehs.com';

        let initPoint = null;
        let subId = null;

        // 1. Intentar crear Suscripción de Débito Automático Mensual (PreApproval)
        if (billingMode !== 'single' && email) {
            try {
                const preApproval = new PreApproval(client);
                const preRes = await preApproval.create({
                    body: {
                        reason: planTitle,
                        external_reference: userId,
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
                if (preRes && preRes.init_point) {
                    initPoint = preRes.init_point;
                    subId = preRes.id;
                }
            } catch (preErr) {
                console.warn('[Server MP PreApproval] Fallback a Checkout de Tarjeta en ARS:', preErr.message);
            }
        }

        // 2. Fallback o pago de 1 mes con tarjeta en ARS
        if (!initPoint) {
            const preference = new Preference(client);
            const response = await preference.create({
                body: {
                    items: [
                        {
                            id: planId || 'premium-sub',
                            title: planTitle,
                            description: `Suscripción mensual con tarjeta de débito o crédito a ${planTitle}.`,
                            quantity: 1,
                            unit_price: amountArs,
                            currency_id: 'ARS'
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
                    external_reference: userId,
                    notification_url: `${baseUrl}/api/mercadopago-webhook`,
                    auto_return: 'approved',
                    statement_descriptor: 'ASISTENTE HY&S'
                }
            });
            initPoint = response.init_point;
            subId = response.id;
        }

        console.log('MP Subscription/Preference created successfully:', initPoint);
        res.json({ id: subId, init_point: initPoint, usdAmount, exchangeRate, amountArs });
    } catch (error) {
        console.error('Error creating Mercado Pago subscription:', error.message);
        res.status(500).json({
            error: 'Error al generar link de adhesión de tarjeta.'
        });
    }
});

// Helpers de seguridad para pagos (HMAC MercadoPago, ledger atómico anti-replay y merge de claims)
function verifyMpWebhookSignatureServer(req, dataId) {
    const secret = process.env.MP_WEBHOOK_SECRET;
    if (!secret) {
        if (process.env.NODE_ENV === 'production') {
            console.error('[SECURITY] MP_WEBHOOK_SECRET faltante en producción (fail-closed).');
            return false;
        }
        return true;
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
    if (!parts.ts || !parts.v1) return false;
    const tsNum = Number(parts.ts);
    if (!Number.isFinite(tsNum)) return false;
    const tsMs = tsNum < 1e12 ? tsNum * 1000 : tsNum;
    if (Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) return false;
    const manifest = `id:${String(dataId).toLowerCase()};request-id:${xRequestId};ts:${parts.ts};`;
    const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(parts.v1), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function claimPaymentLedgerServer(provider, rawId, uid) {
    const ledgerKey = `${provider}_${String(rawId)}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    try {
        await admin.firestore().collection('processedPayments').doc(ledgerKey).create({
            provider: String(provider),
            paymentId: String(rawId),
            uid: String(uid),
            processedAt: Date.now()
        });
        return { alreadyProcessed: false };
    } catch (err) {
        if (err?.code === 6 || String(err?.message || '').includes('ALREADY_EXISTS')) {
            return { alreadyProcessed: true };
        }
        throw err;
    }
}

async function mergeProClaimServer(uid, expiryMs) {
    const userRecord = await admin.auth().getUser(uid);
    const existing = userRecord.customClaims || {};
    await admin.auth().setCustomUserClaims(uid, { ...existing, isPro: true, proExpiry: Number(expiryMs) });
}

// Mercado Pago Webhook Endpoint (Standalone Server)
app.post('/api/mercadopago-webhook', async (req, res) => {
    try {
        const query = req.query || {};
        const topic = query.topic || query.type || req.body?.type || req.body?.topic || (req.body?.action && req.body.action.startsWith('payment') ? 'payment' : null);
        const webhookId = query.id || query['data.id'] || (req.body && req.body.data && req.body.data.id) || (req.body && req.body.id);

        console.log(`[Server] Webhook received: Topic=${topic}, ID=${webhookId}`);

        if (webhookId) {
            if (!verifyMpWebhookSignatureServer(req, webhookId)) {
                console.warn(`[SECURITY] Firma HMAC inválida en webhook MP (ID=${webhookId})`);
                return res.status(401).json({ error: 'Firma inválida' });
            }

            const topicStr = String(topic || '').toLowerCase();
            const isPreapproval = topicStr.includes('preapproval') || topicStr.includes('subscription_preapproval');
            const isPayment = !topic || topicStr.includes('payment');

            let isAuthorized = false;
            let isAutoRenew = false;
            let userId = null;
            let payerEmail = null;

            if (isPreapproval) {
                const preApproval = new PreApproval(client);
                const preData = await preApproval.get({ id: webhookId });
                if (preData.status === 'authorized') {
                    isAuthorized = true;
                    isAutoRenew = true;
                    userId = preData.external_reference;
                    payerEmail = preData.payer_email;
                }
            } else if (isPayment) {
                const payment = new Payment(client);
                const paymentData = await payment.get({ id: webhookId });
                if (paymentData.status === 'approved') {
                    isAuthorized = true;
                    isAutoRenew = Boolean(paymentData.metadata?.auto_renew || paymentData.point_of_interaction?.type === 'SUBSCRIPTIONS');
                    userId = paymentData.external_reference;
                    payerEmail = paymentData.payer?.email || paymentData.additional_info?.payer?.email;
                }
            }

            if (isAuthorized) {
                if ((!userId || userId === 'guest') && admin.apps.length && payerEmail) {
                    try {
                        const userRecord = await admin.auth().getUserByEmail(payerEmail);
                        userId = userRecord.uid;
                    } catch (lookupErr) {
                        console.warn('Could not find user by email in webhook:', lookupErr.message);
                    }
                }

                if (userId && userId !== 'guest' && admin.apps.length) {
                    const subRef = admin.firestore().collection('users').doc(userId).collection('data').doc('subscriptionData');
                    const subDoc = await subRef.get();
                    const subData = subDoc.exists ? subDoc.data() : null;

                    // 🔒 IDEMPOTENCY GUARD + Ledger global atómico anti-replay
                    if (subData?.lastPaymentId && String(subData.lastPaymentId) === String(webhookId)) {
                        console.log(`[Server] Webhook ${webhookId} ya fue procesado para el usuario ${userId}.`);
                        return res.status(200).send('Payment already processed');
                    }
                    const ledger = await claimPaymentLedgerServer(isPreapproval ? 'mp_preapproval' : 'mp_payment', webhookId, userId);
                    if (ledger.alreadyProcessed) {
                        return res.status(200).send('Payment already processed');
                    }

                    const currentExpiry = subData?.expiry ? parseInt(subData.expiry, 10) : 0;
                    const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                    baseDate.setMonth(baseDate.getMonth() + 1);
                    const newExpiry = baseDate.getTime();

                    await mergeProClaimServer(userId, newExpiry);

                    await subRef.set({
                        status: 'active',
                        expiry: newExpiry.toString(),
                        provider: 'mercadopago',
                        lastPaymentId: String(webhookId),
                        autoRenew: isAutoRenew ? 'true' : 'false',
                        paymentMethod: 'card_auto_debit',
                        updatedAt: Date.now()
                    }, { merge: true });
                    console.log(`[Server] User ${userId} activated PRO via Webhook until ${new Date(newExpiry).toLocaleDateString()}`);
                }
            }
        }
        return res.status(200).send('OK');
    } catch (error) {
        console.error('[Server] Webhook error:', error);
        return res.status(200).send('Error processed');
    }
});

// Payment endpoint - PayPal Internacional ($2.00 USD / mes con tarjeta o cuenta PayPal)
app.post('/api/create-paypal-subscription', adminLimiter, verifyFirebaseToken, async (req, res) => {
    try {
        const { planId = 'pro', promo, billingMode = 'recurring' } = req.body || {};
        const userId = req.user.uid;
        const email = req.user.email || req.body?.email;
        const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();
        const isCyberMonday = promo === 'cybermonday' && Date.now() <= CYBER_MONDAY_DEADLINE;

        const usdAmount = isCyberMonday ? 0.99 : 2.00;
        let planName = isCyberMonday
            ? 'Asistente HYS - Plan Profesional PRO (Oferta)'
            : 'Asistente HYS - Plan Profesional PRO (Acceso Total)';

        if (planId === 'student') {
            planName = 'Asistente HYS - Plan Estudiante';
        } else if (planId === 'enterprise' || planId === 'consultora') {
            planName = 'Asistente HYS - Plan Consultora';
        }

        const requestOrigin = req.headers.origin;
        const baseUrl = (requestOrigin && isOriginAllowed(requestOrigin)) ? requestOrigin : 'https://asistentehs.com';

        if (process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET) {
            const checkout = await createPaypalCheckout({
                userId,
                email,
                usdAmount,
                planName,
                baseUrl,
                billingMode
            });
            return res.json({ url: checkout.url, id: checkout.id, type: checkout.type });
        } else if (process.env.PAYPAL_PAYMENT_LINK) {
            return res.json({ url: process.env.PAYPAL_PAYMENT_LINK });
        } else {
            return res.status(500).json({ error: 'Falta configurar PAYPAL_CLIENT_ID y PAYPAL_CLIENT_SECRET en el servidor.' });
        }
    } catch (error) {
        console.error('Error creando suscripción de PayPal:', error);
        res.status(500).json({ error: 'Error al generar checkout de PayPal.', details: error.message });
    }
});

// Payment endpoint - Stripe Internacional (Legacy fallback)
app.post('/api/create-stripe-subscription', adminLimiter, verifyFirebaseToken, async (req, res) => {
    try {
        const { planId = 'pro', promo } = req.body || {};
        const userId = req.user.uid;
        const email = req.user.email || req.body?.email;
        const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();
        const isCyberMonday = promo === 'cybermonday' && Date.now() <= CYBER_MONDAY_DEADLINE;
        
        let unitAmount = isCyberMonday ? 99 : 200; // $0.99 USD Cyber Monday promo vs $2 USD default
        let planTitle = isCyberMonday
            ? 'Plan Profesional (Oferta Cyber Monday) - Asistente HyS'
            : 'Plan Profesional (Acceso Total) - Asistente HyS';

        if (planId === 'student') {
            unitAmount = isCyberMonday ? 99 : 200;
            planTitle = isCyberMonday ? 'Plan Estudiante (Oferta Cyber Monday) - Asistente HyS' : 'Plan Estudiante - Asistente HyS';
        } else if (planId === 'enterprise' || planId === 'consultora') {
            unitAmount = isCyberMonday ? 99 : 200;
            planTitle = isCyberMonday ? 'Plan Consultora (Oferta Cyber Monday) - Asistente HyS' : 'Plan Consultora - Asistente HyS';
        }

        const requestOrigin = req.headers.origin;
        const baseUrl = (requestOrigin && isOriginAllowed(requestOrigin)) ? requestOrigin : 'https://asistentehs.com';

        if (stripe) {
            const session = await stripe.checkout.sessions.create({
                payment_method_types: ['card'],
                locale: 'es-419',
                billing_address_collection: 'auto',
                line_items: [
                    {
                        price_data: {
                            currency: 'usd',
                            product_data: {
                                name: planTitle,
                                description: 'Acceso completo a la plataforma Asistente HYS'
                            },
                            unit_amount: unitAmount,
                            recurring: { interval: 'month' }
                        },
                        quantity: 1,
                    },
                ],
                mode: 'subscription',
                success_url: `${baseUrl}/subscribe?status=approved&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
                cancel_url: `${baseUrl}/subscribe?status=cancelled`,
                client_reference_id: userId,
                customer_email: email || undefined,
            });

            return res.json({ url: session.url });
        } else {
            // Fallback if STRIPE_SECRET_KEY is not configured yet on server env
            const fallbackUrl = process.env.STRIPE_PAYMENT_LINK || 'https://buy.stripe.com/test_subscription';
            return res.json({ url: fallbackUrl });
        }
    } catch (error) {
        console.error('Error creando sesión de Stripe:', error);
        res.status(500).json({ error: 'Error al generar checkout de Stripe.' });
    }
});

// ==========================================

// Payment verification endpoint (PayPal, Mercado Pago PreApproval, MP Payment & Stripe)
app.post('/api/verify-payment', verifyFirebaseToken, async (req, res) => {
    try {
        const { payment_id, collection_id, session_id, preapproval_id, paypal_subscription_id, paypal_order_id } = req.body || {};
        const mpPaymentId = payment_id || collection_id;
        const uid = req.user.uid;
        const userEmail = (req.user.email || '').toLowerCase().trim();
        const subRef = admin.firestore().collection('users').doc(uid).collection('data').doc('subscriptionData');

        // 0. PayPal verification ($2.00 USD)
        if ((paypal_subscription_id || paypal_order_id) && process.env.PAYPAL_CLIENT_ID) {
            const ppResult = await verifyPaypalPayment({
                subscriptionId: paypal_subscription_id,
                orderId: paypal_order_id
            });
            if (ppResult.approved) {
                const isOwner =
                    (ppResult.customId && ppResult.customId !== 'guest' && ppResult.customId === uid) ||
                    (userEmail && ppResult.payerEmail && userEmail === ppResult.payerEmail);

                if (!isOwner) {
                    console.warn(`[SECURITY] Intento de reclamar pago PayPal ajeno (${ppResult.referenceId}) por uid=${uid}`);
                    return res.status(403).json({ error: 'Este pago de PayPal no corresponde a tu cuenta.' });
                }

                const subDoc = await subRef.get();
                const subData = subDoc.exists ? subDoc.data() : null;
                if (subData?.lastPaymentId && String(subData.lastPaymentId) === String(ppResult.referenceId)) {
                    return res.json({ success: true, isPro: true, autoRenew: ppResult.autoRenew, expiry: parseInt(subData.expiry, 10) || Date.now(), alreadyProcessed: true });
                }
                const ledger = await claimPaymentLedgerServer('paypal', ppResult.referenceId, uid);
                if (ledger.alreadyProcessed) {
                    return res.json({ success: true, isPro: true, autoRenew: ppResult.autoRenew, expiry: parseInt(subData?.expiry || '0', 10) || Date.now(), alreadyProcessed: true });
                }

                const currentExpiry = subData?.expiry ? parseInt(subData.expiry, 10) : 0;
                const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                baseDate.setMonth(baseDate.getMonth() + 1);
                const newExpiry = baseDate.getTime();
                await mergeProClaimServer(uid, newExpiry);

                await subRef.set({
                    status: 'active',
                    expiry: newExpiry.toString(),
                    provider: 'paypal',
                    lastPaymentId: String(ppResult.referenceId),
                    autoRenew: ppResult.autoRenew ? 'true' : 'false',
                    paymentMethod: ppResult.autoRenew ? 'card_auto_debit' : 'card',
                    subscriptionId: String(ppResult.referenceId),
                    updatedAt: Date.now()
                }, { merge: true });
                return res.json({ success: true, isPro: true, autoRenew: ppResult.autoRenew, expiry: newExpiry });
            }
        }
        
        // 1. Stripe verification
        if (session_id && stripe) {
            const session = await stripe.checkout.sessions.retrieve(session_id);
            if (session.payment_status === 'paid') {
                // 🔒 Ownership check
                const sessionUid = session.client_reference_id;
                const sessionEmail = (session.customer_email || session.customer_details?.email || '').toLowerCase().trim();
                const isOwner = (sessionUid && sessionUid !== 'guest' && sessionUid === uid) ||
                                (userEmail && sessionEmail && userEmail === sessionEmail);

                if (!isOwner) {
                    console.warn(`[SECURITY] Intento de reclamar sesión de Stripe ajena (${session_id}) por uid=${uid}`);
                    return res.status(403).json({ error: 'Esta sesión de pago no corresponde a tu cuenta.' });
                }

                const subDoc = await subRef.get();
                const subData = subDoc.exists ? subDoc.data() : null;
                if (subData?.lastPaymentId && String(subData.lastPaymentId) === String(session_id)) {
                    return res.json({ success: true, isPro: true, autoRenew: true, expiry: parseInt(subData.expiry, 10) || Date.now(), alreadyProcessed: true });
                }
                const ledger = await claimPaymentLedgerServer('stripe', session_id, uid);
                if (ledger.alreadyProcessed) {
                    return res.json({ success: true, isPro: true, autoRenew: true, expiry: parseInt(subData?.expiry || '0', 10) || Date.now(), alreadyProcessed: true });
                }

                const currentExpiry = subData?.expiry ? parseInt(subData.expiry, 10) : 0;
                const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                baseDate.setMonth(baseDate.getMonth() + 1);
                const newExpiry = baseDate.getTime();
                await mergeProClaimServer(uid, newExpiry);

                await subRef.set({
                    status: 'active',
                    expiry: newExpiry.toString(),
                    provider: 'stripe',
                    lastPaymentId: String(session_id),
                    autoRenew: 'true',
                    paymentMethod: 'card_auto_debit',
                    subscriptionId: String(session.subscription || session_id),
                    updatedAt: Date.now()
                }, { merge: true });
                return res.json({ success: true, isPro: true, autoRenew: true, expiry: newExpiry });
            }
        }

        // 2. Mercado Pago PreApproval verification (Adhesión de Tarjeta - Débito Automático)
        if (preapproval_id) {
            const preApproval = new PreApproval(client);
            const preInfo = await preApproval.get({ id: preapproval_id });
            if (preInfo.status === 'authorized' || preInfo.status === 'active') {
                const extRef = preInfo.external_reference;
                const payerEmail = (preInfo.payer_email || '').toLowerCase().trim();
                const isOwner = (extRef && extRef !== 'guest' && extRef === uid) ||
                                (userEmail && payerEmail && userEmail === payerEmail);

                if (!isOwner) {
                    console.warn(`[SECURITY] Intento de reclamar PreApproval MP ajeno (${preapproval_id}) por uid=${uid}`);
                    return res.status(403).json({ error: 'Esta suscripción no corresponde a tu cuenta.' });
                }

                const subDoc = await subRef.get();
                const subData = subDoc.exists ? subDoc.data() : null;
                if (subData?.lastPaymentId && String(subData.lastPaymentId) === String(preapproval_id)) {
                    return res.json({ success: true, isPro: true, autoRenew: true, expiry: parseInt(subData.expiry, 10) || Date.now(), alreadyProcessed: true });
                }
                const ledger = await claimPaymentLedgerServer('mp_preapproval', preapproval_id, uid);
                if (ledger.alreadyProcessed) {
                    return res.json({ success: true, isPro: true, autoRenew: true, expiry: parseInt(subData?.expiry || '0', 10) || Date.now(), alreadyProcessed: true });
                }

                const currentExpiry = subData?.expiry ? parseInt(subData.expiry, 10) : 0;
                const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                baseDate.setMonth(baseDate.getMonth() + 1);
                const newExpiry = baseDate.getTime();
                await mergeProClaimServer(uid, newExpiry);

                await subRef.set({
                    status: 'active',
                    expiry: newExpiry.toString(),
                    provider: 'mercadopago',
                    lastPaymentId: String(preapproval_id),
                    autoRenew: 'true',
                    paymentMethod: 'card_auto_debit',
                    subscriptionId: String(preapproval_id),
                    updatedAt: Date.now()
                }, { merge: true });
                return res.json({ success: true, isPro: true, autoRenew: true, expiry: newExpiry });
            }
        }

        // 3. Mercado Pago Payment verification
        if (mpPaymentId) {
            const payment = new Payment(client);
            const paymentInfo = await payment.get({ id: mpPaymentId });
            if (paymentInfo.status === 'approved') {
                // 🔒 Ownership check
                const extRef = paymentInfo.external_reference;
                const payerEmail = (paymentInfo.payer?.email || paymentInfo.additional_info?.payer?.email || '').toLowerCase().trim();
                const isOwner = (extRef && extRef !== 'guest' && extRef === uid) ||
                                (userEmail && payerEmail && userEmail === payerEmail);

                if (!isOwner) {
                    console.warn(`[SECURITY] Intento de reclamar pago MP ajeno (${mpPaymentId}) por uid=${uid}`);
                    return res.status(403).json({ error: 'Este comprobante de pago no corresponde a tu cuenta.' });
                }

                const subDoc = await subRef.get();
                const subData = subDoc.exists ? subDoc.data() : null;
                if (subData?.lastPaymentId && String(subData.lastPaymentId) === String(mpPaymentId)) {
                    return res.json({ success: true, isPro: true, expiry: parseInt(subData.expiry, 10) || Date.now(), alreadyProcessed: true });
                }
                const ledger = await claimPaymentLedgerServer('mp_payment', mpPaymentId, uid);
                if (ledger.alreadyProcessed) {
                    return res.json({ success: true, isPro: true, expiry: parseInt(subData?.expiry || '0', 10) || Date.now(), alreadyProcessed: true });
                }

                const currentExpiry = subData?.expiry ? parseInt(subData.expiry, 10) : 0;
                const baseDate = (currentExpiry && currentExpiry > Date.now()) ? new Date(currentExpiry) : new Date();
                baseDate.setMonth(baseDate.getMonth() + 1);
                const newExpiry = baseDate.getTime();
                await mergeProClaimServer(uid, newExpiry);

                await subRef.set({
                    status: 'active',
                    expiry: newExpiry.toString(),
                    provider: 'mercadopago',
                    lastPaymentId: String(mpPaymentId),
                    paymentMethod: 'card',
                    updatedAt: Date.now()
                }, { merge: true });
                return res.json({ success: true, isPro: true, expiry: newExpiry });
            }
        }

        return res.status(400).json({ error: 'Pago no aprobado.' });
    } catch (error) {
        console.error('Verify payment error:', error);
        return res.status(500).json({ error: 'Error al verificar el pago.' });
    }
});

// Cancel automatic debit / subscription endpoint
app.post('/api/cancel-subscription', verifyFirebaseToken, async (req, res) => {
    try {
        const uid = req.user.uid;
        const subRef = admin.firestore().collection('users').doc(uid).collection('data').doc('subscriptionData');
        const subDoc = await subRef.get();
        if (subDoc.exists) {
            const subData = subDoc.data();
            const subId = subData?.subscriptionId;
            if (subId && subData?.provider === 'mercadopago' && process.env.MP_ACCESS_TOKEN) {
                try {
                    const preApproval = new PreApproval(client);
                    await preApproval.update({ id: subId, body: { status: 'cancelled' } });
                } catch (e) {
                    console.warn('[Server CancelSub] MP warning:', e.message);
                }
            } else if (subId && subData?.provider === 'paypal' && process.env.PAYPAL_CLIENT_ID) {
                try {
                    await cancelPaypalSubscription(subId);
                } catch (e) {
                    console.warn('[Server CancelSub] PayPal warning:', e.message);
                }
            } else if (subId && subData?.provider === 'stripe' && stripe && String(subId).startsWith('sub_')) {
                try {
                    await stripe.subscriptions.cancel(subId);
                } catch (e) {
                    console.warn('[Server CancelSub] Stripe warning:', e.message);
                }
            }
        }
        await subRef.set({
            status: 'inactive',
            autoRenew: 'false',
            updatedAt: Date.now()
        }, { merge: true });
        await admin.auth().setCustomUserClaims(uid, { isPro: false });
        return res.json({ success: true, message: 'Débito automático y suscripción cancelados.' });
    } catch (error) {
        console.error('Cancel subscription error:', error);
        return res.status(500).json({ error: 'Error al cancelar la suscripción.' });
    }
});
}
