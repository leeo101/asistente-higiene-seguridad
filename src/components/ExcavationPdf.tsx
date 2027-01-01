import React from 'react';
import {
  CheckCircle2,
  AlertOctagon,
  ShieldCheck,
  AlertTriangle,
  Layers,
  CloudRain,
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { SOIL_TYPES_INFO } from '../data/excavationData';
import {
  EXCAVATION_CHECKLIST_META,
  WEATHER_CONDITION_LABELS,
  formatExcavationDateAr,
  getShoringLabel,
  isExcavationAuthorized,
} from '../utils/excavationHelpers';

interface ExcavationPdfProps {
  data: any;
  customId?: string;
}

export default function ExcavationPdf({
  data,
  customId = 'pdf-excavation-permit',
}: ExcavationPdfProps): React.ReactElement | null {
  if (!data) return null;

  const depthNum = Number(data.depthMeters) || 0;
  const widthNum = Number(data.widthMeters) || 0;
  const lengthNum = Number(data.lengthMeters) || 0;
  const isDeep = depthNum > 1.2;
  const soilKey = data.soilType as keyof typeof SOIL_TYPES_INFO;
  const soilInfo = soilKey && SOIL_TYPES_INFO[soilKey] ? SOIL_TYPES_INFO[soilKey] : null;
  const checklist = data.checklist || {};
  const isAuthorized = isExcavationAuthorized(data);

  const volumeM3 =
    depthNum > 0 && widthNum > 0 && lengthNum > 0
      ? (depthNum * widthNum * lengthNum).toFixed(1)
      : null;

  const totalChecks = EXCAVATION_CHECKLIST_META.length;
  const verifiedCount = EXCAVATION_CHECKLIST_META.filter((item) => Boolean(checklist[item.key])).length;
  const complianceRate = totalChecks > 0 ? Math.round((verifiedCount / totalChecks) * 100) : 0;

  const companyName = String(data.companyName || '').trim();
  const projectOrSite = String(data.projectOrSite || '').trim();
  const locationText = String(data.location || '').trim();
  const cuit = String(data.cuit || '').trim();
  const art = String(data.art || '').trim();
  const avisoObraArt = String(data.avisoObraArt || '').trim();
  const weatherKey = data.weatherCondition || '';
  const weatherLabel = WEATHER_CONDITION_LABELS[weatherKey] || 'No informado';
  const notesText = String(data.notes || '').trim();

  const finalRoleTitle = (
    data.professionalRole || 'Técnico Universitario en Higiene y Seguridad Laboral'
  ).toUpperCase();

  return (
    <div className="w-[100%] flex justify-center">
      <div
        id={customId}
        className="pdf-container print-area excavation-pdf-root w-[100%] max-w-[210mm] bg-[#ffffff] text-[#1e293b] rounded-[8px] box-border m-[0_auto] text-[8.5pt]"
        style={{ padding: '8mm 10mm', borderTop: `4px solid ${isAuthorized ? '#d97706' : '#dc2626'}` }}
      >
        <style>{`
          @media print {
            @page { size: A4 portrait; margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print, .module-form-layout, .module-form-toolbar, .module-action-bar, nav, aside, .sidebar {
              display: none !important;
            }
            .dual-pdf-header {
              display: block !important;
              visibility: visible !important;
            }
            #${customId}.pdf-container.print-area.excavation-pdf-root {
              box-shadow: none !important;
              margin: 0 !important;
              padding: 8mm 10mm !important;
              width: 210mm !important;
              max-width: 210mm !important;
              box-sizing: border-box !important;
              border-radius: 0 !important;
              min-height: 0 !important;
              height: auto !important;
              max-height: none !important;
              opacity: 1 !important;
              visibility: visible !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .striped-row:nth-child(even) { background-color: #f8fafc !important; }
            .avoid-break {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
            .excavation-table tr {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
            }
          }
        `}</style>

        {/* Encabezado Principal Institucional (sin ícono roto) */}
        <DualPdfHeader
          title="PERMISO OFICIAL DE EXCAVACIONES Y ZANJAS SEGURAS"
          subtitle="Habilitación Diaria y Verificación Geotécnica de Estabilidad y Entibados"
          normBadge="DEC. 911/96 CAP. 8 · RES. SRT 550/11 · RES. SRT 503/14"
          normBadgeColor={isAuthorized ? 'amber' : 'red'}
          documentId={data.permitNumber || data.id || 'EXC-S/N'}
          establishmentName={companyName || projectOrSite || undefined}
          showClientLogo={Boolean(companyName || projectOrSite)}
          date={formatExcavationDateAr(data.date)}
          className="mb-2"
        />

        {/* Banner de Estado Operativo Real */}
        <div
          className={`px-2.5 py-1.5 rounded-md mb-2 flex items-center justify-between gap-2 border-2 avoid-break ${
            !isAuthorized
              ? 'bg-red-50 border-red-600 text-red-950'
              : isDeep
              ? 'bg-amber-50 border-amber-500 text-amber-950'
              : 'bg-emerald-50 border-emerald-500 text-emerald-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!isAuthorized ? (
              <AlertOctagon size={18} className="text-red-600 shrink-0" />
            ) : isDeep ? (
              <AlertTriangle size={18} className="text-amber-600 shrink-0" />
            ) : (
              <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
            )}
            <div className="min-w-0">
              <span className="text-[7.6pt] font-black uppercase tracking-wide block leading-tight">
                {!isAuthorized
                  ? 'NO HABILITADO — PROHIBIDO EL INGRESO A LA EXCAVACIÓN'
                  : isDeep
                  ? 'PERMISO HABILITADO — EXCAVACIÓN PROFUNDA (> 1,20 M) CON PROTECCIÓN REGLAMENTARIA'
                  : 'PERMISO HABILITADO — EXCAVACIÓN SUPERFICIAL (≤ 1,20 M)'}
              </span>
              <span className="text-[6.4pt] text-slate-700 block mt-0.5 leading-tight">
                {!isAuthorized
                  ? 'Existen controles críticos sin cumplir o falta protección geotécnica obligatoria (Dec. 911/96 Cap. 8 · Res. SRT 550/11 · Res. SRT 503/14).'
                  : 'Verificación diaria conforme a Decreto 911/96 Cap. 8 (Arts. 141–156), Res. SRT 550/11 y Res. SRT 503/14.'}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0 pl-2 border-l border-slate-300/60">
            <span className="text-[5.8pt] font-bold text-slate-500 uppercase block">Controles</span>
            <span className={`text-[11pt] font-black leading-none ${!isAuthorized ? 'text-red-700' : 'text-slate-900'}`}>
              {complianceRate}%
            </span>
          </div>
        </div>

        {/* Bloque Empresa / Obra / ART / Clima + Parámetros Geotécnicos */}
        <div className="border border-slate-300 rounded-md mb-2 w-full overflow-hidden text-slate-900 avoid-break">
          <div className="px-2.5 py-1 bg-slate-900 text-white flex justify-between items-center gap-2">
            <span className="text-[6.5pt] font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-1">
              <Layers size={11} /> 1. DATOS DE OBRA, EMPRESA Y PARÁMETROS GEOTÉCNICOS
            </span>
            <span className="text-[6.4pt] font-mono text-slate-200 font-bold truncate">
              UBICACIÓN: {locationText || '—'}
            </span>
          </div>

          <div className="grid grid-cols-4 divide-x divide-slate-200 bg-slate-50/70 text-[6.8pt] border-b border-slate-200">
            <div className="px-2 py-1">
              <span className="text-[5.6pt] font-bold text-slate-500 uppercase block">Empresa / Razón Social</span>
              <span className="font-bold text-slate-900 block truncate">{companyName || '—'}</span>
            </div>
            <div className="px-2 py-1">
              <span className="text-[5.6pt] font-bold text-slate-500 uppercase block">Obra / Proyecto</span>
              <span className="font-bold text-slate-900 block truncate">{projectOrSite || '—'}</span>
            </div>
            <div className="px-2 py-1">
              <span className="text-[5.6pt] font-bold text-slate-500 uppercase block">CUIT / A.R.T.</span>
              <span className="font-semibold text-slate-800 block truncate">
                {[cuit, art].filter(Boolean).join(' · ') || '—'}
              </span>
            </div>
            <div className="px-2 py-1">
              <span className="text-[5.6pt] font-bold text-slate-500 uppercase block">Aviso de Obra / Prog. ART</span>
              <span className="font-mono font-semibold text-slate-800 block truncate">{avisoObraArt || '—'}</span>
            </div>
          </div>

          <div className="grid grid-cols-4 divide-x divide-slate-200 bg-white text-[7pt] border-b border-slate-200">
            <div className="px-2 py-1.5">
              <span className="text-[5.6pt] font-bold text-slate-400 uppercase block">Profundidad Máx.</span>
              <span className="font-black text-[8.8pt] text-slate-900">
                {depthNum > 0 ? `${depthNum} m` : '—'}
              </span>
              <span className="text-[5.8pt] text-slate-500 block">
                {depthNum > 0 ? (isDeep ? 'Profunda (> 1,20 m)' : 'Superficial (≤ 1,20 m)') : 'Sin cargar'}
              </span>
            </div>
            <div className="px-2 py-1.5">
              <span className="text-[5.6pt] font-bold text-slate-400 uppercase block">Ancho × Longitud</span>
              <span className="font-bold text-[7.8pt] text-slate-900">
                {widthNum > 0 || lengthNum > 0 ? `${widthNum || '—'} m × ${lengthNum || '—'} m` : '—'}
              </span>
              <span className="text-[5.8pt] text-slate-500 block">
                {volumeM3 ? `Volumen aprox.: ${volumeM3} m³` : 'Volumen: —'}
              </span>
            </div>
            <div className="px-2 py-1.5">
              <span className="text-[5.6pt] font-bold text-slate-400 uppercase block">Tipo de Suelo</span>
              <span className="font-black text-[7.8pt] text-slate-900">
                {soilInfo ? `Tipo ${soilKey}` : '—'}
              </span>
              <span className="text-[5.8pt] text-slate-500 block">
                {soilInfo ? `Talud máx.: ${soilInfo.maxSlope}` : 'Sin clasificar'}
              </span>
            </div>
            <div className="px-2 py-1.5">
              <span className="text-[5.6pt] font-bold text-slate-400 uppercase block">Sistema de Protección</span>
              <span className="font-bold text-[7.2pt] text-slate-900 leading-tight block">
                {data.shoringType ? getShoringLabel(data.shoringType) : '—'}
              </span>
            </div>
          </div>

          <div className="px-2.5 py-1 bg-slate-50 text-[6.4pt] text-slate-700 flex justify-between items-center gap-2 flex-wrap">
            <span>
              <strong>Clasificación:</strong> {soilInfo ? soilInfo.name : 'Pendiente de definición geotécnica'}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                weatherKey === 'lluvia_24h'
                  ? 'text-red-700'
                  : weatherKey === 'humedo'
                  ? 'text-amber-700'
                  : 'text-slate-700'
              }`}
            >
              <CloudRain size={10} />
              Clima / Terreno (24 hs): {weatherLabel}
            </span>
          </div>
        </div>

        {/* Tabla Oficial de Verificaciones Críticas en Terreno */}
        <div className="mb-2">
          <div className="flex items-center justify-between mb-1 pb-0.5 border-b-2 border-slate-800 avoid-break">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-3 bg-amber-600 rounded-xs" />
              <h3 className="text-[7.2pt] font-black text-slate-900 uppercase tracking-wider m-0">
                2. VERIFICACIONES CRÍTICAS DE SEGURIDAD EN TERRENO (DEC. 911/96 CAP. 8 · RES. SRT 550/11 · 503/14)
              </h3>
            </div>
            <span className="text-[6.2pt] font-mono font-bold text-slate-600">
              {verifiedCount}/{totalChecks} VERIFICADOS
            </span>
          </div>

          <div className="border border-slate-300 rounded-md overflow-hidden w-full">
            <table
              style={{ tableLayout: 'fixed', width: '100%', boxSizing: 'border-box' }}
              className="border-collapse text-[7.2pt] excavation-table w-full"
            >
              <colgroup>
                <col style={{ width: '28%' }} />
                <col style={{ width: '54%' }} />
                <col style={{ width: '18%' }} />
              </colgroup>
              <thead>
                <tr className="bg-slate-900 text-white text-left font-bold text-[6.8pt]">
                  <th style={{ padding: '3.5px 6px' }}>Norma Aplicable</th>
                  <th style={{ padding: '3.5px 6px' }}>Punto Crítico de Control en Excavación</th>
                  <th style={{ padding: '3.5px 6px', textAlign: 'center' }}>Dictamen</th>
                </tr>
              </thead>
              <tbody>
                {EXCAVATION_CHECKLIST_META.map((item, idx) => {
                  const isChecked = Boolean(checklist[item.key]);
                  return (
                    <tr key={item.key || idx} className="border-b border-slate-200 striped-row">
                      <td style={{ padding: '2.8px 6px' }} className="font-bold text-slate-800 align-middle">
                        <span className="inline-block px-1 py-0.2 rounded text-[6pt] bg-slate-100 text-slate-700 border border-slate-200 font-mono leading-tight">
                          {item.law}
                        </span>
                      </td>
                      <td style={{ padding: '2.8px 6px' }} className="text-slate-800 font-medium align-middle leading-tight text-[7pt]">
                        {item.label}
                        {item.critical && (
                          <span className="ml-1 text-[5.6pt] font-black text-amber-800 uppercase">[CRÍTICO]</span>
                        )}
                      </td>
                      <td style={{ padding: '2.8px 6px', textAlign: 'center' }} className="align-middle whitespace-nowrap">
                        {isChecked ? (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[6pt] font-black bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                            <CheckCircle2 size={8} /> CONFORME
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[6pt] font-black bg-rose-100 text-rose-800 border border-rose-300 whitespace-nowrap">
                            ✗ NO CUMPLE
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Observaciones Técnicas Reales (nunca texto afirmativo inventado) */}
        <div className="avoid-break border border-slate-200 rounded-md px-2.5 py-1.5 bg-slate-50/70 mb-2">
          <span className="text-[5.8pt] font-black text-slate-600 uppercase block mb-0.5 tracking-wider">
            3. OBSERVACIONES TÉCNICAS Y CONDICIONES PARTICULARES:
          </span>
          <p className="text-[6.8pt] text-slate-800 leading-snug m-0 font-medium">
            {notesText || 'Sin observaciones técnicas adicionales.'}
          </p>
        </div>

        {/* Firmas + Pie Legal unificados en 1 sola hoja A4 */}
        <div className="avoid-break">
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={data}
            box1={
              !data.showSignatures || data.showSignatures.operator
                ? {
                    title: 'OPERADOR / MAQUINISTA',
                    subtitle: (data.operatorName || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              !data.showSignatures || data.showSignatures.professional
                ? {
                    title: finalRoleTitle,
                    subtitle: (data.competentPersonName || data.professionalName || 'Profesional HyS').toUpperCase(),
                    signatureUrl: data.competentPersonSignature || data.professionalSignature || null,
                    stampUrl: data.professionalStamp || null,
                    isProfessional: true,
                    license: data.professionalLicense || null,
                  }
                : null
            }
            box3={
              !data.showSignatures || data.showSignatures.supervisor
                ? {
                    title: 'SUPERVISIÓN / CAPATAZ DE OBRA',
                    subtitle: (data.supervisorName || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.supervisorSignature || null,
                    isProfessional: false,
                  }
                : null
            }
          />

          <PdfBrandingFooter
            legalVariant="excavation"
            compact={true}
            documentId={data.permitNumber || data.id}
            signedBy={data.competentPersonName || data.professionalName || undefined}
            timestamp={formatExcavationDateAr(new Date().toISOString().split('T')[0])}
          />
        </div>
      </div>
    </div>
  );
}
