/**
 * Evaluación auxiliar de cuentas PRO/Admin en cliente.
 * SEGURIDAD: No se almacenan emails de clientes ni administradores en el bundle JS público.
 * El estado PRO y los permisos de administrador se validan exclusivamente mediante
 * Firebase Auth Custom Claims y Firestore (Admin SDK) en el servidor.
 */

export interface ProAccountRule {
  email: string;
  type: 'admin' | 'permanent_pro' | 'monthly';
  expiry?: number;
  note?: string;
}

export const AUTHORIZED_PRO_REGISTRY: ProAccountRule[] = [];

export interface EvaluationResult {
  isPro: boolean;
  isAdmin: boolean;
  expiry: number | null;
}

export function evaluateProAccess(_email?: string | null): EvaluationResult {
  return { isPro: false, isAdmin: false, expiry: null };
}
