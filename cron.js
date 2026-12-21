import cron from 'node-cron';
import admin from 'firebase-admin';
import { Resend } from 'resend';
import { MercadoPagoConfig, PreApproval } from 'mercadopago';
import { getLiveUsdToArsRate } from './api/_subscription-handler.js';

function getDaysLeft(dateStr, lifespanMonths = 0) {
    if (!dateStr) return null;
    const base = new Date(dateStr);
    if (isNaN(base.getTime())) return null;
    if (lifespanMonths) {
        base.setMonth(base.getMonth() + Number(lifespanMonths));
    }
    return Math.ceil((base.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export const initCronJobs = () => {
    if (!process.env.RESEND_API_KEY) {
        console.warn('[CRON] RESEND_API_KEY no configurada. Las notificaciones automáticas por correo no funcionarán.');
    }
    const resend = new Resend(process.env.RESEND_API_KEY);

    console.log('[CRON] Inicializando tareas programadas (node-cron)...');

    // Ejecutar todos los días a las 08:00 AM hora Argentina
    cron.schedule('0 8 * * *', async () => {
        console.log('[CRON] Ejecutando revisión diaria de vencimientos generales...');
        const MAX_EMAILS_PER_RUN = 50; // Límite de seguridad: máximo 50 correos por ciclo
        try {
            if (!admin.apps.length) {
                console.error('[CRON] Firebase Admin no está inicializado.');
                return;
            }

            const db = admin.firestore();
            const usersSnapshot = await db.collection('users').get();
            let notificationsSent = 0;

            // ── Actualización diaria de suscripciones MP PreApproval al valor del dólar del día (2 USD en ARS) ──
            let dailyArsAmount = null;
            let mpPreApproval = null;
            if (process.env.MP_ACCESS_TOKEN) {
                try {
                    const todayRate = await getLiveUsdToArsRate();
                    dailyArsAmount = Math.round(2.0 * todayRate);
                    const mpClient = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN });
                    mpPreApproval = new PreApproval(mpClient);
                    console.log(`[CRON] Cotización USD hoy: $${todayRate} ARS -> Suscripción mensual 2 USD = $${dailyArsAmount} ARS`);
                } catch (rateErr) {
                    console.warn('[CRON] No se pudo obtener cotización diaria para actualizar PreApprovals:', rateErr.message);
                }
            }

            for (const userDoc of usersSnapshot.docs) {
                // ── Corte automático de suscripciones vencidas + actualización diaria de monto MP PreApproval ──
                try {
                    const subRef = db.collection('users').doc(userDoc.id).collection('data').doc('subscriptionData');
                    const subSnap = await subRef.get();
                    if (subSnap.exists) {
                        const subData = subSnap.data();
                        const expiryMs = parseInt(String(subData?.expiry || '0'), 10);
                        const isAutoRenew = subData?.autoRenew === 'true' || subData?.autoRenew === true;

                        // 1. Si venció el mes (con 1 día de gracia si tiene débito automático), finalizar PRO en Firestore y revocar claim
                        const graceMs = isAutoRenew ? 24 * 60 * 60 * 1000 : 0;
                        if (subData?.status === 'active' && expiryMs > 0 && expiryMs + graceMs < Date.now() && subData?.provider !== 'admin') {
                            await subRef.set({ status: 'expired', updatedAt: Date.now() }, { merge: true });
                            try {
                                const authUser = await admin.auth().getUser(userDoc.id);
                                const existingClaims = authUser.customClaims || {};
                                if (!existingClaims.isAdmin && existingClaims.isPro) {
                                    await admin.auth().setCustomUserClaims(userDoc.id, { ...existingClaims, isPro: false, proExpiry: 0 });
                                }
                            } catch {}
                            console.log(`[CRON] Suscripción PRO vencida y desactivada automáticamente para uid=${userDoc.id}`);
                        }

                        // 2. Actualizar monto en ARS del débito automático si tiene tarjeta adherida en Mercado Pago
                        if (
                            mpPreApproval &&
                            dailyArsAmount &&
                            subData?.status === 'active' &&
                            subData?.provider === 'mercadopago' &&
                            isAutoRenew &&
                            subData?.subscriptionId
                        ) {
                            await mpPreApproval.update({
                                id: String(subData.subscriptionId),
                                body: {
                                    auto_recurring: {
                                        transaction_amount: dailyArsAmount,
                                        currency_id: 'ARS'
                                    }
                                }
                            });
                        }
                    }
                } catch (mpUpdErr) {
                    // No bloquear el cron si un preapproval puntual ya fue cancelado en MP
                }
                // 🛡️ Límite de seguridad: nunca enviar más de MAX_EMAILS_PER_RUN en un ciclo
                // Usar continue (no break) para que el resto de usuarios sigan procesando vencimientos PRO y precios MP
                if (notificationsSent >= MAX_EMAILS_PER_RUN) {
                    continue;
                }

                const userData = userDoc.data();

                // 🛡️ Usar email verificado de Firebase Auth, no el campo de Firestore
                // (el campo de Firestore podría estar desincronizado o ser inválido)
                let email;
                try {
                    const authUser = await admin.auth().getUser(userDoc.id);
                    email = authUser.email;
                } catch (authErr) {
                    console.warn(`[CRON] Usuario ${userDoc.id} no encontrado en Firebase Auth, saltando.`);
                    continue;
                }

                if (!email) continue;

                // Validar formato como capa extra de seguridad
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    console.warn(`[CRON] Email inválido para usuario ${userDoc.id}, saltando.`);
                    continue;
                }

                const dataRef = db.collection('users').doc(userDoc.id).collection('data');
                const alerts = [];

                const fetchItems = async (key) => {
                    const snap = await dataRef.doc(key).get();
                    return snap.exists ? (snap.data().items || []) : [];
                };

                const ppeItems = await fetchItems('ppe_items');
                ppeItems.forEach(item => {
                    const daysLeft = getDaysLeft(item.purchaseDate, item.lifeMonths ?? 12);
                    if (daysLeft !== null && daysLeft <= 30) alerts.push({ type: 'EPP', label: item.type, daysLeft, isExpired: daysLeft < 0 });
                });

                const extinguishers = await fetchItems('extinguishers_inventory');
                extinguishers.forEach(ext => {
                    if (ext.ultimaCarga) {
                        const daysLeft = getDaysLeft(ext.ultimaCarga, 12);
                        if (daysLeft !== null && daysLeft <= 30) alerts.push({ type: 'Extintor (Recarga)', label: `Chapa #${ext.chapa}`, daysLeft, isExpired: daysLeft < 0 });
                    }
                    if (ext.ultimaPH) {
                        const daysLeft = getDaysLeft(ext.ultimaPH, 60);
                        if (daysLeft !== null && daysLeft <= 30) alerts.push({ type: 'Extintor (PH)', label: `Chapa #${ext.chapa}`, daysLeft, isExpired: daysLeft < 0 });
                    }
                });

                const contractors = await fetchItems('contractors_data');
                contractors.forEach(c => {
                    if (c.documentExpiresAt) {
                        const daysLeft = getDaysLeft(c.documentExpiresAt);
                        if (daysLeft !== null && daysLeft <= 15) alerts.push({ type: 'Contratista', label: `Doc. Principal de ${c.name}`, daysLeft, isExpired: daysLeft < 0 });
                    }
                });

                const workers = await fetchItems('workers_data');
                workers.forEach(w => {
                    if (w.artExpiresAt) {
                        const daysLeft = getDaysLeft(w.artExpiresAt);
                        if (daysLeft !== null && daysLeft <= 15) alerts.push({ type: 'Trabajador', label: `ART de ${w.name}`, daysLeft, isExpired: daysLeft < 0 });
                    }
                    if (w.lifeInsuranceExpiresAt) {
                        const daysLeft = getDaysLeft(w.lifeInsuranceExpiresAt);
                        if (daysLeft !== null && daysLeft <= 15) alerts.push({ type: 'Trabajador', label: `Seguro de Vida de ${w.name}`, daysLeft, isExpired: daysLeft < 0 });
                    }
                });

                const capas = await fetchItems('ehs_capa_db');
                capas.forEach(c => {
                    if (c.status !== 'Cerrada' && c.targetDate) {
                        const daysLeft = getDaysLeft(c.targetDate);
                        if (daysLeft !== null && daysLeft <= 7) alerts.push({ type: 'Acción Correctiva', label: c.title || 'CAPA Pendiente', daysLeft, isExpired: daysLeft < 0 });
                    }
                });

                const trainings = await fetchItems('training_history');
                trainings.forEach(t => {
                    if (t.nextTrainingDate) {
                        const daysLeft = getDaysLeft(t.nextTrainingDate);
                        if (daysLeft !== null && daysLeft <= 15) alerts.push({ type: 'Capacitación', label: t.topic || 'Re-entrenamiento', daysLeft, isExpired: daysLeft < 0 });
                    }
                });

                const tanksHydros = await fetchItems('ops_tanks_hydros_db');
                tanksHydros.forEach(t => {
                    if (t.operationalState === 'fuera_de_servicio') return;
                    const exp = t.expiryDate || t.hydraulicOrThicknessExpiry;
                    const daysLeft = getDaysLeft(exp);
                    if (daysLeft !== null && daysLeft <= 30) {
                        alerts.push({
                            type: t.assetCategory === 'hidrogrua' ? 'Hidrogrúa (Cert.)' : 'Tanque Cisterna (Cert.)',
                            label: `${t.internalCode} (${t.plateOrSerial})`,
                            daysLeft,
                            isExpired: daysLeft < 0
                        });
                    }
                });

                const rigging = await fetchItems('ops_rigging_gear_db');
                rigging.forEach(r => {
                    if (r.condition === 'baja_descarte') return;
                    const daysLeft = getDaysLeft(r.expiryDate);
                    if (daysLeft !== null && daysLeft <= 30) {
                        alerts.push({
                            type: 'Elemento de Izaje',
                            label: `Tag ${r.tagCode} (${r.wllTons} Tn)`,
                            daysLeft,
                            isExpired: daysLeft < 0
                        });
                    }
                });

                const drivers = await fetchItems('ops_hydro_drivers_db');
                drivers.forEach(d => {
                    if (d.suspended) return;
                    [
                        { label: 'Carnet Hidrogrúa', dt: d.hydroExpiryDate },
                        { label: 'LINTI Cargas', dt: d.lintiExpiryDate },
                        { label: 'Manejo Defensivo', dt: d.defensiveDrivingExpiry },
                        { label: 'Apto Médico', dt: d.medicalFitExpiry }
                    ].forEach(c => {
                        const daysLeft = getDaysLeft(c.dt);
                        if (daysLeft !== null && daysLeft <= 30) {
                            alerts.push({
                                type: 'Chofer Hidrogrúa',
                                label: `${d.fullName} (${c.label})`,
                                daysLeft,
                                isExpired: daysLeft < 0
                            });
                        }
                    });
                });

                const instruments = await fetchItems('ops_calibration_eq_db');
                instruments.forEach(ins => {
                    if (ins.outOfService) return;
                    const daysLeft = getDaysLeft(ins.expiryDate);
                    if (daysLeft !== null && daysLeft <= 30) {
                        alerts.push({
                            type: 'Equipo de Medición',
                            label: `${ins.internalCode} (${ins.brandModel})`,
                            daysLeft,
                            isExpired: daysLeft < 0
                        });
                    }
                });

                // ── Envío de Push Notifications FCM al celular (con app cerrada) ──
                if (alerts.length > 0) {
                    try {
                        const tokensSnap = await db.collection('users').doc(userDoc.id).collection('fcmTokens').get();
                        const tokens = tokensSnap.docs.map(d => d.data().token).filter(Boolean);
                        if (tokens.length > 0) {
                            const expiredCount = alerts.filter(a => a.isExpired || a.daysLeft <= 0).length;
                            const soonCount = alerts.length - expiredCount;
                            const topLabels = alerts.slice(0, 3).map(a => `${a.type}: ${a.label}`).join(' · ');
                            await admin.messaging().sendEachForMulticast({
                                notification: {
                                    title: expiredCount > 0
                                        ? `🔴 ${expiredCount} vencido(s) y ${soonCount} por vencer — Asistente HYS`
                                        : `🟡 ${soonCount} vencimiento(s) próximo(s) — Asistente HYS`,
                                    body: topLabels
                                },
                                data: {
                                    url: '/operations-control',
                                    tag: 'hys-daily-expiry'
                                },
                                tokens
                            });
                        }
                    } catch (fcmErr) {
                        console.warn(`[CRON] No se pudo enviar push FCM a [uid:${userDoc.id}]:`, fcmErr.message);
                    }
                }

                if (alerts.length > 0) {
                    const escapeHtml = (str) => String(str || '')
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;')
                        .replace(/"/g, '&quot;')
                        .replace(/'/g, '&#39;');
                    let html = `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                            <div style="background-color: #ef4444; color: #ffffff; padding: 20px; text-align: center;">
                                <h2 style="margin: 0;">⚠️ Tienes ${alerts.length} alertas de vencimiento</h2>
                            </div>
                            <div style="padding: 20px;">
                                <p>Hola ${escapeHtml(userData.name || 'Usuario')},</p>
                                <p>El sistema ha detectado los siguientes elementos próximos a vencer o ya vencidos:</p>
                                <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                                    <thead>
                                        <tr style="background-color: #f8fafc; border-bottom: 2px solid #cbd5e1;">
                                            <th style="padding: 10px; text-align: left;">Categoría</th>
                                            <th style="padding: 10px; text-align: left;">Elemento</th>
                                            <th style="padding: 10px; text-align: left;">Estado</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                    `;

                    alerts.forEach(a => {
                        const stateText = a.isExpired ? `<span style="color:#ef4444; font-weight:bold;">Vencido hace ${Math.abs(a.daysLeft)} días</span>` : `<span style="color:#f59e0b; font-weight:bold;">Vence en ${a.daysLeft} días</span>`;
                        html += `
                            <tr style="border-bottom: 1px solid #e2e8f0;">
                                <td style="padding: 10px;"><strong>${escapeHtml(a.type)}</strong></td>
                                <td style="padding: 10px;">${escapeHtml(a.label)}</td>
                                <td style="padding: 10px;">${stateText}</td>
                            </tr>
                        `;
                    });

                    html += `
                                    </tbody>
                                </table>
                                <div style="margin-top: 30px; text-align: center;">
                                    <a href="https://asistentehs.com" style="background-color: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Revisar en el Sistema</a>
                                </div>
                            </div>
                            <div style="background-color: #f8fafc; padding: 15px; text-align: center; color: #94a3b8; font-size: 12px; border-top: 1px solid #e2e8f0;">
                                Este es un aviso automático generado por Asistente HS.
                            </div>
                        </div>
                    `;

                    if (process.env.RESEND_API_KEY) {
                        try {
                            await resend.emails.send({
                                from: 'Asistente HYS <soporte@asistentehs.com>',
                                to: email,
                                subject: `⚠️ Alerta Diaria: ${alerts.length} vencimientos detectados`,
                                html: html
                            });
                            notificationsSent++;
                            console.log(`[CRON] Correo enviado a [uid:${userDoc.id}] (${alerts.length} elementos).`);
                        } catch (emailErr) {
                            console.error(`[CRON] Error enviando correo a [uid:${userDoc.id}]:`, emailErr.message);
                        }
                    }
                }
            }

            console.log(`[CRON] Revisión completada. Usuarios notificados: ${notificationsSent}`);

        } catch (error) {
            console.error('[CRON] Error crítico ejecutando la revisión:', error.message);
        }
    }, { timezone: 'America/Argentina/Buenos_Aires' });
};
