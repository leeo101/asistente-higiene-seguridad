import React from 'react';
import {
  Flame,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import DualPdfHeader from './DualPdfHeader';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import {
  HotWorkPermitData,
  HOT_WORK_ACTIVITIES,
  NFPA_51B_REQUIREMENTS,
} from '../data/hotWorkData';
import { evaluateHotWorkCompliance } from '../utils/hotWorkHelpers';

interface HotWorkPdfProps {
  data: HotWorkPermitData & {
    companyName?: string;
    cuit?: string;
    art?: string;
    professionalName?: string;
    professionalLicense?: string;
    professionalSignature?: string | null;
    professionalStamp?: string | null;
    showSignatures?: { operator?: boolean; professional?: boolean; supervisor?: boolean };
  };
  customId?: string;
}

const PPE_LABELS: { key: keyof HotWorkPermitData['ppe']; label: string }[] = [
  { key: 'weldingHelmet', label: 'Careta de Soldar / Facial' },
  { key: 'leatherGloves', label: 'Guantes de Descarne' },
  { key: 'leatherApron', label: 'Delantal / Polainas Cuero' },
  { key: 'safetyBoots', label: 'Calzado de Seguridad' },
  { key: 'respiratorFumes', label: 'Respirador Humos Metálicos' },
  { key: 'earProtection', label: 'Protección Auditiva' },
];

export default function HotWorkPdf({
  data,
  customId,
}: HotWorkPdfProps): React.ReactElement | null {
  if (!data) return null;

  let actSignature = data.professionalSignature || null;
  let actStamp = data.professionalStamp || null;
  let actName = data.professionalName || null;
  let actLic = data.professionalLicense || null;
  let actProfession = 'PROFESIONAL DE HIGIENE Y SEGURIDAD';

  try {
    const lsPersonal = localStorage.getItem('personalData');
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      actName = actName || pd.fullName || pd.name || null;
      actLic = actLic || pd.matricula || pd.license || null;
      if (pd.profession) actProfession = String(pd.profession).toUpperCase();
    }
    if (!actSignature) {
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = parsed.signature || null;
        actStamp = actStamp || parsed.stamp || null;
      } else if (legacySig) {
        actSignature = legacySig;
      }
    }
  } catch {}

  const evalRes = evaluateHotWorkCompliance(data);
  const activityName =
    HOT_WORK_ACTIVITIES.find((a) => a.id === data.activityType)?.name ||
    data.activityType ||
    'Trabajo en Caliente';

  const completedChecks = NFPA_51B_REQUIREMENTS.filter(
    (r) => Boolean((data.checklist as any)?.[r.id])
  ).length;
  const totalChecks = NFPA_51B_REQUIREMENTS.length;
  const isAuthorized = evalRes.atmosphereSafe && !evalRes.needsCapa;

  const empresa = data.companyName || data.location || 'Establecimiento Industrial';
  const cuit = data.cuit || 'No especificado';
  const formattedDate = data.date
    ? data.date.includes('-')
      ? data.date.split('-').reverse().join('/')
      : data.date
    : new Date().toLocaleDateString('es-AR');

  const avoidBreak: React.CSSProperties = { breakInside: 'avoid', pageBreakInside: 'avoid' };

  const gasOkLel = (data.gasMeasurement?.lelPercent ?? 0) === 0;
  const gasOkO2 =
    (data.gasMeasurement?.oxygenPercent ?? 20.9) >= 19.5 &&
    (data.gasMeasurement?.oxygenPercent ?? 20.9) <= 23.5;
  const gasOkCo = (data.gasMeasurement?.coPpm ?? 0) < 25;
  const gasOkH2s = (data.gasMeasurement?.h2sPpm ?? 0) < 10;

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
          title="PERMISO DE TRABAJO EN CALIENTE (HOT WORK)"
          subtitle="Prevención de Incendios, Corte y Soldadura · Radio de 11 m · Guardia Post-Trabajo"
          normBadge={
            isAuthorized
              ? 'NFPA 51B & Dec. 351/79 Cap. 18 — HABILITADO'
              : 'NFPA 51B & Dec. 351/79 — OBSERVADO / ALERTA'
          }
          normBadgeColor={isAuthorized ? 'emerald' : 'red'}
          normBadgeIcon={
            isAuthorized ? (
              <ShieldCheck size={13} className="text-emerald-600" />
            ) : (
              <ShieldAlert size={13} className="text-red-600" />
            )
          }
          documentId={data.permitNumber || 'HOT-S/N'}
          establishmentName={empresa}
          establishmentCuit={cuit}
          establishmentAddress={`${data.location || ''} ${data.area ? `· ${data.area}` : ''}`.trim() || 'Planta / Obra'}
          consultantName={actName}
          consultantLicense={actLic}
          date={formattedDate}
        />

        {/* KPIs Técnicos Rápidos */}
        <div style={avoidBreak} className="grid grid-cols-4 gap-2 mb-3">
          <div className={`rounded-lg border p-2 text-center ${isAuthorized ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Estado Permiso</span>
            <span className={`text-[11px] font-black uppercase ${isAuthorized ? 'text-emerald-800' : 'text-rose-800'}`}>
              {isAuthorized ? '✓ HABILITADO' : '⚠ OBSERVADO'}
            </span>
          </div>
          <div className={`rounded-lg border p-2 text-center ${completedChecks === totalChecks ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'}`}>
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Checklist NFPA 51B</span>
            <span className="text-[11px] font-black text-slate-900">
              {completedChecks} / {totalChecks} OK
            </span>
          </div>
          <div className="rounded-lg border border-slate-300 bg-slate-50 p-2 text-center">
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Extintor al Pie</span>
            <span className="text-[11px] font-black text-slate-900">
              {data.checklist?.extinguisherType || 'ABC 5kg'}
            </span>
          </div>
          <div className="rounded-lg border border-slate-300 bg-slate-50 p-2 text-center">
            <span className="block text-[8px] font-black uppercase tracking-wider text-slate-500">Guardia Post-Tarea</span>
            <span className="text-[11px] font-black text-slate-900">
              {data.fireWatchPostCheckTime || 60} min
            </span>
          </div>
        </div>

        {/* Cuadro 1: Datos Operativos y Personal */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-[#0F172A] border-b-2 border-[#F59E0B] text-white font-bold text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span className="flex items-center gap-1.5">
              <Flame size={12} className="text-amber-400" />
              1. DATOS OPERATIVOS, UBICACIÓN Y RESPONSABLES
            </span>
            <span className="text-amber-400">
              VIGENCIA: {data.startTime || '08:00'} a {data.endTime || '17:00'} HS
            </span>
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-2 p-2.5 text-[10px]">
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Tipo de Actividad</span>
              <span className="font-black text-slate-900">{activityName}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Ubicación / Planta</span>
              <span className="font-bold text-slate-800">{data.location || 'No especificada'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Sector / Área Exacta</span>
              <span className="font-bold text-slate-800">{data.area || 'General'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Operador / Soldador</span>
              <span className="font-extrabold text-slate-900">{data.operatorName || 'No especificado'}</span>
              {data.operatorCuil && (
                <span className="block text-[8.5px] text-slate-500 font-mono">CUIL: {data.operatorCuil}</span>
              )}
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Supervisor Habilitante</span>
              <span className="font-extrabold text-slate-900">{data.supervisorName || 'No especificado'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Vigía de Incendio (Fire Watch)</span>
              <span className="font-extrabold text-slate-900">{data.fireWatchName || 'No especificado'}</span>
              <span className="block text-[8.5px] text-amber-800 font-bold">
                Control post-trabajo: {data.fireWatchPostCheckTime || 60} min
              </span>
            </div>
            {data.description && (
              <div className="col-span-3 pt-1.5 border-t border-slate-100">
                <span className="text-slate-500 font-bold block text-[8.5px] uppercase">Descripción de la Tarea</span>
                <span className="font-semibold text-slate-800">{data.description}</span>
              </div>
            )}
          </div>
        </div>

        {/* Cuadro 2: Control Atmosférico / Explosímetro (si es requerido) */}
        {data.gasMeasurement?.required && (
          <div style={avoidBreak} className="border-2 border-slate-900 rounded-lg overflow-hidden mb-3 bg-white">
            <div className="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between font-black text-[9.5px] uppercase tracking-wider">
              <span className="flex items-center gap-1.5">
                <Activity size={13} className="text-amber-400" />
                2. CONTROL DE ATMÓSFERA / EXPLOSÍMETRO (0% LEL OBLIGATORIO)
              </span>
              <span className={`px-2 py-0.5 rounded text-[8.5px] font-black ${evalRes.atmosphereSafe ? 'bg-emerald-600' : 'bg-rose-600'}`}>
                {evalRes.atmosphereSafe ? '✓ ATMÓSFERA SEGURA' : '✗ PELIGRO EXPLOSIÓN'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 p-2.5 bg-white">
              <div className={`p-2 rounded-lg border text-center ${gasOkLel ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-400'}`}>
                <span className="text-[8px] font-black text-slate-600 uppercase block">Explosividad (LEL)</span>
                <span className={`text-sm font-black block my-0.5 ${gasOkLel ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {data.gasMeasurement.lelPercent}%
                </span>
                <span className="text-[7.5px] font-bold text-slate-500">Límite: 0% LEL</span>
              </div>
              <div className={`p-2 rounded-lg border text-center ${gasOkO2 ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-400'}`}>
                <span className="text-[8px] font-black text-slate-600 uppercase block">Oxígeno (O₂)</span>
                <span className={`text-sm font-black block my-0.5 ${gasOkO2 ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {data.gasMeasurement.oxygenPercent}%
                </span>
                <span className="text-[7.5px] font-bold text-slate-500">19.5% – 23.5%</span>
              </div>
              <div className={`p-2 rounded-lg border text-center ${gasOkCo ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-400'}`}>
                <span className="text-[8px] font-black text-slate-600 uppercase block">Monóxido (CO)</span>
                <span className={`text-sm font-black block my-0.5 ${gasOkCo ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {data.gasMeasurement.coPpm} ppm
                </span>
                <span className="text-[7.5px] font-bold text-slate-500">Límite: &lt; 25 ppm</span>
              </div>
              <div className={`p-2 rounded-lg border text-center ${gasOkH2s ? 'bg-emerald-50 border-emerald-300' : 'bg-rose-50 border-rose-400'}`}>
                <span className="text-[8px] font-black text-slate-600 uppercase block">Sulfhídrico (H₂S)</span>
                <span className={`text-sm font-black block my-0.5 ${gasOkH2s ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {data.gasMeasurement.h2sPpm} ppm
                </span>
                <span className="text-[7.5px] font-bold text-slate-500">Límite: &lt; 10 ppm</span>
              </div>
            </div>
            {(data.gasMeasurement.testerName || data.gasMeasurement.equipmentModel) && (
              <div className="px-2.5 py-1.5 bg-slate-50 border-t border-slate-200 text-[9px] text-slate-600 flex justify-between">
                <span><strong>Medido por:</strong> {data.gasMeasurement.testerName || '—'}</span>
                <span><strong>Equipo:</strong> {data.gasMeasurement.equipmentModel || 'Detector Multigás'}</span>
                <span><strong>Hora:</strong> {data.gasMeasurement.testedAt || '—'}</span>
              </div>
            )}
          </div>
        )}

        {/* Cuadro 3: Checklist Obligatorio NFPA 51B (Radio 11m) + EPP */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-white">
          <div className="bg-[#0F172A] border-b-2 border-[#F59E0B] text-white font-bold text-[9.5px] px-3 py-1.5 uppercase tracking-wider flex justify-between items-center">
            <span>VERIFICACIÓN OBLIGATORIA DE SEGURIDAD (RADIO 11 m — NFPA 51B)</span>
            <span className="text-amber-400">{completedChecks}/{totalChecks} CONFORMES</span>
          </div>
          <div className="divide-y divide-slate-100 text-[9.5px]">
            {NFPA_51B_REQUIREMENTS.map((req) => {
              const ok = Boolean((data.checklist as any)?.[req.id]);
              return (
                <div key={req.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <div className="min-w-0">
                    <span className="font-extrabold text-slate-800">{req.label}</span>
                    <span className="text-slate-500 font-medium"> — {req.description}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-black text-[8.5px] shrink-0 inline-flex items-center gap-1 ${
                      ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {ok ? <CheckCircle2 size={10} /> : <XCircle size={10} />}
                    {ok ? 'CUMPLE' : req.critical ? 'NO CUMPLE' : 'PENDIENTE'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* EPP Obligatorio */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-200">
            <span className="font-black text-[8.5px] text-slate-600 uppercase block mb-1.5">
              Elementos de Protección Personal (EPP) Exigidos:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PPE_LABELS.map((item) => {
                const active = Boolean(data.ppe?.[item.key]);
                return (
                  <span
                    key={item.key}
                    className={`px-2 py-0.5 rounded text-[8.5px] font-bold border ${
                      active
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-100 border-slate-200 text-slate-400 line-through'
                    }`}
                  >
                    {active ? '✓ ' : ''}{item.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Observaciones (si existen) */}
        {data.notes && (
          <div className="border border-slate-300 rounded-lg overflow-hidden print:overflow-visible mb-3 bg-white">
            <div
              style={{ breakAfter: 'avoid', pageBreakAfter: 'avoid' }}
              className="bg-slate-800 text-white px-3 py-1 font-black text-[9px] uppercase tracking-wider"
            >
              OBSERVACIONES Y MEDIDAS COMPLEMENTARIAS
            </div>
            <div className="p-2.5 text-[9.5px] text-slate-800 whitespace-pre-wrap leading-relaxed">
              {data.notes}
            </div>
          </div>
        )}

        {/* Acta de Cierre y Guardia Post-Trabajo (Fire Watch 60 min) */}
        <div style={avoidBreak} className="border border-slate-300 rounded-lg overflow-hidden mb-3 bg-amber-50/40">
          <div className="bg-slate-700 text-white font-black text-[9px] px-3 py-1 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={11} className="text-amber-300" />
            <span>GUARDIA POST-TRABAJO (FIRE WATCH {data.fireWatchPostCheckTime || 60} MIN) Y CIERRE DEL PERMISO</span>
          </div>
          <div className="grid grid-cols-4 gap-2 p-2 text-[9px] text-slate-700">
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[7.5px]">Hora Fin Tarea:</span>
              <span className="font-mono font-bold text-slate-800">____ : ____ hs</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[7.5px]">Control +30 min:</span>
              <span className="font-bold text-slate-800">[ ] Sin focos ígneos</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[7.5px]">Control +60 min:</span>
              <span className="font-bold text-slate-800">[ ] Área segura / fría</span>
            </div>
            <div>
              <span className="font-bold text-slate-500 block uppercase text-[7.5px]">Firma Vigía Cierre:</span>
              <span className="text-slate-400">____________________</span>
            </div>
          </div>
        </div>

        {/* Bloque de Firmas Tripartitas Estándar (sin pie duplicado) */}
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
                    title: 'OPERADOR / SOLDADOR',
                    subtitle: (data.operatorName || 'Operador Autorizado').toUpperCase(),
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false,
                  }
                : null
            }
            box2={
              data.showSignatures?.professional !== false
                ? {
                    title: actProfession,
                    subtitle: (actName || 'Especialista HyS').toUpperCase(),
                    signatureUrl: actSignature || null,
                    stampUrl: actStamp || null,
                    isProfessional: true,
                    license: actLic || null,
                  }
                : null
            }
            box3={
              data.showSignatures?.supervisor !== false
                ? {
                    title: 'SUPERVISOR / VIGÍA DE INCENDIO',
                    subtitle: (data.supervisorName || data.fireWatchName || 'Autorizante').toUpperCase(),
                    signatureUrl: data.supervisorSignature || data.fireWatchSignature || null,
                    isProfessional: false,
                  }
                : null
            }
          />
        </div>

        {/* Aviso Legal */}
        <div
          style={avoidBreak}
          className="mt-2.5 bg-amber-50 border border-amber-300 rounded-lg p-2 flex items-start gap-2 text-[9px]"
        >
          <AlertTriangle size={14} className="text-amber-800 shrink-0 mt-0.5" />
          <p className="m-0 text-amber-950 font-semibold leading-snug">
            <strong>MARCO NORMATIVO NFPA 51B &amp; DEC. 351/79 CAP. 18:</strong> Este Permiso de Trabajo en Caliente es válido únicamente para el horario y sector especificados. Exige 0% LEL en áreas clasificadas, extintor presurizado al pie de obra (&lt; 3 m) y vigilancia contra incendios durante al menos {data.fireWatchPostCheckTime || 60} minutos posteriores a la finalización.
          </p>
        </div>

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
