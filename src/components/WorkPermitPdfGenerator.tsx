import React from 'react';
import { permitTypes } from '../data/workPermits';
import { ShieldCheck, Users, HardHat, Lock, AlertTriangle, ClipboardCheck } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import { evaluateWorkPermitCompliance } from '../utils/srtProtocols';
import { formatPermitLocalDate, loadActiveLotoProcedures } from '../utils/workPermitHelpers';

export default function WorkPermitPdfGenerator({
  data,
  id = 'pdf-content',
}: {
  data: any;
  id?: string;
}): React.ReactElement | null {
  if (!data) return null;

  const compliance = evaluateWorkPermitCompliance(data);

  // Resolver firma y datos profesionales desde data o localStorage
  let actSignature: string | null = data?.professionalSignature || null;
  let actStamp: string | null = data?.professionalStamp || null;
  let actName: string | null = data?.professionalName || null;
  let actLic: string | null = data?.professionalLicense || data?.license || null;

  try {
    const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
    const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;
    const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
    if (!actSignature) {
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = parsed.signature || legacySig || null;
        actStamp = actStamp || parsed.stamp || null;
      } else if (legacySig) {
        actSignature = legacySig;
      }
    }
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      actName = actName || pd.fullName || pd.name || null;
      actLic = actLic || pd.matricula || pd.license || null;
    }
  } catch {
    // ignore
  }

  const selectedTypeLabel =
    permitTypes.find((t) => t.id === data.tipoPermiso)?.label || 'Permiso de Trabajo Especial';

  const checklist: any[] = Array.isArray(data.checklist) ? data.checklist : [];
  const personal: any[] = Array.isArray(data.personal)
    ? data.personal.filter((p: any) => p?.nombre?.trim() || p?.dni?.trim())
    : [];
  const epps: string[] = Array.isArray(data.eppRequeridos) ? data.eppRequeridos.filter(Boolean) : [];

  // Resolver LOTO vinculado si existe
  let linkedLoto: any = null;
  if (data.lotoId) {
    try {
      const activeLotos = loadActiveLotoProcedures();
      linkedLoto = activeLotos.find((l: any) => String(l.id) === String(data.lotoId)) || null;
    } catch {
      linkedLoto = null;
    }
  }

  const cumpleCount = checklist.filter((c) => {
    const s = String(c.estado || '').trim();
    return s === 'Cumple' || s === 'SI';
  }).length;

  return (
    <div className="w-full flex justify-center py-3 bg-slate-100 print:bg-white print:py-0">
      <div
        id={id}
        className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-[8mm_10mm] bg-white text-slate-900 shadow-xl rounded-xl box-border mx-auto text-[8.5pt] font-sans print:shadow-none print:p-0 print:max-w-none print:rounded-none"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 8mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #ffffff !important; }
            .no-print { display: none !important; }
            .print-area {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              max-width: none !important;
              border: none !important;
              border-radius: 0 !important;
              min-height: 0 !important;
              height: auto !important;
              position: static !important;
            }
          `}
        </style>

        {/* Banda superior tricolor */}
        <div className="w-full h-1.5 bg-gradient-to-r from-slate-900 via-blue-600 to-emerald-600 rounded-t-lg mb-3" />

        {/* Encabezado Oficial */}
        <div
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="flex justify-between items-start border-b-2 border-slate-900 pb-2.5 mb-3 gap-3"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="bg-slate-900 text-white font-black text-[7pt] px-2 py-0.5 rounded uppercase tracking-wider">
                SISTEMA INTEGRADO H&amp;S
              </span>
              <span className="bg-rose-700 text-white font-black text-[7pt] px-2 py-0.5 rounded uppercase">
                DEC. 351/79 · DEC. 911/96 · RES. SRT 953/10
              </span>
            </div>
            <h1 className="m-0 text-[13pt] font-black text-slate-950 tracking-tight uppercase leading-tight">
              PERMISO DE TRABAJO ESPECIAL <span className="text-blue-700">(PTAR)</span>
            </h1>
            <div className="text-[8pt] font-extrabold text-blue-800 uppercase tracking-wide">
              {selectedTypeLabel} · LIBERACIÓN Y CONTROL DE TAREAS CRÍTICAS
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <CompanyLogo style={{ maxHeight: '38px', maxWidth: '130px', objectFit: 'contain' }} />
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-2 py-1 rounded-lg text-right">
              <div>
                <div className="text-[6.5pt] font-black text-slate-400 uppercase leading-none">N° PERMISO</div>
                <div className="text-[8.5pt] font-black text-blue-800 leading-tight">#{data.numeroPermiso || 'S/N'}</div>
              </div>
              <div className="h-5 w-px bg-slate-300" />
              <div>
                <div className="text-[6.5pt] font-black text-slate-400 uppercase leading-none">DICTAMEN</div>
                <div
                  className={`text-[8pt] font-black uppercase leading-tight ${
                    compliance.verdict === 'LIBERADO'
                      ? 'text-emerald-700'
                      : compliance.verdict === 'CONDICIONADO'
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                >
                  {compliance.verdict}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 1. Datos Generales */}
        <div
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="border border-slate-800 rounded-lg overflow-hidden mb-3 bg-white"
        >
          <div className="bg-slate-900 text-white font-black text-[7.5pt] px-2.5 py-1 uppercase tracking-wider flex justify-between items-center">
            <span>1. DATOS GENERALES DEL TRABAJO Y VIGENCIA</span>
            <span className="text-slate-300 font-mono text-[7pt]">
              Validez: {data.validezDesde || '08:00'} a {data.validezHasta || '18:00'} hs ({compliance.validityHours}h)
            </span>
          </div>
          <div className="grid grid-cols-2 border-b border-slate-200 text-[7.8pt]">
            <div className="p-2 border-r border-slate-200 bg-slate-50/50">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Cliente / Empresa</span>
              <span className="font-extrabold text-slate-900">{data.empresa || '-'}</span>
            </div>
            <div className="p-2 bg-slate-50/50">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Obra / Ubicación Exacta</span>
              <span className="font-extrabold text-slate-900">{data.obra || '-'}</span>
            </div>
          </div>
          <div className="grid grid-cols-4 text-[7.8pt]">
            <div className="p-2 border-r border-slate-200">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Fecha Emisión</span>
              <span className="font-bold text-slate-900">{formatPermitLocalDate(data.fecha)}</span>
            </div>
            <div className="p-2 border-r border-slate-200">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Horario Autorizado</span>
              <span className="font-bold text-slate-900">
                {data.validezDesde || '08:00'} - {data.validezHasta || '18:00'} hs
              </span>
            </div>
            <div className="p-2 border-r border-slate-200">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Tipo de Tarea</span>
              <span className="font-extrabold text-blue-800">{selectedTypeLabel}</span>
            </div>
            <div className="p-2">
              <span className="text-[6.5pt] font-black text-slate-500 uppercase block">Estado Operativo</span>
              <span className="font-extrabold text-slate-900">{data.estado || 'Borrador'}</span>
            </div>
          </div>
        </div>

        {/* Alertas de cumplimiento si el permiso está Condicionado o Bloqueado */}
        {compliance.alerts.length > 0 && (
          <div
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            className={`mb-3 p-2 rounded-lg border text-[7.2pt] ${
              compliance.verdict === 'BLOQUEADO'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <div className="font-black uppercase flex items-center gap-1.5 mb-0.5">
              <AlertTriangle size={12} /> Observaciones de Auditoría Normativa ({compliance.verdict})
            </div>
            <ul className="m-0 pl-4 list-disc space-y-0.5">
              {compliance.alerts.map((obs, idx) => (
                <li key={idx}>{obs}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 2. EPP Obligatorios y Bloqueo LOTO vinculado */}
        {(epps.length > 0 || data.lotoId) && (
          <div
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            className="grid grid-cols-12 gap-2.5 mb-3"
          >
            <div className={`${data.lotoId ? 'col-span-8' : 'col-span-12'} border border-slate-300 rounded-lg overflow-hidden`}>
              <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1 text-[7.2pt] font-black text-slate-800 uppercase flex items-center gap-1.5">
                <HardHat size={12} className="text-amber-600" /> 2. Elementos de Protección Personal (EPP) Obligatorios
              </div>
              <div className="p-2 flex flex-wrap gap-1.5 bg-white">
                {epps.length > 0 ? (
                  epps.map((epp, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold text-[7pt]"
                    >
                      ✓ {epp}
                    </span>
                  ))
                ) : (
                  <span className="text-[7pt] text-slate-400 italic">Sin EPP específicos cargados</span>
                )}
              </div>
            </div>

            {data.lotoId && (
              <div className="col-span-4 border border-amber-400 rounded-lg overflow-hidden bg-amber-50/40">
                <div className="bg-amber-600 text-white px-2.5 py-1 text-[7.2pt] font-black uppercase flex items-center gap-1.5">
                  <Lock size={12} /> Bloqueo LOTO Vinculado
                </div>
                <div className="p-2 text-[7pt] text-amber-950 font-semibold leading-snug">
                  <div className="font-black">
                    {linkedLoto?.equipmentName || linkedLoto?.equipo || `LOTO #${data.lotoId}`}
                  </div>
                  {linkedLoto?.location && <div className="text-amber-800">Sector: {linkedLoto.location}</div>}
                  <div className="text-[6.5pt] font-mono text-amber-700 mt-0.5">Estado: ACTIVO / BLOQUEADO</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. Checklist Preventivo */}
        {checklist.length > 0 && (
          <div className="mb-3">
            <div
              style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
              className="flex items-center justify-between mb-1.5 pb-1 border-b-2 border-slate-800"
            >
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={15} className="text-blue-700" />
                <h3 className="text-[8pt] font-black text-slate-900 m-0 uppercase tracking-wider">
                  3. Verificación Preventiva y Controles Pre-Operativos
                </h3>
              </div>
              <span className="text-[7pt] font-black px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                {cumpleCount} / {checklist.length} Conformes
              </span>
            </div>

            <div className="border border-slate-300 rounded-lg print:overflow-visible">
              <div
                style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
                className="grid grid-cols-[3.2fr_80px_1.8fr] bg-slate-100 px-2.5 py-1.5 border-b border-slate-300 font-black text-[7pt] text-slate-700 uppercase"
              >
                <div>Punto de Control / Requisito</div>
                <div className="text-center">Dictamen</div>
                <div>Observaciones</div>
              </div>
              {checklist.map((item: any, idx: number) => {
                const st = String(item.estado || '').trim();
                const isSI = st === 'Cumple' || st === 'SI';
                const isNA = st === 'N/A' || st === 'No Aplica' || st === 'NA';
                return (
                  <div
                    key={item.id || idx}
                    style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                    className={`grid grid-cols-[3.2fr_80px_1.8fr] gap-2 items-center px-2.5 py-1.5 border-b border-slate-200 last:border-b-0 text-[7.5pt] ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                    }`}
                  >
                    <div className="font-bold text-slate-900 leading-snug">{item.pregunta}</div>
                    <div className="flex justify-center">
                      {isSI ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[7pt] font-black">
                          ✓ SÍ
                        </span>
                      ) : isNA ? (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-300 text-[7pt] font-black">
                          — N/A
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[7pt] font-black">
                          ✗ NO
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600 font-medium">{item.observaciones || '—'}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Personal Autorizado */}
        {personal.length > 0 && (
          <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mb-3">
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b-2 border-slate-800">
              <div className="flex items-center gap-1.5">
                <Users size={15} className="text-blue-700" />
                <h3 className="text-[8pt] font-black text-slate-900 m-0 uppercase tracking-wider">
                  4. Personal Autorizado y Notificado ({personal.length})
                </h3>
              </div>
            </div>
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <div className="grid grid-cols-[30px_2fr_1.1fr_1.4fr] bg-slate-100 px-2.5 py-1 border-b border-slate-300 font-black text-[7pt] text-slate-700 uppercase">
                <div className="text-center">#</div>
                <div>Apellido y Nombre</div>
                <div>DNI / Legajo</div>
                <div className="text-center">Firma de Conformidad</div>
              </div>
              {personal.map((p: any, idx: number) => (
                <div
                  key={p.id || idx}
                  style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                  className={`grid grid-cols-[30px_2fr_1.1fr_1.4fr] gap-2 items-center px-2.5 py-1.5 border-b border-slate-200 last:border-b-0 text-[7.5pt] ${
                    idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'
                  }`}
                >
                  <div className="text-center font-black text-slate-400">{idx + 1}</div>
                  <div className="font-bold text-slate-900">{p.nombre || '-'}</div>
                  <div className="font-mono text-slate-700">{p.dni || '-'}</div>
                  <div className="h-6 border-b border-dashed border-slate-400" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. Observaciones Generales (si existen) */}
        {data.observacionesGenerales && String(data.observacionesGenerales).trim() && (
          <div
            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
            className="mb-3 border border-slate-300 rounded-lg overflow-hidden"
          >
            <div className="bg-slate-100 border-b border-slate-300 px-2.5 py-1 text-[7.2pt] font-black text-slate-800 uppercase">
              5. Observaciones y Condiciones Particulares
            </div>
            <div className="p-2 bg-slate-50/50 text-[7.5pt] text-slate-800 whitespace-pre-wrap leading-snug">
              {data.observacionesGenerales}
            </div>
          </div>
        )}

        {/* 6. Cierre y Cancelación del Permiso */}
        <div
          style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
          className="mb-3 border border-slate-400 rounded-lg overflow-hidden bg-slate-50/40"
        >
          <div className="bg-slate-800 text-white px-2.5 py-1 text-[7.2pt] font-black uppercase flex items-center gap-1.5">
            <ClipboardCheck size={12} /> Cierre / Devolución del Permiso al Finalizar la Tarea
          </div>
          <div className="grid grid-cols-3 gap-2 p-2 text-[7pt] text-slate-700">
            <div>
              <strong>Área limpia, ordenada y libre de riesgos:</strong> [ &nbsp; ] SÍ &nbsp; [ &nbsp; ] NO
            </div>
            <div>
              <strong>Hora de cierre real:</strong> ____:____ hs
            </div>
            <div>
              <strong>Firma de Cierre:</strong> ______________________
            </div>
          </div>
        </div>

        {/* Firmas Oficiales Estandarizadas */}
        <div style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }} className="mt-2">
          <PdfSignatures
            compact={true}
            hideFooter={true}
            data={{
              ...data,
              professionalName: actName || undefined,
              professionalLicense: actLic || undefined,
              professionalSignature: actSignature || undefined,
              professionalStamp: actStamp || undefined,
            }}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'OPERADOR / SOLICITANTE',
                    subtitle: 'Aclaración y Firma',
                    signatureUrl: data.operatorSignature || data.firmas?.solicitante?.sign || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                    subtitle: (actName || 'Profesional Emisor').toUpperCase(),
                    signatureUrl: actSignature || data.professionalSignature || data.firmas?.ehs?.sign || null,
                    stampUrl: data.professionalStamp || actStamp || null,
                    isProfessional: true,
                    license: actLic || undefined,
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISOR / EMPLEADOR',
                    subtitle: 'Aprobación / Autorización',
                    signatureUrl: data.supervisorSignature || data.firmas?.supervisor?.sign || null,
                    isProfessional: false,
                  }
                : null
            }
          />
        </div>

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
