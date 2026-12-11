import type { GroundingProtocol } from '../types/grounding';
import type { GroundingAuditSummary } from './srtProtocols';

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr).trim());
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getLocalTodayIso(referenceDate: Date = new Date()): string {
  const y = referenceDate.getFullYear();
  const m = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const d = String(referenceDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalDatePlusOneYear(
  baseDateStr?: string,
  referenceDate: Date = new Date()
): string {
  const base = parseLocalMidday(baseDateStr) || new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const next = new Date(base.getFullYear() + 1, base.getMonth(), base.getDate(), 12, 0, 0);
  return getLocalTodayIso(next);
}

export function formatGroundingLocalDate(dateStr?: string): string {
  if (!dateStr) return '-';
  const d = parseLocalMidday(dateStr);
  if (!d) return String(dateStr);
  return d.toLocaleDateString('es-AR');
}

export interface GroundingValidityStatus {
  status: 'expired' | 'expiring' | 'valid' | 'unknown';
  daysRemaining: number | null;
}

/**
 * Evalúa vigencia anual del Protocolo de Puesta a Tierra (Res. SRT 900/15 Art. 3°)
 * sin desfase horario UTC-3.
 */
export function evaluateGroundingValidity(
  fechaVencimiento?: string,
  referenceDate: Date = new Date()
): GroundingValidityStatus {
  const due = parseLocalMidday(fechaVencimiento);
  if (!due) return { status: 'unknown', daysRemaining: null };

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const daysRemaining = Math.round((due.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) return { status: 'expired', daysRemaining };
  if (daysRemaining <= 30) return { status: 'expiring', daysRemaining };
  return { status: 'valid', daysRemaining };
}

export function filterGroundingByCompany(
  protocols: GroundingProtocol[],
  activeCompany?: { id?: string; name?: string } | null
): GroundingProtocol[] {
  const list = Array.isArray(protocols) ? protocols : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!p) return false;
    if (p.id === 'PAT-SAMPLE-01') return true;
    if (targetId && p.companyId) return String(p.companyId) === targetId;
    const rs = String(p.razonSocial || '').trim().toLowerCase();
    return !rs || (targetName ? rs.includes(targetName) : true);
  });
}

export function buildGroundingCapaPayload(
  protocol: GroundingProtocol,
  evalData: GroundingAuditSummary,
  referenceDate: Date = new Date()
) {
  const plazoDias = Math.max(1, Number(protocol.plazoAdecuacionDias || 30));
  const due = new Date(referenceDate.getTime() + plazoDias * 24 * 60 * 60 * 1000);
  const dueIso = getLocalTodayIso(due);

  const issues: string[] = [];
  if (evalData.totalJabalinas > 0 && evalData.jabalinasConformes < evalData.totalJabalinas) {
    issues.push(
      `${evalData.totalJabalinas - evalData.jabalinasConformes}/${evalData.totalJabalinas} jabalina(s) fuera de límite (máx. ${evalData.maxResistenciaMedida} Ω)`
    );
  }
  if (evalData.totalMasas > 0 && evalData.masasConformes < evalData.totalMasas) {
    issues.push(
      `${evalData.totalMasas - evalData.masasConformes}/${evalData.totalMasas} masa(s) sin continuidad PE ≤ 1.0 Ω`
    );
  }
  if (evalData.totalDiferenciales > 0 && evalData.diferencialesConformes < evalData.totalDiferenciales) {
    issues.push(
      `${evalData.totalDiferenciales - evalData.diferencialesConformes}/${evalData.totalDiferenciales} diferencial(es) fuera de parámetro`
    );
  }
  if (evalData.tensionContactoExcedida) {
    issues.push(
      `Tensión de contacto presunta Uc = ${evalData.tensionContactoPresuntaMaxVolts} V excede límite UL = ${protocol.tensionSeguridadContacto || 50} V`
    );
  }
  if (evalData.calibracionVencida) {
    issues.push(
      `Certificado de calibración del telurímetro (${protocol.instrumentoMarca} ${protocol.instrumentoModelo}) vencido (> 12 meses)`
    );
  }

  const validity = evaluateGroundingValidity(protocol.fechaVencimiento, referenceDate);
  if (validity.status === 'expired') {
    issues.push(`Protocolo anual Res. SRT 900/15 vencido (${protocol.fechaVencimiento})`);
  }

  const isCritical =
    evalData.tensionContactoExcedida ||
    evalData.estadoInstalacion === 'Peligro Eléctrico Inminente' ||
    (evalData.totalDiferenciales > 0 && evalData.diferencialesConformes < evalData.totalDiferenciales);

  return {
    id: `capa-pat-${Date.now()}`,
    title: `Adecuación Puesta a Tierra (Res. SRT 900/15) — ${protocol.razonSocial || protocol.establecimiento || 'Establecimiento'}`,
    description: `Desvíos detectados en protocolo ${protocol.id} (${protocol.establecimiento || protocol.direccion || 'Planta'}): ${
      issues.length > 0 ? issues.join('; ') : 'Incumplimiento general de parámetros eléctricos Res. SRT 900/15'
    }.`,
    origin: 'Puesta a Tierra y Continuidad de Masas (Res. SRT 900/15)',
    sourceModule: 'grounding',
    sourceId: String(protocol.id || ''),
    companyName: protocol.razonSocial || '',
    sector: protocol.establecimiento || protocol.direccion || 'Instalación Eléctrica',
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'mayor',
    status: 'abierta',
    responsible: protocol.jefeMantenimientoNombre || protocol.profesionalNombre || 'Mantenimiento Eléctrico / HyS',
    createdAt: referenceDate.toISOString(),
    dueDate: dueIso,
  };
}
