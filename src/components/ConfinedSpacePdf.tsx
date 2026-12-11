import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Wind,
  AlertTriangle,
  Activity,
  Clock,
  User,
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import { evaluateAtmosphericConditions } from '../utils/srtProtocols';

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

export default function ConfinedSpacePdf({
  data,
  customId,
}: ConfinedSpacePdfProps): React.ReactElement | null {
  if (!data) return null;

  const gasReadings = data.gasMonitoring || {
    o2: '',
    lel: '',
    co: '',
    h2s: '',
    time: '',
    stratum: 'general',
  };

  let actSignature = data.professionalSignature || null;
  let actStamp = data.professionalStamp || null;
  let actName = data.professionalName || null;
  let actLic = data.professionalLicense || data.license || null;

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
        actName = actName || pd.fullName || pd.name || null;
        actLic = actLic || pd.matricula || pd.license || null;
      }
    } catch {}
  }

  const evalResult = evaluateAtmosphericConditions({
    o2: parseFloat(gasReadings.o2) || 0,
    lel: parseFloat(gasReadings.lel) || 0,
    co: parseFloat(gasReadings.co) || 0,
    h2s: parseFloat(gasReadings.h2s) || 0,
    stratum: gasReadings.stratum || 'general',
  });

  const hasAnyGas =
    gasReadings.o2 !== '' ||
    gasReadings.lel !== '' ||
    gasReadings.co !== '' ||
    gasReadings.h2s !== '';
  const hasGasAlert = !evalResult.isSafeToEnter && hasAnyGas;

  const getGasColor = (param: string, val: string) => {
    const v = parseFloat(val);
    if (isNaN(v) || val === '')
      return { bg: 'bg-slate-50', color: 'text-slate-500', border: 'border-slate-200' };
    if (param === 'o2')
      return v >= 19.5 && v <= 23.5
        ? { bg: 'bg-emerald-50', color: 'text-emerald-800', border: 'border-emerald-300' }
        : { bg: 'bg-rose-50', color: 'text-rose-800', border: 'border-rose-300' };
    if (param === 'lel')
      return v <= 10
        ? { bg: 'bg-emerald-50', color: 'text-emerald-800', border: 'border-emerald-300' }
        : { bg: 'bg-rose-50', color: 'text-rose-800', border: 'border-rose-300' };
    if (param === 'co')
      return v <= 25
        ? { bg: 'bg-emerald-50', color: 'text-emerald-800', border: 'border-emerald-300' }
        : { bg: 'bg-rose-50', color: 'text-rose-800', border: 'border-rose-300' };
    if (param === 'h2s')
      return v <= 10
        ? { bg: 'bg-emerald-50', color: 'text-emerald-800', border: 'border-emerald-300' }
        : { bg: 'bg-rose-50', color: 'text-rose-800', border: 'border-rose-300' };
    return { bg: 'bg-slate-50', color: 'text-slate-500', border: 'border-slate-200' };
  };

  const ventilationText =
    typeof data.ventilation === 'object' && data.ventilation !== null
      ? Object.entries(data.ventilation)
          .filter(([_, v]) => v)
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
          .join(' · ') || 'No especificada'
      : data.ventilation || 'No especificada';

  const docId = data.id ? String(data.id).slice(-6).toUpperCase() : 'S/N';
  const cuitPatronal = data.cuit || data.companyCuit || 'No especificado';
  const razonSocial = data.companyName || data.razonSocial || 'Establecimiento Industrial';
  const artNombre = data.art || data.artName || 'No especificada';
  const domicilio = data.establishmentAddress || data.address || data.location || 'Planta Industrial';
  const spaceTypeName = SPACE_TYPE_NAMES[data.spaceType] || data.spaceType || 'Recinto Confinado';
  const formattedDate = data.createdAt
    ? new Date(data.createdAt).toLocaleDateString('es-AR')
    : new Date().toLocaleDateString('es-AR');

  const isolationObj = data.isolation || {};
  const rescueObj = data.rescue || {};
  const avoidBreak: React.CSSProperties = { breakInside: 'avoid', pageBreakInside: 'avoid' };

  return (
    <div className="w-full flex justify-center py-4 bg-slate-100 print:bg-white print:py-0">
      <div
        id={customId || 'pdf-content'}
        className="pdf-container print-area w-full max-w-[210mm] min-h-[297mm] p-6 sm:p-8 bg-white text-slate-900 shadow-xl rounded-2xl box-border mx-auto text-xs font-sans print:shadow-none print:p-0 print:max-w-none print:rounded-none"
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 portrait; margin: 8mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            .no-print { display: none !important; }
            .print-area {
              position: static !important;
              box-shadow: none !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              max-width: none !important;
              min-height: 0 !important;
              border: none !important;
              border-radius: 0 !important;
            }
          `}
        </style>

        {/* Barra superior de estado */}
        <div
          className={`w-full h-2 rounded-t-lg mb-3 ${
            hasGasAlert
              ? 'bg-gradient-to-r from-rose-600 via-red-600 to-rose-900'
              : 'bg-gradient-to-r from-blue-600 via-emerald-600 to-teal-700'
          }`}
        />

        {/* Encabezado Institucional Doble Membrete */}
        <DualPdfHeader
          title="PERMISO DE TRABAJO EN ESPACIOS CONFINADOS (PTSEC)"
          subtitle="Evaluación Atmosférica Estratificada · Aislamiento LOTO · Rescate Exterior"
          normBadge={
            hasGasAlert
              ? 'Res. S.R.T. N° 953/10 — ALERTA ATMOSFÉRICA'
              : 'Res. S.R.T. N° 953/10 & Res. 295/03 — HABILITADO'
          }
          normBadgeColor={hasGasAlert ? 'red' : 'emerald'}
          normBadgeIcon={
            hasGasAlert ? (
              <ShieldAlert size={13} className="text-red-600" />
            ) : (
              <ShieldCheck size={13} className="text-emerald-600" />
            )
          }
          documentId={`EC-${docId}`}
          establishmentName={razonSocial}
          establishmentCuit={cuitPatronal}
          establishmentAddress={domicilio}
          consultantName={actName}
          consultantLicense={actLic}
          date={formattedDate}
        />

        {/* Cuadro 1: Datos Patronales y Recinto Confinado */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-slate-900 text-white font-black text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>1. IDENTIFICACIÓN PATRONAL Y DEL RECINTO CONFINADO</span>
            <span className="text-amber-400">VIGENCIA: JORNADA ÚNICA (MÁX. 8 HS)</span>
          </div>
          <div className="grid grid-cols-4 gap-x-3 gap-y-2 p-2.5 text-[10px] border-b border-slate-200 bg-slate-50/50">
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Razón Social</span>
              <span className="font-extrabold text-slate-900">{razonSocial}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">C.U.I.T.</span>
              <span className="font-extrabold text-slate-900 font-mono">{cuitPatronal}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">A.R.T.</span>
              <span className="font-extrabold text-slate-900">{artNombre}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Fecha / Turno</span>
              <span className="font-extrabold text-slate-900">{formattedDate}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-2 p-2.5 text-[10px]">
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Recinto Confinado</span>
              <span className="font-black text-slate-900 text-[11px]">{data.spaceName || 'No especificado'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Tipo de Recinto</span>
              <span className="font-bold text-slate-800">{spaceTypeName}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Sector / Ubicación</span>
              <span className="font-bold text-slate-800">{data.location || data.sector || domicilio}</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Tarea Planificada</span>
              <span className="font-semibold text-slate-800">{data.description || data.workDescription || 'Mantenimiento / inspección interior'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Volumen / Turno</span>
              <span className="font-bold text-slate-800">
                {data.internalVolumeM3 ? `${data.internalVolumeM3} m³ · ` : ''}
                {data.duration || 'Máx. 8 hs'}
              </span>
            </div>
          </div>
        </div>

        {/* Cuadro 2: Monitoreo Atmosférico Oficial */}
        <div style={avoidBreak} className="border-2 border-slate-900 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between font-black text-[9.5px] uppercase tracking-wider">
            <div className="flex items-center gap-1.5">
              <Activity size={13} className="text-amber-400" />
              <span>2. EVALUACIÓN ATMOSFÉRICA ESTRATIFICADA (RES. SRT 953/10 &amp; RES. 295/03)</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[8.5px] font-black ${
                evalResult.isSafeToEnter ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
              }`}
            >
              {evalResult.isSafeToEnter ? '✓ ATMÓSFERA SEGURA' : '✗ NO APTO INGRESO'}
            </span>
          </div>

          <div className="p-2 bg-slate-50 border-b border-slate-200 text-[9.5px] flex justify-between items-center gap-2">
            <div>
              <span className="font-bold text-slate-600">Instrumental:</span>{' '}
              <span className="font-extrabold text-slate-900">
                {data.instrument?.brand
                  ? `${data.instrument.brand} ${data.instrument.model || ''} ${data.instrument.serialNumber ? `(S/N: ${data.instrument.serialNumber})` : ''}`
                  : 'Detector Multigás Calibrado (O₂, LEL, CO, H₂S)'}
              </span>
            </div>
            <div>
              <span className="font-bold text-slate-600">Estrato:</span>{' '}
              <span className="font-extrabold uppercase text-amber-800">
                {gasReadings.stratum || 'General'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 p-2.5 bg-white">
            {[
              { key: 'o2', label: 'OXÍGENO (O₂)', unit: '%', val: gasReadings.o2, limit: '19.5 – 23.5%' },
              { key: 'lel', label: 'INFLAM. (LEL)', unit: '%', val: gasReadings.lel, limit: '≤ 10% LEL' },
              { key: 'co', label: 'MONÓXIDO (CO)', unit: 'ppm', val: gasReadings.co, limit: '≤ 25 ppm' },
              { key: 'h2s', label: 'SULFÍDRICO (H₂S)', unit: 'ppm', val: gasReadings.h2s, limit: '≤ 10 ppm' },
              { key: 'time', label: 'HORA CONTROL', unit: 'hs', val: gasReadings.time || '-', limit: 'Continuo' },
            ].map((gas) => {
              const c =
                gas.key !== 'time'
                  ? getGasColor(gas.key, gas.val)
                  : { bg: 'bg-slate-50', color: 'text-slate-900', border: 'border-slate-300' };
              return (
                <div key={gas.key} className={`p-2 rounded-lg border text-center ${c.bg} ${c.border}`}>
                  <span className="text-[8px] font-black text-slate-600 uppercase block leading-tight">
                    {gas.label}
                  </span>
                  <span className={`text-sm font-black block leading-none my-1 ${c.color}`}>
                    {gas.val !== '' ? gas.val : '--'} {gas.val !== '' && gas.key !== 'time' ? gas.unit : ''}
                  </span>
                  <span className="text-[7.5px] font-bold text-slate-500 block">{gas.limit}</span>
                </div>
              );
            })}
          </div>

          {evalResult.warnings.length > 0 && (
            <div className="p-2 bg-rose-50 border-t border-rose-200 text-rose-900 text-[9.5px] space-y-0.5">
              {evalResult.warnings.map((w, idx) => (
                <div key={idx} className="font-bold flex items-center gap-1.5">
                  <AlertTriangle size={12} className="text-rose-700 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cuadro 3: Aislamiento LOTO, Ventilación y Rescate (DATOS REALES) */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-slate-900 text-white font-black text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>3. AISLAMIENTO LOTO, VENTILACIÓN Y SISTEMA DE RESCATE EXTERIOR</span>
            <span className="text-amber-400">VENTILACIÓN: {ventilationText.toUpperCase()}</span>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 text-[9.5px]">
            <div className="p-2.5 space-y-1">
              <div className="font-black text-slate-800 uppercase text-[8.5px] mb-1 flex items-center gap-1">
                <Wind size={12} className="text-blue-700" />
                Enclavamiento y Bloqueo de Energías (LOTO)
              </div>
              {ISOLATION_LABELS.map((item) => {
                const ok = isolationObj[item.key] !== false;
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-0.5 last:border-none">
                    <span className="text-slate-700 font-semibold">{item.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-black text-[8px] shrink-0 ${
                        ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {ok ? '✓ OK' : '✗ PEND.'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="p-2.5 space-y-1">
              <div className="font-black text-slate-800 uppercase text-[8.5px] mb-1 flex items-center gap-1">
                <ShieldCheck size={12} className="text-emerald-700" />
                Rescate sin Ingreso y Comunicación
              </div>
              {RESCUE_LABELS.map((item) => {
                const ok = rescueObj[item.key] !== false;
                return (
                  <div key={item.key} className="flex items-center justify-between gap-2 border-b border-slate-100 pb-0.5 last:border-none">
                    <span className="text-slate-700 font-semibold">{item.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-black text-[8px] shrink-0 ${
                        ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {ok ? '✓ OK' : '✗ PEND.'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cuadro 4: Nómina del Personal y Roles Reglamentarios */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-slate-900 text-white font-black text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex items-center gap-1.5">
            <User size={12} className="text-amber-400" />
            <span>4. PERSONAL ASIGNADO Y ROLES REGLAMENTARIOS (RES. S.R.T. 953/10)</span>
          </div>
          <div className="grid grid-cols-3 divide-x divide-slate-200 bg-white text-[9.5px]">
            <div className="p-2">
              <span className="font-black text-[8px] text-slate-500 uppercase block mb-1">ENTRANTES AUTORIZADOS</span>
              {data.team?.entrants?.length > 0 ? (
                data.team.entrants.map((e: string, i: number) => (
                  <div key={i} className="font-extrabold text-slate-900">
                    • {e}
                  </div>
                ))
              ) : (
                <div className="text-slate-400 font-semibold">—</div>
              )}
            </div>
            <div className="p-2 bg-amber-50/40">
              <span className="font-black text-[8px] text-amber-900 uppercase block mb-1">
                VIGÍA EXTERIOR PERMANENTE (STANDBY) *
              </span>
              <div className="font-black text-slate-900">{data.team?.attendant || data.attendantName || '—'}</div>
              <span className="text-[7.5px] text-amber-800 font-bold block mt-0.5 leading-tight">
                * Prohibición taxativa de abandonar la boca de acceso mientras haya personal dentro.
              </span>
            </div>
            <div className="p-2">
              <span className="font-black text-[8px] text-slate-500 uppercase block mb-1">SUPERVISOR DE ENTRADA</span>
              <div className="font-extrabold text-slate-900">{data.team?.supervisor || data.supervisorName || '—'}</div>
              <span className="font-black text-[8px] text-slate-500 uppercase block mt-1.5 mb-0.5">RESCATE EXTERNO</span>
              <div className="font-bold text-slate-700">{data.team?.rescue || 'Brigada / Intervención Rápida'}</div>
            </div>
          </div>
        </div>

        {/* Cuadro 5: Observaciones y Dictamen Técnico */}
        {data.observations && (
          <div className="border border-slate-300 rounded-lg overflow-hidden print:overflow-visible mb-3 bg-white">
            <div
              style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
              className="bg-slate-800 text-white px-3 py-1.5 font-black text-[9.5px] uppercase tracking-wider"
            >
              5. DICTAMEN TÉCNICO, MEDIDAS PREVENTIVAS Y OBSERVACIONES
            </div>
            <div className="p-2.5 bg-slate-50 text-[9.5px] text-slate-800 leading-relaxed">
              <ReportContentRenderer content={data.observations} />
            </div>
          </div>
        )}

        {/* Cierre del Permiso y Egreso Total del Personal */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-slate-50/70">
          <div className="bg-slate-700 text-white font-black text-[9px] px-3 py-1 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={11} className="text-amber-300" />
            <span>CIERRE DEL PERMISO Y VERIFICACIÓN DE EGRESO TOTAL DEL PERSONAL</span>
          </div>
          <div className="grid grid-cols-3 gap-3 p-2 text-[9px] text-slate-700">
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Hora de Egreso / Cierre:</span>
              <span className="font-mono font-bold text-slate-800">_____ : _____ hs</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Personal y Equipos Retirados:</span>
              <span className="font-bold text-slate-800">[ ] SÍ &nbsp;&nbsp; [ ] NO (Novedad)</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Firma Cierre Supervisor:</span>
              <span className="text-slate-400">__________________________</span>
            </div>
          </div>
        </div>

        {/* Bloque de Firmas Tripartitas Reglamentarias (sin pie duplicado) */}
        <div style={avoidBreak} className="mt-2">
          <PdfSignatures
            compact={true}
            hideFooter={true}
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
                    title: 'OPERADOR / VIGÍA EXTERIOR',
                    subtitle: (data.team?.attendant || data.attendantName || 'Vigía Standby').toUpperCase(),
                    signatureUrl: data.operatorSignature || data.attendantSignature || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: 'PROFESIONAL DE HIGIENE Y SEGURIDAD',
                    subtitle: (actName || data.professionalName || 'Especialista HyS').toUpperCase(),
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
                    title: 'SUPERVISOR / EMPLEADOR',
                    subtitle: (data.team?.supervisor || data.supervisorName || 'Supervisor Autorizante').toUpperCase(),
                    signatureUrl: data.supervisorSignature || data.signature || null,
                    isProfessional: false,
                  }
                : null
            }
          />
        </div>

        {/* Marco Legal de Validez */}
        <div
          style={avoidBreak}
          className="mt-2.5 bg-amber-50 border border-amber-300 rounded-lg p-2 flex items-start gap-2 text-[9px]"
        >
          <AlertTriangle size={14} className="text-amber-800 shrink-0 mt-0.5" />
          <p className="m-0 text-amber-950 font-semibold leading-snug">
            <strong>MARCO NORMATIVO RES. S.R.T. N° 953/10 &amp; RES. MTEySS N° 295/03 ANEXO IV:</strong> Este Permiso PTSEC tiene carácter de declaración jurada y validez exclusiva para el turno declarado (máx. 8 horas). Caduca automáticamente si se interrumpe la ventilación forzada, se activa una alarma de gas o el vigía abandona el acceso.
          </p>
        </div>

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
