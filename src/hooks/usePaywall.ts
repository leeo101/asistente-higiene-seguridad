import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { evaluateProAccess } from '../config/proAccountsRegistry';

// Caché en memoria por UID para evitar race conditions, pantallas en blanco y
// llamadas repetitivas con forceRefresh=true a Firebase Auth al navegar entre módulos.
interface CachedClaims {
  uid: string;
  isPro: boolean;
  isAdmin: boolean;
  proExpiry: number;
}
let claimsCache: CachedClaims | null = null;

/**
 * Hook de gestión de acceso PRO y Administración.
 * Valida JWT Custom Claims + fecha real de vencimiento (proExpiry / Firestore subscriptionData)
 * para garantizar activación instantánea y corte automático al finalizar el mes.
 */
export function usePaywall() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncPulse } = useSync();
  const [internalPulse, setInternalPulse] = useState(0);

  const cachedForUser = currentUser && claimsCache?.uid === currentUser.uid ? claimsCache : null;
  const [isProClaim, setIsProClaim] = useState<boolean>(cachedForUser?.isPro ?? false);
  const [claimExpiry, setClaimExpiry] = useState<number>(cachedForUser?.proExpiry ?? 0);
  const [isAdminClaim, setIsAdminClaim] = useState<boolean>(cachedForUser?.isAdmin ?? false);
  const [loadingClaims, setLoadingClaims] = useState<boolean>(Boolean(currentUser) && !cachedForUser);

  // 1. Verificar isPro, proExpiry e isAdmin vía JWT Custom Claims.
  // Usa el token cacheado por Firebase (false) en navegaciones normales para evitar
  // throttling/errores de red, y solo fuerza refresh (true) tras evento subscription-updated.
  useEffect(() => {
    let cancelled = false;
    if (currentUser) {
      const hasCache = claimsCache?.uid === currentUser.uid;
      if (!hasCache) setLoadingClaims(true);

      const shouldForceRefresh = internalPulse > 0;
      currentUser.getIdTokenResult(shouldForceRefresh)
        .catch(() => currentUser.getIdTokenResult(false))
        .then((idTokenResult) => {
          if (cancelled) return;
          const next: CachedClaims = {
            uid: currentUser.uid,
            isPro: !!idTokenResult.claims.isPro,
            isAdmin: !!idTokenResult.claims.isAdmin,
            proExpiry: Number(idTokenResult.claims.proExpiry || 0)
          };
          claimsCache = next;
          setIsProClaim(next.isPro);
          setClaimExpiry(next.proExpiry);
          setIsAdminClaim(next.isAdmin);
        })
        .catch((err) => {
          console.error('[Paywall] Error al verificar claims del token:', err);
        })
        .finally(() => {
          if (!cancelled) setLoadingClaims(false);
        });
    } else {
      claimsCache = null;
      setIsProClaim(false);
      setClaimExpiry(0);
      setIsAdminClaim(false);
      setLoadingClaims(false);
    }
    return () => {
      cancelled = true;
    };
  }, [currentUser, internalPulse]);

  // Escuchar cambios en localStorage o evento directo de actualización tras pago
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (!e.key || e.key === 'subscriptionData' || e.key === 'personalData') {
        setInternalPulse(p => p + 1);
      }
    };
    const handleSubUpdated = () => setInternalPulse(p => p + 1);
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('subscription-updated', handleSubUpdated);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('subscription-updated', handleSubUpdated);
    };
  }, []);

  // 2. Comprobar email actual en el registro central blindado
  const registryEval = useMemo(() => {
    return evaluateProAccess(currentUser?.email);
  }, [currentUser]);

  // 3. Datos de suscripción sincronizados desde Firestore (users/{uid}/data/subscriptionData — solo editable por backend)
  const localSubData = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('subscriptionData') || '{}');
    } catch {
      return {};
    }
  }, [syncPulse, internalPulse]);

  // Fecha real de vencimiento consolidada
  const resolvedExpiryMs = useMemo(() => {
    if (registryEval.expiry) return registryEval.expiry;
    if (claimExpiry > 0) return claimExpiry;
    const parsedLocal = parseInt(String(localSubData.expiry || '0'), 10);
    return Number.isFinite(parsedLocal) && parsedLocal > 0 ? parsedLocal : 0;
  }, [registryEval, claimExpiry, localSubData]);

  // ¿La suscripción mensual ya venció?
  const isSubscriptionDateExpired = useMemo(() => {
    if (isAdminClaim || registryEval.isAdmin) return false;
    if (registryEval.isPro && !registryEval.expiry) return false; // PRO vitalicio
    if (localSubData.status === 'expired' || localSubData.status === 'cancelled') return true;
    if (resolvedExpiryMs > 0 && resolvedExpiryMs <= Date.now()) return true;
    return false;
  }, [isAdminClaim, registryEval, localSubData, resolvedExpiryMs, syncPulse, internalPulse]);

  // Respaldo con subscriptionData sincronizado desde Firestore (solo editable por Admin SDK)
  // para que cuentas PRO/Admin activas no queden bloqueadas si falla el refresh del JWT.
  const hasActiveLocalSub = useMemo(() => {
    if (!currentUser) return false;
    if (localSubData.status !== 'active') return false;
    if (localSubData.provider === 'admin' || localSubData.provider === 'authorized_pro') return true;
    const parsedExp = parseInt(String(localSubData.expiry || '0'), 10);
    return Number.isFinite(parsedExp) && parsedExp > Date.now();
  }, [currentUser, localSubData]);

  // Roles consolidados: el acceso PRO se corta automáticamente si pasó la fecha de vencimiento
  const isAdmin = isAdminClaim || registryEval.isAdmin || localSubData.provider === 'admin';
  const isPro =
    isAdmin ||
    (registryEval.isPro && !isSubscriptionDateExpired) ||
    (isProClaim && !isSubscriptionDateExpired) ||
    (hasActiveLocalSub && !isSubscriptionDateExpired);

  // Auto-reparación de localStorage solo para cuentas del registro blindado
  useEffect(() => {
    if (currentUser && registryEval.isPro && !isSubscriptionDateExpired) {
      try {
        const expiryToSave = registryEval.expiry || (Date.now() + 365 * 24 * 60 * 60 * 1000);
        localStorage.setItem('subscriptionData', JSON.stringify({
          status: 'active',
          expiry: expiryToSave.toString(),
          provider: registryEval.isAdmin ? 'admin' : 'authorized_pro'
        }));
      } catch (e) {
        console.error('Error al guardar datos de suscripción autorizada:', e);
      }
    }
  }, [currentUser, registryEval, isSubscriptionDateExpired]);

  const daysRemaining = useMemo(() => {
    if (!isPro) return 0;
    if (isAdmin || (registryEval.isPro && !registryEval.expiry)) return Infinity;
    if (!resolvedExpiryMs) return 30;
    return Math.max(0, Math.ceil((resolvedExpiryMs - Date.now()) / (1000 * 60 * 60 * 24)));
  }, [isAdmin, isPro, registryEval, resolvedExpiryMs, syncPulse, internalPulse]);

  const expiryDate = useMemo(() => {
    if (isAdmin || (registryEval.isPro && !registryEval.expiry)) return null;
    return resolvedExpiryMs ? new Date(resolvedExpiryMs) : null;
  }, [isAdmin, registryEval, resolvedExpiryMs]);

  const isExpiringSoon = useMemo(() => {
    if (isAdmin || !isPro || (registryEval.isPro && !registryEval.expiry)) return false;
    return daysRemaining > 0 && daysRemaining <= 7;
  }, [isAdmin, isPro, registryEval, daysRemaining]);

  // Distinguir usuario que TUVO PRO y se le venció vs. usuario gratuito nuevo
  const isExpired = useMemo(() => {
    if (isAdmin || (registryEval.isPro && !registryEval.expiry)) return false;
    return isSubscriptionDateExpired && !isPro;
  }, [isAdmin, registryEval, isSubscriptionDateExpired, isPro]);

  const status = isPro ? 'active' : isExpired ? 'expired' : 'none';
  const isActive = isPro;

  const requirePro = (action: (() => void) | (() => Promise<void>), reason: 'print' | 'ai' | 'module' = 'module') => {
    if (!isPro) {
      const event = new CustomEvent('show-paywall', { detail: { reason } });
      window.dispatchEvent(event);
      return;
    }
    if (!currentUser) {
      navigate('/login');
      return;
    }
    if (typeof action === 'function') action();
  };

  return {
    requirePro,
    isPro,
    isAdmin,
    daysRemaining,
    isExpiringSoon,
    isExpired,
    expiryDate,
    status,
    isActive,
    loading: loadingClaims
  };
}
