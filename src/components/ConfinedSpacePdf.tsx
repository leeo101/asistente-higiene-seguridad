import React from 'react';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import {
  evaluateStratifiedAtmosphere,
  formatPtsecArgDate,
  formatPtsecArgTime,
} from '../utils/confinedSpaceHelpers';

interface ConfinedSpacePdfProps {
  data: any;
  customId?: string;
}

const SPACE_TYPE_NAMES: Record<string, string> = {
  tank: 'Tanque de Almacenamiento',
  vessel: 'Recipiente a Presión / Reactor',
  silo: 'Silo / Tolva',
  pit: 'Fosa / Pozo Profundo',
  tunnel: 'Túnel / Conducto Subterráneo',
  sewer: 'Alcantarilla / Red Pluvial',
  manhole: 'Cámara de Inspección / Manhole',
  other: 'Otro Recinto Confinado',
};

const ISOLATION_LABELS: { key: string; label: string }[] = [
  { key: 'valvesClosedAndLocked', label: 'Válvulas cerradas y bloqueadas' },
  { key: 'blindFlangesInstalled', label: 'Brida ciega / desacople físico' },
  { key: 'electricalLockoutApplied', label: 'Bloqueo eléctrico LOTO aplicado' },
  { key: 'linesPurgedAndCleaned', label: 'Cañerías purgadas y lavadas' },
  { key: 'mechanicalDrivesDeenergized', label: 'Accionamientos mecánicos aislados' },
];

const RESCUE_LABELS: { key: string; label: string }[] = [
  { key: 'tripodAndWinchAvailable', label: 'Trípode y malacate listos' },
  { key: 'fullBodyHarnessClassAorE', label: 'Arnés integral clase A/E' },
  { key: 'retractableLifeline', label: 'Línea de vida autorretráctil' },
  { key: 'standbySCBAAvailable', label: 'Equipo ERA / SCBA de rescate' },
  { key: 'directCommunicationTested', label: 'Comunicación radial probada' },
];

const STRATA_ROWS = [
  { key: 'techo', label: 'Superior / Techo', gasHint: 'Gases livianos (CH₄)' },
  { key: 'medio', label: 'Medio / Centro', gasHint: 'Zona respiratoria (CO)' },
  { key: 'piso', label: 'Inferior / Fondo', gasHint: 'Gases pesados (H₂S)' },
] as const;

export default function ConfinedSpacePdf({
  data,
  customId,
}: ConfinedSpacePdfProps): React.ReactElement | null {
  if (!data) return null;

  let actSignature = data.professionalSignature || null;
  let actStamp = data.professionalStamp || null;
  let actName = (data.professionalName || '').trim() || null;
  let actLic = (data.professionalLicense || data.license || '').trim() || null;

  if (!actSignature || !actName || !actLic) {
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
        actName = actName || (pd.fullName || pd.name || '').trim() || null;
        actLic = actLic || (pd.matricula || pd.license || '').trim() || null;
      }
    } catch {}
  }

  const atmEval = evaluateStratifiedAtmosphere(data);
  const isDanger = atmEval.status === 'danger';
  const isPending = atmEval.status === 'pending';
  const isSafe = atmEval.isSafeToEnter;
  const hotWork = Boolean(data.hotWorkInside);

  const strataData = data.gasStrata || {
    techo: data.gasMonitoring || { o2: '', lel: '', co: '', h2s: '', time: '' },
    medio: { o2: '', lel: '', co: '', h2s: '', time: '' },
    piso: { o2: '', lel: '', co: '', h2s: '', time: '' },
  };

  const ventilationText =
    typeof data.ventilation === 'object' && data.ventilation !== null
      ? Object.entries(data.ventilation)
          .filter(([_, v]) => Boolean(v))
          .map(([k]) =>
            k === 'forced' || k === 'forced_positive'
              ? 'Forzada Positiva'
              : k === 'natural'
              ? 'Natural'
              : k === 'extractive' || k === 'forced_negative'
              ? 'Extractiva'
              : k === 'continuous'
              ? 'Continua'
              : k
          )
          .join(' · ') || 'Sin especificar'
      : data.ventilation || 'Sin especificar';

  const docCode =
    data.permitCode ||
    (data.id ? `EC-${new Date().getFullYear()}-${String(data.id).slice(-3)}` : `EC-${new Date().getFullYear()}-001`);
  const razonSocial = (data.companyName || data.razonSocial || '').trim();
  const cuitPatronal = (data.cuit || data.companyCuit || '').trim();
  const artNombre = (data.art || data.artName || '').trim();
  const sectorUbicacion = (data.location || data.sector || '').trim();
  const spaceTypeName = SPACE_TYPE_NAMES[data.spaceType] || data.spaceType || 'Recinto Confinado';
  const formattedDate = formatPtsecArgDate(data.createdAt);

  const isolationObj = data.isolation || {};
  const rescueObj = data.rescue || {};
  const instrument = data.instrument || {};
  const instrumentLabel = [instrument.brand, instrument.model, instrument.serialNumber ? `S/N: ${instrument.serialNumber}` : '']
    .map((s) => String(s || '').trim())
    .filter(Boolean)
    .join(' · ');

  const rootId = customId || 'pdf-content';
  const avoidBreak: React.CSSProperties = { breakInside: 'avoid', pageBreakInside: 'avoid' };

  const formatCellVal = (val: unknown, suffix = '') => {
    if (val === '' || val === null || val === undefined) return '—';
    return `${val}${suffix}`;
  };

  return (
    <div className="w-full flex justify-center py-2 bg-slate-100 print:bg-white print:py-0">
      <div
        id={rootId}
        className="pdf-container print-area confined-pdf-root w-full max-w-[210mm] p-[8mm_10mm] bg-white text-slate-900 border border-slate-200 rounded-lg box-border mx-auto text-[7.5pt] font-sans"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 0; }
            html, body {
              margin: 0 !important;
              padding: 0 !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            #${rootId}.pdf-container.print-area.confined-pdf-root {
              position: static !important;
              box-shadow: none !important;
              margin: 0 auto !important;
              padding: 8mm 10mm !important;
              width: 100% !important;
              max-width: 210mm !important;
              min-height: 0 !important;
              border: none !important;
              border-radius: 0 !important;
              box-sizing: border-box !important;
            }
            #${rootId}.confined-pdf-root * {
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              box-sizing: border-box !important;
            }
            .no-print { display: none !important; }
          `}
        </style>

        {/* Barra superior técnica */}
        <div
          className="w-full h-1 mb-1.5"
          style={{ backgroundColor: isDanger ? '#DC2626' : isPending ? '#64748B' : '#F59E0B' }}
        />

        {/* Encabezado Institucional */}
        <DualPdfHeader
          title="PERMISO DE TRABAJO EN ESPACIOS CONFINADOS (PTSEC)"
          subtitle="Res. S.R.T. N° 953/10 · IRAM 3625 · Res. MTESS N° 295/03 Anexo IV"
          normBadge={
            isDanger
              ? 'ALERTA ATMOSFÉRICA — PROHIBIDO INGRESO'
              : isPending
              ? 'PENDIENTE DE MEDICIÓN ATMOSFÉRICA'
              : 'PTSEC HABILITADO — TURNO ÚNICO'
          }
          normBadgeColor={isDanger ? 'red' : isPending ? 'amber' : 'emerald'}
          documentId={docCode}
          establishmentName={razonSocial || undefined}
          establishmentCuit={cuitPatronal || undefined}
          showClientLogo={Boolean(razonSocial)}
          consultantName={actName || undefined}
          consultantLicense={actLic || undefined}
          date={formattedDate}
          className="mb-1.5"
        />

        {/* 1. Datos Patronales y Recinto Confinado */}
        <div style={avoidBreak} className="border border-slate-300 rounded overflow-hidden mb-1.5 bg-white">
          <div className="bg-slate-900 text-white font-black text-[8px] px-2.5 py-1 uppercase tracking-wider flex justify-between items-center">
            <span>1. IDENTIFICACIÓN PATRONAL Y DEL RECINTO CONFINADO</span>
            <span className="text-amber-400">VIGENCIA: TURNO ÚNICO (MÁX. 8 HS)</span>
          </div>
          <div className="grid grid-cols-4 gap-x-2 gap-y-1 px-2.5 py-1.5 text-[8.5px] border-b border-slate-200 bg-slate-50/50">
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Razón Social</span>
              <span className="font-extrabold text-slate-900">{razonSocial || '____________________'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">C.U.I.T.</span>
              <span className="font-extrabold text-slate-900 font-mono">{cuitPatronal || '______________'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">A.R.T.</span>
              <span className="font-extrabold text-slate-900">{artNombre || '______________'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Fecha / Turno</span>
              <span className="font-extrabold text-slate-900 font-mono">{formattedDate}</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-x-2 gap-y-1 px-2.5 py-1.5 text-[8.5px]">
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Recinto Confinado</span>
              <span className="font-black text-slate-900">{data.spaceName || '____________________'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Tipo de Recinto</span>
              <span className="font-bold text-slate-800">{spaceTypeName}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Sector / Ubicación</span>
              <span className="font-bold text-slate-800">{sectorUbicacion || '____________________'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[7px] uppercase">Volumen / Duración</span>
              <span className="font-bold text-slate-800">
                {data.internalVolumeM3 ? `${data.internalVolumeM3} m³ · ` : ''}
                {data.duration || 'Máx. 8 hs'}
              </span>
            </div>
            <div className="col-span-4 border-t border-slate-100 pt-1">
              <span className="text-slate-500 font-bold text-[7px] uppercase mr-1.5">Tarea Planificada:</span>
              <span className="font-semibold text-slate-800">
                {(data.description || data.workDescription || '').trim() || '______________________________________________________'}
              </span>
            </div>
          </div>
        </div>

        {/* 2. Monitoreo Atmosférico Estratificado (3 Estratos Obligatorios) */}
        <div style={avoidBreak} className="border-2 border-slate-900 rounded overflow-hidden mb-1.5 bg-white">
          <div className="bg-slate-900 text-white px-2.5 py-1 flex items-center justify-between font-black text-[8px] uppercase tracking-wider">
            <span>2. EVALUACIÓN ATMOSFÉRICA ESTRATIFICADA — 3 ESTRATOS (RES. SRT 953/10 · IRAM 3625)</span>
            <span
              className={`px-2 py-0.5 rounded text-[7.5px] font-black ${
                isDanger
                  ? 'bg-rose-600 text-white'
                  : isPending
                  ? 'bg-slate-600 text-white'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {isDanger
                ? 'PROHIBIDO INGRESO'
                : isPending
                ? 'PENDIENTE DE MEDICIÓN'
                : 'ATMÓSFERA SEGURA'}
            </span>
          </div>

          <div className="px-2.5 py-1 bg-slate-50 border-b border-slate-200 text-[8px] flex flex-wrap justify-between items-center gap-2">
            <div>
              <span className="font-bold text-slate-600">Detector Multigás:</span>{' '}
              <span className="font-extrabold text-slate-900">{instrumentLabel || '__________________________'}</span>
            </div>
            <div className="flex items-center gap-3 font-mono">
              <span>
                <strong>Calib.:</strong> {instrument.calibrationDate ? formatPtsecArgDate(instrument.calibrationDate) : '___/___/____'}
                {instrument.calibrationDueDate ? ` (Vto. ${formatPtsecArgDate(instrument.calibrationDueDate)})` : ''}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-black text-[7px] ${
                  instrument.bumpTestVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                {instrument.bumpTestVerified ? 'BUMP TEST OK' : 'BUMP TEST PEND.'}
              </span>
            </div>
          </div>

          <table className="w-full border-collapse text-[8px]">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 font-black uppercase text-[7px]">
                <th className="px-2 py-1 text-left border-r border-slate-300 w-[28%]">Estrato Medido</th>
                <th className="px-1.5 py-1 text-center border-r border-slate-300">O₂ (19,5–23,5%)</th>
                <th className="px-1.5 py-1 text-center border-r border-slate-300">
                  LEL ({hotWork ? '0% Trab. Cal.' : '≤ 10%'})
                </th>
                <th className="px-1.5 py-1 text-center border-r border-slate-300">CO (≤ 25 ppm)</th>
                <th className="px-1.5 py-1 text-center border-r border-slate-300">H₂S (≤ 10 ppm)</th>
                <th className="px-1.5 py-1 text-center w-[13%]">Hora</th>
              </tr>
            </thead>
            <tbody>
              {STRATA_ROWS.map((st, idx) => {
                const row = strataData[st.key] || {};
                return (
                  <tr key={st.key} className={`border-b border-slate-200 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                    <td className="px-2 py-1 border-r border-slate-200 font-bold text-slate-900">
                      {st.label}{' '}
                      <span className="font-normal text-[7px] text-slate-500">· {st.gasHint}</span>
                    </td>
                    <td className="px-1.5 py-1 text-center border-r border-slate-200 font-mono font-bold">
                      {formatCellVal(row.o2, '%')}
                    </td>
                    <td className="px-1.5 py-1 text-center border-r border-slate-200 font-mono font-bold">
                      {formatCellVal(row.lel, '%')}
                    </td>
                    <td className="px-1.5 py-1 text-center border-r border-slate-200 font-mono font-bold">
                      {formatCellVal(row.co, ' ppm')}
                    </td>
                    <td className="px-1.5 py-1 text-center border-r border-slate-200 font-mono font-bold">
                      {formatCellVal(row.h2s, ' ppm')}
                    </td>
                    <td className="px-1.5 py-1 text-center font-mono text-[7.5px]">
                      {formatPtsecArgTime(row.time)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="px-2.5 py-0.5 bg-slate-50 border-t border-slate-200 text-[7px] text-slate-600 flex justify-between items-center">
            <span>Criterio explosividad: LEL ≤ 10% (en trabajos en caliente dentro del recinto: <strong>0% LEL obligatorio</strong>).</span>
            {hotWork && <span className="font-black text-rose-700 uppercase">Trabajo en Caliente: Límite 0% LEL</span>}
          </div>

          {atmEval.reasons.length > 0 && isDanger && (
            <div className="px-2.5 py-1 bg-rose-50 border-t border-rose-200 text-rose-900 text-[7.5px] font-bold">
              ALERTA: {atmEval.reasons.join(' · ')}
            </div>
          )}
        </div>

        {/* 2B. Remonitoreo Periódico en Boca de Acceso */}
        <div style={avoidBreak} className="border border-slate-300 rounded overflow-hidden mb-1.5 bg-white">
          <div className="bg-slate-800 text-white font-black text-[7.5px] px-2.5 py-0.5 uppercase tracking-wider flex justify-between">
            <span>CONTROL DE REMONITOREO PERIÓDICO EN BOCA DE ACCESO (COMPLETAR DURANTE EL TURNO)</span>
            <span className="text-slate-300 font-normal">Cada 30–60 min o continuo</span>
          </div>
          <table className="w-full border-collapse text-[7.5px]">
            <thead>
              <tr className="bg-slate-100 text-slate-700 border-b border-slate-300 font-bold uppercase text-[6.8px]">
                <th className="py-0.5 px-2 border-r border-slate-300 w-[16%]">Hora</th>
                <th className="py-0.5 px-2 border-r border-slate-300 w-[16%]">O₂ (%)</th>
                <th className="py-0.5 px-2 border-r border-slate-300 w-[16%]">LEL (%)</th>
                <th className="py-0.5 px-2 border-r border-slate-300 w-[16%]">CO (ppm)</th>
                <th className="py-0.5 px-2 border-r border-slate-300 w-[16%]">H₂S (ppm)</th>
                <th className="py-0.5 px-2 w-[20%]">Iniciales Vigía</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3].map((rowIdx) => (
                <tr key={rowIdx} className="border-b border-slate-200 last:border-none">
                  <td className="h-4 border-r border-slate-200" />
                  <td className="h-4 border-r border-slate-200" />
                  <td className="h-4 border-r border-slate-200" />
                  <td className="h-4 border-r border-slate-200" />
                  <td className="h-4 border-r border-slate-200" />
                  <td className="h-4" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 3. Aislamiento LOTO, Ventilación y Rescate */}
        <div style={avoidBreak} className="border border-slate-300 rounded overflow-hidden mb-1.5 bg-white">
          <div className="bg-slate-900 text-white font-black text-[8px] px-2.5 py-1 uppercase tracking-wider flex justify-between items-center">
            <span>3. AISLAMIENTO LOTO, VENTILACIÓN Y SISTEMA DE RESCATE EXTERIOR</span>
            <span className="text-amber-400">VENTILACIÓN: {ventilationText.toUpperCase()}</span>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 text-[8px]">
            <div className="p-2 space-y-0.5">
              <div className="font-black text-slate-800 uppercase text-[7.2px] mb-0.5">
                Enclavamiento y Bloqueo de Energías (LOTO)
              </div>
              {ISOLATION_LABELS.map((item) => {
                const ok = Boolean(isolationObj[item.key]);
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 border-b border-slate-100 py-0.5 last:border-none">
                    <span className="text-slate-700 font-semibold leading-tight">{item.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-black text-[7px] shrink-0 whitespace-nowrap ${
                        ok ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ok ? '✓ OK' : 'PEND.'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-2 space-y-0.5">
              <div className="font-black text-slate-800 uppercase text-[7.2px] mb-0.5">
                Rescate sin Ingreso y Comunicación
              </div>
              {RESCUE_LABELS.map((item) => {
                const ok = Boolean(rescueObj[item.key]);
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 border-b border-slate-100 py-0.5 last:border-none">
                    <span className="text-slate-700 font-semibold leading-tight">{item.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-black text-[7px] shrink-0 whitespace-nowrap ${
                        ok ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ok ? '✓ OK' : 'PEND.'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 4. Nómina del Personal y Roles Reglamentarios */}
        <div style={avoidBreak} className="border border-slate-300 rounded overflow-hidden mb-1.5 bg-white">
          <div className="bg-slate-900 text-white font-black text-[8px] px-2.5 py-1 uppercase tracking-wider">
            4. PERSONAL ASIGNADO Y ROLES REGLAMENTARIOS (RES. S.R.T. N° 953/10)
          </div>
          <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white text-[8px]">
            <div className="p-1.5">
              <span className="font-black text-[7px] text-slate-500 uppercase block mb-0.5">ENTRANTES AUTORIZADOS</span>
              {data.team?.entrants?.length > 0 ? (
                <div className="font-extrabold text-slate-900 leading-tight">
                  {data.team.entrants.join(' · ')}
                </div>
              ) : (
                <div className="text-slate-400">______________________</div>
              )}
            </div>
            <div className="p-1.5 bg-amber-50/40">
              <span className="font-black text-[7px] text-amber-900 uppercase block mb-0.5">
                VIGÍA EXTERIOR PERMANENTE (STANDBY) *
              </span>
              <div className="font-black text-slate-900">{data.team?.attendant || data.attendantName || '______________________'}</div>
              <span className="text-[6.5px] text-amber-800 font-bold block mt-0.5 leading-tight">
                * Prohibido abandonar la boca de acceso mientras haya personal dentro.
              </span>
            </div>
            <div className="p-1.5">
              <span className="font-black text-[7px] text-slate-500 uppercase block mb-0.5">SUPERVISOR DE ENTRADA</span>
              <div className="font-extrabold text-slate-900">{data.team?.supervisor || data.supervisorName || '______________________'}</div>
              {data.team?.rescue && (
                <div className="text-[7px] text-slate-700 mt-0.5">
                  <strong>Rescate:</strong> {data.team.rescue}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Cierre del Permiso y Egreso Total del Personal */}
        <div style={avoidBreak} className="border border-slate-300 rounded overflow-hidden mb-1.5 bg-slate-50/70">
          <div className="bg-slate-800 text-white font-black text-[7.5px] px-2.5 py-0.5 uppercase tracking-wider">
            5. CIERRE DEL PERMISO Y VERIFICACIÓN DE EGRESO TOTAL DEL PERSONAL
          </div>
          <div className="grid grid-cols-3 gap-2 px-2.5 py-1.5 text-[8px] text-slate-700 items-center">
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[6.8px]">Hora de Egreso / Cierre:</span>
              <span className="font-mono font-bold text-slate-800">_____ : _____ hs</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[6.8px]">Personal y Equipos Retirados:</span>
              <span className="inline-flex items-center gap-3 font-bold text-slate-800 mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <span style={{ display: 'inline-block', width: '9px', height: '9px', border: '1.2px solid #334155', borderRadius: '1.5px' }} />
                  SÍ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span style={{ display: 'inline-block', width: '9px', height: '9px', border: '1.2px solid #334155', borderRadius: '1.5px' }} />
                  NO (Novedad)
                </span>
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[6.8px]">Firma Cierre Supervisor:</span>
              <span className="text-slate-400">__________________________</span>
            </div>
          </div>
        </div>

        {/* Firmas Tripartitas + Pie Legal Unificado (1 solo QR, sin página 2 huérfana) */}
        <div style={avoidBreak}>
          <PdfSignatures
            compact={true}
            hideFooter={true}
            hideQr={true}
            data={{
              ...data,
              professionalSignature: actSignature,
              professionalStamp: actStamp,
              professionalName: actName,
              professionalLicense: actLic,
            }}
            box1={
              data.showSignatures?.operator !== false
                ? {
                    title: 'VIGÍA EXTERIOR (STANDBY)',
                    subtitle: (data.team?.attendant || data.attendantName || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.operatorSignature || data.attendantSignature || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                    subtitle: (actName || data.professionalName || 'Servicio HyS').toUpperCase(),
                    signatureUrl: actSignature || null,
                    stampUrl: data.professionalStamp || actStamp || null,
                    isProfessional: true,
                    license: actLic || data.professionalLicense || null,
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISOR DE ENTRADA',
                    subtitle: (data.team?.supervisor || data.supervisorName || 'Firma y Aclaración').toUpperCase(),
                    signatureUrl: data.supervisorSignature || data.signature || null,
                    isProfessional: false,
                  }
                : null
            }
          />

          <PdfBrandingFooter
            legalVariant="confined-space"
            compact={true}
            documentId={docCode}
            timestamp={formattedDate}
          />
        </div>
      </div>
    </div>
  );
}
