import React from 'react';
import { Weight, ShieldCheck, CheckCircle2, Wind, Calendar, MapPin, UserCheck, AlertTriangle } from 'lucide-react';
import { Crane } from '@phosphor-icons/react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { formatLiftingDateAr, evaluateLiftingPlanSafety } from '../utils/liftingHelpers';

export default function LiftingPdfGenerator({
  data,
  customId = 'pdf-content'
}: {
  data: any;
  customId?: string;
}): React.ReactElement | null {
  if (!data) return null;

  const safety = evaluateLiftingPlanSafety(data);
  const loadPercentage = safety.loadPercentage;
  const isCritical = safety.isCritical;
  const isOverload = safety.isOverload;
  const isWindUnsafe = safety.isWindUnsafe;

  const formattedDate = formatLiftingDateAr(data.date);
  const refCode = data.id ? String(data.id).slice(-8).toUpperCase() : 'PLAN-001';

  const statusBadge = isOverload
    ? { label: 'SOBRECARGA — PROHIBIDO IZAR', bg: '#991b1b', text: '#ffffff' }
    : isWindUnsafe
      ? { label: 'VIENTO > 32 KM/H — SUSPENDER', bg: '#dc2626', text: '#ffffff' }
      : isCritical
        ? { label: 'IZAJE CRÍTICO (≥ 75%)', bg: '#dc2626', text: '#ffffff' }
        : { label: 'IZAJE ESTÁNDAR', bg: '#16a34a', text: '#ffffff' };

  return (
    <div className="w-full flex justify-center bg-slate-100 p-4 print:p-0 print:bg-transparent">
      <div
        id={customId}
        className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-[11mm_13mm] bg-white text-slate-900 shadow-xl rounded-md border border-slate-200 box-border mx-auto font-sans print:shadow-none print:border-none print:m-0 print:p-0"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 10mm 12mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .no-print { display: none !important; }
            .avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              max-width: none !important;
              border: none !important;
            }
          `}
        </style>

        {/* ENCABEZADO INSTITUCIONAL INDUSTRIAL TÉCNICO */}
        <div
          className="avoid-break rounded-md overflow-hidden mb-4 border border-slate-300"
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        >
          <div
            style={{ backgroundColor: '#0f172a', borderBottom: '4px solid #f59e0b' }}
            className="p-4 text-white flex justify-between items-center gap-4"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                style={{ backgroundColor: '#1e293b', border: '1px solid #334155', color: '#f59e0b' }}
                className="w-11 h-11 rounded-md flex items-center justify-center shrink-0"
              >
                <Crane size={26} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span style={{ color: '#f59e0b' }} className="font-mono text-[9.5px] font-bold tracking-widest uppercase">
                    ASME B30.5 · OSHA 1926.1400 · DEC. 911/96
                  </span>
                  <span
                    style={{ backgroundColor: statusBadge.bg, color: statusBadge.text }}
                    className="font-mono text-[9px] font-bold tracking-wider uppercase px-2 py-0.5 rounded"
                  >
                    {statusBadge.label}
                  </span>
                </div>
                <h1 className="m-0 text-base font-black uppercase tracking-tight text-white leading-tight">
                  Plan de Izaje Seguro y Hoja de Maniobra
                </h1>
                <p className="m-0 mt-0.5 text-[11px] text-slate-300 font-medium">
                  {data.companyName ? `${data.companyName} · ` : ''}Permiso de Trabajo Crítico de Elevación de Cargas
                </p>
              </div>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="bg-white px-2 py-1 rounded border border-slate-200">
                <CompanyLogo style={{ maxHeight: '34px', maxWidth: '115px', objectFit: 'contain' }} />
              </div>
              <span className="font-mono text-[9px] font-bold text-slate-300 uppercase">REF: {refCode}</span>
            </div>
          </div>
        </div>

        {/* ALERTA CRÍTICA SI HAY SOBRECARGA O VIENTO EXCESIVO */}
        {(isOverload || isWindUnsafe) && (
          <div
            className="avoid-break mb-4 p-3 rounded-md bg-red-50 border border-red-300 border-l-4 border-l-red-600 flex items-start gap-2.5"
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          >
            <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900">
              <strong className="uppercase font-mono block text-[10px]">Dictamen de Bloqueo Operativo:</strong>
              {isOverload && <span>La carga solicitada ({loadPercentage.toFixed(1)}%) supera el 100% de la capacidad bruta del equipo. </span>}
              {isWindUnsafe && <span>La velocidad del viento ({data.windSpeed} km/h) supera el límite seguro de 32 km/h (ASME B30.5). </span>}
              <strong>Maniobra suspendida hasta adecuar condiciones.</strong>
            </div>
          </div>
        )}

        {/* RESUMEN DE MANIOBRA Y CAPACIDAD */}
        <div
          className="avoid-break p-3.5 rounded-md border mb-4 flex flex-wrap justify-between items-center gap-4"
          style={{
            backgroundColor: isOverload || isCritical ? '#fef2f2' : '#f8fafc',
            borderColor: isOverload || isCritical ? '#fca5a5' : '#cbd5e1',
            borderLeft: `4px solid ${isOverload || isCritical ? '#dc2626' : '#16a34a'}`,
            breakInside: 'avoid',
            pageBreakInside: 'avoid'
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              <MapPin size={12} style={{ color: '#d97706' }} />
              <span>Ubicación / Sector de Maniobra</span>
            </div>
            <h2 className="text-base font-black text-slate-900 m-0">{data.location || 'Planta General'}</h2>
            <div className="text-xs font-semibold text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>Equipo: <strong className="text-slate-900">{data.equipment || 'Grúa Móvil'}</strong></span>
              {data.maxRadius && <span>Radio Máx: <strong className="font-mono text-slate-900">{data.maxRadius} m</strong></span>}
              {data.boomLength && <span>Pluma: <strong className="font-mono text-slate-900">{data.boomLength} m</strong></span>}
            </div>
            {data.loadDescription && (
              <div className="text-[11px] text-slate-600">
                Carga a izar: <strong className="text-slate-900">{data.loadDescription}</strong>
              </div>
            )}
          </div>

          <div className="text-right">
            <div className="font-mono text-[10px] font-bold text-slate-500 uppercase">Capacidad Utilizada</div>
            <div className="font-mono text-2xl font-black" style={{ color: isOverload || isCritical ? '#dc2626' : '#16a34a' }}>
              {loadPercentage ? loadPercentage.toFixed(1) : '0.0'}%
            </div>
            <div className="font-mono text-[9.5px] font-bold uppercase" style={{ color: isOverload || isCritical ? '#991b1b' : '#166534' }}>
              {isOverload ? 'SOBRECARGA CRÍTICA' : isCritical ? 'Requiere Supervisión Senior' : 'Dentro de margen seguro'}
            </div>
          </div>
        </div>

        {/* METADATOS TÉCNICOS EN GRILLA */}
        <div className="avoid-break grid grid-cols-4 gap-2.5 mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="font-mono text-[9.5px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <Calendar size={11} style={{ color: '#d97706' }} /> Fecha / Hora
            </span>
            <span className="font-mono text-xs font-bold text-slate-900 block">
              {formattedDate}{data.time ? ` · ${data.time} hs` : ''}
            </span>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="font-mono text-[9.5px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <Wind size={11} style={{ color: isWindUnsafe ? '#dc2626' : '#d97706' }} /> Viento Máximo
            </span>
            <span className="font-mono text-xs font-bold block" style={{ color: isWindUnsafe ? '#dc2626' : '#0f172a' }}>
              {data.windSpeed ? `${data.windSpeed} km/h` : 'No especificado'}
            </span>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="font-mono text-[9.5px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <UserCheck size={11} style={{ color: '#d97706' }} /> Operador Grúa
            </span>
            <span className="text-xs font-bold text-slate-900 block truncate" title={data.personnel?.operator}>
              {data.personnel?.operator || '—'}
            </span>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-md border border-slate-200">
            <span className="font-mono text-[9.5px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <ShieldCheck size={11} style={{ color: '#d97706' }} /> Rigger / Supervisor
            </span>
            <span className="text-xs font-bold text-slate-900 block truncate" title={`${data.personnel?.rigger || ''} / ${data.personnel?.supervisor || ''}`}>
              {data.personnel?.rigger || '—'}{data.personnel?.supervisor ? ` · ${data.personnel.supervisor}` : ''}
            </span>
          </div>
        </div>

        {/* I. CÁLCULO DE CARGA Y RIGGING */}
        <div className="avoid-break border border-slate-300 rounded-md overflow-hidden mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div
            style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
            className="text-white px-3.5 py-2 flex items-center justify-between"
          >
            <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 text-white">
              <Weight size={13} style={{ color: '#f59e0b' }} /> I. Evaluación de Carga y Capacidad Bruta
            </h3>
            <span className="font-mono text-[9.5px] text-amber-400 font-bold">ASME B30.5</span>
          </div>
          <table className="w-full text-xs border-collapse">
            <tbody>
              <tr className="border-b border-slate-200 bg-slate-50">
                <td className="p-2.5 font-semibold text-slate-700 w-2/3">Peso Total a Izar (Pieza + Aparejos + Bloque/Gancho)</td>
                <td className="p-2.5 font-mono font-bold text-slate-900 text-right">
                  {data.loadWeight ? `${parseFloat(data.loadWeight).toLocaleString('es-AR')} kg` : '0 kg'}
                </td>
              </tr>
              <tr className="border-b border-slate-200 bg-white">
                <td className="p-2.5 font-semibold text-slate-700">Capacidad Bruta de Tabla de Carga (al radio especificado)</td>
                <td className="p-2.5 font-mono font-bold text-slate-900 text-right">
                  {data.equipmentCapacity ? `${parseFloat(data.equipmentCapacity).toLocaleString('es-AR')} kg` : '0 kg'}
                </td>
              </tr>
              <tr style={{ backgroundColor: isOverload || isCritical ? '#fef2f2' : '#f0fdf4' }}>
                <td className="p-2.5 font-bold text-slate-900">Porcentaje de Capacidad Solicitada (%)</td>
                <td
                  className="p-2.5 font-mono font-black text-right text-sm"
                  style={{ color: isOverload || isCritical ? '#dc2626' : '#16a34a' }}
                >
                  {loadPercentage ? loadPercentage.toFixed(1) : '0.0'}% ({isOverload ? 'SOBRECARGA' : isCritical ? 'CRÍTICO' : 'CONFORME'})
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* II. APAREJOS Y ACCESORIOS SELECCIONADOS */}
        {data.riggingElements && (
          <div className="avoid-break border border-slate-300 rounded-md overflow-hidden mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
            <div
              style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
              className="text-white px-3.5 py-1.5 flex items-center justify-between"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider">II. Accesorios de Izaje Inspeccionados (Rigging)</span>
              <span className="font-mono text-[9.5px] text-amber-400 font-bold">ASME B30.9 / B30.26</span>
            </div>
            <div className="p-3 bg-slate-50 flex flex-wrap gap-2 text-xs font-bold">
              {[
                { key: 'slings', label: 'Eslingas (Sintéticas / Acero)' },
                { key: 'shackles', label: 'Grilletes Certificados' },
                { key: 'spreaderBar', label: 'Percha / Balancín' },
                { key: 'hooks', label: 'Ganchos con Traba de Seguridad' }
              ].map((el) => {
                const ok = Boolean(data.riggingElements[el.key]);
                return (
                  <span
                    key={el.key}
                    className="font-mono px-2.5 py-1 rounded border text-[11px]"
                    style={{
                      backgroundColor: ok ? '#f0fdf4' : '#ffffff',
                      color: ok ? '#166534' : '#64748b',
                      borderColor: ok ? '#86efac' : '#cbd5e1'
                    }}
                  >
                    {ok ? '✓' : '—'} {el.label}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* III. CHECKLIST DE SEGURIDAD */}
        <div className="avoid-break border border-slate-300 rounded-md overflow-hidden mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <div
            style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
            className="text-white px-3.5 py-2 flex items-center justify-between"
          >
            <h3 className="m-0 text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 text-white">
              <CheckCircle2 size={13} style={{ color: '#f59e0b' }} /> III. Verificación Pre-Maniobra (Checklist Obligatorio)
            </h3>
            <span className="font-mono text-[9.5px] text-amber-400 font-bold">
              {5 - safety.missingChecks.length}/5 CONFORMES · OSHA 1926.1400
            </span>
          </div>
          <div className="divide-y divide-slate-200 bg-white">
            {[
              { key: 'groundStable', label: 'Terreno firme, nivelado y estabilizadores extendidos al 100% con platos de apoyo.' },
              { key: 'areaIsolated', label: 'Zona de radio de giro delimitada, vallada y señalizada (prohibido tránsito de personas).' },
              { key: 'weatherGood', label: 'Condiciones meteorológicas favorables (viento < 32 km/h, sin tormenta ni visibilidad nula).' },
              { key: 'powerLinesClear', label: 'Distancia de seguridad mantenida a líneas eléctricas aéreas de media/alta tensión.' },
              { key: 'elementsInspected', label: 'Accesorios de izaje inspeccionados con código de color vigente y rotulación visible.' }
            ].map((item, idx) => {
              const isChecked = data.checklist?.[item.key];
              return (
                <div key={idx} className="p-2 px-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10px] font-bold text-slate-400">0{idx + 1}</span>
                    <span className={isChecked ? 'font-semibold text-slate-800' : 'font-medium text-slate-500'}>
                      {item.label}
                    </span>
                  </div>
                  <span
                    className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 uppercase"
                    style={{
                      backgroundColor: isChecked ? '#dcfce7' : '#fee2e2',
                      color: isChecked ? '#166534' : '#991b1b',
                      border: `1px solid ${isChecked ? '#86efac' : '#fca5a5'}`
                    }}
                  >
                    {isChecked ? '✓ CUMPLE' : '✕ PENDIENTE'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* IV. OBSERVACIONES Y MEDIDAS PREVENTIVAS */}
        <div className="avoid-break bg-slate-50 border border-slate-300 border-l-4 border-l-amber-500 rounded-md p-3 mb-4" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <span className="font-mono text-[10px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            IV. Observaciones y Medidas de Seguridad Complementarias
          </span>
          <p className="m-0 text-xs font-medium text-slate-800 leading-relaxed">
            {data.observations || 'Sin observaciones adicionales. Maniobra sujeta al cumplimiento estricto del presente plan de izaje y señales manuales normalizadas ASME B30.5.'}
          </p>
        </div>

        {/* FIRMAS DIGITALES Y DECLARACIÓN */}
        <div className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <p className="text-[9.5px] text-slate-500 m-0 mb-2 leading-snug">
            <strong>Autorización de Maniobra:</strong> Los firmantes verifican la aptitud del equipo, accesorios de izaje, condiciones climáticas y despeje de interferencias conforme ASME B30.5, OSHA 1926.1400 y Dec. 911/96.
          </p>
          <PdfSignatures
            data={data}
            box1={data.showSignatures?.operator !== false ? {
              title: 'OPERADOR DEL EQUIPO',
              subtitle: (data.personnel?.operator || 'Firma del Operador').toUpperCase(),
              signatureUrl: data.operatorSignature || data.signatures?.operator || null,
              isProfessional: false
            } : null}
            box2={data.showSignatures?.professional !== false ? {
              title: 'PROFESIONAL H&S',
              subtitle: (data.professionalName || 'Profesional').toUpperCase(),
              signatureUrl: data.professionalSignature || null,
              stampUrl: data.professionalStamp || null,
              isProfessional: true,
              license: data.professionalLicense || null
            } : null}
            box3={data.showSignatures?.supervisor !== false ? {
              title: 'SUPERVISOR DE IZAJE',
              subtitle: (data.personnel?.supervisor || 'Firma del Supervisor').toUpperCase(),
              signatureUrl: data.supervisorSignature || data.signatures?.supervisor || null,
              isProfessional: false
            } : null}
          />
          <PdfBrandingFooter />
        </div>
      </div>
    </div>
  );
}
