export interface ExpirationStatus {
  text: 'Vencido' | 'Por vencer' | 'Vigente' | 'Sin Datos';
  color: string;
  bg: string;
  border: string;
  expirationDate: string | null;
  diffDays: number | null;
}

export interface LifespanStatus {
  text: 'DAR DE BAJA (Vida útil cumplida)' | 'Por vencer vida útil' | 'Vigente' | 'Sin Datos';
  shortText: 'DAR DE BAJA' | 'Por vencer' | 'Vigente' | 'Sin Datos';
  color: string;
  bg: string;
  border: string;
  expirationDate: string | null;
  maxYears: number;
}

function parseDateSafe(dateStr: unknown): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (!s) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Evaluates a direct expiration date (vencimientoRecarga or vencimientoPH)
 * against referenceDate without erroneously adding +1 or +5 years.
 */
export function evaluateExtinguisherExpiration(
  expirationDateStr: unknown,
  referenceDate: Date = new Date()
): ExpirationStatus {
  const d = parseDateSafe(expirationDateStr);
  if (!d) {
    return {
      text: 'Sin Datos',
      color: '#64748b',
      bg: '#f1f5f9',
      border: '#cbd5e1',
      expirationDate: null,
      diffDays: null,
    };
  }

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((d.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
  const formatted = d.toLocaleDateString('es-AR');

  if (diffDays < 0) {
    return {
      text: 'Vencido',
      color: '#dc2626',
      bg: '#fef2f2',
      border: '#fecdd3',
      expirationDate: formatted,
      diffDays,
    };
  }
  if (diffDays <= 30) {
    return {
      text: 'Por vencer',
      color: '#d97706',
      bg: '#fffbeb',
      border: '#fde68a',
      expirationDate: formatted,
      diffDays,
    };
  }
  return {
    text: 'Vigente',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    expirationDate: formatted,
    diffDays,
  };
}

/**
 * Evaluates cylinder lifespan per IRAM 3517-2:
 * 30 years for seamless CO2 cylinders, 20 years for carbon steel / other agents.
 */
export function evaluateExtinguisherLifespan(
  fechaFab: unknown,
  tipo?: string,
  referenceDate: Date = new Date()
): LifespanStatus {
  const isCO2 = Boolean(tipo && /co2|co₂|anh[ií]drido/i.test(tipo));
  const maxYears = isCO2 ? 30 : 20;
  const d = parseDateSafe(fechaFab);

  if (!d) {
    return {
      text: 'Sin Datos',
      shortText: 'Sin Datos',
      color: '#64748b',
      bg: '#f1f5f9',
      border: '#cbd5e1',
      expirationDate: null,
      maxYears,
    };
  }

  const limitDate = new Date(d.getFullYear() + maxYears, d.getMonth(), d.getDate(), 12, 0, 0);
  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((limitDate.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));
  const formatted = limitDate.toLocaleDateString('es-AR');

  if (diffDays < 0) {
    return {
      text: 'DAR DE BAJA (Vida útil cumplida)',
      shortText: 'DAR DE BAJA',
      color: '#dc2626',
      bg: '#fef2f2',
      border: '#fecdd3',
      expirationDate: formatted,
      maxYears,
    };
  }
  if (diffDays <= 180) {
    return {
      text: 'Por vencer vida útil',
      shortText: 'Por vencer',
      color: '#d97706',
      bg: '#fffbeb',
      border: '#fde68a',
      expirationDate: formatted,
      maxYears,
    };
  }
  return {
    text: 'Vigente',
    shortText: 'Vigente',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    expirationDate: formatted,
    maxYears,
  };
}

export function getExtinguisherCategory(
  ext: any,
  referenceDate: Date = new Date()
): 'vencidos' | 'porVencer' | 'sinDatos' | 'operativos' {
  const carga = evaluateExtinguisherExpiration(ext?.vencimientoRecarga || ext?.ultimaCarga, referenceDate);
  const ph = evaluateExtinguisherExpiration(ext?.vencimientoPH || ext?.ultimaPH, referenceDate);
  const vida = evaluateExtinguisherLifespan(ext?.fechaFabricacion, ext?.tipo, referenceDate);

  if (vida.shortText === 'DAR DE BAJA' || carga.text === 'Vencido' || ph.text === 'Vencido') {
    return 'vencidos';
  }
  if (carga.text === 'Sin Datos' || ph.text === 'Sin Datos') {
    return 'sinDatos';
  }
  if (vida.shortText === 'Por vencer' || carga.text === 'Por vencer' || ph.text === 'Por vencer') {
    return 'porVencer';
  }
  return 'operativos';
}

export function filterExtinguishersByCompany(
  items: any[],
  activeCompany?: { id?: string; name?: string } | null
): any[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((ext) => {
    if (!ext) return false;
    if (targetId && ext.companyId) return String(ext.companyId) === targetId;
    const comp = String(ext.empresa || ext.companyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function buildExtinguishersCapaPayload(
  expiredItems: any[],
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const list = Array.isArray(expiredItems) ? expiredItems : [];
  const due = new Date(referenceDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  const codes = list
    .slice(0, 12)
    .map((e) => `#${e.numero || e.id} (${e.ubicacion || 'Planta'})`)
    .join(', ');

  return {
    id: `capa-ext-${Date.now()}`,
    title: `Recarga / Reposición de ${list.length} Extintor(es) Vencido(s) — IRAM 3517-2`,
    description: `Se detectaron ${list.length} extintor(es) con recarga, prueba hidráulica o vida útil vencida según Dec. 351/79 Cap. 18 e IRAM 3517-2: ${codes}${list.length > 12 ? ` y ${list.length - 12} más` : ''}.`,
    origin: 'Control de Matafuegos (IRAM 3517-2)',
    sourceModule: 'extintores',
    sourceId: String(list[0]?.id || 'inventory'),
    companyName: companyName || list[0]?.empresa || '',
    sector: list[0]?.ubicacion || 'Planta / Protección Contra Incendios',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: 'Responsable de Higiene y Seguridad / Mantenimiento',
    createdAt: referenceDate.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
