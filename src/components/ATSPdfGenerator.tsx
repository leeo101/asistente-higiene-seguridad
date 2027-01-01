import React from 'react';
import PdfSignatures from './PdfSignatures';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import {
  evaluateATSSafetyCompliance,
  filterNonEmptyATSSteps,
  normalizeATSRiskLevel,
  getATSMaxRiskLevel,
  classifyATSControlHierarchy
} from '../utils/srtProtocols';
import { hasChecklistEppCompliance } from '../utils/atsSafetyHelpers';
import ReportContentRenderer from './reports/ReportContentRenderer';

interface ChecklistItem {
  id: string | number;
  categoria: string;
  pregunta: string;
  estado: string;
  observaciones?: string;
}

interface TareaItem {
  id: number;
  paso: string;
  riesgo: string;
  control: string;
  nivelRiesgo?: string;
  jerarquiaControl?: string;
  normativa?: string;
  realizado?: boolean;
}

interface ATSData {
  empresa?: string;
  cuit?: string;
  obra?: string;
  tarea?: string;
  clima?: string;
  fecha?: string;
  capatazNombre?: string;
  tareas?: TareaItem[];
  checklist?: ChecklistItem[];
  epps?: string[];
  fotos?: string[];
  operatorSignature?: string | null;
  capatazSignature?: string | null;
  professionalSignature?: string | null;
  professionalName?: string;
  professionalLicense?: string;
  showSignatures?: {
    operator: boolean;
    supervisor: boolean;
    professional: boolean;
  };
  [key: string]: unknown;
}

interface ATSPdfGeneratorProps {
  atsData: ATSData | null;
  pdfElementId?: string;
}

const EPP_LABELS: Record<string, { label: string; norm: string; code: string }> = {
  casco: { label: 'Casco de Seguridad', norm: 'IRAM 3620', code: 'EPP-01' },
  guantes: { label: 'Guantes de Protección', norm: 'IRAM 3607', code: 'EPP-02' },
  anteojos: { label: 'Protección Ocular', norm: 'IRAM 3630', code: 'EPP-03' },
  auditiva: { label: 'Protección Auditiva', norm: 'IRAM 4060', code: 'EPP-04' },
  arnes: { label: 'Arnés Cuerpo Completo', norm: 'IRAM 3622-1', code: 'EPP-05' },
  calzado: { label: 'Calzado de Seguridad', norm: 'IRAM 3610', code: 'EPP-06' },
  respiratoria: { label: 'Protección Respiratoria', norm: 'IRAM 3648', code: 'EPP-07' },
  chaleco: { label: 'Chaleco Reflectivo', norm: 'EN ISO 20471', code: 'EPP-08' }
};

function formatDate(fecha?: string): string {
  if (!fecha) return '—';
  try {
    return new Date(fecha).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch {
    return fecha;
  }
}

function resolveProfessional(data: ATSData) {
  let actSignature = data.professionalSignature || null;
  let actName = data.professionalName || null;
  let actLic = data.professionalLicense || null;

  if (!actSignature || !actName) {
    try {
      const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
      const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
      const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;

      if (!actSignature) {
        if (lsStamp) actSignature = JSON.parse(lsStamp).signature;
        else if (legacySig) actSignature = legacySig;
      }
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.name || pd.fullName;
        actLic = actLic || pd.license || pd.matricula;
      }
    } catch {
      /* ignore */
    }
  }

  return { actSignature, actName, actLic };
}

const B: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: '1',
  verticalAlign: 'middle',
  fontWeight: 900,
  textTransform: 'uppercase',
  letterSpacing: '0.04em'
};

const secNum: React.CSSProperties = {
  ...B,
  width: '20px',
  height: '20px',
  borderRadius: '4px',
  fontSize: '10px',
  backgroundColor: '#0f172a',
  color: '#f59e0b',
  flexShrink: 0
};

function riskStyle(nivel?: string | null): React.CSSProperties {
  const norm = normalizeATSRiskLevel(nivel);
  if (!norm) {
    return {
      ...B,
      padding: '4px 10px',
      borderRadius: '999px',
      fontSize: '9px',
      minWidth: '58px',
      border: '1px dashed #94a3b8',
      backgroundColor: '#f8fafc',
      color: '#475569'
    };
  }
  const c = norm === 'Crítico';
  const a = norm === 'Alto';
  const m = norm === 'Medio';
  return {
    ...B,
    padding: '4px 10px',
    borderRadius: '999px',
    fontSize: '9px',
    minWidth: '58px',
    border: '1px solid',
    backgroundColor: c ? '#881337' : a ? '#fee2e2' : m ? '#fef3c7' : '#d1fae5',
    color: c ? '#ffffff' : a ? '#991b1b' : m ? '#92400e' : '#065f46',
    borderColor: c ? '#881337' : a ? '#fca5a5' : m ? '#fcd34d' : '#6ee7b7'
  };
}

function siStyle(isSI: boolean, isNO: boolean): React.CSSProperties {
  return {
    ...B,
    padding: '4px 10px',
    borderRadius: '8px',
    fontSize: '10px',
    border: '1px solid',
    backgroundColor: isSI ? '#d1fae5' : isNO ? '#fee2e2' : '#f1f5f9',
    color: isSI ? '#065f46' : isNO ? '#991b1b' : '#475569',
    borderColor: isSI ? '#6ee7b7' : isNO ? '#fca5a5' : '#cbd5e1'
  };
}

export default function ATSPdfGenerator({
  atsData,
  pdfElementId = 'pdf-content'
}: ATSPdfGeneratorProps): React.ReactElement | null {
  if (!atsData) return null;

  const data = atsData;
  const showSignatures = data.showSignatures || { operator: true, supervisor: true, professional: true };
  const { actSignature, actName, actLic } = resolveProfessional(data);
  const tareas = filterNonEmptyATSSteps(data.tareas);
  const checklist = data.checklist || [];
  const epps = data.epps || [];
  const fotos = data.fotos || [];
  const equiposEmergencia: string[] = (data as any).equiposEmergencia || [];
  const trabajadores: any[] = (data as any).trabajadores || [];

  const categories = [...new Set(checklist.map((item) => item.categoria))];
  const docId = data.id ? String(data.id).slice(-8).toUpperCase() : 'ATS-001';

  const maxRisk = getATSMaxRiskLevel(tareas);
  const hasCritRisk = maxRisk === 'Crítico';
  const hasHighRisk = maxRisk === 'Alto';
  const hasMedRisk = maxRisk === 'Medio';
  const isPendingRisk = maxRisk === 'Pendiente';
  const eppMismatch = epps.length === 0 && hasChecklistEppCompliance(checklist);

  const keywords = [
    'altura',
    'andamio',
    'soldad',
    'caliente',
    'excava',
    'zanja',
    'loto',
    'bloqueo',
    'electri',
    'confinado',
    'izada',
    'grua',
    'autoelevador'
  ];
  const matchesKeyword = keywords.some(
    (kw) =>
      (data.tarea || '').toLowerCase().includes(kw) ||
      tareas.some((t: any) => (t.paso || '').toLowerCase().includes(kw) || (t.riesgo || '').toLowerCase().includes(kw))
  );
  const requiresPT = hasCritRisk || hasHighRisk || matchesKeyword;

  const riskBg = hasCritRisk
    ? '#881337'
    : hasHighRisk
    ? '#b91c1c'
    : hasMedRisk
    ? '#d97706'
    : isPendingRisk
    ? '#475569'
    : '#16a34a';
  const riskLabel = hasCritRisk
    ? 'RIESGO CRÍTICO (REQUIERE PTAR)'
    : hasHighRisk
    ? 'RIESGO ALTO (REQUIERE PTAR)'
    : hasMedRisk
    ? 'RIESGO MEDIO'
    : isPendingRisk
    ? 'RIESGO PENDIENTE'
    : 'RIESGO BAJO';

  let n = 1;
  const nEpps = epps.length > 0 ? n++ : null;
  const nTareas = tareas.length > 0 ? n++ : null;
  const nChecklist = categories.length > 0 ? n++ : null;
  const nFotos = fotos.length > 0 ? n++ : null;
  const nEmerg = equiposEmergencia.length > 0 ? n++ : null;
  const nWorkers = trabajadores.length > 0 ? n++ : null;

  const compliance = evaluateATSSafetyCompliance(atsData || {});

  const checklistCumpleCount = checklist.filter((i) => i.estado === 'Cumple' || i.estado === 'SI').length;
  const checklistNoCumpleCount = checklist.filter((i) => i.estado === 'No Cumple' || i.estado === 'NO').length;
  const checklistNaCount = checklist.filter((i) => i.estado === 'N/A' || i.estado === 'NA').length;

  return (
    <div className="w-full flex justify-center py-4 bg-slate-100 print:bg-white print:py-0">
      <div
        id={pdfElementId}
        className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-8 sm:p-10 bg-white text-slate-900 shadow-xl rounded-2xl box-border mx-auto text-xs font-sans print:shadow-none print:p-4 print:max-w-none print:rounded-none"
      >
        <style type="text/css" media="print">{`
          @page { size: A4 portrait; margin: 8mm; }
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print { display: none !important; }
          .print-area { box-shadow:none!important; margin:0!important; padding:0!important; width:100%!important; max-width:none!important; border:none!important; border-radius:0!important; }
        `}</style>

        {/* Barra Técnica Superior */}
        <div
          style={{
            height: '4px',
            width: '100%',
            marginBottom: '1rem',
            backgroundColor: '#0f172a',
            borderBottom: '2px solid #f59e0b'
          }}
        />

        {/* Header Corporativo / ISO con Doble Membrete */}
        <DualPdfHeader
          title="ANÁLISIS DE TRABAJO SEGURO (ATS)"
          subtitle="Evaluación Preventiva de Riesgos por Pasos, Jerarquía de Controles y Liberación Operativa · IPERC"
          normBadge="Ley 19.587 · Dec. 911/96 · Dec. 351/79 · ISO 45001"
          normBadgeColor="emerald"
          documentId={docId}
          establishmentName={atsData?.empresa || atsData?.obra}
          establishmentCuit={atsData?.cuit}
          establishmentAddress={atsData?.obra}
          consultantName={actName || atsData?.professionalName}
          consultantLicense={actLic || atsData?.professionalLicense}
          date={formatDate(atsData?.fecha)}
        />

        {/* Nombre / Título de la Tarea del ATS (se preserva siempre, incluso en modo en blanco) */}
        {data.tarea && (
          <div
            data-pdf-preserve="true"
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            className="mb-3 px-3.5 py-2 rounded-lg bg-slate-900 text-white border-l-4 border-amber-500"
          >
            <div className="text-[8px] font-black uppercase tracking-widest text-amber-400">
              ACTIVIDAD / TAREA DEL ATS
            </div>
            <div className="text-xs font-black text-white leading-snug mt-0.5">
              {data.tarea}
            </div>
          </div>
        )}

        {/* Resumen Ejecutivo / Métricas de Control (KPIs) */}
        <div
          data-blank-hide="true"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="grid grid-cols-4 gap-2 mb-4"
        >
          <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
            <div className="font-mono text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">Secuencia</div>
            <div className="text-sm font-black text-slate-900 mt-0.5">{tareas.length} Pasos</div>
          </div>

          <div
            className={`border rounded-md p-2.5 ${
              hasCritRisk
                ? 'bg-rose-50 border-rose-300'
                : hasHighRisk
                ? 'bg-amber-50 border-amber-300'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="font-mono text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">Nivel Máximo</div>
            <div
              className={`text-sm font-black mt-0.5 ${
                hasCritRisk
                  ? 'text-rose-800'
                  : hasHighRisk
                  ? 'text-amber-800'
                  : isPendingRisk
                  ? 'text-slate-600'
                  : hasMedRisk
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {hasCritRisk
                ? 'Crítico (PTAR)'
                : hasHighRisk
                ? 'Alto Riesgo'
                : hasMedRisk
                ? 'Medio'
                : isPendingRisk
                ? 'Pendiente'
                : 'Bajo'}
            </div>
          </div>

          <div className={`border rounded-md p-2.5 ${eppMismatch ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
            <div className="font-mono text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">EPPs Exigidos</div>
            <div className={`text-sm font-black mt-0.5 ${eppMismatch ? 'text-amber-800' : 'text-slate-900'}`}>
              {eppMismatch ? 'Verificar EPP' : `${epps.length} Elementos`}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
            <div className="font-mono text-[8.5px] font-bold text-slate-500 uppercase tracking-wider">Cuadrilla</div>
            <div className="text-sm font-black text-slate-900 mt-0.5">
              {trabajadores.length > 0 ? `${trabajadores.length} Operarios` : 'Acreditada'}
            </div>
          </div>
        </div>

        {/* Datos Generales del Trabajo y Entorno */}
        <div
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="border-2 border-slate-800 rounded-xl overflow-hidden mb-4 bg-white shadow-2xs"
        >
          <div className="bg-slate-900 text-white font-black text-[10px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>DATOS GENERALES DEL TRABAJO, UBICACIÓN Y ENTORNO OPERATIVO</span>
            <span className="text-slate-300 font-bold text-[9px]">EXPEDIENTE ATS #{docId}</span>
          </div>
          <div className="grid grid-cols-3 border-b border-slate-200">
            <div className="p-2.5 border-r border-slate-200 flex flex-col gap-0.5 bg-slate-50/50">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">CLIENTE / EMPRESA</span>
              <span className="font-extrabold text-xs text-slate-900">{data.empresa || '—'}</span>
            </div>
            <div className="p-2.5 border-r border-slate-200 flex flex-col gap-0.5 bg-slate-50/50">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">CUIT / CUIL</span>
              <span className="font-extrabold text-xs text-slate-900">{data.cuit || '—'}</span>
            </div>
            <div className="p-2.5 flex flex-col gap-0.5 bg-slate-50/50">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">UBICACIÓN / OBRA / SECTOR</span>
              <span className="font-extrabold text-xs text-slate-900">{data.obra || '—'}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 border-b border-slate-200">
            <div className="p-2.5 border-r border-slate-200 flex flex-col gap-0.5">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">FECHA DE EJECUCIÓN</span>
              <span className="font-extrabold text-xs text-slate-900">{formatDate(data.fecha)}</span>
            </div>
            <div className="p-2.5 border-r border-slate-200 flex flex-col gap-0.5">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">CAPATAZ / SUPERVISOR</span>
              <span className="font-extrabold text-xs text-slate-900">{data.capatazNombre || '—'}</span>
            </div>
            <div className="p-2.5 flex flex-col gap-0.5">
              <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider">CONDICIÓN CLIMÁTICA</span>
              <span className="font-extrabold text-xs text-slate-900">
                {String((data as any).clima || 'Soleado / Normal')}
              </span>
            </div>
          </div>
          <div className="p-2.5 bg-white" data-pdf-preserve={data.tarea ? 'true' : undefined}>
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block mb-1">
              DESCRIPCIÓN DETALLADA DE LA TAREA A EJECUTAR
            </span>
            <div className="text-xs text-slate-900 leading-relaxed font-bold">
              <ReportContentRenderer content={data.tarea || '—'} />
            </div>
          </div>
        </div>

        {/* Dictamen Técnico de Auditoría y Jerarquía de Controles */}
        <div
          data-blank-hide="true"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="mb-4 p-2.5 rounded-xl border border-slate-300 bg-slate-50 flex items-center justify-between gap-2 flex-wrap"
        >
          <div className="flex items-center gap-2">
            <span
              style={{
                ...B,
                padding: '4px 10px',
                borderRadius: '6px',
                fontSize: '9px',
                backgroundColor:
                  compliance.dictamen === 'CONFORME'
                    ? '#d1fae5'
                    : compliance.dictamen === 'OBSERVADO'
                    ? '#fef3c7'
                    : '#fee2e2',
                color:
                  compliance.dictamen === 'CONFORME'
                    ? '#065f46'
                    : compliance.dictamen === 'OBSERVADO'
                    ? '#92400e'
                    : '#991b1b',
                border: `1px solid ${
                  compliance.dictamen === 'CONFORME'
                    ? '#6ee7b7'
                    : compliance.dictamen === 'OBSERVADO'
                    ? '#fcd34d'
                    : '#fca5a5'
                }`
              }}
            >
              AUDITORÍA IPERC: {compliance.dictamen}
            </span>
            <span className="text-[10px] font-bold text-slate-700">
              Jerarquía de Controles (Ley 19.587 / Dec. 911/96)
            </span>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-extrabold text-slate-800 flex-wrap">
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
              Ingeniería/Colectivos: <strong className="text-blue-700">{compliance.engineeringRatio}%</strong>
            </span>
            <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
              Pasos Controlados: <strong>{compliance.stepsWithControls}/{compliance.totalSteps}</strong>
            </span>
            <span
              style={{
                ...B,
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '9px',
                backgroundColor: riskBg,
                color: '#ffffff'
              }}
            >
              {riskLabel}
            </span>
          </div>
        </div>

        {/* Advertencia PT */}
        {requiresPT && (
          <div
            data-blank-hide="true"
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            className="mb-4 p-2.5 bg-rose-700 text-white font-black text-[10.5px] rounded-md text-center uppercase tracking-wider border border-rose-900"
          >
            ATENCIÓN: TAREA CON CONDICIÓN CRÍTICA — REQUIERE PERMISO DE TRABAJO DE ALTO RIESGO (PTAR) ADJUNTO
          </div>
        )}

        {/* 1. EPPs Exigidos */}
        {epps.length > 0 && (
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mb-3.5">
            <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b-2 border-slate-800">
              <div className="flex items-center gap-2">
                <span data-pdf-preserve="true" style={secNum}>{nEpps}</span>
                <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                  EQUIPOS DE PROTECCIÓN PERSONAL (EPP) OBLIGATORIOS · RES. SRT 299/11
                </h3>
              </div>
              <span className="text-[9px] font-extrabold text-slate-500 uppercase">CERTIFICACIÓN SELLO &quot;S&quot;</span>
            </div>
            <div className="grid grid-cols-4 gap-2 p-2.5 bg-slate-50 border border-slate-300 rounded-md">
              {epps.map((epp, idx) => {
                const info = EPP_LABELS[String(epp).toLowerCase()] || {
                  label: String(epp).toUpperCase(),
                  norm: 'Res. SRT 299/11',
                  code: 'EPP'
                };
                return (
                  <div
                    key={idx}
                    className="p-2 rounded bg-white border border-slate-200"
                  >
                    <div className="font-mono text-[8px] font-bold text-slate-500 uppercase">{info.norm}</div>
                    <div className="text-[10px] font-black text-slate-900 leading-tight mt-0.5">{info.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 2. Secuencia Operativa de Tareas */}
        {tareas.length > 0 && (
          <div
            style={
              tareas.length <= 5
                ? { breakInside: 'avoid', pageBreakInside: 'avoid' }
                : undefined
            }
            className={`mb-3.5 ${tareas.length <= 5 ? 'avoid-break' : ''}`}
          >
            <div
              data-avoid-break="true"
              style={{ breakInside: 'avoid', pageBreakInside: 'avoid', breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
              className="flex items-center justify-between gap-2 mb-2 pb-1 border-b-2 border-slate-800 avoid-break"
            >
              <div className="flex items-center gap-2">
                <span data-pdf-preserve="true" style={secNum}>{nTareas}</span>
                <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                  SECUENCIA DE TAREAS, PELIGROS Y MATRIZ DE CONTROLES PREVENTIVOS
                </h3>
              </div>
              <span data-blank-hide="true" className="text-[9px] font-extrabold text-slate-500 uppercase">
                {tareas.length} Etapas Evaluadas
              </span>
            </div>
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table
                style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}
                className="w-full"
              >
                <colgroup>
                  <col style={{ width: '44px' }} />
                  <col style={{ width: '25%' }} />
                  <col style={{ width: '23%' }} />
                  <col style={{ width: '32%' }} />
                  <col style={{ width: '136px' }} />
                </colgroup>
                <thead style={{ display: 'table-header-group' }}>
                  <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                    <th style={{ color: '#ffffff', padding: '8px 6px', textAlign: 'center', fontSize: '9.5px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>PASO</th>
                    <th style={{ color: '#ffffff', padding: '8px 8px', textAlign: 'left', fontSize: '9.5px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>1. ETAPA / SECUENCIA</th>
                    <th style={{ color: '#ffffff', padding: '8px 8px', textAlign: 'left', fontSize: '9.5px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>2. RIESGOS Y PELIGROS</th>
                    <th style={{ color: '#ffffff', padding: '8px 8px', textAlign: 'left', fontSize: '9.5px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>3. MEDIDAS PREVENTIVAS Y NORMA</th>
                    <th style={{ color: '#ffffff', padding: '8px 6px', textAlign: 'center', fontSize: '9.5px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em' }}>4. RIESGO</th>
                  </tr>
                </thead>
                <tbody>
                  {tareas.map((t, idx) => {
                    const normRisk = normalizeATSRiskLevel(t.nivelRiesgo);
                    const hierarchy = classifyATSControlHierarchy(t.control, t.jerarquiaControl);
                    const hierarchyLabel =
                      hierarchy === 'Eliminacion'
                        ? 'ELIMINACIÓN'
                        : hierarchy === 'Sustitucion'
                        ? 'SUSTITUCIÓN'
                        : hierarchy === 'Ingenieria'
                        ? 'INGENIERÍA'
                        : hierarchy === 'Administrativo'
                        ? 'ADMIN.'
                        : hierarchy === 'EPP'
                        ? 'EPP'
                        : null;
                    const rowAccent =
                      normRisk === 'Crítico'
                        ? '#881337'
                        : normRisk === 'Alto'
                        ? '#dc2626'
                        : normRisk === 'Medio'
                        ? '#d97706'
                        : normRisk === 'Bajo'
                        ? '#059669'
                        : '#94a3b8';
                    return (
                      <tr
                        key={t.id || idx}
                        data-avoid-break="true"
                        style={{
                          breakInside: 'avoid',
                          pageBreakInside: 'avoid',
                          backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                          borderBottom: '1px solid #e2e8f0'
                        }}
                      >
                        <td
                          data-pdf-preserve="true"
                          style={{
                            borderLeft: `4px solid ${rowAccent}`,
                            padding: '8px 6px',
                            textAlign: 'center',
                            verticalAlign: 'middle'
                          }}
                        >
                          <span
                            style={{
                              ...B,
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              fontSize: '10px'
                            }}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </td>
                        <td
                          data-pdf-preserve="true"
                          style={{ padding: '8px 8px', verticalAlign: 'middle' }}
                          className="font-extrabold text-xs text-slate-900 leading-snug"
                        >
                          {t.paso || '—'}
                        </td>
                        <td
                          data-pdf-preserve="true"
                          style={{ padding: '8px 8px', verticalAlign: 'middle' }}
                          className="text-xs font-semibold text-slate-700 leading-snug"
                        >
                          {t.riesgo || '—'}
                        </td>
                        <td
                          data-pdf-preserve="true"
                          style={{ padding: '8px 8px', verticalAlign: 'middle' }}
                          className="text-xs font-bold text-slate-800 leading-snug"
                        >
                          <div>{t.control || '—'}</div>
                          {(t.normativa || hierarchyLabel) && (
                            <div className="text-[9.5px] font-bold text-slate-700 mt-1 flex items-center gap-1.5 flex-wrap">
                              {hierarchyLabel && (
                                <span
                                  data-blank-hide="true"
                                  className="bg-amber-50 border border-amber-300 text-amber-900 px-1.5 py-0.5 rounded font-mono text-[8px] font-bold uppercase tracking-wider shrink-0"
                                >
                                  {hierarchyLabel}
                                </span>
                              )}
                              {t.normativa && (
                                <span className="inline-flex items-center gap-1 flex-wrap">
                                  <span className="bg-slate-100 border border-slate-300 text-slate-800 px-1.5 py-0.5 rounded font-mono text-[8px] font-bold uppercase tracking-wider shrink-0">
                                    NORMA
                                  </span>
                                  <span>{t.normativa}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '8px 6px', textAlign: 'center', verticalAlign: 'middle' }}>
                          <span style={riskStyle(normRisk)}>{normRisk || 'Pendiente'}</span>
                        </td>
                      </tr>
                    );
                  })}
                  {/* Renglones adicionales en blanco para completar a mano en campo (solo visibles en modo En blanco) */}
                  {Array.from({ length: 5 }).map((_, extraIdx) => {
                    const stepNum = tareas.length + extraIdx + 1;
                    return (
                      <tr
                        key={`blank-step-${extraIdx}`}
                        data-blank-only="true"
                        data-blank-display="table-row"
                        data-pdf-preserve="true"
                        data-avoid-break="true"
                        style={{
                          display: 'none',
                          breakInside: 'avoid',
                          pageBreakInside: 'avoid',
                          backgroundColor: stepNum % 2 === 0 ? '#f8fafc' : '#ffffff',
                          borderBottom: '1px solid #e2e8f0'
                        }}
                      >
                        <td
                          style={{
                            borderLeft: '4px solid #cbd5e1',
                            padding: '10px 6px',
                            textAlign: 'center',
                            verticalAlign: 'middle'
                          }}
                        >
                          <span
                            style={{
                              ...B,
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              backgroundColor: '#f1f5f9',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              fontSize: '10px'
                            }}
                          >
                            {String(stepNum).padStart(2, '0')}
                          </span>
                        </td>
                        <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                          <div style={{ borderBottom: '1px dotted #94a3b8', height: '18px' }} />
                        </td>
                        <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                          <div style={{ borderBottom: '1px dotted #94a3b8', height: '18px' }} />
                        </td>
                        <td style={{ padding: '10px 8px', verticalAlign: 'middle' }}>
                          <div style={{ borderBottom: '1px dotted #94a3b8', height: '18px' }} />
                        </td>
                        <td style={{ padding: '10px 6px', textAlign: 'center', verticalAlign: 'middle' }}>
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              fontSize: '8px',
                              fontWeight: 700,
                              color: '#0f172a',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '1.3px solid #334155', borderRadius: '2px', marginRight: '3px', background: '#fff' }} />
                              Bajo
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '1.3px solid #334155', borderRadius: '2px', marginRight: '3px', background: '#fff' }} />
                              Medio
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '1.3px solid #334155', borderRadius: '2px', marginRight: '3px', background: '#fff' }} />
                              Alto
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. Checklist Pre-operativo */}
        {categories.length > 0 && (
          <div className="mb-3.5">
            {categories.map((cat, catIdx) => {
              const catItems = checklist.filter((item) => item.categoria === cat);
              const keepWholeCard = catItems.length <= 8;
              return (
                <div
                  key={catIdx}
                  data-avoid-break={keepWholeCard ? 'true' : undefined}
                  style={keepWholeCard ? { breakInside: 'avoid', pageBreakInside: 'avoid' } : undefined}
                  className={`mb-2.5 ${keepWholeCard ? 'avoid-break' : ''}`}
                >
                  {catIdx === 0 && (
                    <div
                      data-avoid-break="true"
                      style={{
                        breakInside: 'avoid',
                        pageBreakInside: 'avoid',
                        breakAfter: 'avoid',
                        pageBreakAfter: 'avoid'
                      }}
                      className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b-2 border-slate-800 avoid-break"
                    >
                      <div className="flex items-center gap-2">
                        <span data-pdf-preserve="true" style={secNum}>{nChecklist}</span>
                        <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                          LISTA DE VERIFICACIÓN DE SEGURIDAD PRE-OPERATIVA EN CAMPO
                        </h3>
                      </div>
                      <div data-blank-hide="true" className="flex items-center gap-1.5 text-[9px] font-black">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          ✓ {checklistCumpleCount} CUMPLE
                        </span>
                        {checklistNoCumpleCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800">
                            ✗ {checklistNoCumpleCount} NO CUMPLE
                          </span>
                        )}
                        {checklistNaCount > 0 && (
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                            {checklistNaCount} N/A
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div
                    data-avoid-break={keepWholeCard ? 'true' : undefined}
                    style={keepWholeCard ? { breakInside: 'avoid', pageBreakInside: 'avoid' } : undefined}
                    className={`border border-slate-300 rounded-lg overflow-hidden shadow-xs ${keepWholeCard ? 'avoid-break' : ''}`}
                  >
                    <div
                      style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
                      className="bg-slate-900 text-white px-3 py-1 text-[10px] font-black uppercase tracking-wider flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-amber-400">■</span> {cat}
                      </span>
                      <span className="text-[9px] text-slate-300">{catItems.length} ÍTEMS</span>
                    </div>
                    <div
                      style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid', textTransform: 'uppercase' }}
                      className="grid grid-cols-[3fr_146px_1.6fr] gap-3 bg-slate-100 px-2.5 py-1 border-b border-slate-300 font-black text-[9px] text-slate-700 uppercase tracking-wider items-center"
                    >
                      <div>PUNTO DE VERIFICACIÓN PREVENTIVA</div>
                      <div style={{ textAlign: 'center' }}>DICTAMEN</div>
                      <div>OBSERVACIONES / DESVÍOS</div>
                    </div>
                    {catItems.map((item, itemIdx) => {
                      const isSI = item.estado === 'Cumple' || item.estado === 'SI';
                      const isNO = item.estado === 'No Cumple' || item.estado === 'NO';
                      const isLast = itemIdx === catItems.length - 1;
                      return (
                        <div
                          key={item.id || itemIdx}
                          data-avoid-break="true"
                          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                          className={`grid grid-cols-[3fr_146px_1.6fr] gap-3 items-center px-2.5 py-1 avoid-break ${
                            !isLast ? 'border-b border-slate-200' : ''
                          } ${itemIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}`}
                        >
                          <div className="font-bold text-xs text-slate-900">{item.pregunta}</div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={siStyle(isSI, isNO)}>
                              {isSI ? '✓ CUMPLE' : isNO ? '✗ NO CUMPLE' : 'N/A'}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-slate-600">{item.observaciones || '—'}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 4. Evidencia Fotográfica */}
        {fotos.length > 0 && (
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mb-5">
            <div className="flex items-center gap-2 mb-2 pb-1 border-b-2 border-slate-800">
              <span data-pdf-preserve="true" style={secNum}>{nFotos}</span>
              <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                REGISTRO FOTOGRÁFICO DEL ENTORNO Y MEDIDAS DE CONTROL
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {fotos.map((foto, idx) => (
                <div
                  key={idx}
                  className="rounded-xl overflow-hidden border border-slate-300 bg-slate-50 shadow-xs flex flex-col"
                >
                  <div className="h-44 w-full overflow-hidden bg-slate-900">
                    <img src={foto} alt={`Evidencia ${idx + 1}`} className="w-full h-full object-cover" />
                  </div>
                  <div className="px-3 py-1.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between font-mono text-[9px] font-bold text-slate-600 uppercase">
                    <span>Evidencia Fotográfica #{idx + 1}</span>
                    <span>Fecha: {formatDate(data.fecha)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Equipos de Emergencia */}
        {equiposEmergencia.length > 0 && (
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mb-5">
            <div className="flex items-center gap-2 mb-2 pb-1 border-b-2 border-slate-800">
              <span data-pdf-preserve="true" style={{ ...secNum, backgroundColor: '#b91c1c', color: '#ffffff' }}>{nEmerg || 'E'}</span>
              <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                EQUIPOS DE EMERGENCIA, CONTENCIÓN Y RESPUESTA EN ZONA
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-300 rounded-md">
              {equiposEmergencia.map((eq: string, idx: number) => (
                <span
                  key={idx}
                  style={{
                    ...B,
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    padding: '4px 10px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    gap: '4px'
                  }}
                >
                  {eq}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 6. Nómina de Trabajadores Autorizados */}
        {trabajadores.length > 0 && (
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mt-5 mb-5">
            <div className="flex items-center justify-between gap-2 mb-2 pb-1 border-b-2 border-slate-800">
              <div className="flex items-center gap-2">
                <span data-pdf-preserve="true" style={secNum}>{nWorkers || 'N'}</span>
                <h3 className="text-xs font-black text-slate-900 m-0 uppercase tracking-wider">
                  NÓMINA DE CUADRILLA NOTIFICADA Y AUTORIZADA (CHARLA PREVIA 5 MIN)
                </h3>
              </div>
              <span className="text-[9px] font-extrabold text-slate-500 uppercase">
                Constancia de Instrucción Preventiva
              </span>
            </div>
            <div className="border border-slate-300 rounded-xl overflow-hidden bg-white shadow-2xs">
              <div className="grid grid-cols-[32px_2fr_1.1fr_1.2fr_1.8fr] gap-2 p-2 bg-slate-900 text-white text-[9.5px] font-black uppercase tracking-wider items-center">
                <div style={{ textAlign: 'center' }}>#</div>
                <div>APELLIDO Y NOMBRE DEL OPERARIO</div>
                <div>DNI / LEGAJO</div>
                <div>FUNCIÓN / PUESTO</div>
                <div style={{ textAlign: 'center' }}>CONFORMIDAD Y FIRMA</div>
              </div>
              {trabajadores.map((w: any, idx: number) => (
                <div
                  key={w.id || idx}
                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                  className={`grid grid-cols-[32px_2fr_1.1fr_1.2fr_1.8fr] gap-2 p-2 items-center border-b border-slate-200 text-xs ${
                    idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                  }`}
                >
                  <div
                    data-pdf-preserve="true"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 900,
                      fontSize: '10px',
                      color: '#64748b',
                      lineHeight: '1'
                    }}
                  >
                    {idx + 1}
                  </div>
                  <div className="font-extrabold text-slate-900">{w.nombre || '—'}</div>
                  <div className="font-bold text-slate-700">{w.dni || '—'}</div>
                  <div className="font-semibold text-slate-600">{w.funcion || 'Operario'}</div>
                  <div className="h-7 border-b border-dashed border-slate-400 flex items-end justify-center pb-0.5 text-[9px] text-slate-400 font-bold">
                    Firma: ______________________
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. Cuadro de Firmas de Liberación + Aviso Legal agrupados para evitar página huérfana */}
        <div
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="mt-3 avoid-break pdf-signatures-wrapper"
        >
          <PdfSignatures
            compact={true}
            hideQr={true}
            data={data}
            box1={
              showSignatures?.operator
                ? {
                    title: 'OPERADOR / CAPATAZ',
                    subtitle: (data.capatazNombre || 'Firma y aclaración').toUpperCase(),
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              showSignatures?.supervisor
                ? {
                    title: 'SUPERVISOR / JEFE DE OBRA',
                    subtitle: 'APROBACIÓN Y LIBERACIÓN',
                    signatureUrl: data.capatazSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box3={
              showSignatures?.professional
                ? {
                    title: 'GERENCIA EHS / EMISOR',
                    subtitle: (actName || 'Profesional').toUpperCase(),
                    signatureUrl: actSignature,
                    isProfessional: true,
                    license: actLic || undefined
                  }
                : null
            }
          />
          <PdfBrandingFooter />
        </div>
      </div>
    </div>
  );
}
