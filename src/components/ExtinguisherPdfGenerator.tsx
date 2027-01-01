import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { evaluateExtinguisherExpiration, getExtinguisherCategory } from '../utils/extinguisherHelpers';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';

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

  const list = extinguishers || [];
  let vencidosCount = 0;
  let porVencerCount = 0;
  let sinDatosCount = 0;
  let operativosCount = 0;

  list.forEach((e) => {
    const cat = getExtinguisherCategory(e);
    if (cat === 'vencidos') vencidosCount += 1;
    else if (cat === 'sinDatos') sinDatosCount += 1;
    else if (cat === 'porVencer') {
      porVencerCount += 1;
      operativosCount += 1;
    } else {
      operativosCount += 1;
    }
  });

  const stats = {
    total: list.length,
    vencidos: vencidosCount,
    porVencer: porVencerCount,
    sinDatos: sinDatosCount,
    operativos: operativosCount
  };

  return (
    <div id="extinguisher-pdf-wrap" className="pb-[0] w-full" data-orientation={isLandscape ? 'landscape' : 'portrait'}>
            <div className="overflow-x-auto w-full">
                <div
          id="pdf-content"
          className="pdf-container card print-area ext-pdf-root bg-white text-slate-900 rounded-[8px] w-full box-border"
          ref={componentRef}
          style={{
            maxWidth: isLandscape ? '297mm' : '210mm',
            padding: '10mm 12mm',
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            color: '#0f172a'
          }}>
          
                    <style type="text/css" media="print">
                        {`
                            @page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 0; }
                            html, body {
                                margin: 0 !important;
                                padding: 0 !important;
                                background: #ffffff !important;
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                                color-adjust: exact !important;
                            }
                            #pdf-content.ext-pdf-root,
                            #pdf-content.ext-pdf-root * {
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                                color-adjust: exact !important;
                                box-sizing: border-box !important;
                            }
                            .no-print { display: none !important; }
                            #pdf-content.pdf-container.print-area.ext-pdf-root { 
                                box-shadow: none !important; 
                                margin: 0 !important; 
                                padding: 10mm 12mm !important; 
                                width: 100% !important; 
                                max-width: 100% !important; 
                                border: none !important;
                                border-radius: 0 !important;
                                height: auto !important;
                                box-sizing: border-box !important;
                            }
                            table.ext-company-table thead {
                                display: table-header-group !important;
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
                    {/* Top Accent Line Industrial Técnico */}
                    <div className="w-full h-1.5 rounded-t mb-3" style={{ backgroundColor: '#0F172A', borderBottom: '2px solid #F59E0B' }}></div>

                    {/* Header Técnico */}
                    <div className="border-b-2 border-slate-900 pb-3 mb-3 flex justify-between items-start">
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="bg-slate-900 text-white font-mono font-bold text-[7.5pt] px-2 py-0.5 rounded uppercase tracking-wider">
                                    PROTECCIÓN CONTRA INCENDIOS
                                </span>
                                <span className="bg-slate-100 text-slate-700 font-mono font-bold text-[7.5pt] px-2 py-0.5 rounded border border-slate-300 uppercase">
                                    IRAM 3517-II · DEC. 351/79 CAP. 18 · NFPA 10
                                </span>
                                {stats.vencidos > 0 ? (
                                    <span className="bg-red-600 text-white font-mono font-bold text-[7.5pt] px-2 py-0.5 rounded uppercase">
                                        {stats.vencidos} {stats.vencidos === 1 ? 'EQUIPO VENCIDO' : 'EQUIPOS VENCIDOS'}
                                    </span>
                                ) : stats.sinDatos > 0 ? (
                                    <span className="bg-amber-600 text-white font-mono font-bold text-[7.5pt] px-2 py-0.5 rounded uppercase">
                                        {stats.sinDatos} SIN DATOS / A VERIFICAR
                                    </span>
                                ) : (
                                    <span className="bg-emerald-600 text-white font-mono font-bold text-[7.5pt] px-2 py-0.5 rounded uppercase">
                                        DOTACIÓN CONFORME
                                    </span>
                                )}
                            </div>
                            <h1 style={{ color: '#0f172a' }} className="m-0 text-[15.5pt] font-[900] uppercase tracking-tight">
                                Planilla de Inspección y Control de Extintores
                            </h1>
                            <p style={{ color: '#475569' }} className="m-0 text-[8.5pt] font-[600] flex items-center gap-2">
                                <span><Calendar size={12} className="inline align-middle mr-1 text-slate-500" /> Fecha de Relevamiento: {new Date().toLocaleDateString('es-AR')}</span>
                                <span>·</span>
                                <span>Control Periódico de Parque de Extintores</span>
                            </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                            <CompanyLogo style={{ maxHeight: '38px', maxWidth: '130px', objectFit: 'contain' }} />
                            <div className="text-[7.5pt] font-mono text-slate-500 font-bold">
                                REVISIÓN PERIÓDICA
                            </div>
                        </div>
                    </div>

                    {/* Resumen KPI de Parque de Matafuegos */}
                    <div className="grid grid-cols-5 gap-1.5 mb-3 avoid-break">
                        <div className="bg-white border border-slate-300 rounded-md p-2">
                            <div className="text-[6.5pt] font-mono font-bold text-slate-500 uppercase">Total Parque</div>
                            <div className="text-[10.5pt] font-black text-slate-900">
                                {stats.total} {stats.total === 1 ? 'Equipo' : 'Equipos'}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-300 rounded-md p-2">
                            <div className="text-[6.5pt] font-mono font-bold text-slate-500 uppercase">Operativos / OK</div>
                            <div className="text-[10.5pt] font-black text-emerald-700">
                                {stats.operativos} ({stats.total > 0 ? Math.round((stats.operativos / stats.total) * 100) : 0}%)
                            </div>
                        </div>

                        <div className="bg-white border border-slate-300 rounded-md p-2">
                            <div className="text-[6.5pt] font-mono font-bold text-slate-500 uppercase">Vencidos</div>
                            <div className={`text-[10.5pt] font-black ${stats.vencidos > 0 ? 'text-red-700' : 'text-slate-700'}`}>
                                {stats.vencidos} {stats.vencidos === 1 ? 'Equipo' : 'Equipos'}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-300 rounded-md p-2">
                            <div className="text-[6.5pt] font-mono font-bold text-slate-500 uppercase">A Vencer (30d)</div>
                            <div className="text-[10.5pt] font-black text-amber-700">
                                {stats.porVencer} {stats.porVencer === 1 ? 'Equipo' : 'Equipos'}
                            </div>
                        </div>

                        <div className="bg-white border border-slate-300 rounded-md p-2">
                            <div className="text-[6.5pt] font-mono font-bold text-slate-500 uppercase">Sin Datos / Verif.</div>
                            <div className={`text-[10.5pt] font-black ${stats.sinDatos > 0 ? 'text-slate-700' : 'text-slate-400'}`}>
                                {stats.sinDatos} {stats.sinDatos === 1 ? 'Equipo' : 'Equipos'}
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

                const countLabel = `${group.length} ${group.length === 1 ? 'extintor' : 'extintores'}`;

                return (
                  <div key={empresa} className="block mb-[10px]">
                    <table
                      className="ext-company-table table-fixed w-full border-collapse break-words text-[8.2pt] mt-[0px]"
                      style={{ pageBreakInside: 'auto', breakInside: 'auto', width: '100%', boxSizing: 'border-box' }}
                    >
                      <thead style={{ display: 'table-header-group' }}>
                        <tr style={{ pageBreakInside: 'avoid', breakInside: 'avoid', backgroundColor: '#f8fafc' }}>
                          <th
                            colSpan={7}
                            style={{
                              color: '#0f172a',
                              backgroundColor: '#f8fafc',
                              border: '1.5px solid #cbd5e1',
                              padding: '5px 9px',
                              textAlign: 'left'
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <span style={{ color: '#0f172a' }} className="text-[9.5pt] font-[900] uppercase">
                                {empresa}
                              </span>
                              <span style={{ backgroundColor: '#e2e8f0', color: '#334155' }} className="text-[8pt] px-2 py-0.5 rounded-full font-[700]">
                                {countLabel}
                              </span>
                            </div>
                          </th>
                        </tr>
                        <tr style={{ pageBreakInside: 'avoid', breakInside: 'avoid', backgroundColor: '#f1f5f9' }}>
                          <th style={{ color: '#0f172a', width: '11%', whiteSpace: 'nowrap' }} className="p-[4px_4px] text-center font-[900] border border-slate-300">N°/CHAPA</th>
                          <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">TIPO</th>
                          <th style={{ color: '#0f172a', width: '15%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">F. FABRICACIÓN</th>
                          <th style={{ color: '#0f172a', width: '17%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">UBICACIÓN</th>
                          <th style={{ color: '#0f172a', width: '14%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">VENC. CARGA</th>
                          <th style={{ color: '#0f172a', width: '14%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">VENC. PH</th>
                          <th style={{ color: '#0f172a', width: '14%' }} className="p-[4px_6px] text-left font-[900] border border-slate-300">ÚLTIMA INSP.</th>
                        </tr>
                      </thead>
                      {group.map((ext: any, globalIdx: number) => {
                        const sCarga = getStatus(ext?.vencimientoRecarga || ext?.ultimaCarga);
                        const sPH = getPHStatus(ext?.vencimientoPH || ext?.ultimaPH);
                        const lastInspection = ext?.inspections && ext.inspections.length > 0 ? ext.inspections[ext.inspections.length - 1] : null;

                        const getFabInfo = () => {
                          if (!ext?.fechaFabricacion) return { base: '-', vto: '-', expired: false };
                          try {
                            const d = new Date(ext.fechaFabricacion + 'T12:00:00Z');
                            if (isNaN(d.getTime())) return { base: '-', vto: '-', expired: false };
                            const base = d.toLocaleDateString('es-AR');
                            const maxYears = /co2|co₂|anh[ií]drido/i.test(String(ext?.tipo || '')) ? 30 : 20;
                            d.setFullYear(d.getFullYear() + maxYears);
                            const vto = d.toLocaleDateString('es-AR');
                            return { base, vto, expired: d.getTime() < new Date().getTime() };
                          } catch {return { base: '-', vto: '-', expired: false };}
                        };
                        const fabInfo = getFabInfo();
                        const fFabColor = fabInfo.expired ? '#dc2626' : '#475569';
                        const cargaColor = sCarga.text === 'Vencido' ? '#dc2626' : sCarga.color;
                        const phColor = sPH.text === 'Vencido' ? '#dc2626' : sPH.color;

                        const obsText = String(lastInspection?.observacion || ext?.observaciones || '').trim();
                        const hasObs = obsText.length > 0;
                        const rowBg = globalIdx % 2 === 0 ? '#ffffff' : '#f8fafc';

                        return (
                          <tbody key={`${empresa}-${globalIdx}`} className="ext-row" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}>
                            <tr style={{ background: rowBg, pageBreakInside: 'avoid', breakInside: 'avoid', borderTop: '1px solid #e2e8f0', borderBottom: hasObs ? 'none' : '1px solid #e2e8f0' }}>
                              <td style={{ padding: '4px 4px', textAlign: 'center', fontWeight: 900, color: '#0f172a', fontSize: '8.5pt', whiteSpace: 'nowrap' }}>
                                <div style={{ fontSize: '6.8pt', color: '#94a3b8', marginBottom: '1px' }}>{globalIdx + 1}</div>
                                <div>{ext?.numero || ext?.chapa || '-'}</div>
                              </td>
                              <td style={{ padding: '4px 6px', color: '#374151', fontWeight: 600, fontSize: '7.8pt' }}>
                                <div>{formatType(ext?.tipo)}</div>
                                {(ext?.capacidad || ext?.potencialExtintor) && (
                                  <div style={{ fontSize: '6.8pt', color: '#64748b', fontWeight: 700 }}>
                                    {[ext?.capacidad, ext?.potencialExtintor].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '4px 6px', fontSize: '7.3pt' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                  <span style={{ color: '#475569' }}>Fab: <span style={{ fontWeight: 600 }}>{fabInfo.base}</span></span>
                                  <span style={{ color: fFabColor, fontWeight: fabInfo.expired ? 800 : 600 }}>Vto: {fabInfo.vto}</span>
                                </div>
                              </td>
                              <td style={{ padding: '4px 6px', color: '#475569', fontSize: '7.8pt' }}>{ext?.ubicacion || 'Sin ubicación'}</td>
                              <td style={{ padding: '4px 6px', fontSize: '7.3pt' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                  <span style={{ color: '#0f172a', fontWeight: 700 }}>{sCarga.vto}</span>
                                  <span style={{ color: cargaColor, fontWeight: 800, fontSize: '6.6pt', textTransform: 'uppercase' }}>{sCarga.text}</span>
                                </div>
                              </td>
                              <td style={{ padding: '4px 6px', fontSize: '7.3pt' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                                  <span style={{ color: '#0f172a', fontWeight: 700 }}>{sPH.vto}</span>
                                  <span style={{ color: phColor, fontWeight: 800, fontSize: '6.6pt', textTransform: 'uppercase' }}>{sPH.text}</span>
                                </div>
                              </td>
                              <td style={{ padding: '4px 6px' }}>
                                {lastInspection ?
                                  <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '7.3pt' }}>
                                    {new Date(lastInspection.fechaVisita + 'T12:00:00Z').toLocaleDateString('es-AR')}
                                  </span> :
                                  <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '7.3pt' }}>Sin insp.</span>
                                }
                              </td>
                            </tr>
                            {hasObs && (
                              <tr style={{ background: rowBg, pageBreakInside: 'avoid', breakInside: 'avoid', borderBottom: '1px solid #e2e8f0' }}>
                                <td colSpan={7} style={{ padding: '0 6px 4px 6px' }}>
                                  <div style={{ border: '1px dashed #dc2626', color: '#dc2626', borderRadius: '4px', padding: '2px 5px', fontSize: '7pt', backgroundColor: '#ffffff' }}>
                                    <strong style={{ color: '#334155' }}>Obs:</strong> <span style={{ color: '#dc2626', fontWeight: 700 }}>{obsText}</span>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </tbody>
                        );
                      })}
                    </table>
                  </div>
                );
              });
            })()}
                    </div>
                    {/* Signatures + Branding Footer */}
                    {showSignatures && (showSignatures.operator || showSignatures.professional || showSignatures.supervisor) ? (
                        <div
                            className="avoid-break avoid-break-strictly break-inside-avoid w-full block"
                            data-avoid-break="true"
                            style={{ breakInside: 'avoid', pageBreakInside: 'avoid', paddingTop: '6mm', paddingBottom: '4mm' }}
                        >
                            {(() => {
                                const proData = getSavedProfessionalData();
                                const actSignature = proData.signature;
                                const actStamp = proData.stamp;
                                const actName = proData.name || 'Profesional';
                                const actLic = proData.license || '';
                                const actTitle = proData.profession || 'Técnico Universitario en Higiene y Seguridad Laboral';

                                return (
                                    <PdfSignatures
                                        compact={true}
                                        hideFooter={true}
                                        hideQr={true}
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
                            <div className="mt-2">
                                <PdfBrandingFooter
                                    legalVariant="extinguishers"
                                    compact={true}
                                    documentId={`EXT-${new Date().getFullYear()}`}
                                />
                            </div>
                        </div>
                    ) : (
                        <div
                            className="avoid-break avoid-break-strictly break-inside-avoid w-full block"
                            data-avoid-break="true"
                            style={{ breakInside: 'avoid', pageBreakInside: 'avoid', paddingTop: '6mm', paddingBottom: '4mm' }}
                        >
                            <PdfBrandingFooter
                                legalVariant="extinguishers"
                                compact={true}
                                documentId={`EXT-${new Date().getFullYear()}`}
                            />
                        </div>
                    )}
                </div>
            </div>
        </div>);

}