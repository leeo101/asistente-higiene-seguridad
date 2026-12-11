import React, { useRef } from 'react';
import { Calendar, Flame, MapPin } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { evaluateExtinguisherExpiration } from '../utils/extinguisherHelpers';

const getStatus = (dueDateStr: string) => {
  if (!dueDateStr) return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
  try {
    const d = new Date(dueDateStr + 'T12:00:00Z');
    if (isNaN(d.getTime())) return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
    const base = d.toLocaleDateString('es-AR');
    const st = evaluateExtinguisherExpiration(dueDateStr);
    return { text: st.text === 'Por vencer' ? 'Próximo' : st.text === 'Sin Datos' ? 'Sin Dato' : st.text, color: st.color, vto: st.expirationDate || '-', base: st.expirationDate || '-' };
    const today = new Date();
    const diffDays = Math.ceil(((d as any) - (today as any)) / (1000 * 60 * 60 * 24));
    const formattedDate = d.toLocaleDateString('es-AR');

    if (diffDays < 0) return { text: 'Vencido', color: '#dc2626', vto: formattedDate, base };
    if (diffDays <= 30) return { text: 'Próximo', color: '#d97706', vto: formattedDate, base };
    return { text: 'Vigente', color: '#166534', vto: formattedDate, base };
  } catch (e) {
    return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
  }
};

const getPHStatus = (dueDateStr: string) => {
  if (!dueDateStr) return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
  try {
    const d = new Date(dueDateStr + 'T12:00:00Z');
    if (isNaN(d.getTime())) return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
    const base = d.toLocaleDateString('es-AR');
    const st = evaluateExtinguisherExpiration(dueDateStr);
    return { text: st.text === 'Por vencer' ? 'Próximo' : st.text === 'Sin Datos' ? 'Sin Dato' : st.text, color: st.color, vto: st.expirationDate || '-', base: st.expirationDate || '-' };

    const today = new Date();
    const diffDays = Math.ceil(((d as any) - (today as any)) / (1000 * 60 * 60 * 24));
    const formattedDate = d.toLocaleDateString('es-AR');

    if (diffDays < 0) return { text: 'Vencido', color: '#dc2626', vto: formattedDate, base };
    if (diffDays <= 30) return { text: 'Próximo', color: '#d97706', vto: formattedDate, base };
    return { text: 'Vigente', color: '#166534', vto: formattedDate, base };
  } catch (e) {
    return { text: 'Sin Dato', color: '#64748b', vto: '-', base: '-' };
  }
};

const formatType = (tipo: string) => {
  if (!tipo) return 'N/A';
  return tipo;
};

export default function ExtinguisherPdfGenerator({ extinguishers, showSignatures, globalSignatures }: {extinguishers: any[];showSignatures?: {operator: boolean;professional: boolean;supervisor: boolean;};globalSignatures?: {operatorSignature?: string;supervisorSignature?: string;};}): React.ReactElement | null {
  const componentRef = useRef<HTMLDivElement>(null);
  const isLandscape = (extinguishers || []).length > 15; // Auto rotate if many

  const vencidosCount = (extinguishers || []).filter((e) => {
    const cargaStatus = getStatus(e.vencimientoRecarga || e.ultimaCarga).text;
    const phStatus = getPHStatus(e.vencimientoPH || e.ultimaPH).text;
    return cargaStatus === 'Vencido' || phStatus === 'Vencido';
  }).length;

  const porVencerCount = (extinguishers || []).filter((e) => {
    const cargaStatus = getStatus(e.vencimientoRecarga || e.ultimaCarga).text;
    const phStatus = getPHStatus(e.vencimientoPH || e.ultimaPH).text;
    return cargaStatus === 'Próximo' || phStatus === 'Próximo';
  }).length;

  const stats = {
    total: extinguishers.length,
    vencidos: vencidosCount,
    porVencer: porVencerCount,
    operativos: Math.max(0, extinguishers.length - vencidosCount)
  };

  return (
    <div id="extinguisher-pdf-wrap" className="pb-[0] w-full" data-orientation={isLandscape ? 'landscape' : 'portrait'}>
            <div className="overflow-x-auto w-full">
                <div
          id="pdf-content"
          className="pdf-container card print-area bg-white text-slate-900 rounded-[8px] w-full box-border"
          ref={componentRef}
          style={{
            maxWidth: isLandscape ? '297mm' : '210mm',
            padding: '6mm 4mm',
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            color: '#0f172a'
          }}>
          
                    <style type="text/css" media="print">
                        {`
                            @page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 10mm; }
                            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                            .no-print { display: none !important; }
                            .print-area { 
                                box-shadow: none !important; 
                                margin: 0 !important; 
                                padding: 2mm 0 !important; 
                                width: 100% !important; 
                                max-width: 100% !important; 
                                border: none !important;
                                border-radius: 0 !important;
                                height: auto !important;
                                box-sizing: border-box !important;
                            }
                            #extinguisher-pdf-wrap {
                                padding-top: 0 !important;
                                padding-bottom: 0 !important;
                                min-height: 0 !important;
                                margin: 0 !important;
                                display: block !important;
                            }
                            #extinguisher-pdf-wrap > div {
                                display: block !important;
                            }
                            .company-logo {
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                                color-adjust: exact !important;
                            }
                            .text-vencido {
                                color: #dc2626 !important;
                                -webkit-text-fill-color: #dc2626 !important;
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                            }
                            tbody.ext-row {
                                break-inside: avoid !important;
                                page-break-inside: avoid !important;
                            }
                            tbody.ext-row tr {
                                break-inside: avoid !important;
                                page-break-inside: avoid !important;
                            }
                        `}
                    </style>
                    {/* Top Accent Line tricolor */}
                    <div className="w-full h-2 bg-gradient-to-r from-red-700 via-amber-500 to-emerald-600 rounded-t-xl mb-3"></div>

                    {/* Header Ejecutivo */}
                    <div className="border-b-2 border-slate-900 pb-3 mb-3 flex justify-between items-start">
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="bg-slate-900 text-white font-black text-[8pt] px-2 py-0.5 rounded uppercase tracking-wider">
                                    PROTECCIÓN CONTRA INCENDIOS
                                </span>
                                <span className="bg-slate-100 text-slate-700 font-bold text-[8pt] px-2 py-0.5 rounded border border-slate-300 uppercase">
                                    NORMA IRAM 3517-II · DEC. 351/79 CAP. 18
                                </span>
                                {stats.vencidos > 0 ? (
                                    <span className="bg-red-600 text-white font-black text-[8pt] px-2 py-0.5 rounded uppercase animate-pulse">
                                        🚨 {stats.vencidos} EQUIPOS VENCIDOS
                                    </span>
                                ) : (
                                    <span className="bg-emerald-600 text-white font-black text-[8pt] px-2 py-0.5 rounded uppercase">
                                        ✓ DOTACIÓN EN REGLA
                                    </span>
                                )}
                            </div>
                            <h1 style={{ color: '#0f172a' }} className="m-0 text-[16pt] font-[900] uppercase tracking-tight">
                                Planilla de Inspección y Control de Extintores
                            </h1>
                            <p style={{ color: '#475569' }} className="m-0 text-[8.5pt] font-[700] flex items-center gap-3">
                                <span><Calendar size={13} className="inline align-middle mr-1 text-slate-500" /> Fecha de Relevamiento: {new Date().toLocaleDateString('es-AR')}</span>
                                <span>•</span>
                                <span>Auditoría Periódica de Parque de Extintores</span>
                            </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                            <CompanyLogo style={{ maxHeight: '38px', maxWidth: '130px', objectFit: 'contain' }} />
                            <div className="text-[8pt] font-mono text-slate-500 font-bold">
                                REVISIÓN MENSUAL
                            </div>
                        </div>
                    </div>

                    {/* Resumen KPI de Parque de Matafuegos */}
                    <div className="grid grid-cols-4 gap-2 mb-3 avoid-break">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-800 flex items-center justify-center font-black text-xs shrink-0">
                                <Flame size={14} />
                            </div>
                            <div>
                                <div className="text-[7pt] font-black text-slate-500 uppercase">Total Parque</div>
                                <div className="text-[11pt] font-black text-slate-900">{stats.total} Equipos</div>
                            </div>
                        </div>

                        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2 flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shrink-0">
                                ✓
                            </div>
                            <div>
                                <div className="text-[7pt] font-black text-emerald-800 uppercase">Operativos / OK</div>
                                <div className="text-[11pt] font-black text-emerald-700">{stats.operativos} ({stats.total > 0 ? Math.round((stats.operativos / stats.total) * 100) : 0}%)</div>
                            </div>
                        </div>

                        <div className={`rounded-xl p-2 flex items-center gap-2 border ${stats.vencidos > 0 ? 'bg-red-50 border-red-300' : 'bg-slate-50 border-slate-200'}`}>
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0 ${stats.vencidos > 0 ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                                ⚠
                            </div>
                            <div>
                                <div className={`text-[7pt] font-black uppercase ${stats.vencidos > 0 ? 'text-red-700' : 'text-slate-500'}`}>Vencidos</div>
                                <div className={`text-[11pt] font-black ${stats.vencidos > 0 ? 'text-red-700' : 'text-slate-700'}`}>{stats.vencidos} Equipos</div>
                            </div>
                        </div>

                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black text-xs shrink-0">
                                ⏱
                            </div>
                            <div>
                                <div className="text-[7pt] font-black text-amber-800 uppercase">A Vencer (30d)</div>
                                <div className="text-[11pt] font-black text-amber-700">{stats.porVencer} Equipos</div>
                            </div>
                        </div>
                    </div>

                    <div className="block">
                        {(() => {
              if (!extinguishers || extinguishers.length === 0) {
                return (
                  <div className="p-[20px] text-center text-[#64748b]">
                                        No hay extintores registrados.
                                    </div>);

              }

              const grouped = extinguishers.reduce((acc, ext) => {
                const key = (ext.empresa || '').trim().toUpperCase() || 'SIN EMPRESA ESPECIFICADA';
                if (!acc[key]) acc[key] = [];
                acc[key].push(ext);
                return acc;
              }, {});

              const sortedCompanies = Object.keys(grouped).sort();

              return sortedCompanies.map((empresa) => {
                const group = grouped[empresa].sort((a: any, b: any) => {
                  const valA = String(a.chapa || a.numero || '');
                  const valB = String(b.chapa || b.numero || '');
                  return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' });
                });

                // En la 1ª página están el encabezado ejecutivo, tricolor y KPIs (~100mm),
                // por lo que entran cómodamente 6 extintores sin cortar filas.
                // En las páginas subsiguientes entran hasta 8 extintores con sus observaciones.
                const chunks: any[][] = [];
                let currentChunk: any[] = [];
                let isFirstChunkOverall = sortedCompanies.indexOf(empresa) === 0;

                for (let i = 0; i < group.length; i++) {
                  const limit = (isFirstChunkOverall && chunks.length === 0) ? 6 : 8;
                  currentChunk.push(group[i]);
                  if (currentChunk.length === limit || i === group.length - 1) {
                    chunks.push(currentChunk);
                    currentChunk = [];
                  }
                }

                return (
                  <div key={empresa} className="block mb-[8px]">
                    {chunks.map((chunk, chunkIdx) =>
                    <div 
                      key={`${empresa}-chunk-${chunkIdx}`} 
                      className="mb-[6px]"
                      style={{ breakInside: 'auto', pageBreakInside: 'auto' }}
                    >
                      {/* Company Header */}
                      <div style={{ color: '#0f172a', backgroundColor: '#f8fafc', borderColor: '#cbd5e1', pageBreakInside: 'avoid', breakInside: 'avoid', pageBreakAfter: 'avoid', breakAfter: 'avoid' }} className="p-[6px_10px] rounded-[6px] flex items-center gap-[8px] border-[1.5px] mb-[4px]">
                        <span style={{ color: '#0f172a' }} className="text-[10.5pt] font-[900]">
                          🏢 {empresa} {chunkIdx > 0 ? '(Continuación)' : ''}
                        </span>
                                                    {chunkIdx === 0 &&
                                                        <span style={{ backgroundColor: '#e2e8f0', color: '#334155' }} className="text-[8.5pt] p-[2px_8px] rounded-[10px] font-[700]">
                                                            {group.length} extintores
                                                        </span>
                                                    }
                                                </div>

                                                {/* Compact Table */}
                                                <table className="table-fixed w-full border-collapse break-words text-[8.5pt] mt-[0px]" style={{ pageBreakInside: 'auto', breakInside: 'auto', width: '100%', boxSizing: 'border-box' }}>
                                                    <thead>
                                                        <tr style={{ pageBreakInside: 'avoid', breakInside: 'avoid', backgroundColor: '#f1f5f9' }}>
                                                            <th style={{ color: '#0f172a', width: '9%' }} className="p-[4px_4px] text-center font-[900]">Nº/CHAPA</th>
                                                            <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900]">TIPO</th>
                                                            <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900]">F. FABRICACIÓN</th>
                                                            <th style={{ color: '#0f172a', width: '17%' }} className="p-[4px_6px] text-left font-[900]">UBICACIÓN</th>
                                                            <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900]">VENC. CARGA</th>
                                                            <th style={{ color: '#0f172a', width: '14%' }} className="p-[4px_6px] text-left font-[900]">VENC. PH</th>
                                                            <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900]">ÚLTIMA INSP.</th>
                                                        </tr>
                                                    </thead>
                                                    {chunk.map((ext: any, idx: number) => {
                          const prevChunksCount = chunks.slice(0, chunkIdx).reduce((sum, c) => sum + c.length, 0);
                          const globalIdx = prevChunksCount + idx;
                          const sCarga = getStatus(ext?.vencimientoRecarga || ext?.ultimaCarga);
                          const sPH = getPHStatus(ext?.vencimientoPH || ext?.ultimaPH);
                          const lastInspection = ext?.inspections && ext.inspections.length > 0 ? ext.inspections[ext.inspections.length - 1] : null;

                          const getFabInfo = () => {
                            if (!ext?.fechaFabricacion) return { base: '-', vto: '-', expired: false };
                            try {
                              const d = new Date(ext.fechaFabricacion + 'T12:00:00Z');
                              if (isNaN(d.getTime())) return { base: '-', vto: '-', expired: false };
                              const base = d.toLocaleDateString('es-AR');
                              d.setFullYear(d.getFullYear() + 20);
                              const vto = d.toLocaleDateString('es-AR');
                              return { base, vto, expired: d.getTime() < new Date().getTime() };
                            } catch {return { base: '-', vto: '-', expired: false };}
                          };
                          const fabInfo = getFabInfo();
                          const fFabBg = 'transparent';
                          const fFabColor = fabInfo.expired ? '#dc2626' : '#475569';

                          const cargaBg = 'transparent';
                          const cargaColor = sCarga.text === 'Vencido' ? '#dc2626' : sCarga.color;

                          const phBg = 'transparent';
                          const phColor = sPH.text === 'Vencido' ? '#dc2626' : sPH.color;

                          const hasObs = !!(lastInspection && lastInspection.observacion);

                          const rowBg = globalIdx % 2 === 0 ? '#ffffff' : '#f8fafc';

                          return (
                            <tbody key={`${empresa}-${globalIdx}`} className="ext-row" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                                                                    <tr style={{ background: rowBg, pageBreakInside: 'avoid', breakInside: 'avoid', borderTop: '1px solid #e2e8f0' }}>
                                                                        <td style={{ padding: '5px 4px', textAlign: 'center', fontWeight: 900, color: '#0f172a', fontSize: '9pt' }}>
                                                                            <div style={{ fontSize: '7pt', color: '#94a3b8', marginBottom: '1px' }}>{globalIdx + 1}</div>
                                                                            <div>{ext?.numero || ext?.chapa || '-'}</div>
                                                                        </td>
                                                                        <td style={{ padding: '5px 6px', color: '#374151', fontWeight: 600, fontSize: '8pt' }}>{formatType(ext?.tipo)}</td>
                                                                        <td style={{ padding: '5px 6px', fontSize: '7.5pt' }}>
                                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                                                                <span style={{ color: '#475569' }}>Fab: <span style={{ fontWeight: 600 }}>{fabInfo.base}</span></span>
                                                                                <span style={{ color: fFabColor, fontWeight: fabInfo.expired ? 800 : 600 }}>Vto: {fabInfo.vto}</span>
                                                                            </div>
                                                                        </td>
                                                                        <td style={{ padding: '5px 6px', color: '#475569', fontSize: '8pt' }}>{ext?.ubicacion || 'Sin ubicación'}</td>
                                                                        <td style={{ padding: '5px 6px', fontSize: '7.5pt' }}>
                                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                                                                <span style={{ color: '#475569' }}>Carga: <span style={{ fontWeight: 600 }}>{sCarga.base}</span></span>
                                                                                <span style={{ color: cargaColor, fontWeight: sCarga.text === 'Vencido' ? 800 : 600 }}>Vto: {sCarga.vto}</span>
                                                                            </div>
                                                                        </td>
                                                                        <td style={{ padding: '5px 6px', fontSize: '7.5pt' }}>
                                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                                                                <span style={{ color: '#475569' }}>PH: <span style={{ fontWeight: 600 }}>{sPH.base}</span></span>
                                                                                <span style={{ color: phColor, fontWeight: sPH.text === 'Vencido' ? 800 : 600 }}>Vto: {sPH.vto}</span>
                                                                            </div>
                                                                        </td>
                                                                        <td style={{ padding: '5px 6px' }}>
                                                                            {lastInspection ?
                                   <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '7.5pt' }}>
                                                                                        {new Date(lastInspection.fechaVisita + 'T12:00:00Z').toLocaleDateString('es-AR')}
                                                                                    </span> :
                                   <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '7.5pt' }}>Sin insp.</span>
                                   }
                                                                        </td>
                                                                    </tr>
                                                                    <tr style={{ background: rowBg, pageBreakInside: 'avoid', breakInside: 'avoid', borderBottom: '1px solid #e2e8f0' }}>
                                                                        <td colSpan={7} style={{ padding: '0 6px 4px 6px' }}>
                                                                            <div style={{ border: hasObs ? '1px dashed #dc2626' : '1px dashed #cbd5e1', color: hasObs ? '#dc2626' : '#475569', borderRadius: '4px', padding: '2px 5px', fontSize: '7pt', backgroundColor: '#ffffff', minHeight: '16px' }}>
                                                                                <strong style={{ color: '#334155' }}>Obs:</strong> <span style={{ color: hasObs ? '#dc2626' : '#64748b', fontWeight: hasObs ? 700 : 400 }}>{hasObs ? lastInspection.observacion : ''}</span>
                                                                            </div>
                                                                        </td>
                                                                    </tr>
                                                                </tbody>);

                        })}
                                                </table>
                                            </div>
                    )}
                                    </div>);

              });
            })()}
                    </div>
                    {/* Signatures + Branding Footer */}
                    {showSignatures && (showSignatures.operator || showSignatures.professional || showSignatures.supervisor) ? (
                        <div
                            className="avoid-break avoid-break-strictly break-inside-avoid w-full block mt-3"
                            data-avoid-break="true"
                            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                        >
                            {(() => {
                                let actSignature = null;
                                let actStamp = null;
                                let actName = null;
                                let actLic = null;
                                let actTitle = null;

                                try {
                                    const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
                                    const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;
                                    if (lsStamp) {
                                        const parsed = JSON.parse(lsStamp);
                                        actSignature = parsed.signature;
                                        actStamp = parsed.stamp;
                                    } else if (legacySig) {
                                        actSignature = legacySig;
                                    }
                                    const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
                                    if (lsPersonal) {
                                        const pd = JSON.parse(lsPersonal);
                                        actName = pd.name || pd.fullName;
                                        actLic = pd.license || pd.matricula;
                                        actTitle = pd.profession || pd.profesion || pd.title || pd.titulo;
                                    }
                                } catch (e) {}

                                if (!actTitle || actTitle === 'Técnico' || actTitle === 'PROFESIONAL') {
                                    actTitle = 'Técnico Universitario en Higiene y Seguridad Laboral';
                                }

                                return (
                                    <PdfSignatures
                                        compact={true}
                                        hideFooter={true}
                                        data={{
                                            showSignatures,
                                            operatorSignature: globalSignatures?.operatorSignature,
                                            supervisorSignature: globalSignatures?.supervisorSignature,
                                            professionalSignature: actSignature,
                                            professionalStamp: actStamp,
                                            professionalName: actName,
                                            professionalLicense: actLic,
                                            professionalTitle: actTitle
                                        }}
                                        box1={showSignatures?.operator ? {
                                            title: 'RESPONSABLE DEL RELEVAMIENTO',
                                            subtitle: 'Inspección y Control de Campo',
                                            signatureUrl: globalSignatures?.operatorSignature || null,
                                            isProfessional: false
                                        } : null}
                                        box2={showSignatures?.professional !== false ? {
                                            title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                                            subtitle: (actName || 'Profesional').toUpperCase(),
                                            signatureUrl: actSignature,
                                            stampUrl: actStamp,
                                            isProfessional: true,
                                            license: actLic,
                                            profession: actTitle
                                        } : null}
                                        box3={showSignatures?.supervisor ? {
                                            title: 'RESPONSABLE DEL ESTABLECIMIENTO',
                                            subtitle: 'Conformidad y Recepción',
                                            signatureUrl: globalSignatures?.supervisorSignature || null,
                                            isProfessional: false
                                        } : null}
                                    />
                                );
                            })()}
                            <div className="mt-1.5">
                                <PdfBrandingFooter />
                            </div>
                        </div>
                    ) : (
                        <div
                            className="avoid-break avoid-break-strictly break-inside-avoid w-full block mt-2.5"
                            data-avoid-break="true"
                            style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                        >
                            <PdfBrandingFooter />
                        </div>
                    )}
                </div>
            </div>
        </div>);

}