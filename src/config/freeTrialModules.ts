/**
 * freeTrialModules.ts
 * Define los 4 módulos de mayor uso habilitados para que nuevos visitantes y usuarios Free
 * puedan ingresar sin publicidad, recorrer y completar formularios reales.
 *
 * Reglas de retención:
 * - Cero funciones de IA en estos módulos para usuarios no-PRO (protege costos de Gemini API).
 * - Al intentar imprimir o exportar PDF, se bloquea y redirige al Paywall / suscripción PRO.
 */

export const FREE_TRIAL_MODULE_PATHS = [
  '/ats',
  '/ppe-tracker',
  '/extintores',
  '/checklists',
] as const;

export const FREE_TRIAL_ALLOWED_PREFIXES = [
  '/ats',
  '/ppe-tracker',
  '/extintores',
  '/checklists',
  '/create-inspection',
  '/checklist',
  '/observation',
  '/photos',
] as const;

export function isFreeTrialModule(path: string): boolean {
  const normalized = path.replace(/\/+$/, '') || '/';
  return FREE_TRIAL_ALLOWED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}
