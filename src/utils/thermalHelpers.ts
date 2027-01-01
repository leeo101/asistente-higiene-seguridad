export interface ThermalValidationInput {
  razonSocial?: string;
  puesto?: string;
  instMarca?: string;
  instModelo?: string;
  tbh?: string | number;
  tg?: string | number;
  tbs?: string | number;
  cargaSolar?: boolean;
  verifPre?: string | number;
  verifPost?: string | number;
  fechaCalibracion?: string;
  fecha?: string;
}

export interface ThermalValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  drift: number | null;
  calibrationExpired: boolean;
  calibrationMonths: number | null;
}

function parseFinite(val: unknown): number | null {
  if (val === '' || val === null || val === undefined) return null;
  const n = typeof val === 'number' ? val : parseFloat(String(val));
  return Number.isFinite(n) ? n : null;
}

function parseIsoOrDateMs(val?: string | number | Date | null): number | null {
  if (!val) return null;
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const str = String(val).trim();
  if (!str) return null;
  const isoOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (isoOnly) {
    return Date.UTC(Number(isoOnly[1]), Number(isoOnly[2]) - 1, Number(isoOnly[3]), 12, 0, 0);
  }
  const argDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (argDate) {
    return Date.UTC(Number(argDate[3]), Number(argDate[2]) - 1, Number(argDate[1]), 12, 0, 0);
  }
  const ms = Date.parse(str);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Formatea una fecha a formato argentino estricto DD/MM/AAAA (dos dígitos).
 */
export function formatThermalArgDate(val?: string | number | Date | null, fallback = ''): string {
  if (!val) return fallback;
  const str = String(val).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const arg = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(str);
  if (arg) return `${arg[1].padStart(2, '0')}/${arg[2].padStart(2, '0')}/${arg[3]}`;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return str || fallback;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

/**
 * Genera el nombre de archivo descriptivo para el PDF de Carga Térmica.
 */
export function buildThermalPdfFileName(record: any): string {
  const slug = (s: string) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32);

  const empresa = slug(record?.razonSocial || record?.empresa || record?.companyName || '') || 'Empresa';
  const puesto = slug(record?.trabajador?.puesto || record?.puesto || '') || 'Puesto';
  const fechaArg = formatThermalArgDate(record?.fecha || new Date(), '').replace(/\//g, '-');
  return `Protocolo_Carga_Termica_${empresa}_${puesto}_${fechaArg || new Date().toISOString().slice(0, 10)}`;
}

/**
 * Calcula los meses transcurridos entre la fecha de calibración y la fecha de referencia (relevamiento u hoy).
 */
export function getThermalCalibrationAgeMonths(
  calibrationDate?: string,
  referenceDate?: string
): number | null {
  const calibMs = parseIsoOrDateMs(calibrationDate);
  if (calibMs === null) return null;
  const refMs = parseIsoOrDateMs(referenceDate) ?? Date.now();
  const diffDays = (refMs - calibMs) / (1000 * 60 * 60 * 24);
  return Number((diffDays / 30.4375).toFixed(1));
}

/**
 * Determina si la calibración de laboratorio de un monitor TGBH supera los 12 meses de vigencia anual
 * respecto a la fecha del relevamiento (o fecha actual si no se indica).
 */
export function isThermalCalibrationExpired(
  calibrationDate?: string,
  referenceDate?: string
): boolean {
  const calibMs = parseIsoOrDateMs(calibrationDate);
  if (calibMs === null) return false;
  const refMs = parseIsoOrDateMs(referenceDate) ?? Date.now();
  const diffDays = (refMs - calibMs) / (1000 * 60 * 60 * 24);
  return diffDays > 365;
}

/**
 * Valida parámetros obligatorios y alertas metrológicas antes de guardar un protocolo térmico.
 */
export function validateThermalProtocolInput(
  input: ThermalValidationInput
): ThermalValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (input.razonSocial !== undefined && !input.razonSocial.trim()) {
    errors.push('Debe indicar la Razón Social de la empresa evaluada.');
  }

  if (!input.puesto?.trim()) {
    errors.push('Debe indicar el nombre del puesto evaluado.');
  }

  if (input.instMarca !== undefined || input.instModelo !== undefined) {
    const hasInstrument = Boolean(input.instMarca?.trim() || input.instModelo?.trim());
    if (!hasInstrument) {
      errors.push('Debe indicar la marca y/o modelo del instrumental de medición TGBH.');
    }
  }

  const tbh = parseFinite(input.tbh);
  const tg = parseFinite(input.tg);
  const tbs = parseFinite(input.tbs);

  if (tbh === null || tg === null) {
    errors.push('Faltan temperaturas ambientales obligatorias (Tbh y Tg) para el cálculo TGBH.');
  }

  if (input.cargaSolar && tbs === null) {
    errors.push('Con carga solar directa es obligatorio ingresar la Temperatura de Bulbo Seco (Tbs).');
  }

  const pre = parseFinite(input.verifPre);
  const post = parseFinite(input.verifPost);
  let drift: number | null = null;
  if (pre !== null && post !== null) {
    drift = Number(Math.abs(post - pre).toFixed(2));
    if (drift > 0.5) {
      warnings.push(`Deriva in-situ elevada (Δ = ${drift}°C > 0.5°C). Revisar verificación del equipo.`);
    }
  }

  const calibrationMonths = getThermalCalibrationAgeMonths(input.fechaCalibracion, input.fecha);
  const calibrationExpired = isThermalCalibrationExpired(input.fechaCalibracion, input.fecha);
  if (calibrationExpired) {
    warnings.push(
      `La calibración de laboratorio del equipo supera los 12 meses de vigencia (${calibrationMonths ?? '>12'} meses a la fecha del relevamiento).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    drift,
    calibrationExpired,
    calibrationMonths,
  };
}

export interface ThermalHistorySummary {
  total: number;
  conformes: number;
  zonaAccion: number;
  superaLmpe: number;
  criticos: number;
}

export function getThermalDictamen(item: any): string {
  if (item?.metricas?.dictamenGeneral) return String(item.metricas.dictamenGeneral);
  if (item?.resultados?.admisible) return 'CONFORME';
  if (item?.resultados?.enVLA) return 'ZONA DE ACCIÓN (VLA)';
  return 'SUPERA LMPE (VLE)';
}

export function isThermalNonCompliant(item: any): boolean {
  const dict = getThermalDictamen(item).toUpperCase();
  const coldRisk = String(item?.frio?.categoriaRiesgoFrio || '').toUpperCase();
  return (
    dict.includes('SUPERA') ||
    dict.includes('CRÍTICO') ||
    dict.includes('CRITICO') ||
    dict.includes('SUSPENDIDO') ||
    coldRisk.includes('ALTO') ||
    coldRisk.includes('EXTREMO')
  );
}

/**
 * Calcula KPIs agregados del historial de evaluaciones térmicas.
 */
export function summarizeThermalHistory(records: any[]): ThermalHistorySummary {
  const list = Array.isArray(records) ? records : [];
  let conformes = 0;
  let zonaAccion = 0;
  let superaLmpe = 0;
  let criticos = 0;

  for (const item of list) {
    const dict = getThermalDictamen(item).toUpperCase();
    if (dict.includes('CRÍTICO') || dict.includes('CRITICO') || dict.includes('SUSPENDIDO')) {
      criticos += 1;
    } else if (dict.includes('SUPERA')) {
      superaLmpe += 1;
    } else if (dict.includes('ACCIÓN') || dict.includes('ACCION') || dict.includes('VLA')) {
      zonaAccion += 1;
    } else {
      conformes += 1;
    }
  }

  return {
    total: list.length,
    conformes,
    zonaAccion,
    superaLmpe,
    criticos,
  };
}

/**
 * Clona un relevamiento térmico para re-medir el mismo puesto/equipo en otro turno o estación.
 * Limpia ID, fecha y firmas para exigir nueva validación.
 */
export function cloneThermalRecordForRemeasure(record: any, todayIso?: string): any {
  const fecha = todayIso || new Date().toISOString().split('T')[0];
  return {
    cuit: record.cuit || record.empresaCuit || '',
    razonSocial: record.razonSocial || record.empresa || '',
    direccion: record.direccion || '',
    localidad: record.localidad || '',
    art: record.art || '',
    establecimiento: record.establecimiento || '',

    puesto: record.trabajador?.puesto || record.puesto || '',
    sector: record.trabajador?.sector || record.sector || '',
    tarea: record.trabajador?.tarea || record.tarea || '',
    fecha,
    cantTrabajadores: record.trabajador?.cantTrabajadoresExpuestos || record.cantTrabajadores || 1,

    instMarca: record.instrumento?.marca || record.instMarca || '',
    instModelo: record.instrumento?.modelo || record.instModelo || '',
    instSerie: record.instrumento?.numeroSerie || record.instSerie || '',
    fechaCalibracion: record.instrumento?.fechaCalibracionLaboratorio || record.fechaCalibracion || '',
    verifPre: record.instrumento?.verificacionInSituPre ?? record.verifPre ?? '',
    verifPost: record.instrumento?.verificacionInSituPost ?? record.verifPost ?? '',

    cargaSolar: record.ambiental?.cargaSolar ?? record.cargaSolar ?? false,
    tbh: String(record.ambiental?.tbh ?? record.tbh ?? ''),
    tg: String(record.ambiental?.tg ?? record.tg ?? ''),
    tbs: String(record.ambiental?.tbs ?? record.tbs ?? ''),
    viento: record.ambiental?.velocidadViento !== undefined && record.ambiental?.velocidadViento !== null
      ? String(record.ambiental.velocidadViento)
      : String(record.viento ?? ''),

    aptaMedica: record.trabajador?.aptaMedica ?? record.aptaMedica ?? true,
    aclimatado: record.trabajador?.aclimatado ?? record.aclimatado ?? true,
    ritmo: record.trabajador?.ritmo || record.ritmo || 'moderado',
    ciclo: record.trabajador?.ciclo || record.ciclo || 'continuo',
    indumentariaId: record.trabajador?.indumentariaId || record.indumentariaId || 'standard',
    cav: record.trabajador?.cav ?? record.cav ?? 0,

    evaluarFrio: record.frio?.evaluarFrio ?? record.evaluarFrio ?? false,
    tempAireSeco: record.frio?.temperaturaAireSeco ?? record.tempAireSeco ?? '',
    velocidadVientoKmH: record.frio?.velocidadVientoKmH ?? record.velocidadVientoKmH ?? '',

    operatorSignature: '',
    supervisorSignature: '',
    professionalSignature: '',
    signature: '',
    showSignatures: record.showSignatures || { operator: true, professional: true, supervisor: true },
  };
}

/**
 * Construye una acción correctiva (CAPA) para `ehs_capa_db` ante desvío térmico.
 */
export function buildThermalCapaPayload(record: any, companyName?: string) {
  const now = new Date();
  const dict = getThermalDictamen(record);
  const isCritical = dict.toUpperCase().includes('CRÍTICO') || dict.toUpperCase().includes('SUSPENDIDO');
  const due = new Date(now.getTime() + (isCritical ? 3 : 10) * 24 * 60 * 60 * 1000);

  const puesto = record.trabajador?.puesto || record.puesto || 'Puesto Evaluado';
  const sector = record.trabajador?.sector || record.sector || 'Planta';
  const tgbh = record.metricas?.tgbhEfectivo ?? record.resultados?.tgbh ?? '-';
  const vle = record.metricas?.vlePermisible ?? record.resultados?.vle ?? record.resultados?.limite ?? '-';
  const regimen = record.metricas?.regimenRecomendado || 'Implementar pausas térmicas y rotación';
  const hidratacion = record.metricas?.tasaHidratacionMlPorHora || 1000;

  return {
    id: `capa-term-${Date.now()}`,
    title: `Estrés Térmico (${dict}) — ${puesto}`,
    description: `Desvío térmico detectado en ${puesto} (${sector}): TGBH efectivo ${tgbh}°C vs VLE ${vle}°C (Res. MTEySS 295/03 & Res. SRT 30/2023). Régimen requerido: ${regimen}. Hidratación mínima: ${hidratacion} ml/h.`,
    origin: 'Estrés Térmico (Res. 295/03 & SRT 30/23)',
    sourceModule: 'thermal_stress',
    sourceId: String(record.id || ''),
    companyName: companyName || record.razonSocial || record.empresa || '',
    sector,
    priority: isCritical ? 'alta' : 'media',
    severity: isCritical ? 'critica' : 'alta',
    status: 'abierta',
    responsible: record.evaluador || 'Responsable de Higiene y Seguridad',
    createdAt: now.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Genera el contenido CSV oficial con BOM UTF-8 y separador `;` para Excel en Argentina.
 */
export function formatThermalCsv(records: any[]): string {
  const headers = [
    'Fecha', 'CUIT', 'Razon Social', 'Puesto', 'Sector', 'Tarea',
    'Tbh (°C)', 'Tg (°C)', 'Tbs (°C)', 'Carga Solar', 'Viento (m/s)',
    'TGBH Medido (°C)', 'Indumentaria', 'CAV (°C)', 'TGBH Efectivo (°C)',
    'VLE (°C)', 'VLA (°C)', 'Aclimatado', 'Apto Medico', 'Dictamen',
    'Regimen', 'Hidratacion (ml/h)'
  ];

  const rows = records.map((item) => {
    const amb = item.ambiental || item;
    const wrk = item.trabajador || item;
    const met = item.metricas || item.resultados || {};
    return [
      escapeCsvCell(item.fecha || item.date || ''),
      escapeCsvCell(item.cuit || item.empresaCuit || ''),
      escapeCsvCell(item.razonSocial || item.empresa || ''),
      escapeCsvCell(wrk.puesto || item.puesto || ''),
      escapeCsvCell(wrk.sector || item.sector || ''),
      escapeCsvCell(wrk.tarea || item.tarea || ''),
      amb.tbh ?? '',
      amb.tg ?? '',
      amb.tbs ?? '',
      amb.cargaSolar ? 'SI' : 'NO',
      amb.velocidadViento ?? amb.viento ?? '',
      met.tgbhMedido ?? amb.tbh ?? '',
      escapeCsvCell(wrk.indumentariaId || ''),
      wrk.cav ?? item.cav ?? 0,
      met.tgbhEfectivo ?? met.tgbh ?? '',
      met.vlePermisible ?? met.vle ?? met.limite ?? '',
      met.vlaAccion ?? met.vla ?? '',
      wrk.aclimatado ? 'SI' : 'NO',
      wrk.aptaMedica ? 'SI' : 'NO',
      escapeCsvCell(getThermalDictamen(item)),
      escapeCsvCell(met.regimenRecomendado || wrk.ciclo || ''),
      met.tasaHidratacionMlPorHora || ''
    ].join(';');
  });

  return '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
}
