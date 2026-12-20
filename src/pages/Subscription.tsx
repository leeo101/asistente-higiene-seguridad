import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { isTrustedCheckoutUrl } from '../utils/safeUrl';
import {
  ShieldCheck,
  CreditCard,
  CheckCircle2,
  Lock,
  ArrowRight,
  ArrowLeft,
  Calendar,
  TriangleAlert,
  Globe,
  Crown,
  Award,
  FileCheck2,
  QrCode,
  Cloud,
  Cpu
} from 'lucide-react';
import { apiFetch } from '../services/apiClient';
import { usePaywall } from '../hooks/usePaywall';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ModuleHeader from '../components/ModuleHeader';
import { trackMetaInitiateCheckout, trackMetaPurchase } from '../utils/metaPixel';
import toast from 'react-hot-toast';

function MercadoPagoLogo({ height = 24 }: { height?: number }) {
  return (
    <svg
      height={height}
      viewBox="0 0 180 42"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Mercado Pago"
      style={{ display: 'block', width: 'auto' }}
    >
      {/* Óvalo y apretón de manos oficial Mercado Pago */}
      <ellipse cx="24" cy="21" rx="22" ry="15" fill="#009EE3" />
      <path
        d="M11.5 21.2c1.8-2.8 4.4-4.7 7.1-4.7 1.8 0 3.2.8 4.4 2.1 1.2-1.3 2.6-2.1 4.4-2.1 2.7 0 5.3 1.9 7.1 4.7.4.6.2 1.4-.4 1.8l-1.9 1.2c-.6.4-1.3.2-1.7-.3-.9-1.2-2.2-2.2-3.4-2.2-1.1 0-2 .8-2.9 1.8l-1.2 1.4-1.2-1.4c-.9-1-1.8-1.8-2.9-1.8-1.2 0-2.5 1-3.4 2.2-.4.5-1.1.7-1.7.3l-1.9-1.2c-.6-.4-.8-1.2-.4-1.8z"
        fill="#FFFFFF"
      />
      <path
        d="M17.2 25.2c1.4 1.2 3.1 2 5.8 2s4.4-.8 5.8-2"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Wordmark */}
      <text
        x="53"
        y="19"
        fill="#002F6C"
        fontFamily="Inter, Arial, sans-serif"
        fontSize="14"
        fontWeight="800"
        letterSpacing="-0.3"
      >
        mercado
      </text>
      <text
        x="53"
        y="34"
        fill="#009EE3"
        fontFamily="Inter, Arial, sans-serif"
        fontSize="15"
        fontWeight="900"
        letterSpacing="-0.3"
      >
        pago
      </text>
    </svg>
  );
}

function PayPalLogo({ height = 24 }: { height?: number }) {
  return (
    <svg
      height={height}
      viewBox="0 0 132 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="PayPal"
      style={{ display: 'block', width: 'auto' }}
    >
      {/* Monograma oficial doble P de PayPal */}
      <path
        d="M11.6 6.2h8.7c4.5 0 7.1 2.2 6.4 6.4-.8 4.8-4 7.3-8.7 7.3h-3.1l-1.5 8.8H7.8l3.8-22.5z"
        fill="#003087"
      />
      <path
        d="M16.1 11.4h7.8c3.9 0 6.2 1.9 5.5 5.6-.7 4.2-3.5 6.4-7.6 6.4h-2.8l-1.3 7.6h-5l3.4-19.6z"
        fill="#0070BA"
        fillOpacity="0.92"
      />
      {/* Wordmark */}
      <text
        x="36"
        y="25"
        fill="#003087"
        fontFamily="Inter, Arial, sans-serif"
        fontSize="20"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-0.6"
      >
        Pay
      </text>
      <text
        x="72"
        y="25"
        fill="#0070BA"
        fontFamily="Inter, Arial, sans-serif"
        fontSize="20"
        fontWeight="900"
        fontStyle="italic"
        letterSpacing="-0.6"
      >
        Pal
      </text>
    </svg>
  );
}

export default function Subscription(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { isPro, daysRemaining } = usePaywall();
  const { currentUser } = useAuth();
  const { syncDocument } = useSync();
  useDocumentTitle('Suscripción y Membresía PRO');

  const [loading, setLoading] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [expiryDate, setExpiryDate] = useState<Date | null>(null);
  const [showPricing, setShowPricing] = useState(false);

  const CYBER_MONDAY_DEADLINE = new Date('2026-11-07T17:00:00-03:00').getTime();

  const initialPlan = (location.state as any)?.plan || 'pro';
  const [selectedPlan, setSelectedPlan] = useState<'student' | 'pro' | 'enterprise'>(initialPlan);
  const [paymentGateway, setPaymentGateway] = useState<'paypal' | 'mercadopago'>('mercadopago');
  const [billingMode, setBillingMode] = useState<'recurring' | 'single'>('recurring');
  const [hasCardAdhered, setHasCardAdhered] = useState<boolean>(false);
  const [usdToArsRate, setUsdToArsRate] = useState<number>(1600);

  // Obtener cotización del dólar del día automáticamente
  useEffect(() => {
    let mounted = true;
    const loadExchangeRate = async () => {
      try {
        const res = await apiFetch('/api/exchange-rate', { auth: false });
        if (res.ok) {
          const data = await res.json();
          if (mounted && data?.rate && Number(data.rate) > 100) {
            setUsdToArsRate(Number(data.rate));
            return;
          }
        }
      } catch {
        // Fallback directo a DolarApi
      }
      try {
        const res2 = await fetch('https://dolarapi.com/v1/dolares/oficial');
        if (res2.ok) {
          const data2 = await res2.json();
          const venta = Number(data2?.venta || data2?.compra);
          if (mounted && venta && venta > 100) {
            setUsdToArsRate(venta);
          }
        }
      } catch {
        // Conservar valor de respaldo
      }
    };
    loadExchangeRate();
    return () => {
      mounted = false;
    };
  }, []);
  const [isCyberMonday, setIsCyberMonday] = useState<boolean>(() => {
    try {
      if (Date.now() > CYBER_MONDAY_DEADLINE) {
        localStorage.removeItem('active_promo');
        return false;
      }
      const params = new URLSearchParams(window.location.search);
      if (params.get('promo') === 'cybermonday') {
        localStorage.setItem('active_promo', 'cybermonday');
        return true;
      }
      return localStorage.getItem('active_promo') === 'cybermonday';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if ((location.state as any)?.plan) {
      setSelectedPlan((location.state as any).plan);
    }
  }, [location.state]);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    if (Date.now() > CYBER_MONDAY_DEADLINE) {
      localStorage.removeItem('active_promo');
      setIsCyberMonday(false);
    } else if (urlParams.get('promo') === 'cybermonday') {
      localStorage.setItem('active_promo', 'cybermonday');
      setIsCyberMonday(true);
    }
    const paymentStatus = urlParams.get('status') || urlParams.get('collection_status');
    const payment_id = urlParams.get('payment_id') || urlParams.get('collection_id');
    const session_id = urlParams.get('session_id');
    const preapproval_id = urlParams.get('preapproval_id');
    const paypal_subscription_id = urlParams.get('subscription_id');
    const paypal_order_id = urlParams.get('token') || urlParams.get('order_id');
    let subData: any = {};
    try {
      const rawSub = localStorage.getItem('subscriptionData');
      if (rawSub && !rawSub.startsWith('data:')) {
        subData = JSON.parse(rawSub);
      }
    } catch {
      // ignore
    }

    if (subData.autoRenew === true || subData.autoRenew === 'true' || subData.paymentMethod === 'card_auto_debit') {
      setHasCardAdhered(true);
    }

    if (isPro) {
      setIsSubscribed(true);
      const expiry = parseInt(subData.expiry || '0', 10);
      if (expiry) setExpiryDate(new Date(expiry));
    }

    if (
      (paymentStatus === 'approved' || preapproval_id || paypal_subscription_id || paypal_order_id) &&
      (payment_id || session_id || preapproval_id || paypal_subscription_id || paypal_order_id)
    ) {
      setLoading(true);
      apiFetch('/api/verify-payment', {
        method: 'POST',
        body: {
          payment_id,
          collection_id: payment_id,
          session_id,
          preapproval_id,
          paypal_subscription_id,
          paypal_order_id
        }
      })
          .then((res) => res.json())
          .then((data) => {
            if (data.success) {
              const newExpiry = data.expiry || Date.now() + 30 * 24 * 60 * 60 * 1000;
              const isAuto = Boolean(data.autoRenew || preapproval_id || paypal_subscription_id || session_id);
              const updatedSub = {
                status: 'active',
                expiry: String(newExpiry),
                provider: paypal_subscription_id || paypal_order_id ? 'paypal' : session_id ? 'stripe' : 'mercadopago',
                autoRenew: isAuto ? 'true' : 'false',
                paymentMethod: isAuto ? 'card_auto_debit' : 'card',
                updatedAt: Date.now()
              };
              localStorage.setItem('subscriptionData', JSON.stringify(updatedSub));
              setIsSubscribed(true);
              setHasCardAdhered(isAuto);
              setExpiryDate(new Date(newExpiry));
              setShowPricing(false);
              toast.success(isAuto ? '¡Tarjeta adherida y suscripción PRO activada!' : '¡Suscripción activada con éxito!');
              trackMetaPurchase(data.plan === 'annual' ? 99 : 12, 'USD', `Plan Pro (${data.plan || 'monthly'})`);
              return currentUser?.getIdToken(true).then(() => {
                window.dispatchEvent(new Event('storage'));
                window.dispatchEvent(new Event('subscription-updated'));
              });
            } else {
              toast.error('Hubo un error verificando la adhesión de tarjeta. Contacta soporte.');
            }
          })
          .catch((err) => {
            console.error('Payment verification error', err);
            toast.error('Error de red al verificar el pago.');
          })
          .finally(() => {
            setLoading(false);
            window.history.replaceState({}, document.title, window.location.pathname);
          });
    }
  }, [isPro, currentUser]);

  const handlePayPal = async () => {
    if (!currentUser) {
      toast.error('Debés iniciar sesión para suscribirte.', { duration: 4000 });
      navigate('/login', { state: { view: 'register' } });
      return;
    }

    setLoading(true);
    trackMetaInitiateCheckout(`Checkout - ${selectedPlan}`, selectedPlan === 'enterprise' ? 29 : selectedPlan === 'student' ? 6 : 12, 'USD');
    try {
      const response = await apiFetch('/api/create-paypal-subscription', {
        method: 'POST',
        body: {
          planId: selectedPlan,
          promo: isCyberMonday ? 'cybermonday' : undefined,
          billingMode
        }
      });

      if (!response.ok) {
        let errData: any = {};
        try {
          errData = await response.json();
        } catch {
          errData = {};
        }
        throw new Error(errData.error || `Error ${response.status}: Servidor no disponible`);
      }

      const data = await response.json();
      if (data.url && isTrustedCheckoutUrl(data.url, 'paypal')) {
        window.location.href = data.url;
      } else {
        toast.error(data.error || 'No se pudo generar una URL de cobro válida con PayPal.');
        setLoading(false);
      }
    } catch (error: any) {
      console.error('PayPal Checkout Error:', error);
      toast.error(error.message || 'Error de conexión con PayPal.');
      setLoading(false);
    }
  };

  const handleMercadoPago = async () => {
    if (!currentUser) {
      toast.error('Debés iniciar sesión para suscribirte.', { duration: 4000 });
      navigate('/login', { state: { view: 'register' } });
      return;
    }

    setLoading(true);
    trackMetaInitiateCheckout(`Checkout - ${selectedPlan}`, selectedPlan === 'enterprise' ? 29 : selectedPlan === 'student' ? 6 : 12, 'USD');
    try {
      const response = await apiFetch('/api/create-subscription', {
        method: 'POST',
        body: {
          planId: selectedPlan,
          promo: isCyberMonday ? 'cybermonday' : undefined,
          billingMode
        }
      });

      if (!response.ok) {
        let errData: any = {};
        try {
          errData = await response.json();
        } catch {
          errData = {};
        }
        throw new Error(errData.error || `Error ${response.status}: Servidor no disponible`);
      }

      const data = await response.json();
      if (data.init_point && isTrustedCheckoutUrl(data.init_point, 'mercadopago')) {
        window.location.href = data.init_point;
      } else {
        toast.error(data.error || 'Error al generar un link válido de Mercado Pago.');
        setLoading(false);
      }
    } catch (error: any) {
      console.error('Mercado Pago Error:', error);
      toast.error(error.message || 'Error de conexión con Mercado Pago.');
      setLoading(false);
    }
  };

  const usdBasePrice = isCyberMonday ? 0.99 : 2.0;
  const convertedArsPrice = Math.round(usdBasePrice * usdToArsRate);
  const formattedArs = `$${convertedArsPrice.toLocaleString('es-AR')} ARS`;
  const formattedOriginalArs = `$${Math.round(2.0 * usdToArsRate).toLocaleString('es-AR')} ARS`;

  const displayPrice =
    paymentGateway === 'mercadopago'
      ? formattedArs
      : isCyberMonday
      ? '$0.99 USD'
      : '$2.00 USD';

  const displayOriginalPrice =
    paymentGateway === 'mercadopago'
      ? isCyberMonday
        ? formattedOriginalArs
        : null
      : isCyberMonday
      ? '$2.00 USD'
      : null;

  const plans = [
    {
      id: 'pro',
      name: 'Profesional PRO Ilimitado',
      price: '$2.00 USD',
      subPriceArs: `≈ ${formattedArs} al dólar de hoy ($${usdToArsRate.toLocaleString('es-AR')})`,
      originalPrice: displayOriginalPrice,
      period: '/ mes',
      icon: <Crown size={18} color="#F59E0B" />,
      desc: isCyberMonday
        ? 'Oferta especial usuarios registrados (Acceso TOTAL)'
        : 'Valor fijo de $2.00 USD mensuales pesificados automáticamente a la cotización del día',
      badge: isCyberMonday ? 'PROMO (-50%)' : 'USD $2 EN PESOS'
    }
  ];

  const days = daysRemaining;
  const isExpiringSoon = days > 0 && days <= 7;

  const formattedExpiry = expiryDate
    ? expiryDate.toLocaleDateString('es-AR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      })
    : days === Infinity
    ? 'Acceso Vitalicio / Permanente'
    : 'Suscripción Mensual Activa';

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{
        paddingTop: '6rem',
        paddingBottom: '6rem',
        margin: '0 auto',
        width: '100%'
      }}
    >
      {/* Encabezado plano y técnico */}
      <ModuleHeader
        breadcrumbs={[
          { label: 'Inicio', to: '/' },
          { label: 'Mi Perfil', to: '/profile' },
          { label: 'Suscripción PRO' }
        ]}
        title="Suscripción y Membresía PRO"
        subtitle="Gestioná el estado de tu licencia profesional, métodos de pago y beneficios desbloqueados."
        action={
          isSubscribed && !showPricing ? (
            <button
              type="button"
              onClick={() => setShowPricing(true)}
              style={{
                backgroundColor: '#F59E0B',
                color: '#0B0D10',
                border: 'none',
                padding: '0.55rem 1rem',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <CreditCard size={15} />
              <span>Medios de Pago</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/profile')}
              style={{
                backgroundColor: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '0.55rem 0.95rem',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <ArrowLeft size={14} />
              <span>Volver a Mi Perfil</span>
            </button>
          )
        }
      />

      {isSubscribed && !showPricing ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            padding: '0.25rem 0'
          }}
        >
          {/* TARJETA CENTRAL DE SUSCRIPCIÓN PRO ACTIVA */}
          <div
            className="rounded-lg relative overflow-hidden"
            style={{
              width: '100%',
              maxWidth: '780px',
              margin: '0 auto',
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            {/* Franja superior técnica */}
            <div
              style={{
                backgroundColor: '#0F172A',
                borderBottom: `2px solid ${isExpiringSoon ? '#F59E0B' : '#16A34A'}`,
                padding: '1.5rem 1.5rem',
                textAlign: 'center',
                color: '#F8FAFC'
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  padding: '0.22rem 0.7rem',
                  borderRadius: '4px',
                  backgroundColor: isExpiringSoon ? 'rgba(245, 158, 11, 0.18)' : 'rgba(22, 163, 74, 0.18)',
                  border: `1px solid ${isExpiringSoon ? 'rgba(245, 158, 11, 0.4)' : 'rgba(22, 163, 74, 0.4)'}`,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontFamily: 'var(--font-mono, monospace)',
                  color: isExpiringSoon ? '#FBBF24' : '#4ADE80',
                  marginBottom: '0.75rem'
                }}
              >
                {isExpiringSoon ? <TriangleAlert size={13} /> : <CheckCircle2 size={13} />}
                {isExpiringSoon ? 'Renovación Próxima' : 'Licencia Profesional Verificada'}
              </div>

              <h2
                style={{
                  color: '#F8FAFC',
                  fontSize: 'clamp(1.25rem, 2.5vw, 1.6rem)',
                  fontWeight: 800,
                  margin: '0 0 0.35rem 0',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.2
                }}
              >
                {isExpiringSoon ? 'Tu Membresía Vence Pronto' : 'Suscripción PRO Activa'}
              </h2>

              <p
                style={{
                  color: '#94A3B8',
                  fontSize: '0.86rem',
                  fontWeight: 400,
                  maxWidth: '520px',
                  margin: '0 auto',
                  lineHeight: 1.45
                }}
              >
                {isExpiringSoon
                  ? 'Renová tu membresía para mantener tus reportes PDF con logo, firma digital y consultor normativo.'
                  : 'Tenés acceso total e ilimitado a todas las herramientas profesionales de Higiene y Seguridad.'}
              </p>
            </div>

            {/* Cuerpo */}
            <div className="p-4 sm:p-6">
              {/* 3 KPIs uniformes */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
                <div
                  className="rounded-md p-3.5 text-left"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: isExpiringSoon ? '#F59E0B' : '#16A34A' }}
                    />
                    <span
                      className="text-[10px] font-mono font-bold uppercase tracking-wider"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      Estado Actual
                    </span>
                  </div>
                  <span
                    className="text-sm font-bold block"
                    style={{ color: isExpiringSoon ? '#D97706' : '#16A34A' }}
                  >
                    {isExpiringSoon ? 'Por Renovar' : 'PRO Activa'}
                  </span>
                </div>

                <div
                  className="rounded-md p-3.5 text-left"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-wider block mb-1"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Vigencia / Cobertura
                  </span>
                  <span className="text-sm font-bold block" style={{ color: 'var(--color-text)' }}>
                    {days === Infinity
                      ? 'Vitalicio / Admin'
                      : days === 0
                      ? 'Vence Hoy'
                      : `${days} Días Restantes`}
                  </span>
                </div>

                <div
                  className="rounded-md p-3.5 text-left"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-wider block mb-1"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Cuenta Vinculada
                  </span>
                  <span
                    className="text-xs sm:text-sm font-bold block truncate"
                    style={{ color: 'var(--color-text)' }}
                    title={currentUser?.email || 'Profesional H&S'}
                  >
                    {currentUser?.email || 'Profesional H&S'}
                  </span>
                </div>
              </div>

              {/* Detalle de Licencia y Beneficios */}
              <div
                className="rounded-lg p-4 mb-5"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3.5 border-b"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <Calendar size={15} style={{ color: 'var(--color-text-muted)' }} />
                    <span className="font-semibold text-xs sm:text-sm" style={{ color: 'var(--color-text)' }}>
                      Validez:{' '}
                      <strong style={{ color: isExpiringSoon ? '#D97706' : '#16A34A' }}>
                        {formattedExpiry}
                      </strong>
                    </span>
                  </div>

                  <span
                    className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text-muted)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    Plan Profesional Ilimitado
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      icon: <FileCheck2 size={15} />,
                      label: 'Reportes PDF A4 con tu Logo',
                      sub: 'Membrete corporativo sin marca de agua'
                    },
                    {
                      icon: <Award size={15} />,
                      label: 'Firma Digital y Sello H&S',
                      sub: 'Certificación profesional en documentos'
                    },
                    {
                      icon: <Cpu size={15} />,
                      label: 'Consultor Normativo y Cámara IA',
                      sub: 'Ley 19.587, Dec. 351/79 y Resoluciones SRT'
                    },
                    {
                      icon: <QrCode size={15} />,
                      label: 'Escáner QR + Nube Híbrida',
                      sub: 'Todos los protocolos SRT y sincronización'
                    }
                  ].map((feat, idx) => (
                    <div
                      key={idx}
                      className="rounded-md p-3 flex items-center gap-2.5 text-left"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          color: 'var(--color-text)'
                        }}
                      >
                        {feat.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--color-text)' }}>
                          {feat.label}
                        </div>
                        <div className="text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }}>
                          {feat.sub}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tarjeta de Adhesión a Débito Automático */}
              <div
                className="rounded-lg p-4 mb-5"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderLeft: `3px solid ${hasCardAdhered ? '#16A34A' : '#F59E0B'}`
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 text-left">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      <CreditCard size={17} />
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-bold" style={{ color: 'var(--color-text)' }}>
                        {hasCardAdhered
                          ? 'Tarjeta Adherida (Débito Automático Activo)'
                          : 'Adherí tu Tarjeta de Débito o Crédito para Renovación Automática'}
                      </div>
                      <p className="text-xs m-0 mt-1 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
                        {hasCardAdhered
                          ? 'Tu membresía se debitará automáticamente cada mes sin interrupciones. Podés cambiar de tarjeta o cancelar cuando quieras.'
                          : 'Vinculá tu tarjeta (Visa, Mastercard, Cabal, Naranja o Amex — Débito o Crédito) para mantener activo tu acceso PRO.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBillingMode('recurring');
                      setShowPricing(true);
                    }}
                    style={{
                      marginBottom: 0,
                      padding: '0.55rem 0.95rem',
                      borderRadius: '6px',
                      backgroundColor: hasCardAdhered ? 'var(--color-surface)' : '#F59E0B',
                      color: hasCardAdhered ? 'var(--color-text)' : '#0B0D10',
                      border: hasCardAdhered ? '1px solid var(--color-border)' : 'none',
                      fontWeight: 700,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      boxShadow: 'none'
                    }}
                  >
                    {hasCardAdhered ? 'Cambiar Tarjeta' : 'Adherir Tarjeta'}
                  </button>
                </div>
              </div>

              {/* Botones de Acción */}
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPricing(true)}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.75rem 1.15rem',
                    borderRadius: '6px',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <CreditCard size={16} /> Adherir Tarjeta (Débito / Crédito) u Opciones de Pago <ArrowRight size={15} />
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate('/profile')}
                    style={{
                      marginBottom: 0,
                      width: '100%',
                      padding: '0.65rem 1rem',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      fontWeight: 600,
                      fontSize: '0.82rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      cursor: 'pointer',
                      boxShadow: 'none'
                    }}
                  >
                    <ArrowLeft size={15} /> Volver a Mi Perfil
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const toastId = toast(
                        <div className="flex flex-col gap-2">
                          <span className="text-sm font-bold">¿Cancelar débito automático y suscripción?</span>
                          <span className="text-xs text-slate-600">
                            Se dará de baja el cobro automático en tu tarjeta y las funciones PRO.
                          </span>
                          <div className="flex gap-2 mt-1">
                            <button
                              type="button"
                              onClick={async () => {
                                toast.dismiss(toastId);
                                try {
                                  await apiFetch('/api/cancel-subscription', {
                                    method: 'POST'
                                  });
                                } catch (e) {
                                  console.warn('Error al cancelar en servidor:', e);
                                }
                                await syncDocument('subscriptionData', {
                                  status: 'inactive',
                                  autoRenew: 'false',
                                  expiry: '0'
                                });
                                setIsSubscribed(false);
                                setHasCardAdhered(false);
                                setExpiryDate(null);
                                toast.success('Débito automático y suscripción cancelados.');
                              }}
                              style={{
                                marginBottom: 0,
                                backgroundColor: '#dc2626',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '6px',
                                padding: '0.35rem 0.85rem',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                                cursor: 'pointer',
                                boxShadow: 'none'
                              }}
                            >
                              Sí, cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => toast.dismiss(toastId)}
                              style={{
                                marginBottom: 0,
                                backgroundColor: '#e2e8f0',
                                color: '#1e293b',
                                border: 'none',
                                borderRadius: '6px',
                                padding: '0.35rem 0.85rem',
                                fontWeight: 700,
                                fontSize: '0.78rem',
                                cursor: 'pointer',
                                boxShadow: 'none'
                              }}
                            >
                              No
                            </button>
                          </div>
                        </div>,
                        { duration: 6000 }
                      );
                    }}
                    style={{
                      marginBottom: 0,
                      width: '100%',
                      padding: '0.65rem 1rem',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      color: '#dc2626',
                      border: '1px solid rgba(220, 38, 38, 0.35)',
                      fontWeight: 600,
                      fontSize: '0.82rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      cursor: 'pointer',
                      boxShadow: 'none'
                    }}
                  >
                    Cancelar Suscripción
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start"
          style={{ maxWidth: '1080px', margin: '0 auto', width: '100%' }}
        >
          {/* Left Side (7 cols): Benefits Grid */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div
              className="rounded-lg p-4 sm:p-6 text-left"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              <span
                className="text-[10px] font-mono font-bold uppercase tracking-wider block mb-1"
                style={{ color: 'var(--color-text-muted)' }}
              >
                ALCANCE DE LA LICENCIA
              </span>
              <h2 className="text-base sm:text-lg font-bold m-0 mb-1" style={{ color: 'var(--color-text)' }}>
                Todo lo que incluye la Membresía PRO
              </h2>
              <p className="text-xs sm:text-sm m-0 mb-5" style={{ color: 'var(--color-text-muted)' }}>
                Diseñado para licenciados, ingenieros y técnicos en Higiene y Seguridad de Argentina y Latinoamérica.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    icon: <ShieldCheck className="w-4 h-4" />,
                    title: 'Protocolos Oficiales SRT',
                    desc: 'Puesta a Tierra (900/15), Ruido (85/12), Iluminación (84/12), RGRL (463/09) y Autoelevadores (960/15).'
                  },
                  {
                    icon: <FileCheck2 className="w-4 h-4" />,
                    title: 'PDFs A4 con Logo y Firma',
                    desc: 'Reportes formales con tu membrete corporativo, matrícula, firma digital y sello oficial.'
                  },
                  {
                    icon: <QrCode className="w-4 h-4" />,
                    title: 'Escáner QR de Activos y Firmas',
                    desc: 'Inspección de equipos en planta mediante etiquetas QR y validación instantánea desde el celular.'
                  },
                  {
                    icon: <Cpu className="w-4 h-4" />,
                    title: 'Consultor Normativo y Dossier ZIP',
                    desc: 'Consultas técnicas ilimitadas sobre normativa SRT y exportación masiva de legajos.'
                  },
                  {
                    icon: <Cloud className="w-4 h-4" />,
                    title: 'Sincronización Cloud + Offline',
                    desc: 'Relevá en planta sin señal y sincronizá automáticamente en todos tus dispositivos.'
                  },
                  {
                    icon: <Globe className="w-4 h-4" />,
                    title: 'Mercado Pago o PayPal',
                    desc: 'Activación inmediata en pesos argentinos o dólares. Cancelá cuando quieras con 1 clic.'
                  }
                ].map((item, i) => (
                  <div
                    key={i}
                    className="rounded-md p-3.5 flex flex-col gap-2 text-left"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    <div
                      className="w-8 h-8 rounded flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: '1px solid var(--color-border)',
                        color: 'var(--color-text)'
                      }}
                    >
                      {item.icon}
                    </div>
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold m-0 mb-1" style={{ color: 'var(--color-text)' }}>
                        {item.title}
                      </h3>
                      <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Side (5 cols): Checkout Card */}
          <div className="lg:col-span-5">
            <div
              className="rounded-lg p-4 sm:p-5 text-left"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              {isCyberMonday && (
                <div
                  className="mb-4 p-3 rounded-md text-center"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    border: '1px solid rgba(245, 158, 11, 0.35)'
                  }}
                >
                  <div className="text-[11px] font-mono font-bold uppercase text-amber-600">
                    Oferta Especial Activa
                  </div>
                  <div className="text-xs font-semibold mt-0.5" style={{ color: 'var(--color-text)' }}>
                    Precio promocional: <span className="line-through opacity-60">$2.00</span>{' '}
                    <span className="font-bold" style={{ color: '#16A34A' }}>$0.99 USD</span>
                  </div>
                </div>
              )}

              <h3 className="text-xs font-mono font-bold uppercase tracking-wider m-0 mb-2.5" style={{ color: 'var(--color-text-muted)' }}>
                1. Plan Seleccionado
              </h3>

              <div className="space-y-2.5 mb-4">
                {plans.map((p) => {
                  const isSelected = selectedPlan === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPlan(p.id as any)}
                      style={{
                        marginBottom: 0,
                        width: '100%',
                        padding: '0.9rem',
                        borderRadius: '8px',
                        backgroundColor: 'var(--color-background)',
                        border: isSelected ? '2px solid #F59E0B' : '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        textAlign: 'left',
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: 'var(--color-surface)',
                            border: '1px solid var(--color-border)'
                          }}
                        >
                          {p.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-sm" style={{ color: 'var(--color-text)' }}>
                              {p.name}
                            </span>
                            <span
                              className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: 'var(--color-surface)',
                                color: 'var(--color-text-muted)',
                                border: '1px solid var(--color-border)'
                              }}
                            >
                              {p.badge}
                            </span>
                          </div>
                          <p className="text-xs m-0 mt-1" style={{ color: 'var(--color-text-muted)' }}>
                            {p.desc}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {p.originalPrice && (
                          <span
                            className="text-xs line-through block"
                            style={{ color: 'var(--color-text-muted)' }}
                          >
                            {p.originalPrice}
                          </span>
                        )}
                        <span className="text-lg font-extrabold block font-mono" style={{ color: 'var(--color-text)' }}>
                          {isCyberMonday ? '$0.99 USD' : p.price}
                        </span>
                        {paymentGateway === 'mercadopago' && (
                          <span className="text-xs font-bold block font-mono" style={{ color: '#16A34A' }}>
                            {formattedArs}
                          </span>
                        )}
                        <span className="text-[11px] font-medium" style={{ color: 'var(--color-text-muted)' }}>
                          {p.period}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {paymentGateway === 'mercadopago' && (
                <div
                  className="mb-4 p-2.5 rounded-md flex flex-wrap items-center justify-between gap-1 text-[11px] font-mono"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text-muted)'
                  }}
                >
                  <span>
                    Cotización hoy: <strong style={{ color: 'var(--color-text)' }}>1 USD = ${usdToArsRate.toLocaleString('es-AR')} ARS</strong>
                  </span>
                  <span className="font-bold" style={{ color: '#16A34A' }}>
                    ${usdBasePrice.toFixed(2)} USD = {formattedArs}
                  </span>
                </div>
              )}

              <h3 className="text-xs font-mono font-bold uppercase tracking-wider m-0 mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
                2. Elegí el Medio de Pago
              </h3>
              <p className="text-xs m-0 mb-2.5" style={{ color: 'var(--color-text-muted)' }}>
                Aceptamos tarjetas de <strong>Débito y Crédito</strong> (Visa, Mastercard, Cabal, Naranja, American Express).
              </p>

              {/* Tarjetas Aceptadas */}
              <div className="flex flex-wrap items-center gap-1.5 mb-3.5">
                {['VISA', 'Mastercard', 'Amex', 'Cabal / Naranja'].map((cardLabel) => (
                  <span
                    key={cardLabel}
                    className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text-muted)'
                    }}
                  >
                    {cardLabel}
                  </span>
                ))}
              </div>

              {/* Selector de Pasarela con Logos Oficiales de Mercado Pago y PayPal */}
              <div className="grid grid-cols-2 gap-2.5 mb-4">
                <button
                  type="button"
                  onClick={() => setPaymentGateway('mercadopago')}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.75rem 0.6rem',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border:
                      paymentGateway === 'mercadopago'
                        ? '2px solid #F59E0B'
                        : '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 rounded flex items-center justify-center"
                    style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}
                  >
                    <MercadoPagoLogo height={22} />
                  </div>
                  <span
                    className="text-[10px] font-mono font-semibold"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Pesos Argentinos (ARS)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentGateway('paypal')}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.75rem 0.6rem',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border:
                      paymentGateway === 'paypal'
                        ? '2px solid #F59E0B'
                        : '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <div
                    className="px-2.5 py-1.5 rounded flex items-center justify-center"
                    style={{ backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}
                  >
                    <PayPalLogo height={22} />
                  </div>
                  <span
                    className="text-[10px] font-mono font-semibold"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Internacional (USD)
                  </span>
                </button>
              </div>

              {/* Modalidad de Débito Automático vs 1 Mes */}
              <div className="mb-4 space-y-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider block" style={{ color: 'var(--color-text-muted)' }}>
                  3. Modalidad de Cobro
                </span>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingMode('recurring')}
                    style={{
                      marginBottom: 0,
                      width: '100%',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      border: billingMode === 'recurring' ? '2px solid #F59E0B' : '1px solid var(--color-border)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      boxShadow: 'none'
                    }}
                  >
                    <div>
                      <div className="text-xs font-bold" style={{ color: 'var(--color-text)' }}>
                        Débito Automático Mensual (Recomendado)
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                        Ingresás tu tarjeta de débito o crédito una vez y se renueva cada mes.
                      </div>
                    </div>
                    <CheckCircle2
                      size={17}
                      color={billingMode === 'recurring' ? '#16A34A' : '#94A3B8'}
                      className="shrink-0"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => setBillingMode('single')}
                    style={{
                      marginBottom: 0,
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-background)',
                      border: billingMode === 'single' ? '2px solid #F59E0B' : '1px solid var(--color-border)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      boxShadow: 'none'
                    }}
                  >
                    <div>
                      <div className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
                        Pago Único por 1 Mes (Sin renovación automática)
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                        Ideal para tarjetas prepagas o pago manual por 30 días.
                      </div>
                    </div>
                    <CheckCircle2
                      size={16}
                      color={billingMode === 'single' ? '#16A34A' : '#94A3B8'}
                      className="shrink-0"
                    />
                  </button>
                </div>
              </div>

              {/* Checkout Submit Button */}
              {paymentGateway === 'mercadopago' ? (
                <button
                  type="button"
                  onClick={handleMercadoPago}
                  disabled={loading}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.8rem 1.1rem',
                    borderRadius: '6px',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    cursor: loading ? 'wait' : 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <CreditCard size={17} />
                  {loading
                    ? 'Abriendo adhesión segura...'
                    : billingMode === 'recurring'
                    ? `Pagar con Mercado Pago (${displayPrice}/mes)`
                    : `Pagar 1 Mes con Mercado Pago (${displayPrice})`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePayPal}
                  disabled={loading}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.8rem 1.1rem',
                    borderRadius: '6px',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    cursor: loading ? 'wait' : 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <CreditCard size={17} />
                  {loading
                    ? 'Abriendo formulario seguro de PayPal...'
                    : billingMode === 'recurring'
                    ? `Pagar con PayPal (${displayPrice}/mes)`
                    : `Pagar 1 Mes con PayPal (${displayPrice})`}
                </button>
              )}

              {isSubscribed && showPricing && (
                <button
                  type="button"
                  onClick={() => setShowPricing(false)}
                  style={{
                    marginBottom: 0,
                    marginTop: '0.65rem',
                    width: '100%',
                    padding: '0.62rem 1rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <ArrowLeft size={15} /> Volver al estado de mi suscripción
                </button>
              )}

              <p
                className="text-center text-xs m-0 mt-4 font-medium flex items-center justify-center gap-1.5"
                style={{ color: 'var(--color-text-muted)' }}
              >
                <Lock size={13} /> Pago 100% seguro y cifrado. Activación inmediata.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
