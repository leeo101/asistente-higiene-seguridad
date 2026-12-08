export type ExtinguisherRiskLevel = 'CRÍTICO' | 'ALTO' | 'MEDIO' | 'BAJO';

export interface ExtinguisherAiEvaluation {
  isOperational: boolean;
  isChargeOk: boolean;
  isManometerOk: boolean;
  isSealOk: boolean;
  isPinOk: boolean;
  isHoseOk: boolean;
  isCylinderOk: boolean;
  isSignageOk: boolean;
  isAccessOk: boolean;
  isHeightOk: boolean;
  passedCount: number;
  totalChecks: number;
  compliancePct: number;
  riskLevel: ExtinguisherRiskLevel;
  deadline: string;
  immediateAction: string;
  deficiencies: string[];
}

export function formatExtDateAr(dateStr?: string): string {
  if (!dateStr) return 'S/D';
  const trimmed = String(dateStr).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toLocaleDateString('es-AR');
}

export function normalizeExtinguisherStatus(raw: any): 'vigente' | 'por_vencer' | 'vencido' {
  if (raw?.status === 'vencido' || raw?.expirationStatus === 'vencido') return 'vencido';
  if (raw?.status === 'por_vencer' || raw?.expirationStatus === 'por_vencer') return 'por_vencer';
  return 'vigente';
}

/**
 * Evalúa integralmente la aptitud operativa de un extintor según IRAM 3517-2 y Dec. 351/79 Cap. 18.
 */
export function evaluateExtinguisherAiAptitude(raw: any): ExtinguisherAiEvaluation {
  const status = normalizeExtinguisherStatus(raw);
  const type = String(raw?.type || 'ABC').toUpperCase();

  const isChargeOk = status !== 'vencido';
  const isManometerOk =
    type === 'CO2' ||
    raw?.manometerStatus === 'no_aplica' ||
    !raw?.manometerStatus ||
    raw?.manometerStatus === 'zona_verde';
  const isSealOk = !raw?.sealStatus || raw.sealStatus === 'intacto';
  const isPinOk = !raw?.pinStatus || raw.pinStatus === 'presente';
  const isHoseOk = !raw?.hoseStatus || raw.hoseStatus === 'bueno';
  const isCylinderOk = !raw?.cylinderStatus || raw.cylinderStatus === 'optimo';
  const isSignageOk = !raw?.signageStatus || raw.signageStatus === 'conforme';
  const isAccessOk = !raw?.accessStatus || raw.accessStatus === 'libre';
  const isHeightOk = !raw?.heightStatus || raw.heightStatus === 'conforme';

  const checks = [
    isManometerOk,
    isChargeOk,
    isSealOk,
    isPinOk,
    isHoseOk,
    isCylinderOk,
    isSignageOk,
    isAccessOk && isHeightOk,
  ];
  const passedCount = checks.filter(Boolean).length;
  const totalChecks = checks.length;
  const compliancePct = Math.round((passedCount / totalChecks) * 100);

  const deficiencies: string[] = [];
  if (!isManometerOk) {
    deficiencies.push(
      raw?.manometerStatus === 'sobrepresionado'
        ? 'Manómetro sobrepresionado (verificar válvula y presión)'
        : 'Manómetro en zona roja / descargado (sin presión operativa)'
    );
  }
  if (!isChargeOk) {
    deficiencies.push(`Carga anual vencida (Vto: ${formatExtDateAr(raw?.nextCheck || raw?.expirationDate)})`);
  }
  if (!isSealOk) deficiencies.push('Precinto plástico de seguridad dañado o ausente');
  if (!isPinOk) deficiencies.push('Pasador metálico de seguridad ausente');
  if (!isHoseOk) deficiencies.push('Manguera/tobera con fisuras u obstrucción');
  if (!isCylinderOk) deficiencies.push('Cilindro con corrosión o abolladura (evaluar baja/PH)');
  if (!isSignageOk) deficiencies.push('Chapa baliza IRAM 10005 faltante o deteriorada');
  if (!isAccessOk || !isHeightOk) deficiencies.push('Acceso obstruido o altura de montaje fuera de norma (1.20–1.50 m)');

  const isOperational = isChargeOk && isManometerOk && isHoseOk && isPinOk && isCylinderOk;

  let riskLevel: ExtinguisherRiskLevel = 'BAJO';
  let deadline = 'Control mensual (30 días)';
  let immediateAction =
    'Mantener el extintor en su soporte reglamentario (1.20–1.50 m), despejado en un radio de 1.00 m y continuar el control visual mensual IRAM 3517-2.';

  if (!isManometerOk || !isCylinderOk || (!isChargeOk && (!isPinOk || !isHoseOk))) {
    riskLevel = 'CRÍTICO';
    deadline = 'Inmediato (< 24 hs)';
    immediateAction =
      'Retirar de servicio de inmediato, colocar extintor sustituto de igual o mayor potencial en el sector y enviar a taller habilitado IRAM 3517-2.';
  } else if (!isOperational) {
    riskLevel = 'ALTO';
    deadline = 'Urgente (48–72 hs)';
    immediateAction =
      'Gestionar recarga anual / mantenimiento correctivo con taller habilitado y garantizar cobertura de protección contra incendios en el sector.';
  } else if (deficiencies.length > 0 || status === 'por_vencer') {
    riskLevel = 'MEDIO';
    deadline = 'Corto plazo (7 días)';
    immediateAction =
      'Regularizar observaciones de señalización, acceso libre, precinto o programar recarga preventiva antes del vencimiento del marbete.';
  }

  return {
    isOperational,
    isChargeOk,
    isManometerOk,
    isSealOk,
    isPinOk,
    isHoseOk,
    isCylinderOk,
    isSignageOk,
    isAccessOk,
    isHeightOk,
    passedCount,
    totalChecks,
    compliancePct,
    riskLevel,
    deadline,
    immediateAction,
    deficiencies,
  };
}

/**
 * Construye una acción correctiva (CAPA) para `ehs_capa_db` desde una inspección de Extintor IA con desvíos.
 */
export function buildExtinguisherAiCapaPayload(item: any, companyName?: string) {
  const evalRes = evaluateExtinguisherAiAptitude(item);
  const now = new Date();
  const daysToAdd =
    evalRes.riskLevel === 'CRÍTICO' ? 1 : evalRes.riskLevel === 'ALTO' ? 3 : 7;
  const due = new Date(now.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

  const extId = item?.extinguisherNumber || `EXT-${String(item?.id || '').slice(-5)}`;
  const loc = item?.location || 'Sector Operativo';
  const detail =
    evalRes.deficiencies.length > 0
      ? evalRes.deficiencies.join(' | ')
      : 'Requiere recarga preventiva / verificación IRAM 3517-2';

  return {
    id: `capa-extai-${Date.now()}`,
    title: `Extintor ${extId} (${item?.type || 'ABC'}) — ${evalRes.riskLevel} en ${loc}`,
    description: `Inspección IA de Matafuego ${extId} (${loc}) con cumplimiento ${evalRes.compliancePct}%. Desvíos: ${detail}. Acción inmediata: ${evalRes.immediateAction}`,
    origin: 'Extintor IA (IRAM 3517-2 / Dec. 351/79 Cap. 18)',
    sourceModule: 'extinguisher_ai',
    sourceId: String(item?.id || ''),
    companyName: companyName || item?.company || '',
    sector: loc,
    priority: evalRes.riskLevel === 'CRÍTICO' || evalRes.riskLevel === 'ALTO' ? 'alta' : 'media',
    severity: evalRes.riskLevel === 'CRÍTICO' ? 'critica' : evalRes.riskLevel === 'ALTO' ? 'alta' : 'media',
    status: 'abierta',
    responsible: item?.inspectorName || 'Responsable de Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
