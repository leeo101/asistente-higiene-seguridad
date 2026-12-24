import React from 'react';
import {
  ShieldCheck,
  HeartPulse,
  LifeBuoy,
  Ruler,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Wind,
  Anchor,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import {
  calculateFallClearanceDistance,
  evaluateHeightWorkSafety,
} from '../utils/srtProtocols';
import { formatHeightLocalDate } from '../utils/workingAtHeightHelpers';

const WORK_TYPE_NAMES: Record<string, string> = {
  scaffolding: 'Andamios Tubulares / Multidireccionales (Dec. 911/96)',
  ladder: 'Escaleras de Mano / Fijas',
  roof: 'Techos y Cubiertas Frágiles',
  platform: 'Plataformas Elevadoras Móviles (PEMP)',
  lift: 'Guindolas / Silletas Suspendidas',
  structure: 'Montaje de Estructuras Metálicas',
  rope_access: 'Acceso por Cuerdas / Trabajo Vertical',
  edge: 'Borde Libre / Losa',
  opening: 'Abertura en Piso / Techo',
  other: 'Otro Trabajo en Altura',
};

const ANCHOR_TYPE_NAMES: Record<string, string> = {
  certified_structural_22kn: 'Estructural Certificado (≥ 22 kN)',
  engineered_lifeline: 'Línea de Vida Certificada (≥ 22 kN)',
  temporary_strap: 'Faja de Anclaje IRAM/EN (≥ 22 kN)',
  untested_unapproved: 'Punto No Ensayado (PROHIBIDO)',
};

const HARNESS_ITEMS: { key: string; label: string }[] = [
  { key: 'webbingFreeOfCutsOrBurns', label: 'Cintas textiles sin cortes ni quemaduras' },
  { key: 'stitchingIntact', label: 'Costuras de seguridad intactas' },
  { key: 'dRingUndamaged', label: 'Argollas en "D" sin deformación ni óxido' },
  { key: 'bucklesOperateCorrectly', label: 'Hebillas y reguladores operativos' },
  { key: 'impactIndicatorNotTripped', label: 'Testigo de caída NO activado' },
  { key: 'lanyardDoubleWithAbsorber', label: 'Cabo doble en "Y" con absorbedor' },
];

export default function WorkingAtHeightPdf({
  data,
  customId,
}: {
  data: any;
  customId?: string;
}): React.ReactElement | null {
  if (!data) return null;

  const workTypeName = WORK_TYPE_NAMES[data.workType] || data.workType || 'No especificado';
  const anchorTypeName = ANCHOR_TYPE_NAMES[data.anchorType] || data.anchorType || 'Estructural Certificado 22 kN';

  let actSignature = data.professionalSignature || null;
  let actStamp = data.professionalStamp || null;
  let actName = data.professionalName || null;
  let actLic = data.professionalLicense || data.license || null;
  let actProfession = 'PROFESIONAL DE HIGIENE Y SEGURIDAD';

  try {
    const lsPersonal = localStorage.getItem('personalData');
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      actName = actName || pd.name;
      actLic = actLic || pd.license;
      if (pd.profession) actProfession = String(pd.profession).toUpperCase();
    }
    if (!actSignature) {
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = parsed.signature;
        actStamp = parsed.stamp;
      } else if (legacySig) {
        actSignature = legacySig;
      }
    }
  } catch {}

  const workHeight = parseFloat(data.height) || 4.5;
  const lanyardLen = parseFloat(data.lanyardLength) || 1.8;
  const deceleratorDist = parseFloat(data.deceleratorDistance) || 1.2;
  const workerH = parseFloat(data.workerHeight) || 1.5;
  const safetyM = parseFloat(data.safetyMargin) || 1.0;
  const anchorFactor = (data.anchorFactor ?? 1) as 0 | 1 | 2;
  const anchorCap = parseFloat(data.anchorCapacityKn) || 22;
  const windSpeed = parseFloat(data.weather?.windSpeedKmh) || 0;
  const hasRain = Boolean(data.weather?.hasRainOrThunderstorm);
  const isSlippery = Boolean(data.weather?.isSurfaceSlippery);
  const medicalOk = data.medicalFitness !== false;
  const rescueDefined = data.rescuePlanDefined !== false;

  const harnessCheck = {
    webbingFreeOfCutsOrBurns: data.harnessCheck?.webbingFreeOfCutsOrBurns !== false,
    stitchingIntact: data.harnessCheck?.stitchingIntact !== false,
    dRingUndamaged: data.harnessCheck?.dRingUndamaged !== false,
    bucklesOperateCorrectly: data.harnessCheck?.bucklesOperateCorrectly !== false,
    impactIndicatorNotTripped: data.harnessCheck?.impactIndicatorNotTripped !== false,
    lanyardDoubleWithAbsorber: data.harnessCheck?.lanyardDoubleWithAbsorber !== false,
  };

  const dlc = calculateFallClearanceDistance(
    {
      lanyardLengthM: lanyardLen,
      deceleratorDistanceM: deceleratorDist,
      workerHeightM: workerH,
      safetyMarginM: safetyM,
      availableFallHeightM: workHeight,
    },
    anchorFactor
  );

  const safetyAudit = evaluateHeightWorkSafety({
    workHeightMeters: workHeight,
    medicalFitnessOk: medicalOk,
    anchorCapacityKn: anchorCap,
    anchorType: data.anchorType || 'certified_structural_22kn',
    clearance: dlc,
    harness: harnessCheck,
    weather: {
      windSpeedKmh: windSpeed,
      hasRainOrThunderstorm: hasRain,
      isSurfaceSlippery: isSlippery,
    },
    rescuePlanDefined: rescueDefined,
  });

  const isAuthorized = safetyAudit.isAuthorized;
  const clearanceDelta = Number((workHeight - dlc.requiredClearanceM).toFixed(2));
  const dlcRatio = Math.min(100, Math.round((dlc.requiredClearanceM / Math.max(workHeight, dlc.requiredClearanceM, 1)) * 100));
  const availRatio = Math.min(100, Math.round((workHeight / Math.max(workHeight, dlc.requiredClearanceM, 1)) * 100));

  const docId = data.id ? String(data.id).slice(-6).toUpperCase() : 'S/N';
  const cuit = data.cuit || 'No especificado';
  const empresa = data.companyName || data.empresa || 'Establecimiento / Obra';
  const art = data.art || 'No especificada';
  const address = data.establishmentAddress || data.address || data.location || 'Planta / Obra';
  const formattedDate = formatHeightLocalDate(data.date || data.createdAt);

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

        {/* Barra superior Industrial Técnico */}
        <div className="w-full mb-3">
          <div className="w-full h-2 bg-[#0F172A]" />
          <div className={`w-full h-1 ${isAuthorized ? 'bg-[#F59E0B]' : 'bg-[#DC2626]'}`} />
        </div>

        {/* Encabezado Institucional Doble Membrete */}
        <DualPdfHeader
          title="PERMISO DE TRABAJO SEGURO EN ALTURA (PTSA)"
          subtitle="Cálculo de Distancia Libre de Caída (DLC) · Anclajes 22 kN · Dec. 911/96 Arts. 54–70"
          normBadge={
            isAuthorized
              ? 'Res. S.R.T. N° 61/23 — HABILITADO'
              : 'Res. S.R.T. N° 61/23 — BLOQUEADO / OBSERVADO'
          }
          normBadgeColor={isAuthorized ? 'emerald' : 'red'}
          normBadgeIcon={
            isAuthorized ? (
              <ShieldCheck size={13} className="text-emerald-600" />
            ) : (
              <ShieldAlert size={13} className="text-red-600" />
            )
          }
          documentId={`PTSA-${docId}`}
          establishmentName={empresa}
          establishmentCuit={cuit}
          establishmentAddress={address}
          consultantName={actName}
          consultantLicense={actLic}
          date={formattedDate}
        />

        {/* KPIs Técnicos Rápidos */}
        <div
          style={avoidBreak}
          className="grid grid-cols-4 gap-2 mb-3"
        >
          <div className={`rounded-lg border p-2 text-center ${isAuthorized ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Dictamen PTSA</span>
            <span className={`text-[11px] font-black uppercase ${isAuthorized ? 'text-emerald-800' : 'text-rose-800'}`}>
              {isAuthorized ? '✓ HABILITADO' : '✗ BLOQUEADO'}
            </span>
          </div>
          <div className={`rounded-lg border p-2 text-center ${dlc.isClearanceSafe ? 'bg-slate-50 border-slate-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Altura vs DLC</span>
            <span className={`text-[11px] font-black ${dlc.isClearanceSafe ? 'text-slate-900' : 'text-rose-800'}`}>
              {workHeight} m / {dlc.requiredClearanceM} m
            </span>
          </div>
          <div className={`rounded-lg border p-2 text-center ${anchorCap >= 22 && data.anchorType !== 'untested_unapproved' ? 'bg-slate-50 border-slate-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Anclaje (≥22 kN)</span>
            <span className={`text-[11px] font-black ${anchorCap >= 22 && data.anchorType !== 'untested_unapproved' ? 'text-slate-900' : 'text-rose-800'}`}>
              {anchorCap} kN
            </span>
          </div>
          <div className={`rounded-lg border p-2 text-center ${windSpeed <= 35 && !hasRain ? 'bg-slate-50 border-slate-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Viento (≤35 km/h)</span>
            <span className={`text-[11px] font-black ${windSpeed <= 35 && !hasRain ? 'text-slate-900' : 'text-rose-800'}`}>
              {windSpeed} km/h {hasRain ? '· LLUVIA' : ''}
            </span>
          </div>
        </div>

        {/* Bloqueos Críticos (si existen) */}
        {safetyAudit.criticalBlockers.length > 0 && (
          <div
            style={avoidBreak}
            className="mb-3 rounded-lg border-2 border-rose-400 bg-rose-50 p-2.5"
          >
            <div className="flex items-center gap-1.5 text-[9.5px] font-black uppercase text-rose-900 mb-1">
              <AlertTriangle size={13} className="text-rose-700 shrink-0" />
              <span>Condiciones Inseguras / Bloqueos Normativos (No Iniciar Tareas)</span>
            </div>
            <ul className="m-0 pl-4 space-y-0.5 text-[9.5px] font-bold text-rose-900">
              {safetyAudit.criticalBlockers.map((blocker, idx) => (
                <li key={idx}>{blocker}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Cuadro 1: Datos Patronales y de la Tarea */}
        <div
          style={avoidBreak}
          className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white"
        >
          <div className="bg-[#0F172A] border-b-2 border-[#F59E0B] text-white font-bold text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>1. IDENTIFICACIÓN PATRONAL, OPERARIO Y TAREA EN ALTURA</span>
            <span className="text-amber-400">VALIDEZ: JORNADA ÚNICA (MÁX. 8 HS)</span>
          </div>
          <div className="grid grid-cols-4 gap-x-3 gap-y-2 p-2.5 text-[10px] border-b border-slate-200 bg-slate-50/50">
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Razón Social / Empleador</span>
              <span className="font-extrabold text-slate-900">{empresa}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">C.U.I.T.</span>
              <span className="font-extrabold text-slate-900 font-mono">{cuit}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">A.R.T.</span>
              <span className="font-extrabold text-slate-900">{art}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Fecha de Emisión</span>
              <span className="font-extrabold text-slate-900">{formattedDate}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-x-3 gap-y-2 p-2.5 text-[10px]">
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Operario Autorizado</span>
              <span className="font-black text-slate-900 text-[11px]">{data.workerName || 'No especificado'}</span>
              {data.workerDni && (
                <span className="text-[9px] text-slate-600 block font-mono">DNI: {data.workerDni}</span>
              )}
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Sistema / Tipo de Trabajo</span>
              <span className="font-bold text-slate-800">{workTypeName}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Apto Médico Altura (Res. 37/10)</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-black text-[9px] mt-0.5 ${
                  medicalOk
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-rose-100 text-rose-900 border border-rose-300'
                }`}
              >
                <HeartPulse size={11} />
                {medicalOk ? 'VIGENTE / APTO' : 'NO APTO / VENCIDO'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Ubicación / Sector Exacto</span>
              <span className="font-bold text-slate-800">{data.location || address}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Turno / Vigencia Horaria</span>
              <span className="font-bold text-slate-800">{data.duration || 'Jornada Laboral (Máx. 8 hs)'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Supervisor Habilitante</span>
              <span className="font-extrabold text-slate-900">{data.supervisor || 'No especificado'}</span>
            </div>
          </div>
        </div>

        {/* Cuadro 2: Memoria de Cálculo de Distancia Libre de Caída (DLC) */}
        <div
          style={avoidBreak}
          className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white"
        >
          <div className="bg-[#0F172A] border-b-2 border-[#F59E0B] text-white font-bold text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span className="flex items-center gap-1.5">
              <Ruler size={12} className="text-amber-400" />
              2. MEMORIA DE CÁLCULO DE DISTANCIA LIBRE DE CAÍDA (DLC) — FACTOR {anchorFactor}
            </span>
            <span className={dlc.isClearanceSafe ? 'text-emerald-400' : 'text-rose-400'}>
              {dlc.isClearanceSafe ? `MARGEN LIBRE: +${clearanceDelta} m` : `DÉFICIT: ${clearanceDelta} m`}
            </span>
          </div>

          <div className="p-2.5 bg-slate-50">
            <div className="grid grid-cols-5 gap-2 text-center mb-2.5">
              <div className="bg-white border border-slate-200 p-1.5 rounded">
                <span className="text-[8px] font-bold text-slate-500 block uppercase">Cabo de Vida</span>
                <span className="font-black text-xs text-slate-900">{lanyardLen.toFixed(2)} m</span>
              </div>
              <div className="bg-white border border-slate-200 p-1.5 rounded">
                <span className="text-[8px] font-bold text-slate-500 block uppercase">Absorbedor</span>
                <span className="font-black text-xs text-slate-900">{deceleratorDist.toFixed(2)} m</span>
              </div>
              <div className="bg-white border border-slate-200 p-1.5 rounded">
                <span className="text-[8px] font-bold text-slate-500 block uppercase">Estatura Op.</span>
                <span className="font-black text-xs text-slate-900">{workerH.toFixed(2)} m</span>
              </div>
              <div className="bg-white border border-slate-200 p-1.5 rounded">
                <span className="text-[8px] font-bold text-slate-500 block uppercase">Margen Suelo</span>
                <span className="font-black text-xs text-slate-900">{safetyM.toFixed(2)} m</span>
              </div>
              <div
                className={`p-1.5 rounded border-2 ${
                  dlc.isClearanceSafe
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-rose-50 border-rose-500 text-rose-950'
                }`}
              >
                <span className="text-[8px] font-black block uppercase">DLC Total Req.</span>
                <span className="font-black text-sm">{dlc.requiredClearanceM} m</span>
              </div>
            </div>

            {/* Comparativa Visual de Barras */}
            <div className="grid grid-cols-2 gap-3 mb-2 bg-white border border-slate-200 rounded p-2">
              <div>
                <div className="flex justify-between text-[9px] font-bold mb-1">
                  <span className="text-slate-600 uppercase">Altura Disponible en Obra</span>
                  <span className="font-black text-slate-900">{workHeight.toFixed(2)} m</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${dlc.isClearanceSafe ? 'bg-emerald-600' : 'bg-amber-500'}`}
                    style={{ width: `${availRatio}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[9px] font-bold mb-1">
                  <span className="text-slate-600 uppercase">DLC Mínima Requerida</span>
                  <span className={`font-black ${dlc.isClearanceSafe ? 'text-emerald-800' : 'text-rose-700'}`}>
                    {dlc.requiredClearanceM} m
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${dlc.isClearanceSafe ? 'bg-slate-700' : 'bg-rose-600'}`}
                    style={{ width: `${dlcRatio}%` }}
                  />
                </div>
              </div>
            </div>

            <div
              className={`px-2.5 py-1.5 rounded border text-[9.5px] font-bold flex items-center gap-2 ${
                dlc.isClearanceSafe
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {dlc.isClearanceSafe ? (
                <CheckCircle2 size={14} className="text-emerald-700 shrink-0" />
              ) : (
                <XCircle size={14} className="text-rose-700 shrink-0" />
              )}
              <span>{dlc.recommendation}</span>
            </div>
          </div>
        </div>

        {/* Cuadro 3: Inspección Pre-Uso de Arnés IRAM 3622-1, Anclajes, Clima y Rescate */}
        <div
          style={avoidBreak}
          className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white"
        >
          <div className="bg-[#0F172A] border-b-2 border-[#F59E0B] text-white font-bold text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>3. VERIFICACIÓN DE ARNÉS (IRAM 3622-1), ANCLAJE (22 kN), CLIMA Y RESCATE</span>
            <span className="text-amber-400">ARTS. 5–9 RES. SRT 61/23</span>
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-200 text-[9.5px]">
            {/* Columna Izquierda: Inspección real de arnés */}
            <div className="p-2.5">
              <div className="font-black text-slate-800 uppercase text-[9px] mb-1.5 flex items-center gap-1">
                <ShieldCheck size={12} className="text-emerald-700" />
                Inspección Pre-Uso de Arnés y Elementos Anticaídas
              </div>
              <div className="space-y-1">
                {HARNESS_ITEMS.map((item) => {
                  const ok = Boolean((harnessCheck as any)[item.key]);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 border-b border-slate-100 pb-0.5 last:border-none"
                    >
                      <span className="text-slate-700 font-semibold">{item.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-black text-[8.5px] shrink-0 ${
                          ok
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {ok ? '✓ CUMPLE' : '✗ RECHAZO'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Columna Derecha: Anclaje, Clima y Rescate */}
            <div className="p-2.5 flex flex-col justify-between gap-2">
              <div>
                <div className="font-black text-slate-800 uppercase text-[9px] mb-1 flex items-center gap-1">
                  <Anchor size={12} className="text-amber-700" />
                  Punto de Anclaje Certificado (IRAM 3626)
                </div>
                <p className="m-0 text-slate-800 font-bold">
                  {anchorTypeName} — <span className="font-mono">{anchorCap} kN</span>
                </p>
              </div>

              <div className="pt-1.5 border-t border-slate-200">
                <div className="font-black text-slate-800 uppercase text-[9px] mb-1 flex items-center gap-1">
                  <Wind size={12} className="text-sky-700" />
                  Condiciones Meteorológicas y Superficie
                </div>
                <div className="flex flex-wrap gap-1.5 text-[9px] font-bold">
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      windSpeed <= 35
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    Viento: {windSpeed} km/h ({windSpeed <= 35 ? 'Admisible' : 'STOP >35'})
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      !hasRain
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    {!hasRain ? '✓ Sin lluvia/tormenta' : '✗ Tormenta activa'}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      !isSlippery
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
                  >
                    {!isSlippery ? '✓ Superficie seca' : '⚠ Superficie resbaladiza'}
                  </span>
                </div>
              </div>

              <div className="pt-1.5 border-t border-slate-200">
                <div className="font-black text-slate-800 uppercase text-[9px] mb-0.5 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <LifeBuoy size={12} className="text-rose-700" />
                    Plan de Rescate (Trauma Suspensión)
                  </span>
                  <span className={rescueDefined ? 'text-emerald-700' : 'text-rose-700'}>
                    {rescueDefined ? '✓ DEFINIDO' : '✗ SIN PLAN'}
                  </span>
                </div>
                <p className="m-0 text-slate-700 leading-snug">
                  {data.rescuePlan || 'Procedimiento de descenso asistido y rescate rápido disponible in-situ.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Cuadro 4: Descripción y Dictamen Técnico */}
        {(data.description || data.observations) && (
          <div className="border border-slate-300 rounded-lg overflow-hidden print:overflow-visible mb-3 bg-white">
            <div
              style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
              className="bg-slate-800 text-white font-black text-[9.5px] px-3 py-1.5 uppercase tracking-wider"
            >
              4. DESCRIPCIÓN DE TAREAS, MEDIDAS PREVENTIVAS Y DICTAMEN TÉCNICO
            </div>
            <div className="p-2.5 text-[10px] space-y-2 leading-relaxed">
              {data.description && (
                <div>
                  <span className="font-black text-slate-600 block uppercase text-[8.5px] mb-0.5">
                    Alcance y Descripción de la Tarea:
                  </span>
                  <ReportContentRenderer content={data.description} />
                </div>
              )}
              {data.observations && (
                <div>
                  <span className="font-black text-slate-600 block uppercase text-[8.5px] mb-0.5">
                    Dictamen Técnico y Observaciones Normativas:
                  </span>
                  <ReportContentRenderer content={data.observations} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Cuadro 5: Cierre del Permiso y Verificación Post-Descenso */}
        <div
          style={avoidBreak}
          className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-slate-50/70"
        >
          <div className="bg-slate-700 text-white font-black text-[9px] px-3 py-1 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={11} className="text-amber-300" />
            <span>CIERRE DEL PERMISO Y VERIFICACIÓN POST-TRABAJO (COMPLETAR AL FINALIZAR)</span>
          </div>
          <div className="grid grid-cols-3 gap-3 p-2 text-[9px] text-slate-700">
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Hora de Cierre / Descenso:</span>
              <span className="font-mono font-bold text-slate-800">_____ : _____ hs</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Área y Equipos Retirados:</span>
              <span className="font-bold text-slate-800">[ ] SÍ &nbsp;&nbsp; [ ] NO (Novedad)</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[8px]">Firma Cierre Supervisor:</span>
              <span className="text-slate-400">__________________________</span>
            </div>
          </div>
        </div>

        {/* Bloque de Firmas Tripartitas Reglamentarias (Estándar sin pie duplicado) */}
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
                    title: 'OPERARIO AUTORIZADO',
                    subtitle: (data.workerName || 'Trabajador en Altura').toUpperCase(),
                    signatureUrl: data.operatorSignature || data.signature || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: actProfession,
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
                    subtitle: (data.supervisor || 'Supervisor Habilitante').toUpperCase(),
                    signatureUrl: data.supervisorSignature || null,
                    isProfessional: false,
                  }
                : null
            }
          />
        </div>

        {/* Aviso Legal de Validez y Caducidad */}
        <div
          style={avoidBreak}
          className="mt-2.5 bg-amber-50 border border-amber-300 rounded-lg p-2 flex items-start gap-2 text-[9px]"
        >
          <AlertTriangle size={14} className="text-amber-800 shrink-0 mt-0.5" />
          <p className="m-0 text-amber-950 font-semibold leading-snug">
            <strong>MARCO NORMATIVO RES. S.R.T. N° 61/23 &amp; DEC. 911/96:</strong> Este Permiso de Trabajo Seguro en Altura es válido exclusivamente para el turno y sector declarados (máx. 8 horas). Es obligatorio el enganche permanente al 100% sobre anclajes certificados de 22 kN. Las tareas deben suspenderse de inmediato ante vientos &gt; 35 km/h, tormentas eléctricas o alteración del sistema anticaídas.
          </p>
        </div>

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
