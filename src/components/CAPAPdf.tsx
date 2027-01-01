import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  Calendar,
  GitFork,
  FileText,
  AlertCircle,
  Target
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import {
  normalizeCapaRecord,
  isCapaOverdue,
  CAPA_STATUS_ES,
  CAPA_SOURCE_ES,
  CAPA_PRIORITY_ES
} from '../utils/capaWorkflow';

interface CAPAPdfProps {
  data: any;
  customId?: string;
}

export default function CAPAPdf({ data: rawData, customId }: CAPAPdfProps): React.ReactElement | null {
  if (!rawData) return null;
  const data = normalizeCapaRecord(rawData);

  // Obtención segura de firma desde personalData o del dato en sí
  let actSignature = data.signature || data.professionalSignature || null;
  let actName = data.professionalName || data.leadAuditor || null;
  let actLic = data.license || data.professionalLicense || null;
  let actStamp = data.stamp || data.professionalStamp || null;

  if (!actSignature || !actName) {
    try {
      const lsPersonal = localStorage.getItem('personalData');
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');

      if (!actSignature) {
        if (lsStamp) {
          const parsed = JSON.parse(lsStamp);
          actSignature = parsed.signature || null;
          actStamp = actStamp || parsed.stamp || null;
        } else if (legacySig) {
          actSignature = legacySig;
        }
      }

      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        actName = actName || pd.fullName || pd.name;
        actLic = actLic || pd.matricula || pd.license;
      }
    } catch {
      /* ignore */
    }
  }

  const isCritical = data.priority === 'critical';
  const overdueInfo = isCapaOverdue(data);
  const statusLabel = CAPA_STATUS_ES[data.status] || String(data.status || 'ABIERTA').toUpperCase();
  const sourceLabel = CAPA_SOURCE_ES[data.source] || data.source || 'Inspección / Auditoría';
  const priorityLabel = CAPA_PRIORITY_ES[data.priority] || 'MEDIA';
  const elementId = customId || 'pdf-content';

  // Métodos de Causa Raíz
  const rootCause = data.rootCause || {};
  const whys = [
    rootCause.why1,
    rootCause.why2,
    rootCause.why3,
    rootCause.why4,
    rootCause.why5
  ].filter(Boolean);

  const hasIshikawa =
    rootCause.ishikawa &&
    ((Array.isArray(rootCause.ishikawa.manpower) && rootCause.ishikawa.manpower.length > 0) ||
      (Array.isArray(rootCause.ishikawa.methodology) && rootCause.ishikawa.methodology.length > 0) ||
      (Array.isArray(rootCause.ishikawa.machinery) && rootCause.ishikawa.machinery.length > 0) ||
      (Array.isArray(rootCause.ishikawa.materials) && rootCause.ishikawa.materials.length > 0) ||
      (Array.isArray(rootCause.ishikawa.measurement) && rootCause.ishikawa.measurement.length > 0) ||
      (Array.isArray(rootCause.ishikawa.environment) && rootCause.ishikawa.environment.length > 0) ||
      (typeof rootCause.ishikawa.manpower === 'string' && rootCause.ishikawa.manpower.trim() !== ''));

  const finalCause = rootCause.finalCause || data.rootCauseAnalysis;
  const verification = data.verification || {};
  const actionsList = Array.isArray(data.actions) && data.actions.length > 0 ? data.actions : null;

  const formattedOpenDate =
    data.date ||
    data.originDate ||
    (data.createdAt ? new Date(data.createdAt).toLocaleDateString('es-AR') : '-');
  const formattedDueDate = data.dueDate
    ? new Date(`${String(data.dueDate).split('T')[0]}T12:00:00`).toLocaleDateString('es-AR')
    : 'Sin fecha límite';

  const checkboxSquare = (
    <span
      style={{
        display: 'inline-block',
        width: '10px',
        height: '10px',
        border: '1.3px solid #334155',
        borderRadius: '2px',
        background: '#ffffff',
        verticalAlign: 'middle',
        marginRight: '4px'
      }}
    />
  );

  return (
    <div className="w-full flex justify-center">
      <div
        id={elementId}
        className="pdf-container print-area w-full max-w-[210mm] min-h-0 h-auto p-[8mm_10mm] bg-white text-[#0f172a] shadow-none rounded-md box-border mx-auto text-[8.8pt]"
        style={{
          borderTop: isCritical ? '5px solid #dc2626' : '5px solid #0f172a'
        }}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 8mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: system-ui, -apple-system, sans-serif; background: #ffffff !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important; margin: 0 !important; padding: 0 !important;
              width: 100% !important; max-width: none !important;
              border-top: ${isCritical ? '5px solid #dc2626' : '5px solid #0f172a'} !important; border-radius: 0 !important;
              min-height: auto !important; height: auto !important;
            }
            .capa-table thead th,
            .capa-table thead tr {
              background-color: #0f172a !important;
              color: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          `}
        </style>

        {/* Encabezado Oficial Dual (HYS + Empresa Cliente) */}
        <DualPdfHeader
          title="PLAN DE ACCIÓN CORRECTIVA Y PREVENTIVA (CAPA)"
          subtitle="Gestión de No Conformidades, Análisis de Causa Raíz y Verificación de Eficacia — ISO 45001 (Cláusula 10.2) / ISO 9001"
          normBadge="ISO 45001 · CLÁUSULA 10.2"
          normBadgeColor="amber"
          normBadgeIcon={<ShieldCheck size={12} />}
          documentId={data.id || 'CAPA-001'}
          date={formattedOpenDate !== '-' ? formattedOpenDate : undefined}
          className="mb-3"
        />

        {/* Barra de Clasificación para completar a mano (solo visible en modo En blanco) */}
        <div
          data-blank-only="true"
          data-blank-display="flex"
          data-pdf-preserve="true"
          style={{
            display: 'none',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '6px 10px',
            marginBottom: '10px',
            borderRadius: '4px',
            border: '1px solid #cbd5e1',
            borderLeft: '4px solid #f59e0b',
            backgroundColor: '#f8fafc',
            fontSize: '7pt',
            fontWeight: 800,
            color: '#0f172a'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#475569', textTransform: 'uppercase' }}>TIPO:</span>
            <span>{checkboxSquare}Correctiva</span>
            <span>{checkboxSquare}Preventiva</span>
            <span>{checkboxSquare}Mejora</span>
            <span>{checkboxSquare}Contención</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#475569', textTransform: 'uppercase' }}>PRIORIDAD:</span>
            <span>{checkboxSquare}Crítica</span>
            <span>{checkboxSquare}Alta</span>
            <span>{checkboxSquare}Media</span>
            <span>{checkboxSquare}Baja</span>
          </span>
        </div>

        {/* Ficha Técnica y Metadatos de la Acción (con datos) */}
        <div
          data-blank-hide="true"
          style={{ border: isCritical ? '1.5px solid #fca5a5' : '1px solid #cbd5e1' }}
          className="rounded-md mb-4 w-full overflow-hidden avoid-break"
        >
          <div
            style={{
              backgroundColor: '#0f172a',
              borderBottom: '2px solid #f59e0b',
              color: '#ffffff'
            }}
            className="px-3.5 py-2.5 flex justify-between items-center gap-3 flex-wrap"
          >
            <div className="min-w-0 flex-1">
              <span className="font-mono text-[6.5pt] font-bold uppercase tracking-wider text-amber-400 block">
                IDENTIFICADOR: #{data.id || 'CAPA-REG'} · PRIORIDAD {priorityLabel}
              </span>
              <div className="font-black text-[10.5pt] text-white mt-0.5 leading-snug">
                {data.title || data.problemStatement || 'Sin título especificado'}
              </div>
            </div>
            <div className="text-right flex items-center gap-1.5 flex-wrap justify-end shrink-0">
              {overdueInfo.overdue && (
                <span className="px-2 py-0.5 rounded font-mono text-[6.5pt] font-bold uppercase bg-red-600 text-white">
                  VENCIDA (+{overdueInfo.daysOverdue}d)
                </span>
              )}
              <span
                style={{
                  background:
                    data.status === 'completed' || data.status === 'closed'
                      ? '#16a34a'
                      : isCritical
                      ? '#dc2626'
                      : '#f59e0b',
                  color:
                    data.status === 'completed' || data.status === 'closed' || isCritical
                      ? '#ffffff'
                      : '#0b0d10'
                }}
                className="px-2.5 py-0.5 rounded font-mono text-[6.5pt] font-black uppercase inline-block"
              >
                ESTADO: {statusLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 bg-white divide-x divide-slate-200">
            <div className="px-3 py-2">
              <span className="font-mono text-[6pt] font-bold text-slate-500 uppercase flex items-center gap-1">
                <AlertTriangle size={10} /> Origen / Fuente
              </span>
              <div className="font-bold text-[8pt] text-slate-900 mt-0.5">{sourceLabel}</div>
            </div>
            <div className="px-3 py-2">
              <span className="font-mono text-[6pt] font-bold text-slate-500 uppercase flex items-center gap-1">
                <Calendar size={10} /> Fecha Apertura
              </span>
              <div className="font-mono font-bold text-[8pt] text-slate-900 mt-0.5">{formattedOpenDate}</div>
            </div>
            <div className="px-3 py-2 bg-slate-50">
              <span className="font-mono text-[6pt] font-bold text-slate-500 uppercase flex items-center gap-1">
                <Clock size={10} /> Fecha Límite
              </span>
              <div
                style={{ color: overdueInfo.overdue || isCritical ? '#dc2626' : '#0f172a' }}
                className="font-mono font-black text-[8pt] mt-0.5"
              >
                {formattedDueDate}
              </div>
            </div>
            <div className="px-3 py-2">
              <span className="font-mono text-[6pt] font-bold text-slate-500 uppercase flex items-center gap-1">
                <User size={10} /> Responsable
              </span>
              <div className="font-bold text-[8pt] text-slate-900 mt-0.5">
                {data.responsible || 'No asignado'}
              </div>
            </div>
          </div>
        </div>

        {/* Ficha Técnica en blanco (solo visible en modo En blanco) */}
        <div
          data-blank-only="true"
          data-blank-display="block"
          data-pdf-preserve="true"
          style={{ display: 'none' }}
          className="border border-slate-300 rounded-md mb-4 overflow-hidden avoid-break"
        >
          <div
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-3 py-1.5 font-mono text-[6.8pt] font-bold uppercase tracking-wider"
          >
            IDENTIFICACIÓN DEL HALLAZGO Y RESPONSABLE
          </div>
          <div className="p-2.5 bg-white space-y-2 text-[7.2pt] font-bold text-slate-800">
            <div>
              Título / Hallazgo:{' '}
              <span style={{ display: 'inline-block', width: '78%', borderBottom: '1px dotted #64748b' }}>&nbsp;</span>
            </div>
            <div className="grid grid-cols-4 gap-3 pt-1">
              <div>Origen: _______________</div>
              <div>Apertura: ___/___/_____</div>
              <div>Vence: ___/___/_____</div>
              <div>Resp.: ________________</div>
            </div>
          </div>
        </div>

        {/* Sección 1 y 2: Descripción del Hallazgo y Tratamiento Inmediato */}
        <div className="grid grid-cols-2 gap-3 mb-4 avoid-break">
          <div className="border border-slate-300 rounded-md overflow-hidden bg-white flex flex-col">
            <div
              data-pdf-preserve="true"
              style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
              className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <FileText size={11} className="text-amber-400" />
              1. Descripción del Hallazgo / No Conformidad
            </div>
            <div className="p-3 flex-1">
              <div data-blank-hide="true" className="text-[8pt] text-slate-800 leading-relaxed">
                <ReportContentRenderer
                  content={
                    data.description ||
                    data.problemStatement ||
                    'No se ingresó una descripción detallada del hallazgo.'
                  }
                />
              </div>
              <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '18px', width: '100%' }} />
                ))}
              </div>
            </div>
          </div>

          <div className="border border-slate-300 rounded-md overflow-hidden bg-white flex flex-col">
            <div
              data-pdf-preserve="true"
              style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
              className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <AlertCircle size={11} className="text-amber-400" />
              2. Acción Inmediata (Contención)
            </div>
            <div className="p-3 flex-1">
              <div data-blank-hide="true" className="text-[8pt] text-slate-800 leading-relaxed">
                <ReportContentRenderer
                  content={
                    data.immediateAction ||
                    'Se procedió al bloqueo preventivo e interrupción temporal de la actividad para contener el riesgo detectado.'
                  }
                />
              </div>
              <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '18px', width: '100%' }} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Sección 3: Análisis de Causa Raíz (con datos) */}
        {(whys.length > 0 || hasIshikawa || finalCause) && (
          <div data-blank-hide="true" className="mb-4 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
            <div
              style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
              className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center gap-1.5"
            >
              <GitFork size={11} className="text-amber-400" />
              3. Metodología y Análisis de Causa Raíz
            </div>
            <div className="p-3">
              {whys.length > 0 && (
                <div className="mb-2.5 space-y-1">
                  <span className="font-mono text-[6.2pt] font-bold uppercase text-slate-500 tracking-wider block">
                    Método de los 5 Porqués:
                  </span>
                  {whys.map((why: string, idx: number) => (
                    <div key={idx} className="flex items-start gap-2 bg-slate-50 p-1.5 rounded border border-slate-200">
                      <span className="font-mono font-bold text-slate-900 text-[7.5pt] min-w-[20px]">
                        {idx + 1}º
                      </span>
                      <div className="text-[7.8pt] text-slate-800 flex-1">
                        <ReportContentRenderer content={why} />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {finalCause && (
                <div className="p-2.5 bg-slate-50 border border-slate-300 border-l-4 border-l-amber-500 rounded">
                  <span className="font-mono text-[6.2pt] font-bold uppercase text-slate-700 tracking-wider flex items-center gap-1.5 mb-0.5">
                    <Target size={11} className="text-amber-600" />
                    Causa Raíz Fundamental Identificada:
                  </span>
                  <div className="text-[8pt] font-bold text-slate-900">
                    <ReportContentRenderer content={finalCause} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sección 3 en blanco (5 Porqués + Causa Raíz para completar a mano) */}
        <div
          data-blank-only="true"
          data-blank-display="block"
          data-pdf-preserve="true"
          style={{ display: 'none' }}
          className="mb-4 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break"
        >
          <div
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <GitFork size={11} className="text-amber-400" />
            3. Análisis de Causa Raíz (Método 5 Porqués)
          </div>
          <div className="p-3 space-y-2 text-[7.2pt] font-bold text-slate-800">
            {[1, 2, 3, 4, 5].map((num) => (
              <div key={num} className="flex items-end gap-2">
                <span className="font-mono text-slate-600 w-16 shrink-0">{num}º ¿Por qué?:</span>
                <div style={{ borderBottom: '1px dotted #64748b', height: '14px', flex: 1 }} />
              </div>
            ))}
            <div className="pt-1.5 border-t border-slate-200">
              <span className="font-mono text-[6.5pt] uppercase text-slate-700 block mb-1">
                Causa Raíz Fundamental Identificada:
              </span>
              <div style={{ borderBottom: '1px dotted #64748b', height: '16px', width: '100%' }} />
              <div style={{ borderBottom: '1px dotted #64748b', height: '16px', width: '100%' }} />
            </div>
          </div>
        </div>

        {/* Sección 4: Plan de Acción Definitivo */}
        <div className="mb-4 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
          <div
            data-pdf-preserve="true"
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center gap-1.5"
          >
            <ShieldCheck size={12} className="text-amber-400" />
            4. Plan de Acción Definitivo (Resolución de Causa Raíz)
          </div>
          <div className="p-3">
            <div data-blank-hide="true">
              <div className="text-[8pt] text-slate-800 leading-relaxed">
                <ReportContentRenderer
                  content={
                    data.actionPlan ||
                    'El plan definitivo contempla la readecuación operativa, controles de ingeniería e instrucción al personal involucrado.'
                  }
                />
              </div>

              {actionsList && (
                <div className="mt-2.5 overflow-hidden rounded border border-slate-300 bg-white">
                  <table className="capa-table w-full text-left border-collapse text-[7.2pt]">
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="font-bold uppercase text-[6.2pt]">
                        <th style={{ color: '#ffffff', padding: '5px 8px', border: '1px solid #334155' }}>Acción Específica</th>
                        <th style={{ color: '#ffffff', padding: '5px 8px', border: '1px solid #334155', width: '20%' }}>Responsable</th>
                        <th style={{ color: '#ffffff', padding: '5px 8px', border: '1px solid #334155', width: '15%' }}>Fecha Límite</th>
                        <th style={{ color: '#ffffff', padding: '5px 8px', border: '1px solid #334155', width: '14%', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {actionsList.map((act: any, i: number) => (
                        <tr key={i} className="text-slate-800">
                          <td className="p-1.5 px-2 font-medium border border-slate-200">{act.description}</td>
                          <td className="p-1.5 px-2 text-slate-600 border border-slate-200">{act.responsible || '-'}</td>
                          <td className="p-1.5 px-2 font-mono text-slate-600 border border-slate-200">
                            {act.dueDate ? new Date(act.dueDate).toLocaleDateString('es-AR') : '-'}
                          </td>
                          <td className="p-1.5 px-2 text-center border border-slate-200">
                            <span className="px-1.5 py-0.5 rounded font-mono text-[6pt] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-300">
                              {act.status || 'Pendiente'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Tabla de acciones en blanco (solo visible en modo En blanco) */}
            <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
              <table className="capa-table w-full text-left border-collapse text-[7pt]">
                <thead>
                  <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="font-bold uppercase text-[6.2pt]">
                    <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '6%', textAlign: 'center' }}>#</th>
                    <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155' }}>Acción Correctiva / Preventiva</th>
                    <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '20%' }}>Responsable</th>
                    <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '14%', textAlign: 'center' }}>Plazo</th>
                    <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '12%', textAlign: 'center' }}>Cumpl.</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3, 4].map((row) => (
                    <tr key={row}>
                      <td style={{ padding: '6px 4px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{row}</td>
                      <td style={{ padding: '6px', border: '1px solid #cbd5e1', height: '24px' }} />
                      <td style={{ padding: '6px', border: '1px solid #cbd5e1' }} />
                      <td style={{ padding: '6px', border: '1px solid #cbd5e1', textAlign: 'center', color: '#94a3b8' }}>__/__/__</td>
                      <td style={{ padding: '6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700 }}>{checkboxSquare}OK</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sección 5: Verificación de Eficacia y Cierre */}
        <div className="mb-4 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
          <div
            data-pdf-preserve="true"
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-3 py-1.5 font-mono text-[6.5pt] font-bold uppercase tracking-wider flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 size={11} className="text-amber-400" />
              5. Verificación de Eficacia y Seguimiento (ISO 45001 · Cláusula 10.2)
            </span>
            <div data-blank-hide="true" className="flex items-center gap-1.5">
              <span
                className={`text-[6pt] font-bold px-2 py-0.5 rounded ${
                  verification.implemented
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                {verification.implemented ? '✓ IMPLEMENTADA' : 'PENDIENTE IMPL.'}
              </span>
              <span
                className={`text-[6pt] font-bold px-2 py-0.5 rounded ${
                  verification.effective || data.effectivenessVerified
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {verification.effective || data.effectivenessVerified
                  ? '✓ EFICACIA COMPROBADA'
                  : 'EN SEGUIMIENTO'}
              </span>
            </div>
          </div>
          <div className="p-3">
            <div data-blank-hide="true" className="text-[7.8pt] text-slate-700 leading-normal">
              <ReportContentRenderer
                content={
                  verification.comments ||
                  data.observations ||
                  'Se verificará que las medidas correctivas adoptadas eviten la recurrencia del desvío sin generar nuevos riesgos operativos.'
                }
              />
            </div>
            <div
              data-blank-only="true"
              data-blank-display="block"
              data-pdf-preserve="true"
              style={{ display: 'none' }}
              className="space-y-2 text-[7pt] font-bold text-slate-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-3">
                  <span className="text-slate-500 uppercase">Implementación:</span>
                  <span>{checkboxSquare}Implementada</span>
                  <span>{checkboxSquare}Pendiente</span>
                </span>
                <span className="inline-flex items-center gap-3">
                  <span className="text-slate-500 uppercase">Eficacia:</span>
                  <span>{checkboxSquare}Eficaz (Cerrar)</span>
                  <span>{checkboxSquare}No Eficaz (Reabrir)</span>
                </span>
                <span>Fecha Verif.: ___/___/_____</span>
              </div>
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '16px', width: '100%' }} />
              ))}
            </div>
          </div>
        </div>

        {/* Firmas de Responsabilidad */}
        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="pdf-signatures-wrapper mt-3">
          <PdfSignatures
            compact={true}
            data={data}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'RESPONSABLE / OPERADOR',
                    subtitle: (data.responsible || 'Firma de Conformidad').toUpperCase(),
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'PROFESIONAL ACTUANTE',
                    subtitle: (actName || 'Profesional').toUpperCase(),
                    signatureUrl: data.signature || actSignature || null,
                    stampUrl: data.professionalStamp || actStamp || null,
                    isProfessional: true,
                    license: actLic
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISIÓN / CIERRE',
                    subtitle: 'Aprobación y Cierre CAPA',
                    signatureUrl: data.supervisorSignature || null,
                    isProfessional: false
                  }
                : null
            }
          />
        </div>

        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="pdf-brand-container mt-2">
          <PdfBrandingFooter />
        </div>
      </div>
    </div>
  );
}
