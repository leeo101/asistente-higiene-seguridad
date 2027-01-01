import type {
  FireLoadEvaluationMetrics,
  FireMaterialItem,
  FireRiskLevel,
  FireVentilationType,
} from '../types/fireload';

export interface FireSectorPreset {
  id: string;
  label: string;
  shortLabel: string;
  actividadGrupo: string;
  actividadResumen: string;
  riesgo: FireRiskLevel;
  ventilacion: FireVentilationType;
  superficieSugerida: number;
  materiales: FireMaterialItem[];
}

export const FIRE_SECTOR_PRESETS: FireSectorPreset[] = [
  {
    id: 'oficina_admin',
    label: 'Oficina Administrativa',
    shortLabel: 'Oficinas',
    actividadGrupo: 'comercial',
    actividadResumen: 'Oficinas administrativas y archivo documental',
    riesgo: 'R3',
    ventilacion: 'natural',
    superficieSugerida: 120,
    materiales: [
      { nombre: 'Madera (General)', peso: 450, poderCalorifico: 4400 },
      { nombre: 'Papel y Cartón', peso: 350, poderCalorifico: 4000 },
      { nombre: 'Plástico (PVC)', peso: 80, poderCalorifico: 4500 },
      { nombre: 'Cables Eléctricos (Aislamiento Plástico)', peso: 45, poderCalorifico: 4800 },
    ],
  },
  {
    id: 'deposito_carton',
    label: 'Depósito de Cartón y Embalaje',
    shortLabel: 'Depósito Cartón',
    actividadGrupo: 'industrial',
    actividadResumen: 'Almacenamiento de mercaderías en pallets y cajas de cartón',
    riesgo: 'R3',
    ventilacion: 'natural',
    superficieSugerida: 300,
    materiales: [
      { nombre: 'Pallets de Madera', peso: 1800, poderCalorifico: 4400 },
      { nombre: 'Papel y Cartón', peso: 2200, poderCalorifico: 4000 },
      { nombre: 'Plástico (Polietileno)', peso: 320, poderCalorifico: 11000 },
    ],
  },
  {
    id: 'taller_mecanico',
    label: 'Taller Mecánico / Pintura',
    shortLabel: 'Taller Mecánico',
    actividadGrupo: 'industrial',
    actividadResumen: 'Mantenimiento mecánico, lubricación y pintura de piezas',
    riesgo: 'R3',
    ventilacion: 'natural',
    superficieSugerida: 200,
    materiales: [
      { nombre: 'Aceites Minerales / Lubricantes', peso: 220, poderCalorifico: 10000 },
      { nombre: 'Pinturas / Lacas', peso: 120, poderCalorifico: 6000 },
      { nombre: 'Caucho / Goma', peso: 180, poderCalorifico: 8000 },
      { nombre: 'Madera (General)', peso: 250, poderCalorifico: 4400 },
    ],
  },
  {
    id: 'deposito_inflamables',
    label: 'Depósito de Inflamables / Solventes',
    shortLabel: 'Inflamables',
    actividadGrupo: 'industrial',
    actividadResumen: 'Acopio controlado de líquidos inflamables, solventes y combustibles',
    riesgo: 'R2',
    ventilacion: 'natural',
    superficieSugerida: 80,
    materiales: [
      { nombre: 'Alcohol Etílico', peso: 180, poderCalorifico: 6400 },
      { nombre: 'Pinturas / Lacas', peso: 250, poderCalorifico: 6000 },
      { nombre: 'Gasoil / Diesel', peso: 200, poderCalorifico: 10200 },
      { nombre: 'Plástico (Polietileno)', peso: 90, poderCalorifico: 11000 },
    ],
  },
  {
    id: 'comercio_minorista',
    label: 'Comercio Minorista / Salón de Ventas',
    shortLabel: 'Comercio',
    actividadGrupo: 'comercial',
    actividadResumen: 'Salón comercial con exhibición de mercadería y depósito auxiliar',
    riesgo: 'R3',
    ventilacion: 'natural',
    superficieSugerida: 160,
    materiales: [
      { nombre: 'Papel y Cartón', peso: 420, poderCalorifico: 4000 },
      { nombre: 'Textil (Algodón)', peso: 300, poderCalorifico: 4000 },
      { nombre: 'Madera (General)', peso: 500, poderCalorifico: 4400 },
      { nombre: 'Plástico (Polietileno)', peso: 120, poderCalorifico: 11000 },
    ],
  },
];

export interface ExtinguisherCoverageItem {
  numero: string;
  tipo: string;
  ubicacion: string;
  vencido: boolean;
  motivo?: string;
}

export interface ExtinguisherCoverageResult {
  scope: 'sector' | 'empresa' | 'none';
  totalMatched: number;
  operativos: number;
  vencidos: number;
  exigidos: number;
  deficit: number;
  cumple: boolean;
  status: 'cumple' | 'deficit' | 'vencidos' | 'sin_inventario';
  matchedItems: ExtinguisherCoverageItem[];
}

function normalizeText(value?: string | null): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isDateExpired(dateStr: string | undefined | null, todayIso: string): boolean {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  if (!trimmed) return false;
  // Support YYYY-MM-DD or ISO timestamps
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    return isoMatch[1] < todayIso;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) < todayIso;
}

function isOutOfServiceState(estado?: string | null): boolean {
  const norm = normalizeText(estado);
  if (!norm) return false;
  return (
    norm.includes('fuera de servicio') ||
    norm.includes('descargado') ||
    norm.includes('vencido') ||
    norm.includes('baja') ||
    norm.includes('dañado') ||
    norm.includes('danado') ||
    norm.includes('inoperativo')
  );
}

/**
 * Cruza la dotación mínima exigida por Dec. 351/79 Anexo VII contra el inventario
 * real de extintores (`extinguishers_inventory`).
 */
export function evaluateExtinguisherCoverage(params: {
  extinguishers: any[];
  minRequired: number;
  sector?: string;
  empresa?: string;
  today?: string;
}): ExtinguisherCoverageResult {
  const { extinguishers, minRequired, sector, empresa } = params;
  const todayIso = (params.today || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const exigidos = Math.max(1, Number(minRequired) || 2);

  if (!Array.isArray(extinguishers) || extinguishers.length === 0) {
    return {
      scope: 'none',
      totalMatched: 0,
      operativos: 0,
      vencidos: 0,
      exigidos,
      deficit: exigidos,
      cumple: false,
      status: 'sin_inventario',
      matchedItems: [],
    };
  }

  const normEmpresa = normalizeText(empresa);
  const normSector = normalizeText(sector);

  // Filtrar por empresa si ambos tienen dato
  const companyFiltered = extinguishers.filter((ext) => {
    const extEmp = normalizeText(ext?.empresa);
    if (!normEmpresa || !extEmp) return true;
    return extEmp.includes(normEmpresa) || normEmpresa.includes(extEmp);
  });

  let scope: 'sector' | 'empresa' | 'none' = 'none';
  let matched: any[] = [];

  if (normSector) {
    const sectorTokens = normSector.split(/\s+/).filter((t) => t.length >= 3);
    const bySector = companyFiltered.filter((ext) => {
      const extUb = normalizeText(ext?.ubicacion || ext?.sector);
      if (!extUb) return false;
      if (extUb.includes(normSector) || normSector.includes(extUb)) return true;
      return sectorTokens.length > 0 && sectorTokens.some((tok) => extUb.includes(tok));
    });

    if (bySector.length > 0) {
      matched = bySector;
      scope = 'sector';
    } else if (companyFiltered.length > 0 && normEmpresa) {
      // No hubo match exacto por sector, pero hay extintores en la empresa
      matched = [];
      scope = 'sector';
    }
  } else if (companyFiltered.length > 0) {
    matched = companyFiltered;
    scope = 'empresa';
  }

  let operativos = 0;
  let vencidos = 0;

  const matchedItems: ExtinguisherCoverageItem[] = matched.map((ext) => {
    const recargaVencida = isDateExpired(ext?.vencimientoRecarga, todayIso);
    const phVencida = isDateExpired(ext?.vencimientoPH, todayIso);
    const estadoInoperativo = isOutOfServiceState(ext?.estadoFisico);
    const vencido = recargaVencida || phVencida || estadoInoperativo;

    const motivos: string[] = [];
    if (recargaVencida) motivos.push('Recarga vencida');
    if (phVencida) motivos.push('PH vencida');
    if (estadoInoperativo) motivos.push(String(ext?.estadoFisico || 'Inoperativo'));

    if (vencido) {
      vencidos += 1;
    } else {
      operativos += 1;
    }

    return {
      numero: String(ext?.numero || ext?.numeroSerie || 'S/N'),
      tipo: String(ext?.tipo || 'ABC'),
      ubicacion: String(ext?.ubicacion || ext?.sector || 'Sin ubicación'),
      vencido,
      motivo: motivos.length > 0 ? motivos.join(' / ') : undefined,
    };
  });

  const deficit = Math.max(0, exigidos - operativos);
  const cumple = operativos >= exigidos && vencidos === 0;

  let status: ExtinguisherCoverageResult['status'] = 'cumple';
  if (matched.length === 0 && scope === 'none') {
    status = 'sin_inventario';
  } else if (deficit > 0) {
    status = 'deficit';
  } else if (vencidos > 0) {
    status = 'vencidos';
  }

  return {
    scope,
    totalMatched: matched.length,
    operativos,
    vencidos,
    exigidos,
    deficit,
    cumple,
    status,
    matchedItems,
  };
}

export interface FireLoadValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateFireLoadForm(formData: {
  sector?: string;
  superficie?: number | string;
  materiales?: FireMaterialItem[];
}): FireLoadValidationResult {
  const errors: string[] = [];

  if (!formData.sector || !String(formData.sector).trim()) {
    errors.push('Debe indicar el nombre del sector de incendio.');
  }

  const sup = Number(formData.superficie);
  if (!Number.isFinite(sup) || sup <= 0) {
    errors.push('La superficie del sector debe ser mayor a 0 m².');
  }

  const mats = Array.isArray(formData.materiales) ? formData.materiales : [];
  const validMats = mats.filter(
    (m) => m && String(m.nombre || '').trim().length > 0 && Number(m.peso) > 0
  );
  if (validMats.length === 0) {
    errors.push('Debe cargar al menos un material combustible con peso mayor a 0 kg.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function cloneFireLoadForNewSector<T extends Record<string, any>>(
  study: T,
  todayIso: string = new Date().toISOString().slice(0, 10)
): Record<string, any> {
  const clonedMaterials = Array.isArray(study.materiales)
    ? study.materiales.map((m: FireMaterialItem) => ({
        nombre: m.nombre,
        peso: m.peso,
        poderCalorifico: m.poderCalorifico,
      }))
    : [];

  return {
    ...study,
    id: '',
    fecha: todayIso,
    sector: study.sector ? `${study.sector} (Nuevo Sector)` : '',
    conclusion: '',
    operatorSignature: '',
    supervisorSignature: '',
    materiales: clonedMaterials,
    createdAt: undefined,
    updatedAt: undefined,
  };
}

export interface FireConditionSummary {
  categoria: 'Situación' | 'Construcción' | 'Extinción';
  codigo: string;
  requisito: string;
  obligatoria: boolean;
}

/**
 * Formatea el potencial extintor eliminando guiones vacíos como "1A/-" → "1A (Clase A)".
 */
export function formatExtinguisherPotential(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '1A (Clase A)';
  const parts = s.split('/').map((p) => p.trim());
  if (parts.length === 2) {
    const [a, b] = parts;
    const hasA = Boolean(a && a !== '-' && a !== '—' && a.toLowerCase() !== 'n/a');
    const hasB = Boolean(b && b !== '-' && b !== '—' && b.toLowerCase() !== 'n/a');
    if (hasA && hasB) return `${a} / ${b}`;
    if (hasA) return `${a} (Clase A)`;
    if (hasB) return `${b} (Clase B)`;
  }
  return s;
}

/**
 * Recomienda el agente extintor acorde a la clase de fuego real (evita CO2 para fuegos exclusivamente Clase A).
 */
export function getRecommendedExtinguishingAgent(
  riesgo: FireRiskLevel = 'R4',
  materiales: FireMaterialItem[] = []
): string {
  const names = (Array.isArray(materiales) ? materiales : [])
    .map((m) => normalizeText(m?.nombre))
    .join(' ');
  const hasClassB =
    riesgo === 'R1' ||
    riesgo === 'R2' ||
    /aceite|lubricante|pintura|laca|alcohol|gasoil|diesel|nafta|solvente|inflamable|combustible|hidrocarburo|thinner|kerosene|grasa/.test(names);
  const hasElectrical = /cable|electric|tablero|transformador|servidor|electron/.test(names);

  if (hasClassB && hasElectrical) {
    return 'Polvo Químico Seco (PQS) ABC / Espuma AFFF y CO₂ o HCFC para tableros eléctricos';
  }
  if (hasClassB) {
    return 'Polvo Químico Seco (PQS) ABC o Espuma AFFF (Clase A y B)';
  }
  if (hasElectrical) {
    return 'Polvo Químico Seco (PQS) ABC (y CO₂ o HCFC exclusivamente en riesgo eléctrico)';
  }
  return 'Polvo Químico Seco (PQS) ABC o Agua bajo presión (Clase A)';
}

/**
 * Resume las condiciones específicas de Situación (S), Construcción (C) y Extinción (E)
 * según Decreto 351/79 Anexo VII para presentar en la Memoria Técnica y el PDF.
 */
export function buildFireLoadConditionsSummary(
  metrics: Partial<FireLoadEvaluationMetrics>,
  riesgo: FireRiskLevel = 'R4'
): FireConditionSummary[] {
  const rf = metrics.resistenciaFuegoRequerida || 'F60';
  const reqHidrantes = !!metrics.requiereRedHidrantes;
  const reqRociadores = !!metrics.requiereRociadoresAutomaticos;
  const highRisk = riesgo === 'R1' || riesgo === 'R2';
  const minExt = metrics.minExtintores ?? 2;
  const extLabel = `${minExt.toLocaleString('es-AR')} ${minExt === 1 ? 'extintor' : 'extintores'}`;
  const cleanPot = formatExtinguisherPotential(metrics.potencialExtintorNominal);

  return [
    {
      categoria: 'Situación',
      codigo: highRisk ? 'S1 / S2' : 'S2',
      requisito: highRisk
        ? 'Aislamiento perimetral y muro perimetral ciego reglamentario por riesgo de explosión/inflamables.'
        : 'Accesibilidad garantizada para vehículos de bomberos y retiro reglamentario en predio.',
      obligatoria: true,
    },
    {
      categoria: 'Construcción',
      codigo: `C1 (${rf})`,
      requisito: `Muros cortafuego, estructuras portantes y cerramientos con resistencia mínima ${rf} y puertas cortafuego con cierre automático.`,
      obligatoria: true,
    },
    {
      categoria: 'Extinción',
      codigo: 'Art. 176 Cap. 18 / IRAM 3517-2',
      requisito: `Dotación mínima de ${extLabel} (${cleanPot}) a máx. ${metrics.distanciaMaximaRecorridoMetros ?? 20} m de recorrido.`,
      obligatoria: true,
    },
    {
      categoria: 'Extinción',
      codigo: 'E1 / E4 (Servicio de Agua)',
      requisito: reqHidrantes
        ? 'EXIGIDA: Servicio de agua contra incendios (red fija de hidrantes presurizada con reserva exclusiva y motobomba, Anexo VII).'
        : 'No exigida reglamentariamente para la superficie y riesgo evaluados.',
      obligatoria: reqHidrantes,
    },
    {
      categoria: 'Extinción',
      codigo: 'Rociadores Automáticos (Anexo VII / NFPA 13)',
      requisito: reqRociadores
        ? 'EXIGIDA: Instalación fija de rociadores automáticos de agua (Sprinklers) bajo normas IRAM / NFPA 13.'
        : 'No exigida reglamentariamente para la carga de fuego evaluada.',
      obligatoria: reqRociadores,
    },
  ];
}

export function buildFireLoadCapaPayload(params: {
  empresa: string;
  sector: string;
  metrics: FireLoadEvaluationMetrics;
  coverage: ExtinguisherCoverageResult;
  responsible?: string;
}): Record<string, any> {
  const { empresa, sector, metrics, coverage, responsible } = params;
  const issues: string[] = [];

  if (coverage.deficit > 0) {
    issues.push(
      `Déficit de ${coverage.deficit} extintor(es) operativo(s) en el sector (Exigidos: ${coverage.exigidos} de potencial ${metrics.potencialExtintorNominal}, Instalados vigentes: ${coverage.operativos}).`
    );
  }
  if (coverage.vencidos > 0) {
    issues.push(
      `${coverage.vencidos} extintor(es) con recarga/PH vencida o fuera de servicio en el sector.`
    );
  }
  if (metrics.requiereRedHidrantes) {
    issues.push('Condición E1 exigida: verificar/adecuar Red de Hidrantes presurizada.');
  }
  if (metrics.requiereRociadoresAutomaticos) {
    issues.push('Condición E2 exigida: verificar/adecuar sistema de rociadores automáticos.');
  }

  const now = new Date();
  const dueDate = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return {
    id: `CAPA-CF-${Date.now()}`,
    title: `Adecuación Protección contra Incendio — ${sector || 'Sector'}`,
    description:
      issues.join(' ') ||
      `Cumplir dotación mínima de ${metrics.minExtintores} extintores (${metrics.potencialExtintorNominal}) según Carga de Fuego (${metrics.cargaFuegoKgM2} kg/m²).`,
    source: 'Carga de Fuego (Dec. 351/79 Anexo VII)',
    capaType: 'corrective',
    priority: coverage.deficit > 0 || metrics.requiereRedHidrantes ? 'high' : 'medium',
    status: 'open',
    company: empresa || 'Empresa',
    sector: sector || 'General',
    responsible: responsible || 'Responsable de Mantenimiento / H&S',
    dueDate,
    normativeRef: 'Decreto 351/79 Anexo VII — IRAM 3517-2',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}
