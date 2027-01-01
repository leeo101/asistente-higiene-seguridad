import React from 'react';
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

export function formatCapaShortCode(rawId?: string | number | null): string {
  const s = String(rawId || '').trim();
  if (!s) return 'CAPA-001';
  if (/^CAPA-\d{1,6}$/i.test(s)) return s.toUpperCase();
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `CAPA-${digits.slice(-6)}`;
  }
  return s.replace(/CAPA-IA-/i, 'CAPA-').slice(0, 14).toUpperCase();
}

function formatCapaDateAr(raw?: string | null): string {
  if (!raw) return '—';
  const s = String(raw).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, '0');
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${parsed.getFullYear()}`;
  }
  return s;
}

function sanitizeCapaText(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/^\s*\[Cámara IA\]\s*/i, '')
    .replace(/Escalado en 1 clic desde Informe de Cámara IA\.?/gi, 'Origen: Inspección ocular en campo.')
    .replace(/detectada por Cámara IA\.?/gi, 'detectada en inspección ocular.')
    .replace(/registrada por Cámara IA\.?/gi, 'registrada en inspección ocular.')
    .replace(/Nueva captura con Cámara IA/gi, 'Nueva inspección ocular en campo')
    .trim();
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
  const shortCode = formatCapaShortCode(data.code || data.id);
  const cleanTitle = sanitizeCapaText(data.title || data.problemStatement) || 'Sin título especificado';
  const cleanDescription = sanitizeCapaText(data.description || data.problemStatement);
  const cleanImmediate = sanitizeCapaText(
    data.immediateAction ||
      data.containmentAction ||
      (Array.isArray(data.immediateActions) && data.immediateActions.length > 0
        ? data.immediateActions.map((a: any) => (typeof a === 'string' ? a : a?.description || '')).filter(Boolean).join('\n')
        : '')
  );
  const cleanActionPlan = sanitizeCapaText(
    data.actionPlan ||
      (Array.isArray(data.correctiveActions) && data.correctiveActions.length > 0
        ? data.correctiveActions.map((a: any) => (typeof a === 'string' ? a : a?.description || '')).filter(Boolean).join('\n')
        : '')
  );
  const verification = data.verification || {};
  const cleanVerificationText = sanitizeCapaText(verification.comments || data.observations || data.effectivenessCriteria);

  const formattedOpenDate = formatCapaDateAr(data.originDate || data.date || data.createdAt);
  const formattedDueDate = data.dueDate ? formatCapaDateAr(data.dueDate) : 'Sin fecha límite';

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

  const finalCause = sanitizeCapaText(rootCause.finalCause || data.rootCauseAnalysis);
  const actionsList = Array.isArray(data.actions) && data.actions.length > 0 ? data.actions : null;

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
        className="pdf-container print-area w-full max-w-[210mm] min-h-0 h-auto p-[5mm_8mm] bg-white text-[#0f172a] shadow-none rounded-md box-border mx-auto text-[8.2pt]"
        style={{
          borderTop: isCritical ? '4px solid #dc2626' : '4px solid #0f172a'
        }}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 5mm 7mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; font-family: system-ui, -apple-system, sans-serif; background: #ffffff !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important; margin: 0 !important; padding: 0 !important;
              width: 100% !important; max-width: none !important;
              border-top: ${isCritical ? '4px solid #dc2626' : '4px solid #0f172a'} !important; border-radius: 0 !important;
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
          documentId={shortCode}
          date={formattedOpenDate !== '—' ? formattedOpenDate : undefined}
          className="mb-2"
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
          className="rounded-md mb-2.5 w-full overflow-hidden avoid-break"
        >
          <div
            style={{
              backgroundColor: '#0f172a',
              borderBottom: '2px solid #f59e0b',
              color: '#ffffff'
            }}
            className="px-3 py-1.5 flex justify-between items-center gap-3 flex-wrap"
          >
            <div className="min-w-0 flex-1">
              <span className="font-mono text-[6.2pt] font-bold uppercase tracking-wider text-amber-400 block">
                CÓDIGO: {shortCode} · PRIORIDAD {priorityLabel}
              </span>
              <div className="font-black text-[9.5pt] text-white mt-0.5 leading-snug">
                {cleanTitle}
              </div>
            </div>
            <div className="text-right flex items-center gap-1.5 flex-wrap justify-end shrink-0">
              {overdueInfo.overdue && (
                <span className="px-2 py-0.5 rounded font-mono text-[6.2pt] font-bold uppercase bg-red-600 text-white">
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
                className="px-2 py-0.5 rounded font-mono text-[6.2pt] font-black uppercase inline-block"
              >
                ESTADO: {statusLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 bg-white divide-x divide-slate-200">
            <div className="px-2.5 py-1.5">
              <span className="font-mono text-[5.8pt] font-bold text-slate-500 uppercase block">
                Origen / Fuente
              </span>
              <div className="font-bold text-[7.6pt] text-slate-900 mt-0.5">{sourceLabel}</div>
            </div>
            <div className="px-2.5 py-1.5">
              <span className="font-mono text-[5.8pt] font-bold text-slate-500 uppercase block">
                Fecha Apertura
              </span>
              <div className="font-mono font-bold text-[7.6pt] text-slate-900 mt-0.5">{formattedOpenDate}</div>
            </div>
            <div className="px-2.5 py-1.5 bg-slate-50">
              <span className="font-mono text-[5.8pt] font-bold text-slate-500 uppercase block">
                Fecha Límite
              </span>
              <div
                style={{ color: overdueInfo.overdue || isCritical ? '#dc2626' : '#0f172a' }}
                className="font-mono font-black text-[7.6pt] mt-0.5"
              >
                {formattedDueDate}
              </div>
            </div>
            <div className="px-2.5 py-1.5">
              <span className="font-mono text-[5.8pt] font-bold text-slate-500 uppercase block">
                Responsable
              </span>
              <div className="font-bold text-[7.6pt] text-slate-900 mt-0.5">
                {data.responsible || 'Sin asignar'}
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
        <div className="grid grid-cols-2 gap-2.5 mb-2.5 avoid-break">
          <div className="border border-slate-300 rounded-md overflow-hidden bg-white flex flex-col">
            <div
              data-pdf-preserve="true"
              style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
              className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider"
            >
              1. Descripción del Hallazgo / No Conformidad
            </div>
            <div className="p-2.5 flex-1">
              <div data-blank-hide="true" className="text-[7.6pt] text-slate-800 leading-snug">
                {cleanDescription ? (
                  <ReportContentRenderer content={cleanDescription} />
                ) : (
                  <span className="text-slate-400 italic">Pendiente de descripción del hallazgo.</span>
                )}
              </div>
              <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '16px', width: '100%' }} />
                ))}
              </div>
            </div>
          </div>

          <div className="border border-slate-300 rounded-md overflow-hidden bg-white flex flex-col">
            <div
              data-pdf-preserve="true"
              style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
              className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider"
            >
              2. Acción Inmediata (Contención)
            </div>
            <div className="p-2.5 flex-1">
              <div data-blank-hide="true" className="text-[7.6pt] text-slate-800 leading-snug">
                {cleanImmediate ? (
                  <ReportContentRenderer content={cleanImmediate} />
                ) : (
                  <span className="text-slate-400 italic">Pendiente de definición.</span>
                )}
              </div>
              <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '16px', width: '100%' }} />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Sección 3: Análisis de Causa Raíz (siempre presente para mantener numeración 1-5) */}
        <div data-blank-hide="true" className="mb-2.5 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
          <div
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider"
          >
            3. Análisis de Causa Raíz (5 Porqués / Ishikawa)
          </div>
          <div className="p-2.5">
            {whys.length > 0 && (
              <div className="mb-2 space-y-1">
                <span className="font-mono text-[6pt] font-bold uppercase text-slate-500 tracking-wider block">
                  Método de los 5 Porqués:
                </span>
                {whys.map((why: string, idx: number) => (
                  <div key={idx} className="flex items-start gap-2 bg-slate-50 px-2 py-1 rounded border border-slate-200">
                    <span className="font-mono font-bold text-slate-900 text-[7pt] min-w-[18px]">
                      {idx + 1}º
                    </span>
                    <div className="text-[7.4pt] text-slate-800 flex-1">
                      <ReportContentRenderer content={why} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {finalCause ? (
              <div className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 border-l-4 border-l-amber-500 rounded">
                <span className="font-mono text-[6pt] font-bold uppercase text-slate-700 tracking-wider block mb-0.5">
                  Causa Raíz Fundamental Identificada:
                </span>
                <div className="text-[7.6pt] font-bold text-slate-900">
                  <ReportContentRenderer content={finalCause} />
                </div>
              </div>
            ) : whys.length === 0 && !hasIshikawa ? (
              <div className="text-[7.4pt] text-slate-400 italic">
                Pendiente de análisis de causa raíz (completar metodología 5 Porqués o diagrama de Ishikawa).
              </div>
            ) : null}
          </div>
        </div>

        {/* Sección 3 en blanco (5 Porqués + Causa Raíz para completar a mano) */}
        <div
          data-blank-only="true"
          data-blank-display="block"
          data-pdf-preserve="true"
          style={{ display: 'none' }}
          className="mb-2.5 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break"
        >
          <div
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider"
          >
            3. Análisis de Causa Raíz (Método 5 Porqués)
          </div>
          <div className="p-2.5 space-y-1.5 text-[7pt] font-bold text-slate-800">
            {[1, 2, 3, 4, 5].map((num) => (
              <div key={num} className="flex items-end gap-2">
                <span className="font-mono text-slate-600 w-16 shrink-0">{num}º ¿Por qué?:</span>
                <div style={{ borderBottom: '1px dotted #64748b', height: '13px', flex: 1 }} />
              </div>
            ))}
            <div className="pt-1 border-t border-slate-200">
              <span className="font-mono text-[6.2pt] uppercase text-slate-700 block mb-0.5">
                Causa Raíz Fundamental Identificada:
              </span>
              <div style={{ borderBottom: '1px dotted #64748b', height: '14px', width: '100%' }} />
            </div>
          </div>
        </div>

        {/* Sección 4: Plan de Acción Definitivo */}
        <div className="mb-2.5 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
          <div
            data-pdf-preserve="true"
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider"
          >
            4. Plan de Acción Definitivo (Resolución de Causa Raíz)
          </div>
          <div className="p-2.5">
            <div data-blank-hide="true">
              <div className="text-[7.6pt] text-slate-800 leading-snug">
                {cleanActionPlan ? (
                  <ReportContentRenderer content={cleanActionPlan} />
                ) : !actionsList ? (
                  <span className="text-slate-400 italic">Pendiente de definición del plan correctivo / preventivo.</span>
                ) : null}
              </div>

              {actionsList && (
                <div className="mt-2 overflow-hidden rounded border border-slate-300 bg-white">
                  <table className="capa-table w-full text-left border-collapse text-[7pt]">
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="font-bold uppercase text-[6pt]">
                        <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155' }}>Acción Específica</th>
                        <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '20%' }}>Responsable</th>
                        <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '15%' }}>Fecha Límite</th>
                        <th style={{ color: '#ffffff', padding: '4px 6px', border: '1px solid #334155', width: '14%', textAlign: 'center' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {actionsList.map((act: any, i: number) => (
                        <tr key={i} className="text-slate-800">
                          <td className="p-1 px-2 font-medium border border-slate-200">{act.description}</td>
                          <td className="p-1 px-2 text-slate-600 border border-slate-200">{act.responsible || '—'}</td>
                          <td className="p-1 px-2 font-mono text-slate-600 border border-slate-200">
                            {act.dueDate ? formatCapaDateAr(act.dueDate) : '—'}
                          </td>
                          <td className="p-1 px-2 text-center border border-slate-200">
                            <span className="px-1.5 py-0.5 rounded font-mono text-[5.8pt] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-300">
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
              <table className="capa-table w-full text-left border-collapse text-[6.8pt]">
                <thead>
                  <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="font-bold uppercase text-[6pt]">
                    <th style={{ color: '#ffffff', padding: '3.5px 5px', border: '1px solid #334155', width: '6%', textAlign: 'center' }}>#</th>
                    <th style={{ color: '#ffffff', padding: '3.5px 5px', border: '1px solid #334155' }}>Acción Correctiva / Preventiva</th>
                    <th style={{ color: '#ffffff', padding: '3.5px 5px', border: '1px solid #334155', width: '20%' }}>Responsable</th>
                    <th style={{ color: '#ffffff', padding: '3.5px 5px', border: '1px solid #334155', width: '14%', textAlign: 'center' }}>Plazo</th>
                    <th style={{ color: '#ffffff', padding: '3.5px 5px', border: '1px solid #334155', width: '12%', textAlign: 'center' }}>Cumpl.</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td style={{ padding: '5px 4px', border: '1px solid #cbd5e1', textAlign: 'center', fontFamily: 'monospace', fontWeight: 700 }}>{row}</td>
                      <td style={{ padding: '5px', border: '1px solid #cbd5e1', height: '20px' }} />
                      <td style={{ padding: '5px', border: '1px solid #cbd5e1' }} />
                      <td style={{ padding: '5px', border: '1px solid #cbd5e1', textAlign: 'center', color: '#94a3b8' }}>__/__/__</td>
                      <td style={{ padding: '5px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700 }}>{checkboxSquare}OK</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sección 5: Verificación de Eficacia y Cierre */}
        <div className="mb-2.5 border border-slate-300 rounded-md overflow-hidden bg-white avoid-break">
          <div
            data-pdf-preserve="true"
            style={{ backgroundColor: '#0f172a', borderBottom: '2px solid #f59e0b', color: '#ffffff' }}
            className="px-2.5 py-1 font-mono text-[6.2pt] font-bold uppercase tracking-wider flex items-center justify-between gap-2"
          >
            <span>
              5. Verificación de Eficacia y Seguimiento (ISO 45001 · Cláusula 10.2)
            </span>
            <div data-blank-hide="true" className="flex items-center gap-1.5">
              <span
                className={`text-[5.8pt] font-bold px-2 py-0.5 rounded ${
                  verification.implemented
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                {verification.implemented ? '✓ IMPLEMENTADA' : 'PENDIENTE IMPL.'}
              </span>
              <span
                className={`text-[5.8pt] font-bold px-2 py-0.5 rounded ${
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
          <div className="p-2.5">
            <div data-blank-hide="true" className="text-[7.4pt] text-slate-700 leading-snug">
              {cleanVerificationText ? (
                <ReportContentRenderer content={cleanVerificationText} />
              ) : (
                <span className="text-slate-400 italic">Pendiente de verificación de eficacia.</span>
              )}
            </div>
            <div
              data-blank-only="true"
              data-blank-display="block"
              data-pdf-preserve="true"
              style={{ display: 'none' }}
              className="space-y-1.5 text-[6.8pt] font-bold text-slate-800"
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
                <div key={i} style={{ borderBottom: '1px dotted #64748b', height: '14px', width: '100%' }} />
              ))}
            </div>
          </div>
        </div>

        {/* Firmas de Responsabilidad + Aviso Legal CAPA (sin QR duplicado, agrupados en 1 página) */}
        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="avoid-break mt-2">
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={data}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'RESPONSABLE / OPERADOR',
                    subtitle: (data.responsible || 'Firma y Aclaración').toUpperCase(),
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

          <PdfBrandingFooter
            legalVariant="capa"
            compact={true}
            documentId={shortCode}
            timestamp={formattedOpenDate !== '—' ? formattedOpenDate : undefined}
          />
        </div>
      </div>
    </div>
  );
}
