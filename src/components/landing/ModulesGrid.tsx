import React from 'react';
import {
  ShieldCheck,
  Zap,
  Flame,
  HardHat,
  FileCheck2,
  ClipboardCheck,
  Gauge,
  Truck,
  HeartPulse,
  Sun,
  Volume2,
  Thermometer,
  FolderArchive,
  Bell,
  ArrowUpRight,
  Camera,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';

interface ModulesGridProps {
  onStart: () => void;
  isDark?: boolean;
}

const CORE_MODULES = [
  {
    code: 'RES. 61/23 · DEC. 911',
    title: 'ATS y Permisos de Trabajo',
    desc: 'Armá el Análisis de Trabajo Seguro paso a paso, calculá la distancia libre de caída y firmalo desde el celular.',
    icon: ShieldCheck,
    freeTrial: true,
  },
  {
    code: 'RES. SRT 299/11',
    title: 'Constancias de Entrega de EPP',
    desc: 'Planilla oficial con normas IRAM, fechas de recambio y firma del trabajador en pantalla sin papeles sueltos.',
    icon: HardHat,
    freeTrial: true,
  },
  {
    code: 'DEC. 351/79 ANEXO VII',
    title: 'Extintores y Carga de Fuego',
    desc: 'Inventario de matafuegos con alertas de recarga y PH, más cálculo de carga de fuego y resistencia F30 a F180.',
    icon: Flame,
    freeTrial: true,
  },
  {
    code: 'DEC. 911/96 · ISO 45001',
    title: 'Checklists de Obra y Planta',
    desc: 'Relevamientos operativos de campo con hallazgos fotográficos, estado conforme/no conforme y reporte en PDF.',
    icon: ClipboardCheck,
    freeTrial: true,
  },
];

const COMPACT_MODULES = [
  { code: 'ISO 45001 · IPERC', name: 'Matriz de Riesgos IPERC 5×5 táctil (Inicial vs. Residual) y PDF A4', icon: AlertTriangle },
  { code: 'LEY 24.449 · P.S.A.', name: 'Alcoholemia y Drogas: matriz cuatrimestral, actas y firmas digitales', icon: ShieldCheck },
  { code: 'VISIÓN IA', name: 'Cámara IA: detección de EPP, riesgos en planta y lectura de extintores', icon: Camera },
  { code: 'PWA OFFLINE', name: 'Modo Campo Offline: trabajá en obra sin señal y sincronizá después', icon: WifiOff },
  { code: 'RES. SRT 900/15', name: 'Protocolo de Puesta a Tierra (Jabalinas, continuidad y diferenciales)', icon: Zap },
  { code: 'RES. SRT 84/12', name: 'Protocolo de Iluminación (Luxometría y uniformidad)', icon: Sun },
  { code: 'RES. SRT 85/12', name: 'Protocolo de Ruido Laboral y dosis NSCE', icon: Volume2 },
  { code: 'RES. SRT 960/15', name: 'Autoelevadores: carnet Anexo I y check pre-operativo', icon: Truck },
  { code: 'RES. SRT 37/10', name: 'Aptitudes Médicas, vencimientos y Nómina RAR', icon: HeartPulse },
  { code: 'RES. SRT 463/09', name: 'RGRL Anual y Matriz de Cumplimiento Legal', icon: FileCheck2 },
  { code: 'RES. 295/03', name: 'Estrés Térmico (TGBH), Ventilación y Ergonomía 886/15', icon: Thermometer },
  { code: 'ISO 45001', name: 'Auditorías internas, Acciones CAPA e Inspección de Racks', icon: ClipboardCheck },
  { code: 'GESTIÓN', name: 'Alertas de vencimientos y consultor de normativa SRT', icon: Bell },
  { code: 'ENTREGABLES', name: 'Informe mensual listo para entregarle a tu cliente y Dossier ZIP', icon: FolderArchive },
  { code: 'KPIs SRT', name: 'Índices de siniestralidad (IF, IG, II) y mapa de incidentes', icon: Gauge },
];

export default function ModulesGrid({ onStart, isDark = true }: ModulesGridProps): React.ReactElement {
  const surface = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';
  const iconBox = isDark
    ? 'bg-[#0B0D10] border-[#232830] text-[#F8FAFC]'
    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]';

  return (
    <section
      id="modulos"
      className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}
    >
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
              MÓDULOS OPERATIVOS · LEY 19.587 / SRT
            </span>
            <h2 className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight ${textPrimary}`}>
              Herramientas concretas para el trabajo diario en planta y obra
            </h2>
            <p className={`mt-2 text-sm sm:text-base ${textSecondary}`}>
              Los 4 módulos más usados están abiertos para que cargues datos y pruebes la app sin publicidad.
            </p>
          </div>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-sm font-bold transition-colors cursor-pointer shrink-0 self-start md:self-auto"
          >
            <span>Entrar a los módulos</span>
            <ArrowUpRight size={16} />
          </button>
        </div>

        {/* 4 Módulos Principales */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          {CORE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <div
                key={mod.title}
                className={`rounded-lg border p-5 flex flex-col justify-between ${surface}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className={`w-9 h-9 rounded-md border flex items-center justify-center ${iconBox}`}>
                      <Icon size={18} strokeWidth={1.8} />
                    </div>
                    <span className={`font-mono text-[10px] uppercase tracking-wider ${textSecondary}`}>
                      {mod.code}
                    </span>
                  </div>
                  <h3 className={`text-base font-bold leading-snug mb-2 ${textPrimary}`}>
                    {mod.title}
                  </h3>
                  <p className={`text-sm leading-relaxed m-0 ${textSecondary}`}>
                    {mod.desc}
                  </p>
                </div>

                {mod.freeTrial && (
                  <div className={`mt-4 pt-3 border-t ${divider}`}>
                    <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#16A34A]">
                      HABILITADO PARA PROBAR GRATIS
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Resto de módulos en lista técnica compacta */}
        <div className={`rounded-lg border overflow-hidden ${surface}`}>
          <div className={`px-5 py-3.5 border-b ${divider} flex items-center justify-between`}>
            <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textPrimary}`}>
              RESTO DE LA SUITE INCLUIDA EN EL PLAN PROFESIONAL
            </span>
            <span className={`font-mono text-[11px] uppercase tracking-wider ${textSecondary}`}>
              +35 MÓDULOS
            </span>
          </div>
          <div className={`grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 ${divider}`}>
            {COMPACT_MODULES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  className={`px-5 py-3.5 flex items-center gap-3 border-b ${divider} ${
                    idx % 2 === 0 ? `md:border-r ${divider}` : ''
                  }`}
                >
                  <Icon size={16} strokeWidth={1.8} className={`shrink-0 ${textSecondary}`} />
                  <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <span className={`text-sm font-medium ${textPrimary}`}>{item.name}</span>
                    <span className={`font-mono text-[10px] uppercase tracking-wider shrink-0 ${textSecondary}`}>
                      {item.code}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
