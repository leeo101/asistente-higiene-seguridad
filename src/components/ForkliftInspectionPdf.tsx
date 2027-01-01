import React from 'react';
import {
  Truck, AlertOctagon, User, MapPin, Gauge, ShieldCheck
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { DAILY_INSPECTION_ITEMS } from '../data/forkliftSrt960Data';

interface ForkliftInspectionPdfProps {
  data: any;
  vehicle?: any;
  driver?: any;
  customId?: string;
}

function formatDateAr(iso?: string | null): string {
  if (!iso) return '—';
  const raw = String(iso).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return raw;
}

function formatShiftLabel(shift?: string | null): string {
  const key = String(shift || 'manana').toLowerCase().trim();
  if (key === 'manana' || key === 'mañana') return 'MAÑANA';
  if (key === 'tarde') return 'TARDE';
  if (key === 'noche') return 'NOCHE';
  return key.toUpperCase();
}

export default function ForkliftInspectionPdf({
  data,
  vehicle,
  driver,
  customId = 'pdf-forklift-inspection'
}: ForkliftInspectionPdfProps): React.ReactElement | null {
  if (!data) return null;

  const checkDateIso = (data.date || new Date().toISOString().split('T')[0]).slice(0, 10);
  const extExpiryIso = vehicle?.fireExtinguisherExpiry ? String(vehicle.fireExtinguisherExpiry).slice(0, 10) : '';
  const isExtinguisherExpired = Boolean(extExpiryIso && extExpiryIso < checkDateIso);

  const rawResponses = data.responses || {};
  const effectiveResponses: Record<string, string> = { ...rawResponses };
  if (isExtinguisherExpired) {
    effectiveResponses.matafuego = 'no_conforme';
  }

  // Stats calculation (con validación cruzada de extintor vencido)
  let conformitiesCount = 0;
  let nonConformitiesCount = 0;
  let hasCriticalFailureComputed = Boolean(data.hasCriticalFailure) || isExtinguisherExpired;

  DAILY_INSPECTION_ITEMS.forEach(item => {
    const val = effectiveResponses[item.id] || 'conforme';
    if (val === 'conforme') conformitiesCount++;
    else if (val === 'no_conforme') {
      nonConformitiesCount++;
      if (item.isCritical) hasCriticalFailureComputed = true;
    }
  });

  const isBlocked = hasCriticalFailureComputed;
  const evaluatedCount = conformitiesCount + nonConformitiesCount;
  const complianceRate = evaluatedCount > 0 ? Math.round((conformitiesCount / evaluatedCount) * 100) : 100;

  const finalRoleTitle = (
    data.professionalRole || 'Técnico Universitario en Higiene y Seguridad Laboral'
  ).toUpperCase();

  return (
    <div className="w-[100%] flex justify-center">
      <div
        id={customId}
        className="pdf-container print-area w-[100%] max-w-[210mm] p-[4.5mm_8mm] bg-[#ffffff] text-[#1e293b] box-shadow-none rounded-[6px] box-sizing-[border-box] m-[0_auto] text-[8pt] border-t-4 border-[#0f172a]"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 4.5mm 7mm; }
            body { 
              -webkit-print-color-adjust: exact !important; 
              print-color-adjust: exact !important; 
              font-family: system-ui, -apple-system, sans-serif; 
              background: white !important; 
            }
            .no-print, .module-form-layout, .module-form-toolbar, .module-action-bar, nav, aside, .sidebar { 
              display: none !important; 
            }
            .dual-pdf-header {
              display: block !important;
              visibility: visible !important;
            }
            #${customId}, .pdf-container { 
              box-shadow: none !important; 
              margin: 0 auto !important; 
              padding: 0 !important; 
              width: 100% !important; 
              max-width: none !important; 
              border-top: 4px solid #0f172a !important; 
              border-radius: 0 !important; 
              min-height: 0 !important; 
              height: auto !important; 
              max-height: none !important;
              opacity: 1 !important;
              visibility: visible !important;
            }
            .striped-row:nth-child(even) { background-color: #f8fafc; }
            .avoid-break {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .inspection-table tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .inspection-table thead tr,
            .inspection-table thead th {
              background-color: #0f172a !important;
              color: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          `}
        </style>

        {/* Margen Superior SGC (Código / Procedimiento / Revisión) — con datos */}
        <div
          data-blank-hide="true"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#f1f5f9',
            border: '1px solid #cbd5e1',
            borderRadius: '4px',
            padding: '2px 8px',
            marginBottom: '4px',
            fontSize: '6.4pt'
          }}
        >
          <span>
            <strong>CÓDIGO SGC:</strong>{' '}
            <span style={{ fontFamily: 'monospace', fontWeight: 900 }}>{data.sgcCode || 'HHPG-01-02'}</span>
          </span>
          <span>
            <strong>PROCEDIMIENTO:</strong> {data.sgcProcedure || 'Procedimiento de Gestión 01'}
          </span>
          <span>
            <strong>REVISIÓN:</strong> Rev. {data.sgcRevision ?? '00'}
          </span>
          <span>
            <strong>VIGENCIA:</strong> {formatDateAr(checkDateIso)}
          </span>
        </div>

        {/* Margen Superior SGC en blanco (para completar con lápiz/lapicera) */}
        <div
          data-blank-only="true"
          data-blank-display="flex"
          data-pdf-preserve="true"
          style={{
            display: 'none',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: '#f8fafc',
            border: '1px solid #cbd5e1',
            borderRadius: '4px',
            padding: '2.5px 8px',
            marginBottom: '4px',
            fontSize: '6.4pt',
            color: '#0f172a'
          }}
        >
          <span><strong>CÓDIGO SGC:</strong> ____________</span>
          <span><strong>PROCEDIMIENTO:</strong> ______________________</span>
          <span><strong>REVISIÓN:</strong> ______</span>
          <span><strong>VIGENCIA:</strong> ___/___/_____</span>
        </div>

        {/* Encabezado Oficial */}
        <DualPdfHeader
          title="PLANILLA OFICIAL DE CONTROL PRE-OPERACIONAL"
          subtitle="Verificación Diaria Obligatoria de Autoelevadores — Resolución S.R.T. N° 960/15 Anexo III"
          normBadge="RES. S.R.T. 960/15 · ART. 6"
          normBadgeColor="amber"
          normBadgeIcon={<Truck size={11} />}
          documentId={`${data.sgcCode || 'HHPG-01-02'} Rev.${data.sgcRevision ?? '00'}`}
          establishmentName={data.companyName || vehicle?.sectorLocation || 'Establecimiento Operativo'}
          date={formatDateAr(checkDateIso)}
          className="mb-1.5"
        />

        {/* Banner de Resultado Operativo (se oculta en modo En blanco) */}
        <div
          data-blank-hide="true"
          className={`px-2.5 py-1.5 rounded-md mb-1.5 flex items-center justify-between border avoid-break ${
          isBlocked 
            ? 'bg-rose-50 border-rose-400 text-rose-950' 
            : 'bg-emerald-50 border-emerald-400 text-emerald-950'
        }`}>
          <div className="flex items-center gap-2">
            {isBlocked ? (
              <AlertOctagon size={16} className="text-rose-600 shrink-0" />
            ) : (
              <ShieldCheck size={16} className="text-emerald-600 shrink-0" />
            )}
            <div>
              <span className="text-[7.2pt] font-black uppercase tracking-wider block leading-tight">
                {isBlocked 
                  ? 'EQUIPO INMOVILIZADO — PROHIBICIÓN ESTRICTA DE OPERAR (ART. 6 RES. SRT 960/15)' 
                  : 'EQUIPO LIBERADO Y APTO PARA OPERACIÓN SEGURA DE CARGA Y ESTIBA'}
              </span>
              <span className="text-[6.2pt] font-medium opacity-90 block leading-tight">
                {isExtinguisherExpired
                  ? `Extintor asignado (${vehicle?.fireExtinguisherNumber || 'ABC'}) vencido el ${formatDateAr(extExpiryIso)}. Regularización obligatoria antes de operar.`
                  : isBlocked 
                  ? 'Se han detectado no conformidades en componentes críticos de seguridad. Reparación técnica obligatoria antes de operar.' 
                  : 'Todos los dispositivos de seguridad activa y componentes críticos se encuentran operativos y conformes.'}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0 pl-2">
            <span className="text-[5.8pt] font-bold uppercase block text-slate-500 leading-none">Cumplimiento</span>
            <span className={`text-xs font-black leading-tight ${isBlocked ? 'text-rose-600' : 'text-emerald-600'}`}>
              {complianceRate}%
            </span>
          </div>
        </div>

        {/* Dictamen a tildar a mano (solo visible en modo En blanco) */}
        <div
          data-blank-only="true"
          data-blank-display="flex"
          data-pdf-preserve="true"
          style={{
            display: 'none',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '4px 8px',
            marginBottom: '5px',
            borderRadius: '4px',
            border: '1.2px solid #0f172a',
            borderLeft: '4px solid #f59e0b',
            backgroundColor: '#f8fafc'
          }}
        >
          <span style={{ fontSize: '6.3pt', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase' }}>
            DICTAMEN DE LIBERACIÓN (ART. 6 RES. SRT 960/15):
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', fontSize: '6.4pt', fontWeight: 800, color: '#0f172a' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '9px', height: '9px', border: '1.2px solid #334155', borderRadius: '2px', background: '#fff' }} />
              APTO PARA OPERAR
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '9px', height: '9px', border: '1.2px solid #334155', borderRadius: '2px', background: '#fff' }} />
              APTO C/ OBS.
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
              <span style={{ display: 'inline-block', width: '9px', height: '9px', border: '1.2px solid #334155', borderRadius: '2px', background: '#fff' }} />
              INMOVILIZADO (CRÍTICO)
            </span>
          </span>
        </div>

        {/* Metadatos: Datos del Autoelevador y Conductor */}
        <div className="border border-slate-300 rounded-md mb-1.5 w-full overflow-hidden text-slate-900 avoid-break">
          <div data-pdf-preserve="true" className="grid grid-cols-4 bg-slate-900 border-b-2 border-amber-500 text-[5.9pt] py-1 px-2.5 font-extrabold uppercase text-white tracking-wider">
            <div className="flex items-center gap-1"><Truck size={9} className="text-amber-400" /> AUTOELEVADOR</div>
            <div className="flex items-center gap-1"><User size={9} className="text-slate-300" /> CONDUCTOR HABILITADO</div>
            <div className="flex items-center gap-1"><Gauge size={9} className="text-slate-300" /> HORÓMETRO / TURNO</div>
            <div className="flex items-center gap-1"><MapPin size={9} className="text-slate-300" /> SECTOR / PLANTA</div>
          </div>
          <div data-blank-hide="true" className="grid grid-cols-4 bg-white py-1.5 px-2.5 text-[7pt] font-semibold divide-x divide-slate-200">
            <div className="pr-2">
              <div className="font-black text-[8.2pt] text-slate-900 leading-tight">
                {data.vehicleCode || vehicle?.internalCode || 'AE-01'}
              </div>
              <div className="text-[6pt] text-slate-500 truncate leading-tight">
                {vehicle?.brand || 'Autoelevador'} {vehicle?.model || ''} ({vehicle?.year || new Date().getFullYear()})
              </div>
              <div className="text-[5.7pt] text-slate-400 font-mono leading-tight">
                Cap.: {vehicle?.capacityKg || 2500} kg | Serie: {vehicle?.serialNumber || 'S/N'}
              </div>
            </div>

            <div className="pl-2.5 pr-1.5">
              <div className="font-black text-slate-900 leading-tight truncate">
                {data.driverName || driver?.fullName || 'Conductor Designado'}
              </div>
              <div className="text-[5.9pt] text-slate-600 leading-tight whitespace-nowrap">
                DNI: {driver?.dni || '-'} · <span className="whitespace-nowrap">CUIL: {data.driverCuil || driver?.cuil || '-'}</span>
              </div>
              <div className="text-[5.8pt] text-emerald-700 font-bold leading-tight truncate">
                Carnet Res. 960: {driver?.licenseNumber || 'HAB-SRT-960'}
              </div>
            </div>

            <div className="pl-2.5 pr-1.5">
              <div className="font-black text-slate-900 leading-tight">
                {data.startHours || vehicle?.currentHours || 0} hs
              </div>
              <div className="text-[6pt] text-slate-500 uppercase font-bold leading-tight">
                Turno: <span className="text-amber-700">{formatShiftLabel(data.shift)}</span>
              </div>
              <div className="text-[5.8pt] text-slate-500 leading-tight">
                Fecha: {formatDateAr(checkDateIso)}
              </div>
            </div>

            <div className="pl-2.5">
              <div className="font-bold text-slate-900 leading-tight truncate">
                {data.sectorLocation || vehicle?.sectorLocation || 'Depósito Central'}
              </div>
              <div className="text-[6pt] text-slate-500 leading-tight">
                Extintor: {vehicle?.fireExtinguisherNumber || 'EXT-01'}
              </div>
              <div className={`text-[5.8pt] leading-tight ${isExtinguisherExpired ? 'text-rose-700 font-black' : 'text-slate-500'}`}>
                Venc. Ext.: {formatDateAr(vehicle?.fireExtinguisherExpiry)}{isExtinguisherExpired ? ' (VENCIDO)' : ''}
              </div>
            </div>
          </div>

          {/* Metadatos en blanco para completar a mano en campo */}
          <div
            data-blank-only="true"
            data-blank-display="grid"
            data-pdf-preserve="true"
            style={{ display: 'none' }}
            className="grid-cols-4 bg-white py-1.5 px-2.5 text-[6.5pt] font-semibold divide-x divide-slate-200"
          >
            <div className="pr-2 space-y-1">
              <div>Interno N°: ______________</div>
              <div>Marca/Mod.: _____________</div>
              <div>Cap. (kg): _______________</div>
            </div>
            <div className="pl-2.5 pr-2 space-y-1">
              <div>Nombre: __________________</div>
              <div>DNI / CUIL: _______________</div>
              <div>Carnet 960: _______________</div>
            </div>
            <div className="pl-2.5 pr-2 space-y-1">
              <div>Horómetro: _________ hs</div>
              <div>Turno: ☐ M &nbsp;☐ T &nbsp;☐ N</div>
              <div>Fecha: ___ / ___ / _____</div>
            </div>
            <div className="pl-2.5 space-y-1">
              <div>Sector: ___________________</div>
              <div>Extintor N°: ______________</div>
              <div>Venc. Ext.: ___ / ___ / ___</div>
            </div>
          </div>
        </div>

        {/* TABLA OFICIAL DE PUNTOS DE CONTROL TÉCNICO (RES. SRT 960/15) */}
        <div className="mb-1.5">
          <div className="flex items-center justify-between mb-1 pb-0.5 border-b-[1.5px] border-slate-900 avoid-break">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-3 bg-amber-500 rounded-xs"></div>
              <h3 className="text-[7pt] font-black text-slate-900 uppercase tracking-wider m-0">
                VERIFICACIÓN TÉCNICA OBLIGATORIA PRE-OPERACIONAL
              </h3>
            </div>
            <span data-pdf-preserve="true" className="text-[5.8pt] font-mono text-slate-500 font-bold">
              {DAILY_INSPECTION_ITEMS.length} PUNTOS DE CONTROL
            </span>
          </div>

          <table 
            className="inspection-table w-full border-collapse border border-slate-300 text-[6.2pt]"
            style={{ tableLayout: 'fixed', width: '100%', boxSizing: 'border-box' }}
          >
            <colgroup>
              <col style={{ width: '4%' }} />
              <col style={{ width: '30%' }} />
              <col style={{ width: '46%' }} />
              <col style={{ width: '20%' }} />
            </colgroup>
            <thead>
              <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }} className="font-extrabold text-[6pt] uppercase tracking-wider">
                <th style={{ color: '#ffffff', padding: '3.5px 3px', textAlign: 'center', border: '1px solid #334155' }}>#</th>
                <th style={{ color: '#ffffff', padding: '3.5px 6px', textAlign: 'left', border: '1px solid #334155' }}>Ítem de Inspección</th>
                <th style={{ color: '#ffffff', padding: '3.5px 6px', textAlign: 'left', border: '1px solid #334155' }}>Criterio Reglamentario de Aceptación</th>
                <th style={{ color: '#ffffff', padding: '3.5px 4px', textAlign: 'center', border: '1px solid #334155' }}>Dictamen</th>
              </tr>
            </thead>
            <tbody>
              {DAILY_INSPECTION_ITEMS.map((item, idx) => {
                const val = effectiveResponses[item.id] || 'conforme';
                const isFail = val === 'no_conforme';
                const isNa = val === 'no_aplica';

                return (
                  <tr key={item.id} className="striped-row border-b border-slate-200">
                    <td data-pdf-preserve="true" className="py-[2.5px] px-1 text-center font-bold text-slate-500 font-mono border-r border-slate-200">
                      {idx + 1}
                    </td>
                    <td data-pdf-preserve="true" className="py-[2.5px] px-1.5 font-bold text-slate-900 border-r border-slate-200 leading-[1.15]">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span>{item.title}</span>
                        {item.isCritical && (
                          <span
                            data-blank-hide="true"
                            style={{
                              display: 'inline-block',
                              fontSize: '5pt',
                              padding: '0.5px 3.5px',
                              borderRadius: '2.5px',
                              fontWeight: 800,
                              textTransform: 'uppercase',
                              backgroundColor: '#fee2e2',
                              color: '#991b1b',
                              border: '1px solid #fca5a5',
                              lineHeight: 1.1
                            }}
                          >
                            CRÍTICO (ART. 6)
                          </span>
                        )}
                      </div>
                    </td>
                    <td data-pdf-preserve="true" className="py-[2.5px] px-1.5 text-slate-600 border-r border-slate-200 leading-[1.15]" style={{ wordBreak: 'break-word' }}>
                      {item.description}
                    </td>
                    <td className="py-[2.5px] px-1 text-center font-black">
                      {isFail ? (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontSize: '5.6pt',
                            fontWeight: 800,
                            backgroundColor: '#ffe4e6',
                            color: '#9f1239',
                            border: '1px solid #fda4af',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          ✕ NO CONFORME
                        </span>
                      ) : isNa ? (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontSize: '5.6pt',
                            fontWeight: 800,
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #cbd5e1',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          — N/A
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontSize: '5.6pt',
                            fontWeight: 800,
                            backgroundColor: '#dcfce7',
                            color: '#166534',
                            border: '1px solid #86efac',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          ✓ CONFORME
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Observaciones del Turno */}
        <div className="avoid-break border border-slate-300 rounded-md px-2.5 py-1.5 bg-slate-50/60 mb-1.5">
          <span data-pdf-preserve="true" className="text-[5.7pt] font-black text-slate-700 uppercase block mb-0.5 tracking-wider">
            OBSERVACIONES DEL TURNO / HALLAZGOS TÉCNICOS DETECTADOS:
          </span>
          <p data-blank-hide="true" className="text-[6.4pt] text-slate-800 leading-tight m-0 font-medium">
            {data.observations ||
              (isExtinguisherExpired
                ? `BLOQUEO PREVENTIVO: El extintor asignado (${vehicle?.fireExtinguisherNumber || 'ABC'}) se encuentra vencido desde el ${formatDateAr(extExpiryIso)}. Prohibida la operación hasta su recarga/reemplazo.`
                : 'Sin observaciones operativas adicionales. Se verificó el funcionamiento correcto de todos los dispositivos de seguridad activa y pasiva antes del inicio del turno.')}
          </p>
          <div data-blank-only="true" data-blank-display="block" data-pdf-preserve="true" style={{ display: 'none' }}>
            {Array.from({ length: 2 }).map((_, lineIdx) => (
              <div key={lineIdx} style={{ borderBottom: '1px dotted #64748b', height: '13px', width: '100%' }} />
            ))}
          </div>
        </div>

        {/* Firmas de Responsabilidad + Pie Legal (agrupados para cerrar en 1 página) */}
        <div className="avoid-break">
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={data}
            box1={!data.showSignatures || data.showSignatures.driver ? {
              title: 'CONDUCTOR HABILITADO',
              subtitle: (data.driverName || driver?.fullName || 'Firma de Conductor').toUpperCase(),
              signatureUrl: data.driverSignature || null,
              isProfessional: false
            } : null}
            box2={!data.showSignatures || data.showSignatures.professional ? {
              title: finalRoleTitle,
              subtitle: (data.professionalName || 'Profesional').toUpperCase(),
              signatureUrl: data.professionalSignature || null,
              stampUrl: data.professionalStamp || null,
              isProfessional: true,
              license: data.professionalLicense || null
            } : null}
            box3={!data.showSignatures || data.showSignatures.supervisor ? {
              title: 'SUPERVISIÓN / RESPONSABLE PLANTA',
              subtitle: (data.supervisorName || 'Aprobación de Turno').toUpperCase(),
              signatureUrl: data.supervisorSignature || null,
              isProfessional: false
            } : null}
          />

          <PdfBrandingFooter
            legalVariant="forklift"
            compact={true}
            documentId={`${data.sgcCode || 'HHPG-01-02'}-${data.vehicleCode || vehicle?.internalCode || 'AE-01'}`}
            timestamp={formatDateAr(checkDateIso)}
          />
        </div>
      </div>
    </div>
  );
}
