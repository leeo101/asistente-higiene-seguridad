import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useCompany } from '../contexts/CompanyContext';
import { usePaywall } from '../hooks/usePaywall';
import toast from 'react-hot-toast';
import { db } from '../firebase';
import { doc, setDoc, getDoc, serverTimestamp, collection } from 'firebase/firestore';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import { Printer, Share2, Camera, X, Trash2, Eye, FileText, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  Building2,
  PenTool,
  Flame,
  ShieldCheck,
  AlertTriangle,
  Wind,
  Save,
  ArrowLeft,
  CheckCircle2 } from
'lucide-react';
import LegajoPdf from '../components/LegajoPdf';
import PremiumHeader from '../components/PremiumHeader';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import { safeGetLocalStorage } from '../utils/storageHelper';

const TABS = [
{ id: 'empresa', label: 'Empresa', icon: Building2, color: '#2563eb' },
{ id: 'riesgos', label: 'Riesgos', icon: AlertTriangle, color: '#dc2626' },
{ id: 'incendio', label: 'Incendio', icon: Flame, color: '#ea580c' },
{ id: 'epp', label: 'EPP', icon: ShieldCheck, color: '#16a34a' },
{ id: 'ambiente', label: 'Ambiente', icon: Wind, color: '#0d9488' },
{ id: 'instalaciones', label: 'Instalaciones', icon: AlertTriangle, color: '#0891b2' },
{ id: 'orden', label: 'Orden y Señal.', icon: ShieldCheck, color: '#4f46e5' },
{ id: 'firmas', label: 'Firmas', icon: PenTool, color: '#7c3aed' }];


const DEFAULT_FORM_DATA = {
  empresa: {
    razonSocial: '',
    cuit: '',
    domicilio: '',
    localidad: '',
    actividad: '',
    art: '',
    cantidadEmpleados: '',
    superficie: '',
    provincia: '',
    codigoPostal: '',
    telefono: '',
    email: '',
    responsableSeguridad: '',
    matriculaResponsable: '',
    representanteLegal: '',
    polizaArt: '',
    horariosTrabajo: '',
    fechaInicioActividad: '',
    ciiu: '',
    srt: '',
    modalidadTurno: '',
    cantidadMujeres: '',
    cantidadMenores: ''
  },
  riesgos: {
    matriz: [] as any[],
    medidasPreventivas: '',
    nivelRiesgo: '',
    observaciones: '',
    adjuntos: [] as string[]
  },
  incendio: {
    cargaFuego: '',
    riesgoIncendio: '',
    cantidadExtintores: '',
    tipoExtintores: '',
    planEvacuacion: false,
    fechaSimulacro: '',
    sistemaDeteccion: false,
    redHidrantes: false,
    brigadaEmergencia: false,
    planoEvacuacion: false,
    lucesEmergencia: false,
    rociadores: false,
    alarmaManual: false,
    adjuntos: [] as string[]
  },
  epp: {
    ropaTrabajo: false,
    calzadoSeguridad: false,
    proteccionOcular: false,
    proteccionAuditiva: false,
    proteccionRespiratoria: false,
    capacitacionRealizada: '',
    proximaCapacitacion: '',
    cascoSeguridad: false,
    guantesSeguridad: false,
    arnesSeguridad: false,
    proteccionFacial: false,
    chalecoReflectivo: false,
    planAnualCapacitacion: '',
    adjuntos: [] as string[]
  },
  ambiente: {
    iluminacionFecha: '', iluminacionApto: true, iluminacionValor: '', iluminacionLimite: '', iluminacionEmpresa: '', iluminacionProtocolo: '',
    ruidoFecha: '', ruidoApto: true, ruidoValor: '', ruidoLimite: '', ruidoEmpresa: '', ruidoProtocolo: '',
    puestaTierraFecha: '', puestaTierraApto: true, puestaTierraValor: '', puestaTierraLimite: '', puestaTierraEmpresa: '', puestaTierraProtocolo: '',
    estresTermicoFecha: '', estresTermicoApto: true, estresTermicoValor: '', estresTermicoLimite: '', estresTermicoEmpresa: '', estresTermicoProtocolo: '',
    ventilacionFecha: '', ventilacionApto: true, ventilacionValor: '', ventilacionLimite: '', ventilacionEmpresa: '', ventilacionProtocolo: '',
    contaminantesFecha: '', contaminantesApto: true, contaminantesValor: '', contaminantesLimite: '', contaminantesEmpresa: '', contaminantesProtocolo: '',
    estudios: [
      { id: 'iluminacion', nombre: 'Iluminación en Puestos (Res. 84/12)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: 'lux' },
      { id: 'ruido', nombre: 'Nivel de Ruido Ocupacional (Res. 85/12)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: 'dB(A)' },
      { id: 'puestaTierra', nombre: 'Puesta a Tierra y Continuidad (Res. 900/15)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: 'Ohms' },
      { id: 'estresTermico', nombre: 'Estrés Térmico / Carga Térmica (Res. 295/03)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: '°TGBH' },
      { id: 'ventilacion', nombre: 'Ventilación y Renovación de Aire (Dec. 351/79)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: 'Ren/h' },
      { id: 'contaminantes', nombre: 'Contaminantes Químicos en Aire (Res. 295/03)', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: 'mg/m³' }
    ] as any[],
    adjuntos: [] as string[]
  },
  instalaciones: {
    tablerosElectricos: false,
    proteccionDiferencial: false,
    patVerificada: false,
    estadoCableado: '',
    certificadoElectricista: false,
    guardasProteccion: false,
    parosEmergencia: false,
    mantenimientoPreventivo: false,
    hojasSeguridad: false,
    gasHabilitacion: false,
    gasValvulas: false,
    gasDetector: false,
    gasEnargas: false,
    adjuntos: [] as string[]
  },
  orden: {
    pasajesLibres: false,
    almacenamientoDelimitado: false,
    gestionResiduos: false,
    iram10005: false,
    senalizacionEscape: false,
    zonasPeligrosas: false,
    sanitariosCantidad: '',
    vestuarios: false,
    comedor: false,
    botiquinCompleto: false,
    responsablePrimerosAuxilios: '',
    distanciaCentroAsistencial: '',
    adjuntos: [] as string[]
  },
  firmas: {
    profesional: '',
    representante: ''
  }
};

const PRESET_RISKS = [
  { id: 'elec', label: '⚡ Eléctrico', tipo: 'Eléctrico', descripcion: 'Contacto directo/indirecto en tableros sin protecciones o PAT inadecuada.', puesto: 'Mantenimiento / Operaciones', probabilidad: 'Media', consecuencia: 'Grave', medida: 'Instalación de disyuntores diferenciales, verificación Res. 900/15 y epp dieléctrico.', plazo: 'Inmediato', responsable: 'Mantenimiento Eléctrico' },
  { id: 'mec', label: '⚙️ Atrapamiento', tipo: 'Mecánico', descripcion: 'Atrapamiento en partes móviles de máquinas sin guardas de protección.', puesto: 'Producción / Operadores', probabilidad: 'Media', consecuencia: 'Grave', medida: 'Colocación de protecciones fijas, paros de emergencia y bloqueo LOTO OSHA 1910.147.', plazo: 'Corto plazo', responsable: 'Jefe de Planta' },
  { id: 'alt', label: '🪜 Trabajo en Altura', tipo: 'Altura', descripcion: 'Riesgo de caída a distinto nivel en tareas sobre 1.5 metros.', puesto: 'Mantenimiento / Montaje', probabilidad: 'Media', consecuencia: 'Fatal', medida: 'Uso obligatorio de arnés anticaídas de 2 cabos con absorbedor de impacto y punto de anclaje certificado.', plazo: 'Inmediato', responsable: 'Supervisión HYS' },
  { id: 'ruido', label: '🎧 Ruido Continuo', tipo: 'Físico', descripcion: 'Exposición a niveles de presión sonora superiores a 85 dB(A).', puesto: 'Planta de Procesos', probabilidad: 'Alta', consecuencia: 'Moderada', medida: 'Provisión de EPP auditivo certificado (copa/endoaural Res. 85/12) y rotación.', plazo: '30 días', responsable: 'HYS' },
  { id: 'ergo', label: '📦 Ergonomía', tipo: 'Ergonómico', descripcion: 'Levantamiento manual de cargas pesadas y posturas forzadas.', puesto: 'Depósito / Expedición', probabilidad: 'Alta', consecuencia: 'Moderada', medida: 'Implementación de ayudas mecánicas (zorras/montacargas) y protocolo Res. 886/15.', plazo: '60 días', responsable: 'Recursos Humanos / HYS' },
  { id: 'quim', label: '🧪 Químico', tipo: 'Químico', descripcion: 'Inhalación de vapores orgánicos o polvos en suspensión.', puesto: 'Laboratorio / Mezclado', probabilidad: 'Media', consecuencia: 'Moderada', medida: 'Extracción focalizada, Hojas de Seguridad (FDS/MSDS) y protección respiratoria.', plazo: 'Inmediato', responsable: 'Jefe de Laboratorio' }
];

function FireLoadCalculator({ surface, onApply }: { surface: string; onApply: (carga: number, extintores: number, tipo: string) => void }) {
  const [sup, setSup] = useState(parseFloat(surface) || 100);
  const [madera, setMadera] = useState(200);
  const [plasticos, setPlasticos] = useState(50);
  const [liquidos, setLiquidos] = useState(0);

  useEffect(() => {
    if (surface && parseFloat(surface) > 0) {
      setSup(parseFloat(surface));
    }
  }, [surface]);

  const mcalTotal = (madera * 4.4) + (plasticos * 8.0) + (liquidos * 10.0);
  const cargaFuegoKgMadera = sup > 0 ? Math.round((mcalTotal / (4.4 * sup)) * 10) / 10 : 0;
  const extintoresSugeridos = Math.max(1, Math.ceil(sup / 200));

  return (
    <div className="bg-orange-50/80 dark:bg-orange-950/20 p-5 rounded-2xl border border-orange-200 dark:border-orange-900/40 mb-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-sm font-black text-orange-900 dark:text-orange-300 flex items-center gap-2">
          <span>🔥</span> Calculador de Carga de Fuego (Decreto 351/79 Anexo VII)
        </h3>
        <span className="text-[11px] font-extrabold bg-orange-200 dark:bg-orange-900/60 text-orange-800 dark:text-orange-200 px-2.5 py-0.5 rounded-full">
          Dec. 351/79 Cap. 18
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-semibold">
        <div>
          <label className="block text-slate-700 dark:text-slate-300 mb-1">Superficie Sector (m²)</label>
          <input type="number" value={sup} onChange={(e) => setSup(parseFloat(e.target.value) || 1)} className="input-professional py-1.5" />
        </div>
        <div>
          <label className="block text-slate-700 dark:text-slate-300 mb-1">Madera / Papel (Kg)</label>
          <input type="number" value={madera} onChange={(e) => setMadera(parseFloat(e.target.value) || 0)} className="input-professional py-1.5" />
        </div>
        <div>
          <label className="block text-slate-700 dark:text-slate-300 mb-1">Plásticos / Caucho (Kg)</label>
          <input type="number" value={plasticos} onChange={(e) => setPlasticos(parseFloat(e.target.value) || 0)} className="input-professional py-1.5" />
        </div>
        <div>
          <label className="block text-slate-700 dark:text-slate-300 mb-1">Líquidos Inflamables (Kg)</label>
          <input type="number" value={liquidos} onChange={(e) => setLiquidos(parseFloat(e.target.value) || 0)} className="input-professional py-1.5" />
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-orange-200 dark:border-orange-800/50 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <span className="text-slate-500 font-bold block">Carga de Fuego Relevada:</span>
          <span className="text-lg font-black text-orange-600 dark:text-orange-400">{cargaFuegoKgMadera} Kg/m²</span>
          <span className="text-slate-400 text-[10px] block">({mcalTotal.toLocaleString('es-AR')} Mcal totales)</span>
        </div>

        <div>
          <span className="text-slate-500 font-bold block">Unidades Extinción Requeridas:</span>
          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">{extintoresSugeridos} Extintores ABC (10Kg)</span>
          <span className="text-slate-400 text-[10px] block">(Mínimo 1 cada 200 m² por Dec. 351/79)</span>
        </div>

        <button
          type="button"
          onClick={() => onApply(cargaFuegoKgMadera, extintoresSugeridos, 'Extintor Polvo ABC 10Kg')}
          style={{ backgroundColor: '#ea580c', color: '#ffffff', border: 'none', padding: '8px 16px', borderRadius: '10px', fontWeight: '800', cursor: 'pointer' }}
        >
          ⚡ Aplicar al Legajo
        </button>
      </div>
    </div>
  );
}

function EnvironmentTrafficLight({ estudios }: { estudios: any[] }) {
  if (!estudios || estudios.length === 0) return null;

  const now = new Date().getTime();
  const ONE_DAY = 1000 * 60 * 60 * 24;

  return (
    <div className="bg-teal-50/80 dark:bg-teal-950/20 p-5 rounded-2xl border border-teal-200 dark:border-teal-900/40 mb-6 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-sm font-black text-teal-900 dark:text-teal-300 flex items-center gap-2">
          <span>🚦</span> Semáforo de Vencimientos de Protocolos SRT (Res. 905/15)
        </h3>
        <span className="text-[11px] font-extrabold bg-teal-200 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 px-2.5 py-0.5 rounded-full">
          Vigencia Anual
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        {estudios.map((est) => {
          let statusLabel = 'SIN FECHA';
          let statusColor = '#64748b';
          let statusBg = '#f1f5f9';

          if (est.fecha) {
            const fechaEstud = new Date(est.fecha).getTime();
            const diffDays = Math.floor((now - fechaEstud) / ONE_DAY);

            if (diffDays <= 335) {
              statusLabel = `VIGENTE (${365 - diffDays}d restantes)`;
              statusColor = '#16a34a';
              statusBg = '#dcfce7';
            } else if (diffDays <= 365) {
              statusLabel = `POR VENCER (${365 - diffDays}d restantes)`;
              statusColor = '#d97706';
              statusBg = '#fef3c7';
            } else {
              statusLabel = `VENCIDO (${diffDays - 365}d vencido)`;
              statusColor = '#dc2626';
              statusBg = '#fee2e2';
            }
          }

          return (
            <div key={est.id || Math.random()} className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-2 shadow-sm">
              <div className="font-bold text-slate-800 dark:text-slate-200 truncate flex-1" title={est.nombre}>
                {est.nombre}
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0" style={{ background: statusBg, color: statusColor }}>
                {statusLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Reusable Adjuntos (file attachment) component ── */
function AdjuntosSection({
  adjuntos,
  onAdd,
  onRemove,
  accentColor = '#2563eb'





}: {adjuntos: string[];onAdd: (base64: string) => void;onRemove: (index: number) => void;accentColor?: string;}) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          onAdd(reader.result);
        }
      };
      reader.readAsDataURL(file);
    });
    // reset so the same file can be picked again
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="mt-5">
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
        Archivos Adjuntos
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles} className="hidden" />

      
      <button type="button" onClick={() => fileRef.current?.click()}
      className="inline-flex items-center gap-2 py-2 px-4 rounded-xl font-semibold text-sm cursor-pointer" style={{ background: accentColor + '14', color: accentColor, border: `1px solid ${accentColor}44` }}>
        
        <Camera size={16} /> Adjuntar Foto/Documento
      </button>
      {adjuntos.length > 0 &&
      <div className="flex flex-wrap gap-3 mt-3">
          {adjuntos.map((src, idx) =>
        <div key={idx} className="relative w-24 h-24">
              <img
            src={src}
            alt={`adjunto-${idx}`}
            className="w-24 h-24 object-cover rounded-xl border border-slate-200 dark:border-slate-700" />
          
              <button
            type="button"
            onClick={() => onRemove(idx)}
            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white border-none cursor-pointer flex items-center justify-center p-0">
            
                <X size={13} />
              </button>
            </div>
        )}
        </div>
      }
    </div>);

}

/* ── Progress calculation ── */
function calcTabProgress(section: Record<string, any>): number {
  const keys = Object.keys(section);
  if (keys.length === 0) return 0;
  let filled = 0;
  let total = 0;
  for (const k of keys) {
    const v = section[k];
    // skip arrays (adjuntos) from progress
    if (Array.isArray(v)) continue;
    total++;
    if (typeof v === 'boolean') {
      if (v) filled++;
    } else if (typeof v === 'string') {
      if (v.trim().length > 0) filled++;
    }
  }
  return total === 0 ? 0 : Math.round(filled / total * 100);
}

export default function LegajoForm() {
  const { requirePro, isPro, isAdmin } = usePaywall();
  const { id } = useParams();
  const { currentUser } = useAuth();
  const { activeCompany } = useCompany();
  const hasAccess = isPro || isAdmin;
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('empresa');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(() => (typeof window !== "undefined" && window.innerWidth < 640 ? 0.45 : 1));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const [formData, setFormData] = useState({ ...DEFAULT_FORM_DATA });

  useEffect(() => {
    window.scrollTo(0, 0);

    // PAYWALL ENFORCEMENT
    if (currentUser && !hasAccess) {
      navigate('/subscribe', { replace: true });
      return;
    }

    if (id && currentUser) {
      loadLegajo(id);
    } else if (!id) {
      const pd = safeGetLocalStorage<Record<string, any>>('personalData', {});
      const proName = pd.fullName || pd.name || '';
      const proLic = pd.matricula || pd.license || '';
      setFormData((prev) => ({
        ...prev,
        empresa: {
          ...prev.empresa,
          razonSocial: prev.empresa.razonSocial || activeCompany?.name || '',
          cuit: prev.empresa.cuit || activeCompany?.cuit || '',
          domicilio: prev.empresa.domicilio || activeCompany?.address || '',
          telefono: prev.empresa.telefono || activeCompany?.phone || '',
          email: prev.empresa.email || activeCompany?.email || '',
          responsableSeguridad: prev.empresa.responsableSeguridad || proName,
          matriculaResponsable: prev.empresa.matriculaResponsable || proLic,
        },
      }));
    }
  }, [id, currentUser, hasAccess, navigate, activeCompany]);

  const loadLegajo = async (legajoId: string) => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const docRef = doc(db, 'users', currentUser.uid, 'legajos', legajoId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        // Deep merge: spread defaults first, then stored data on top
        const loadedAmbiente = { ...DEFAULT_FORM_DATA.ambiente, ...(data.ambiente || {}) };
        if (!loadedAmbiente.estudios || loadedAmbiente.estudios.length === 0) {
          loadedAmbiente.estudios = [
            { id: 'iluminacion', nombre: 'Iluminación en Puestos (Res. 84/12)', fecha: loadedAmbiente.iluminacionFecha || '', valor: data.ambiente?.iluminacionValor || '', limite: data.ambiente?.iluminacionLimite || '', protocolo: data.ambiente?.iluminacionProtocolo || '', empresa: data.ambiente?.iluminacionEmpresa || '', apto: loadedAmbiente.iluminacionApto !== false, unidad: 'lux' },
            { id: 'ruido', nombre: 'Nivel de Ruido Ocupacional (Res. 85/12)', fecha: loadedAmbiente.ruidoFecha || '', valor: data.ambiente?.ruidoValor || '', limite: data.ambiente?.ruidoLimite || '', protocolo: data.ambiente?.ruidoProtocolo || '', empresa: data.ambiente?.ruidoEmpresa || '', apto: loadedAmbiente.ruidoApto !== false, unidad: 'dB(A)' },
            { id: 'puestaTierra', nombre: 'Puesta a Tierra y Continuidad (Res. 900/15)', fecha: loadedAmbiente.puestaTierraFecha || '', valor: data.ambiente?.puestaTierraValor || '', limite: data.ambiente?.puestaTierraLimite || '', protocolo: data.ambiente?.puestaTierraProtocolo || '', empresa: data.ambiente?.puestaTierraEmpresa || '', apto: loadedAmbiente.puestaTierraApto !== false, unidad: 'Ohms' },
            { id: 'estresTermico', nombre: 'Estrés Térmico / Carga Térmica (Res. 295/03)', fecha: loadedAmbiente.estresTermicoFecha || '', valor: data.ambiente?.estresTermicoValor || '', limite: data.ambiente?.estresTermicoLimite || '', protocolo: data.ambiente?.estresTermicoProtocolo || '', empresa: data.ambiente?.estresTermicoEmpresa || '', apto: loadedAmbiente.estresTermicoApto !== false, unidad: '°TGBH' },
            { id: 'ventilacion', nombre: 'Ventilación y Renovación de Aire (Dec. 351/79)', fecha: loadedAmbiente.ventilacionFecha || '', valor: data.ambiente?.ventilacionValor || '', limite: data.ambiente?.ventilacionLimite || '', protocolo: data.ambiente?.ventilacionProtocolo || '', empresa: data.ambiente?.ventilacionEmpresa || '', apto: loadedAmbiente.ventilacionApto !== false, unidad: 'Ren/h' },
            { id: 'contaminantes', nombre: 'Contaminantes Químicos en Aire (Res. 295/03)', fecha: loadedAmbiente.contaminantesFecha || '', valor: data.ambiente?.contaminantesValor || '', limite: data.ambiente?.contaminantesLimite || '', protocolo: data.ambiente?.contaminantesProtocolo || '', empresa: data.ambiente?.contaminantesEmpresa || '', apto: loadedAmbiente.contaminantesApto !== false, unidad: 'mg/m³' }
          ];
        }

        setFormData({
          empresa: { ...DEFAULT_FORM_DATA.empresa, ...(data.empresa || {}) },
          riesgos: { ...DEFAULT_FORM_DATA.riesgos, ...(data.riesgos || {}) },
          incendio: { ...DEFAULT_FORM_DATA.incendio, ...(data.incendio || {}) },
          epp: { ...DEFAULT_FORM_DATA.epp, ...(data.epp || {}) },
          ambiente: loadedAmbiente,
          firmas: { ...DEFAULT_FORM_DATA.firmas, ...(data.firmas || {}) },
          instalaciones: { ...DEFAULT_FORM_DATA.instalaciones, ...(data.instalaciones || {}) },
          orden: { ...DEFAULT_FORM_DATA.orden, ...(data.orden || {}) }
        });
      }
    } catch (error) {
      console.error("Error loading legajo", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!currentUser) return;
    const razon = String(formData.empresa.razonSocial || '').trim();
    if (!razon) {
      toast.error('Completá la Razón Social en la pestaña Empresa antes de guardar.');
      setActiveTab('empresa');
      return;
    }

    setSaving(true);
    try {
      const docRef = id ?
      doc(db, 'users', currentUser.uid, 'legajos', id) :
      doc(collection(db, 'users', currentUser.uid, 'legajos'));

      const legajoData = {
        ...formData,
        companyId: activeCompany?.id || undefined,
        companyName: razon,
        cuit: String(formData.empresa.cuit || '').trim(),
        updatedAt: Date.now()
      };

      await setDoc(docRef, legajoData, { merge: true });

      setIsSaved(true);
      toast.success('Legajo Técnico guardado correctamente.');
      setTimeout(() => setIsSaved(false), 3000);

      if (!id) {
        navigate(`/legajos/editar/${docRef.id}`, { replace: true });
      }
    } catch (error) {
      console.error("Error saving legajo", error);
      toast.error('Error al guardar los datos del legajo.');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePDF = async () => {
    if (!hasAccess) {
      toast.error('La exportación a PDF requiere una suscripción PRO.');
      navigate('/subscribe');
      return;
    }

    requirePro(() => {
      printElementAsDocument('legajo-form-print', `Legajo_Tecnico_${formData.empresa?.razonSocial || 'Obra'}`);
    });
  };

  const handleChange = (section: keyof typeof formData, field: string, value: any) => {
    setFormData((prev) => {
      let updatedSection = {
        ...prev[section],
        [field]: value
      };
      
      // Sincronizar dinámicamente el arreglo 'estudios' con propiedades planas de medio ambiente
      if (section === 'ambiente' && field === 'estudios') {
        const studies = value;
        const map = {
          iluminacion: 'iluminacion',
          ruido: 'ruido',
          puestaTierra: 'puestaTierra',
          estresTermico: 'estresTermico',
          ventilacion: 'ventilacion',
          contaminantes: 'contaminantes'
        };
        for (const study of studies) {
          if (study.id in map) {
            const prefix = study.id;
            updatedSection[`${prefix}Apto`] = study.apto !== false;
            updatedSection[`${prefix}Fecha`] = study.fecha || '';
            updatedSection[`${prefix}Valor`] = study.valor || '';
            updatedSection[`${prefix}Limite`] = study.limite || '';
            updatedSection[`${prefix}Empresa`] = study.empresa || '';
            updatedSection[`${prefix}Protocolo`] = study.protocolo || '';
          }
        }
      }

      return {
        ...prev,
        [section]: updatedSection
      };
    });
  };

  const handleSyncTrainings = () => {
    const companyName = formData.empresa.razonSocial;
    if (!companyName || companyName.trim() === '') {
      toast.error('Ingresá primero la Razón Social en la pestaña Empresa para sincronizar.');
      return;
    }

    const dbTrainings = safeGetLocalStorage<any[]>('ehs_trainings_db', []);
    const legacyTrainings = safeGetLocalStorage<any[]>('training_history', []);
    const history = [...dbTrainings, ...legacyTrainings];
    if (history.length === 0) {
      toast.error('No hay capacitaciones registradas en el sistema.');
      return;
    }

    const cleanName = (name: any) => {
      if (!name) return '';
      return String(name)
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/(s\.a\.|srl|s\.r\.l\.|s\.a|sa)/g, '')
        .replace(/[.,/#!$%^&*;:{}=\-_~()]/g, '')
        .trim();
    };

    const cleanCompany = cleanName(companyName);
    const matches = history.filter((h) => {
      const cleanH = cleanName(h.empresa || h.companyName || h.company);
      return cleanH && cleanCompany && (cleanH.includes(cleanCompany) || cleanCompany.includes(cleanH));
    });

    if (matches.length > 0) {
      const topics = Array.from(new Set(matches.map((h) => {
        const rawDate = h.fecha || h.date;
        const dateStr = rawDate ? ` (${new Date(String(rawDate).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('es-AR')})` : '';
        return `${h.tema || h.title || 'Capacitación'}${dateStr}`;
      }))).join(' | ');
      
      handleChange('epp', 'capacitacionRealizada', topics);
      toast.success(`Sincronizadas ${matches.length} capacitaciones para ${companyName}.`);
    } else {
      toast.error(`No se encontraron capacitaciones asociadas a "${companyName}".`);
    }
  };

  /* helpers for adjuntos */
  const addAdjunto = (section: 'riesgos' | 'incendio' | 'epp' | 'ambiente' | 'instalaciones' | 'orden', base64: string) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] as any),
        adjuntos: [...((prev[section] as any).adjuntos || []), base64]
      }
    }));
  };

  const removeAdjunto = (section: 'riesgos' | 'incendio' | 'epp' | 'ambiente' | 'instalaciones' | 'orden', index: number) => {
    setFormData((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] as any),
        adjuntos: ((prev[section] as any).adjuntos || []).filter((_: any, i: number) => i !== index)
      }
    }));
  };

  if (loading) return <div className="text-center p-12 pt-32">Cargando datos del legajo...</div>;



  return (
    <>

      <div className="no-print pt-24 pb-20 min-h-screen bg-slate-50 dark:bg-slate-900">
        <main className="px-4 py-8 max-w-[1000px] mx-auto flex flex-col gap-6">
        <PremiumHeader
          title={id ? 'Editar Legajo Técnico' : 'Nuevo Legajo Técnico'}
          subtitle="Decreto 351/79"
          icon={<Building2 size={32} color="#ffffff" />}
          logoSrc="/logos/legajos-tecnicos.png"
          color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)" />
        

        <div>
            <></>
        </div>

      {/* ═══ Tabs ═══ */}
      <div className="flex overflow-x-auto gap-2 bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
        {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const sectionData = (formData as any)[tab.id];
            const progress = sectionData ? calcTabProgress(sectionData) : 0;
            const statusIcon = progress === 100 ? '✅' : progress > 0 ? '⚠️' : '';

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="flex flex-col items-center gap-1 py-2.5 px-3 rounded-lg font-extrabold text-xs whitespace-nowrap flex-1 cursor-pointer transition-all relative text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white" style={{ border: isActive ? `1px solid ${tab.color}33` : '1px solid transparent', background: isActive ? tab.color + '18' : 'transparent', color: isActive ? tab.color : undefined }}>
                
              <div className="flex items-center gap-1.5">
                <Icon className="w-4 h-4" style={{ color: isActive ? tab.color : '#94a3b8' }} />
                <span>{tab.label}</span>
                {statusIcon && <span className="text-[0.7rem]">{statusIcon}</span>}
              </div>
              {/* Progress bar */}
              <div className="w-full h-1 rounded-sm bg-slate-200 dark:bg-slate-700 overflow-hidden mt-0.5">
                <div className="h-full rounded-sm transition-all duration-300" style={{ width: `${progress}%`, background: tab.color }} />
              </div>
            </button>);

          })}
      </div>

      {/* ═══ Forms Area ═══ */}
      <div className="card p-8 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-sm">
        
        
        {/* ═══ EMPRESA TAB ═══ */}
        {activeTab === 'empresa' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(37,99,235,0.3)]">
                  <Building2 size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Datos del Establecimiento</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Información general de la empresa</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Razón Social</label>
                <input
                  type="text"
                  value={formData.empresa.razonSocial}
                  onChange={(e) => handleChange('empresa', 'razonSocial', e.target.value)}
                  className="input-professional"
                  placeholder="Ej: Metalúrgica San Martín S.A." />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">CUIT</label>
                <input
                  type="text"
                  value={formData.empresa.cuit}
                  onChange={(e) => handleChange('empresa', 'cuit', e.target.value)}
                  className="input-professional"
                  placeholder="30-12345678-9" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Domicilio Completo</label>
                <input
                  type="text"
                  value={formData.empresa.domicilio}
                  onChange={(e) => handleChange('empresa', 'domicilio', e.target.value)}
                  className="input-professional"
                  placeholder="Calle, Número, Piso, Dpto" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Localidad</label>
                <input type="text" value={formData.empresa.localidad} onChange={(e) => handleChange('empresa', 'localidad', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Provincia</label>
                <input type="text" value={formData.empresa.provincia} onChange={(e) => handleChange('empresa', 'provincia', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Código Postal</label>
                <input type="text" value={formData.empresa.codigoPostal} onChange={(e) => handleChange('empresa', 'codigoPostal', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Teléfono</label>
                <input type="tel" value={formData.empresa.telefono} onChange={(e) => handleChange('empresa', 'telefono', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Email</label>
                <input type="email" value={formData.empresa.email} onChange={(e) => handleChange('empresa', 'email', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Actividad Principal</label>
                <input type="text" value={formData.empresa.actividad} onChange={(e) => handleChange('empresa', 'actividad', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Código CIIU (Actividad ART)</label>
                <input type="text" value={formData.empresa.ciiu} onChange={(e) => handleChange('empresa', 'ciiu', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Nº Establecimiento SRT</label>
                <input type="text" value={formData.empresa.srt} onChange={(e) => handleChange('empresa', 'srt', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Aseguradora (ART)</label>
                <input type="text" value={formData.empresa.art} onChange={(e) => handleChange('empresa', 'art', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Póliza ART</label>
                <input type="text" value={formData.empresa.polizaArt} onChange={(e) => handleChange('empresa', 'polizaArt', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Cantidad de Empleados</label>
                <input type="number" value={formData.empresa.cantidadEmpleados} onChange={(e) => handleChange('empresa', 'cantidadEmpleados', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Cantidad de Mujeres</label>
                <input type="number" value={formData.empresa.cantidadMujeres} onChange={(e) => handleChange('empresa', 'cantidadMujeres', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Cantidad de Menores</label>
                <input type="number" value={formData.empresa.cantidadMenores} onChange={(e) => handleChange('empresa', 'cantidadMenores', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Superficie (m²)</label>
                <input type="number" value={formData.empresa.superficie} onChange={(e) => handleChange('empresa', 'superficie', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Horarios de Trabajo</label>
                <input type="text" value={formData.empresa.horariosTrabajo} onChange={(e) => handleChange('empresa', 'horariosTrabajo', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Modalidad de Turno</label>
                <select value={formData.empresa.modalidadTurno} onChange={(e) => handleChange('empresa', 'modalidadTurno', e.target.value)} className="input-professional">
                  <option value="">Seleccione...</option>
                  <option value="Diurno">Diurno</option>
                  <option value="Nocturno">Nocturno</option>
                  <option value="Rotativo">Rotativo</option>
                  <option value="Fraccionado">Fraccionado</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Fecha Inicio de Actividad</label>
                <input type="date" value={formData.empresa.fechaInicioActividad} onChange={(e) => handleChange('empresa', 'fechaInicioActividad', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Representante Legal</label>
                <input type="text" value={formData.empresa.representanteLegal} onChange={(e) => handleChange('empresa', 'representanteLegal', e.target.value)} className="input-professional" />
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Responsable de Seguridad</label>
                <input type="text" value={formData.empresa.responsableSeguridad} onChange={(e) => handleChange('empresa', 'responsableSeguridad', e.target.value)} className="input-professional" />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Matrícula del Responsable</label>
                <input type="text" value={formData.empresa.matriculaResponsable} onChange={(e) => handleChange('empresa', 'matriculaResponsable', e.target.value)} className="input-professional" />
              </div>
            </div>
          </div>
          }

        
        {/* ═══ RIESGOS TAB ═══ */}
        {activeTab === 'riesgos' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-red-600 to-red-800 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(220,38,38,0.3)]">
                  <AlertTriangle size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Matriz de Riesgos</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Identificación, evaluación y control</p>
              </div>
            </div>
            
            <div className="space-y-6">
              {/* Carga Rápida de Riesgos Frecuentes (ISO 45001 / Res. 886/15) */}
              <div className="bg-red-50/60 dark:bg-red-950/20 p-4 rounded-xl border border-red-200 dark:border-red-900/40">
                <p className="m-0 mb-2 text-xs font-black text-red-700 dark:text-red-400 uppercase tracking-wider">
                  ⚡ Plantillas Rápidas de Riesgos Frecuentes (ISO 45001 / Res. 886/15):
                </p>
                <div className="flex flex-wrap gap-2">
                  {PRESET_RISKS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const calcNivel = (p: string, c: string) => {
                          const pVal = p === 'Alta' ? 3 : p === 'Media' ? 2 : 1;
                          const cVal = c === 'Fatal' ? 4 : c === 'Grave' ? 3 : c === 'Moderada' ? 2 : 1;
                          const res = pVal * cVal;
                          if (res >= 9) return 'Crítico';
                          if (res >= 6) return 'Alto';
                          if (res >= 3) return 'Medio';
                          return 'Bajo';
                        };
                        const newRiesgo = {
                          id: Date.now().toString() + Math.random().toString().slice(-4),
                          tipo: preset.tipo,
                          descripcion: preset.descripcion,
                          puesto: preset.puesto,
                          probabilidad: preset.probabilidad,
                          consecuencia: preset.consecuencia,
                          nivel: calcNivel(preset.probabilidad, preset.consecuencia),
                          expuestos: '5',
                          medida: preset.medida,
                          plazo: preset.plazo,
                          responsable: preset.responsable,
                          estado: 'Pendiente'
                        };
                        handleChange('riesgos', 'matriz', [newRiesgo, ...(formData.riesgos.matriz || [])]);
                      }}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-red-200 dark:border-red-900/60 rounded-lg text-xs font-bold hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-950/60 transition-all cursor-pointer shadow-sm"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Risk Matrix */}
              <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-slate-700 dark:text-slate-200">Riesgos Identificados</h3>
                  <button 
                    type="button" 
                    onClick={() => {
                      const newMatriz = [...(formData.riesgos.matriz || []), { id: Date.now().toString(), tipo: '', descripcion: '', probabilidad: '', consecuencia: '', nivel: '', expuestos: '', puesto: '', medida: '', plazo: '', responsable: '', estado: 'Pendiente' }];
                      handleChange('riesgos', 'matriz', newMatriz);
                    }}
                    className="px-4 py-2 text-white rounded-xl text-xs font-extrabold cursor-pointer border-none shadow-md transition-all"
                    style={{ backgroundColor: '#dc2626' }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#b91c1c'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#dc2626'}
                  >
                    + Agregar Riesgo
                  </button>
                </div>
                
                {(formData.riesgos.matriz || []).map((riesgo: any, index: number) => {
                  const calcNivel = (p: string, c: string) => {
                    if(!p || !c) return '';
                    const pVal = p === 'Alta' ? 3 : p === 'Media' ? 2 : 1;
                    const cVal = c === 'Fatal' ? 4 : c === 'Grave' ? 3 : c === 'Moderada' ? 2 : 1;
                    const res = pVal * cVal;
                    if(res >= 9) return 'Crítico';
                    if(res >= 6) return 'Alto';
                    if(res >= 3) return 'Medio';
                    return 'Bajo';
                  };
                  
                  const updateRiesgo = (field: string, val: any) => {
                    const newMatriz = [...formData.riesgos.matriz];
                    newMatriz[index] = { ...newMatriz[index], [field]: val };
                    if(field === 'probabilidad' || field === 'consecuencia') {
                      newMatriz[index].nivel = calcNivel(newMatriz[index].probabilidad, newMatriz[index].consecuencia);
                    }
                    handleChange('riesgos', 'matriz', newMatriz);
                  };
                  
                  return (
                    <div key={riesgo.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 mb-4 shadow-sm">
                      {/* Header de la Tarjeta de Riesgo */}
                      <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-xs font-extrabold text-red-600 uppercase tracking-wider flex items-center gap-1.5">
                          ⚠️ Riesgo Relevado N° {index + 1}
                        </span>
                        <button 
                          type="button"
                          onClick={() => {
                            const newMatriz = formData.riesgos.matriz.filter((_: any, i: number) => i !== index);
                            handleChange('riesgos', 'matriz', newMatriz);
                          }}
                          className="px-3 py-1.5 text-white bg-red-600 hover:bg-red-700 rounded-lg text-[0.7rem] font-bold flex items-center gap-1.5 cursor-pointer border-none shadow-sm transition-colors"
                        >
                          <Trash2 size={13} /> Eliminar
                        </button>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Tipo</label>
                          <select value={riesgo.tipo} onChange={e => updateRiesgo('tipo', e.target.value)} className="input-professional py-2">
                            <option value="">Seleccionar...</option>
                            <option value="Físico">Físico</option>
                            <option value="Químico">Químico</option>
                            <option value="Biológico">Biológico</option>
                            <option value="Ergonómico">Ergonómico</option>
                            <option value="Eléctrico">Eléctrico</option>
                            <option value="Mecánico">Mecánico</option>
                            <option value="Incendio">Incendio</option>
                            <option value="Psicosocial">Psicosocial</option>
                            <option value="Altura">Trabajo en Altura</option>
                            <option value="Confinados">Espacios Confinados</option>
                          </select>
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Descripción del Peligro</label>
                          <input type="text" value={riesgo.descripcion} onChange={e => updateRiesgo('descripcion', e.target.value)} className="input-professional py-2" placeholder="Ej: Contacto con partes móviles de la máquina..." />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Puesto / Sector</label>
                          <input type="text" value={riesgo.puesto} onChange={e => updateRiesgo('puesto', e.target.value)} className="input-professional py-2" />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Expuestos</label>
                          <input type="number" value={riesgo.expuestos} onChange={e => updateRiesgo('expuestos', e.target.value)} className="input-professional py-2" />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Probabilidad</label>
                          <select value={riesgo.probabilidad} onChange={e => updateRiesgo('probabilidad', e.target.value)} className="input-professional py-2">
                            <option value="">...</option>
                            <option value="Baja">Baja (1)</option>
                            <option value="Media">Media (2)</option>
                            <option value="Alta">Alta (3)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Consecuencia</label>
                          <select value={riesgo.consecuencia} onChange={e => updateRiesgo('consecuencia', e.target.value)} className="input-professional py-2">
                            <option value="">...</option>
                            <option value="Leve">Leve (1)</option>
                            <option value="Moderada">Moderada (2)</option>
                            <option value="Grave">Grave (3)</option>
                            <option value="Fatal">Fatal (4)</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Medida de Control Propuesta</label>
                          <input type="text" value={riesgo.medida} onChange={e => updateRiesgo('medida', e.target.value)} className="input-professional py-2" placeholder="Ej: Colocación de resguardos físicos" />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Responsable Control</label>
                          <input type="text" value={riesgo.responsable} onChange={e => updateRiesgo('responsable', e.target.value)} className="input-professional py-2" placeholder="Ej: Mant. / Prevencionista" />
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Plazo Corrección</label>
                          <input type="date" value={riesgo.plazo} onChange={e => updateRiesgo('plazo', e.target.value)} className="input-professional py-2" />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Estado Medida</label>
                          <select value={riesgo.estado || 'Pendiente'} onChange={e => updateRiesgo('estado', e.target.value)} className="input-professional py-2">
                            <option value="Pendiente">⏳ Pendiente</option>
                            <option value="En Proceso">⚙️ En Proceso</option>
                            <option value="Completado">✅ Completado</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1 uppercase">Nivel Riesgo Inicial</label>
                          <div className={`w-full text-center font-bold py-2 px-3 rounded-lg border ${riesgo.nivel === 'Crítico' ? 'bg-red-100 text-red-800 border-red-300' : riesgo.nivel === 'Alto' ? 'bg-orange-100 text-orange-800 border-orange-300' : riesgo.nivel === 'Medio' ? 'bg-yellow-100 text-yellow-800 border-yellow-300' : riesgo.nivel === 'Bajo' ? 'bg-green-100 text-green-800 border-green-300' : 'bg-slate-100 text-slate-500 border-slate-300'}`}>
                            {riesgo.nivel || '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {(!formData.riesgos.matriz || formData.riesgos.matriz.length === 0) && (
                  <p className="text-center text-sm text-slate-500 py-4">No hay riesgos cargados en la matriz. Agregue uno para comenzar.</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Medidas Preventivas Generales (Histórico)</label>
                <textarea rows={3} value={formData.riesgos.medidasPreventivas} onChange={(e) => handleChange('riesgos', 'medidasPreventivas', e.target.value)} className="input-professional" placeholder="Medidas a nivel planta..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Nivel de Riesgo General</label>
                  <select value={formData.riesgos.nivelRiesgo} onChange={(e) => handleChange('riesgos', 'nivelRiesgo', e.target.value)} className="input-professional">
                    <option value="">Seleccione...</option>
                    <option value="Bajo">Bajo</option>
                    <option value="Medio">Medio</option>
                    <option value="Alto">Alto</option>
                    <option value="Crítico">Crítico</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Observaciones</label>
                <textarea rows={3} value={formData.riesgos.observaciones} onChange={(e) => handleChange('riesgos', 'observaciones', e.target.value)} className="input-professional" />
              </div>
            </div>
            
            <AdjuntosSection
              adjuntos={formData.riesgos.adjuntos || []}
              onAdd={(b64) => addAdjunto('riesgos', b64)}
              onRemove={(i) => removeAdjunto('riesgos', i)}
              accentColor="#dc2626" />
          </div>
          }

        {/* ═══ INCENDIO TAB ═══ */}
        {activeTab === 'incendio' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-orange-600 to-orange-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(234,88,12,0.3)]">
                  <Flame size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Protección Contra Incendios</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Estudio de carga de fuego y sistemas</p>
              </div>
            </div>

            {/* Calculador Automático de Carga de Fuego (Dec. 351/79 Anexo VII) */}
            <FireLoadCalculator
              surface={formData.empresa.superficie}
              onApply={(carga, extintores, tipo) => {
                handleChange('incendio', 'cargaFuego', carga.toString());
                handleChange('incendio', 'cantidadExtintores', extintores.toString());
                handleChange('incendio', 'tipoExtintores', tipo);
              }}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Carga de Fuego Calculada (Mcal/m²)</label>
                <input
                  type="text"
                  value={formData.incendio.cargaFuego}
                  onChange={(e) => handleChange('incendio', 'cargaFuego', e.target.value)}
                  className="input-professional" />
                
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Riesgo de Incendio (R1 a R7)</label>
                <select
                  value={formData.incendio.riesgoIncendio}
                  onChange={(e) => handleChange('incendio', 'riesgoIncendio', e.target.value)}
                  className="input-professional">
                  
                  <option value="">Seleccione...</option>
                  <option value="R1">Riesgo 1 (Explosivo)</option>
                  <option value="R2">Riesgo 2 (Inflamable)</option>
                  <option value="R3">Riesgo 3 (Muy Combustible)</option>
                  <option value="R4">Riesgo 4 (Combustible)</option>
                  <option value="R5">Riesgo 5 (Poco Combustible)</option>
                  <option value="R6">Riesgo 6 (Incombustible)</option>
                  <option value="R7">Riesgo 7 (Refractario)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Cantidad Total de Extintores</label>
                <input
                  type="number"
                  value={formData.incendio.cantidadExtintores}
                  onChange={(e) => handleChange('incendio', 'cantidadExtintores', e.target.value)}
                  className="input-professional" />
                
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Tipo de Extintores</label>
                <input
                  type="text"
                  value={formData.incendio.tipoExtintores}
                  onChange={(e) => handleChange('incendio', 'tipoExtintores', e.target.value)}
                  className="input-professional"
                  placeholder="Ej: ABC, CO2, Agua" />
                
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Fecha Último Simulacro</label>
                <input
                  type="date"
                  value={formData.incendio.fechaSimulacro}
                  onChange={(e) => handleChange('incendio', 'fechaSimulacro', e.target.value)}
                  className="input-professional" />
                
              </div>
            </div>

            <div className="mt-6">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-4">Sistemas de Protección Contra Incendios</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'planEvacuacion', label: 'Plan de Evacuación', icon: '📋', desc: 'Protocolo de escape y roles de emergencia' },
                  { id: 'sistemaDeteccion', label: 'Sistema de Detección', icon: '🚨', desc: 'Detectores de humo, calor o gas' },
                  { id: 'redHidrantes', label: 'Red de Hidrantes', icon: '💧', desc: 'Bocas de incendio y mangueras' },
                  { id: 'brigadaEmergencia', label: 'Brigada de Emergencia', icon: '🧑‍🚒', desc: 'Personal capacitado para respuesta' },
                  { id: 'planoEvacuacion', label: 'Plano de Evacuación', icon: '🗺️', desc: 'Croquis de salidas expuestos' },
                  { id: 'lucesEmergencia', label: 'Luces de Emergencia', icon: '💡', desc: 'Equipos autónomos en vías de escape' },
                  { id: 'rociadores', label: 'Rociadores Automáticos', icon: '🌧️', desc: 'Lluvia automática contra fuego (Sprinklers)' },
                  { id: 'alarmaManual', label: 'Pulsadores de Alarma', icon: '🔔', desc: 'Activadores manuales para alerta general' }
                ].map((sys) => {
                  const checked = !!(formData.incendio as any)[sys.id];
                  return (
                    <div
                      key={sys.id}
                      onClick={() => handleChange('incendio', sys.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{sys.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {sys.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {sys.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#f97316' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <AdjuntosSection
              adjuntos={formData.incendio.adjuntos || []}
              onAdd={(b64) => addAdjunto('incendio', b64)}
              onRemove={(i) => removeAdjunto('incendio', i)}
              accentColor="#ea580c" />
            
          </div>
          }

        {/* ═══ EPP TAB ═══ */}
        {activeTab === 'epp' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-emerald-600 to-emerald-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(22,163,74,0.3)]">
                  <ShieldCheck size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">EPP y Capacitaciones</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Entrega de elementos e instrucción</p>
              </div>
            </div>
            
            <div>
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-4">Elementos de Protección Personal (Res 299/11)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'ropaTrabajo', label: 'Ropa de Trabajo', icon: '👕', desc: 'Camisa y pantalón de grafa o mameluco' },
                  { id: 'calzadoSeguridad', label: 'Calzado de Seguridad', icon: '🥾', desc: 'Calzado con puntera de acero o dieléctrico' },
                  { id: 'proteccionOcular', label: 'Protección Ocular', icon: '🥽', desc: 'Gafas de seguridad o antiparras protectoras' },
                  { id: 'proteccionAuditiva', label: 'Protección Auditiva', icon: '🎧', desc: 'Protectores de copa o endoaurales' },
                  { id: 'proteccionRespiratoria', label: 'Protección Respiratoria', icon: '😷', desc: 'Semimáscara contra polvos, gases o vapores' },
                  { id: 'cascoSeguridad', label: 'Casco de Seguridad', icon: '🪖', desc: 'Casco de protección industrial homologado' },
                  { id: 'guantesSeguridad', label: 'Guantes de Seguridad', icon: '🧤', desc: 'Guantes de cuero, nitrilo, moteados o cabritilla' },
                  { id: 'arnesSeguridad', label: 'Arnés de Seguridad', icon: '🎗️', desc: 'Arnés anticaídas completo para alturas' },
                  { id: 'proteccionFacial', label: 'Protección Facial', icon: '🛡️', desc: 'Pantalla facial contra proyecciones o chispas' },
                  { id: 'chalecoReflectivo', label: 'Chaleco Reflectivo', icon: '🦺', desc: 'Chaleco de alta visibilidad con bandas' }
                ].map((epp) => {
                  const checked = !!(formData.epp as any)[epp.id];
                  return (
                    <div
                      key={epp.id}
                      onClick={() => handleChange('epp', epp.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{epp.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {epp.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {epp.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#10b981' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">
                  Capacitación Realizada (Temas)
                </label>
                <div className="flex gap-2 items-stretch">
                  <textarea
                    rows={2}
                    value={formData.epp.capacitacionRealizada}
                    onChange={(e) => handleChange('epp', 'capacitacionRealizada', e.target.value)}
                    className="input-professional m-0 flex-1"
                    placeholder="Uso de extintores - 15/05/2024"
                  />
                  <button
                    type="button"
                    onClick={handleSyncTrainings}
                    className="px-4 py-2 text-white font-extrabold text-xs cursor-pointer border-none shadow-md transition-all flex items-center justify-center gap-1.5 rounded-xl"
                    style={{ backgroundColor: '#10b981', minHeight: 'auto' }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#059669'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#10b981'}
                  >
                    🔄 Sincronizar
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Próxima Capacitación Programada</label>
                <textarea
                  rows={2}
                  value={formData.epp.proximaCapacitacion}
                  onChange={(e) => handleChange('epp', 'proximaCapacitacion', e.target.value)}
                  className="input-professional"
                  placeholder="Riesgo Eléctrico - Octubre 2024" />
                
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-extrabold text-slate-900 dark:text-slate-100 mb-1">Plan Anual de Capacitación</label>
                <textarea
                  rows={4}
                  value={formData.epp.planAnualCapacitacion}
                  onChange={(e) => handleChange('epp', 'planAnualCapacitacion', e.target.value)}
                  className="input-professional"
                  placeholder="Detalle del plan anual de capacitación en seguridad e higiene..." />
                
              </div>
            </div>
            <AdjuntosSection
              adjuntos={formData.epp.adjuntos || []}
              onAdd={(b64) => addAdjunto('epp', b64)}
              onRemove={(i) => removeAdjunto('epp', i)}
              accentColor="#16a34a" />
            
          </div>
          }


        {/* ═══ FIRMAS TAB ═══ */}
        {activeTab === 'firmas' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-violet-600 to-violet-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(124,58,237,0.3)]">
                  <PenTool size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Firmas del Documento</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Certificación del legajo técnico</p>
              </div>
            </div>
            
            <div className="mb-10">
              <PdfSignatures
                data={{
                  ...formData,
                  professionalSignature: formData.firmas.profesional,
                  professionalName: currentUser?.displayName || 'Profesional H&S',
                  companyName: formData.empresa.razonSocial || 'Empresa'
                }}
                box1={{
                  title: 'REPRESENTANTE EMPRESA',
                  subtitle: (formData.empresa.razonSocial || 'Firma Representante').toUpperCase(),
                  signatureUrl: formData.firmas.representante || null,
                  isProfessional: false
                }}
                box2={{
                  title: 'PROFESIONAL H&S',
                  subtitle: (currentUser?.displayName || 'Especialista H&S').toUpperCase(),
                  signatureUrl: formData.firmas.profesional || null,
                  stampUrl: null,
                  isProfessional: true,
                  license: 'Matrícula en trámite'
                }}
                box3={null} />
              
            <PdfBrandingFooter />
            </div>

            <div className="no-print animate-fade-in grid grid-cols-1 gap-8 mt-8 pt-8 border-t border-slate-200 dark:border-slate-700">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="card p-[1rem] bg-[rgba(var(--color-surface-rgb),_0.3)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)]">
                        <SignatureCanvas
                    onSave={(sig) => handleChange('firmas', 'representante', sig)}
                    initialImage={formData.firmas.representante}
                    label="Firma Representante Empresa" />
                  
                    </div>
                    
                    <div className="card p-[1rem] bg-[rgba(var(--color-surface-rgb),_0.3)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)]">
                        <SignatureCanvas
                    onSave={(sig) => handleChange('firmas', 'profesional', sig)}
                    initialImage={formData.firmas.profesional}
                    label="Firma Profesional H&S" />
                  
                    </div>
                </div>
            </div>
          </div>
          }

        {/* ═══ AMBIENTE TAB ═══ */}
        {activeTab === 'ambiente' &&
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-teal-600 to-teal-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(13,148,136,0.3)]">
                  <Wind size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Estudios de Medio Ambiente</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Resolución 905/15</p>
              </div>
            </div>
            
            <div className="flex flex-col gap-6">
              {/* Semáforo de Vencimiento de Protocolos SRT (Res. 905/15) */}
              <EnvironmentTrafficLight estudios={formData.ambiente.estudios || []} />

              <div className="flex flex-col gap-4">
                {(formData.ambiente.estudios || []).map((est, index) => {
                  const handleUpdateField = (field, val) => {
                    const newEstudios = [...(formData.ambiente.estudios || [])];
                    newEstudios[index] = { ...newEstudios[index], [field]: val };
                    handleChange('ambiente', 'estudios', newEstudios);
                  };

                  const handleRemove = () => {
                    const newEstudios = (formData.ambiente.estudios || []).filter((_, i) => i !== index);
                    handleChange('ambiente', 'estudios', newEstudios);
                  };

                  // Colores temáticos específicos para cada tipo de estudio
                  const colors: Record<string, string> = {
                    iluminacion: '#f59e0b',    // Amber
                    ruido: '#6366f1',          // Indigo
                    puestaTierra: '#8b5cf6',   // Violet
                    estresTermico: '#f97316',  // Orange
                    ventilacion: '#0d9488',    // Teal
                    contaminantes: '#f43f5e'   // Rose
                  };
                  
                  const emojis: Record<string, string> = {
                    iluminacion: '💡',
                    ruido: '🎧',
                    puestaTierra: '⚡',
                    estresTermico: '🌡️',
                    ventilacion: '💨',
                    contaminantes: '🧪'
                  };

                  const color = colors[est.id] || '#0d9488';
                  const emoji = emojis[est.id] || '📊';

                  return (
                    <div 
                      key={index} 
                      className="bg-white dark:bg-slate-900 rounded-[24px] p-6 border border-slate-200 dark:border-slate-800 border-l-[8px] shadow-sm transition-all relative flex flex-col gap-4 hover:shadow-md"
                      style={{ borderLeftColor: color }}
                    >
                      {/* Cabecera del Estudio */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <div className="flex-1 w-full flex items-center gap-3">
                          <div 
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg font-black shrink-0"
                            style={{ backgroundColor: `${color}18`, color: color }}
                          >
                            {emoji}
                          </div>
                          <input
                            type="text"
                            value={est.nombre}
                            onChange={(e) => handleUpdateField('nombre', e.target.value)}
                            className="bg-transparent border-none text-base font-extrabold text-[var(--color-text,#0f172a)] focus:ring-0 focus:outline-none w-full p-0 m-0 cursor-text"
                            placeholder="Nombre del estudio o medición..."
                          />
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                          {/* Toggle Apto / No Apto con estilos en línea infalibles */}
                          <button
                            type="button"
                            onClick={() => handleUpdateField('apto', !est.apto)}
                            className="text-xs font-black uppercase text-white flex items-center justify-center gap-1"
                            style={{ 
                              backgroundColor: est.apto ? '#10b981' : '#ef4444',
                              color: '#ffffff',
                              border: 'none',
                              padding: '8px 16px',
                              minHeight: '38px',
                              height: '38px',
                              borderRadius: '12px',
                              cursor: 'pointer',
                              boxShadow: est.apto ? '0 4px 12px rgba(16, 185, 129, 0.25)' : '0 4px 12px rgba(239, 68, 68, 0.25)'
                            }}
                          >
                            {est.apto ? '✓ Cumple' : '✕ No Cumple'}
                          </button>
                          
                          {/* Botón Eliminar con color rojo e icono de advertencia sólidos */}
                          <button
                            type="button"
                            onClick={handleRemove}
                            className="cursor-pointer transition-all flex items-center justify-center"
                            style={{
                              backgroundColor: '#dc2626',
                              color: '#ffffff',
                              border: 'none',
                              padding: '0px',
                              minHeight: '38px',
                              height: '38px',
                              width: '38px',
                              borderRadius: '12px',
                              boxShadow: '0 4px 12px rgba(220, 38, 38, 0.25)'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#b91c1c'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#dc2626'}
                            title="Eliminar Estudio"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>

                      {/* Grilla de Datos */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Columna 1: Fecha */}
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-extrabold text-[var(--color-text-muted,#475569)] uppercase">Fecha de Medición</label>
                          <input
                            type="date"
                            value={est.fecha}
                            onChange={(e) => handleUpdateField('fecha', e.target.value)}
                            className="input-professional m-0 w-full"
                          />
                        </div>

                        {/* Columna 2: Valor, Límite y Unidad */}
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-extrabold text-[var(--color-text-muted,#475569)] uppercase">Mediciones (Valor / Límite)</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={est.valor}
                              onChange={(e) => handleUpdateField('valor', e.target.value)}
                              className="input-professional m-0 w-full text-center"
                              placeholder="Medido"
                            />
                            <span className="text-slate-400 text-sm">/</span>
                            <input
                              type="text"
                              value={est.limite}
                              onChange={(e) => handleUpdateField('limite', e.target.value)}
                              className="input-professional m-0 w-full text-center"
                              placeholder="Límite"
                            />
                            <input
                              type="text"
                              value={est.unidad}
                              onChange={(e) => handleUpdateField('unidad', e.target.value)}
                              className="input-professional m-0 w-[60px] text-center font-extrabold bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              placeholder="Unid."
                            />
                          </div>
                        </div>

                        {/* Columna 3: Protocolo y Ejecutor */}
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-extrabold text-[var(--color-text-muted,#475569)] uppercase">Protocolo y Ejecutor</label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={est.protocolo}
                              onChange={(e) => handleUpdateField('protocolo', e.target.value)}
                              className="input-professional m-0 w-full"
                              placeholder="Nº Protocolo"
                            />
                            <input
                              type="text"
                              value={est.empresa}
                              onChange={(e) => handleUpdateField('empresa', e.target.value)}
                              className="input-professional m-0 w-full"
                              placeholder="Ejecutor / Lab."
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Botón para agregar nuevo estudio */}
              <button
                type="button"
                onClick={() => {
                  const newEstudios = [
                    ...(formData.ambiente.estudios || []),
                    { id: Date.now().toString(), nombre: 'Nueva Medición / Estudio', fecha: '', valor: '', limite: '', protocolo: '', empresa: '', apto: true, unidad: '' }
                  ];
                  handleChange('ambiente', 'estudios', newEstudios);
                }}
                className="w-full py-4 text-white rounded-[16px] text-sm font-extrabold cursor-pointer border-none shadow-md transition-all flex items-center justify-center gap-2"
                style={{ backgroundColor: '#0d9488' }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#0f766e'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#0d9488'}
              >
                ➕ Agregar Nuevo Estudio Ambiental
              </button>
            </div>
            <AdjuntosSection
              adjuntos={formData.ambiente.adjuntos || []}
              onAdd={(b64) => addAdjunto('ambiente', b64)}
              onRemove={(i) => removeAdjunto('ambiente', i)}
              accentColor="#0d9488" />
            
          </div>
          }

        {/* ═══ INSTALACIONES TAB ═══ */}
        {activeTab === 'instalaciones' &&
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-cyan-600 to-cyan-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(8,145,178,0.3)]">
                  <AlertTriangle size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Instalaciones y Máquinas</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Condiciones de seguridad edilicia y electromecánica (Dec. 351/79)</p>
              </div>
            </div>

            {/* Grupo 1: Eléctricas */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">1. Instalaciones Eléctricas (Cap. 14)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'tablerosElectricos', label: 'Tableros Eléctricos con Frente Muerto', icon: '🗄️', desc: 'Frentes protegidos y señalizados contra contactos directos' },
                  { id: 'proteccionDiferencial', label: 'Protecciones Diferenciales y Térmicas', icon: '⚡', desc: 'Disyuntores y llaves térmicas operativas' },
                  { id: 'patVerificada', label: 'Puesta a Tierra Conectada', icon: '🔌', desc: 'Conexión verificada a jabalina de puesta a tierra' },
                  { id: 'certificadoElectricista', label: 'Certificado de Electricista Matriculado', icon: '📜', desc: 'Protocolo de medición de PAT s/Res. 900/15 firmado' }
                ].map((item) => {
                  const checked = !!(formData.instalaciones as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('instalaciones', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-cyan-500 bg-cyan-50/40 dark:bg-cyan-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#0891b2' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Input de Estado General del Cableado */}
            <div className="flex flex-col gap-1.5">
              <label className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">Estado General del Cableado</label>
              <textarea
                rows={2}
                value={formData.instalaciones.estadoCableado}
                onChange={(e) => handleChange('instalaciones', 'estadoCableado', e.target.value)}
                className="input-professional"
                placeholder="Describe el estado de los conductores, canalizaciones, cable canal y tendidos aéreos..."
              />
            </div>

            {/* Grupo 2: Máquinas */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">2. Máquinas y Herramientas (Caps. 15 y 16)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'guardasProteccion', label: 'Guardas y Resguardos de Seguridad', icon: '🛡️', desc: 'Protecciones físicas sobre partes móviles y poleas' },
                  { id: 'parosEmergencia', label: 'Paros de Emergencia Operativos', icon: '🛑', desc: 'Pulsadores de parada rápida accesibles en áreas operativas' },
                  { id: 'mantenimientoPreventivo', label: 'Mantenimiento Preventivo Registrado', icon: '🔧', desc: 'Programa de mantenimiento periódico activo' },
                  { id: 'hojasSeguridad', label: 'Instructivos / Hojas de Seguridad', icon: '📋', desc: 'Hojas de seguridad expuestas y legibles en máquinas' }
                ].map((item) => {
                  const checked = !!(formData.instalaciones as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('instalaciones', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-cyan-500 bg-cyan-50/40 dark:bg-cyan-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#0891b2' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grupo 3: Gas */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">3. Gas y Aparatos a Presión</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'gasHabilitacion', label: 'Instalación de Gas Aprobada', icon: '🔥', desc: 'Instalaciones habilitadas por distribuidora o matriculado' },
                  { id: 'gasValvulas', label: 'Válvulas de Corte Rápido y Acceso', icon: '🔑', desc: 'Llaves de corte claramente identificadas' },
                  { id: 'gasDetector', label: 'Detectores de Fugas / CO', icon: '🔔', desc: 'Equipos activos de detección de monóxido o gas' },
                  { id: 'gasEnargas', label: 'Aparatos a Presión s/Norma (Compresores)', icon: '🎈', desc: 'Compresores y calderas habilitados con pruebas hidráulicas' }
                ].map((item) => {
                  const checked = !!(formData.instalaciones as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('instalaciones', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-cyan-500 bg-cyan-50/40 dark:bg-cyan-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#0891b2' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <AdjuntosSection
              adjuntos={formData.instalaciones.adjuntos || []}
              onAdd={(b64) => addAdjunto('instalaciones', b64)}
              onRemove={(i) => removeAdjunto('instalaciones', i)}
              accentColor="#0891b2" />
          </div>
        }

        {/* ═══ ORDEN Y SEÑALIZACIÓN TAB ═══ */}
        {activeTab === 'orden' &&
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-4 mb-8 pb-4 border-b border-slate-200 dark:border-slate-700">
              <div className="w-11 h-11 bg-gradient-to-br from-indigo-600 to-indigo-700 rounded-xl flex items-center justify-center shadow-[0_4px_15px_rgba(79,70,229,0.3)]">
                  <ShieldCheck size={22} color="#fff" />
              </div>
              <div>
                  <h2 className="m-0 text-xl font-extrabold text-[var(--color-text,#0f172a)]">Orden, Limpieza y Señalización</h2>
                  <p className="m-0 text-sm text-[var(--color-text-muted,#475569)]">Condiciones generales de los ambientes laborales (IRAM 10005)</p>
              </div>
            </div>

            {/* Grupo 1: Orden */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">1. Orden y Circulación</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'pasajesLibres', label: 'Pasajes y Vías de Circulación Libres', icon: '🚪', desc: 'Pasillos libres de obstáculos con ancho reglamentario' },
                  { id: 'almacenamientoDelimitado', label: 'Estiba y Almacenamiento Delimitados', icon: '📦', desc: 'Sectores de almacenamiento demarcados en piso' },
                  { id: 'gestionResiduos', label: 'Gestión y Clasificación de Residuos', icon: '🗑️', desc: 'Contenedores rotulados y sector de disposición transitoria' }
                ].map((item) => {
                  const checked = !!(formData.orden as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('orden', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#4f46e5' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grupo 2: Señalización */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">2. Señalización (IRAM 10005)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'iram10005', label: 'Cartelería s/Norma IRAM 10005', icon: '🚸', desc: 'Señales de advertencia, obligación y prohibición colocadas' },
                  { id: 'senalizacionEscape', label: 'Vías de Escape y Salidas Demarcadas', icon: '🏃', desc: 'Señalamiento fotoluminiscente y flechas de salida de emergencia' },
                  { id: 'zonasPeligrosas', label: 'Zonas de Peligro Demarcadas en Piso', icon: '⚠️', desc: 'Pintura de seguridad (amarilla/negra) en obstáculos o desniveles' }
                ].map((item) => {
                  const checked = !!(formData.orden as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('orden', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#4f46e5' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grupo 3: Primeros auxilios */}
            <div className="flex flex-col gap-4">
              <p className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">3. Servicios y Primeros Auxilios</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { id: 'vestuarios', label: 'Baños y Vestuarios Adecuados', icon: '🚿', desc: 'Sanitarios higiénicos con capacidad según dotación' },
                  { id: 'comedor', label: 'Comedor Habilitado y Aislado', icon: '🍽️', desc: 'Espacio limpio para refrigerio del personal' },
                  { id: 'botiquinCompleto', label: 'Botiquín de Primeros Auxilios Equipado', icon: '🏥', desc: 'Insumos básicos de curación completos y vigentes' }
                ].map((item) => {
                  const checked = !!(formData.orden as any)[item.id];
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleChange('orden', item.id, !checked)}
                      className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all cursor-pointer select-none shadow-sm hover:shadow-md ${
                        checked 
                          ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20' 
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-2xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-extrabold text-[var(--color-text,#0f172a)] m-0 leading-tight">
                          {item.label}
                        </p>
                        <p className="text-xs text-[var(--color-text-muted,#475569)] m-0 mt-1 leading-normal font-medium">
                          {item.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-center pt-0.5">
                        {checked ? (
                          <div 
                            className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-black shadow-sm"
                            style={{ backgroundColor: '#4f46e5' }}
                          >
                            ✓
                          </div>
                        ) : (
                          <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-transparent" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Datos específicos */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">Cantidad de Sanitarios / Duchas</label>
                <input
                  type="text"
                  value={formData.orden.sanitariosCantidad}
                  onChange={(e) => handleChange('orden', 'sanitariosCantidad', e.target.value)}
                  className="input-professional"
                  placeholder="Ej: 3 inodoros, 2 duchas"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">Responsable Primeros Auxilios</label>
                <input
                  type="text"
                  value={formData.orden.responsablePrimerosAuxilios}
                  onChange={(e) => handleChange('orden', 'responsablePrimerosAuxilios', e.target.value)}
                  className="input-professional"
                  placeholder="Nombre o puesto del encargado"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="block text-sm font-extrabold text-[var(--color-text,#0f172a)] mb-1">Distancia a Centro Asistencial (km)</label>
                <input
                  type="text"
                  value={formData.orden.distanciaCentroAsistencial}
                  onChange={(e) => handleChange('orden', 'distanciaCentroAsistencial', e.target.value)}
                  className="input-professional"
                  placeholder="Ej: 2.5"
                />
              </div>
            </div>

            <AdjuntosSection
              adjuntos={formData.orden.adjuntos || []}
              onAdd={(b64) => addAdjunto('orden', b64)}
              onRemove={(i) => removeAdjunto('orden', i)}
              accentColor="#4f46e5" />
          </div>
        }

        {/* ═══ Navigation & Action Buttons ═══ */}
        <div className="flex flex-wrap justify-center items-center gap-4 mt-8 pt-6 border-t border-slate-200 dark:border-slate-700">
          <button
            onClick={(e) => {
              e.preventDefault();
              const idx = TABS.findIndex(t => t.id === activeTab);
              if (idx > 0) setActiveTab(TABS[idx - 1].id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            disabled={TABS.findIndex(t => t.id === activeTab) === 0}
            className="px-6 py-2.5 rounded-xl text-sm font-extrabold transition-all border-none flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-slate-900/10"
            style={{ 
              backgroundColor: '#1e293b', 
              color: '#ffffff',
              border: 'none',
              minHeight: '44px'
            }}
            onMouseEnter={(e) => {
              if (!e.currentTarget.disabled) {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.backgroundColor = '#0f172a';
              }
            }}
            onMouseLeave={(e) => {
              if (!e.currentTarget.disabled) {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.backgroundColor = '#1e293b';
              }
            }}
          >
            <ArrowLeft size={16} style={{ color: '#ffffff' }} /> Atrás
          </button>
          
          {activeTab !== 'firmas' ? (
            <button
              onClick={(e) => {
                e.preventDefault();
                const idx = TABS.findIndex(t => t.id === activeTab);
                if (idx < TABS.length - 1) setActiveTab(TABS[idx + 1].id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-6 py-2.5 rounded-xl text-sm font-extrabold transition-all border-none flex items-center gap-2 cursor-pointer shadow-lg shadow-blue-500/20"
              style={{ 
                backgroundColor: '#3b82f6', 
                color: '#ffffff',
                border: 'none',
                minHeight: '44px'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.backgroundColor = '#2563eb';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.backgroundColor = '#3b82f6';
              }}
            >
              Siguiente <ArrowLeft size={16} className="rotate-180" style={{ color: '#ffffff' }} />
            </button>
          ) : (
            <>
              <button
                onClick={(e) => {
                  e.preventDefault();
                  setPreviewModalOpen(true);
                }}
                className="px-6 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all text-white border-none cursor-pointer shadow-lg shadow-sky-500/20"
                style={{ 
                  backgroundColor: '#0284c7', 
                  color: '#ffffff',
                  border: 'none',
                  minHeight: '44px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.backgroundColor = '#0369a1';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.backgroundColor = '#0284c7';
                }}
              >
                <Eye size={18} style={{ color: '#ffffff' }} /> PREVIA A4
              </button>

              <button
                onClick={(e) => {
                  e.preventDefault();
                  handleGeneratePDF();
                }}
                className="px-6 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all text-white border-none cursor-pointer shadow-lg shadow-orange-500/20"
                style={{ 
                  backgroundColor: '#f97316',
                  color: '#ffffff',
                  border: 'none',
                  minHeight: '44px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.backgroundColor = '#ea580c';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.backgroundColor = '#f97316';
                }}
              >
                <Printer size={18} style={{ color: '#ffffff' }} /> IMPRIMIR PDF
              </button>

              <button
                onClick={(e) => {
                  e.preventDefault();
                  requirePro(handleSave);
                }}
                className="px-6 py-2.5 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all text-white border-none cursor-pointer shadow-lg shadow-emerald-500/20"
                style={{ 
                  backgroundColor: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  minHeight: '44px'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.backgroundColor = '#059669';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.backgroundColor = '#10b981';
                }}
              >
                <Save size={18} style={{ color: '#ffffff' }} /> GUARDAR LEGAJO
              </button>
            </>
          )}
        </div>

      </div>


      {/* Contenedor Offscreen para Generar/Imprimir PDF */}
      <div className="absolute left-0 opacity-[0.001] top-[-9999px] pointer-events-none">
        <LegajoPdf
          data={{ ...formData, professionalName: currentUser?.displayName || 'Profesional H&S' }}
          customId="legajo-form-print"
        />
      </div>

      {/* Modal de Previsualización A4 Realista */}
      {previewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-700/80 bg-slate-800/90 select-none">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-500/20 text-blue-400 rounded-xl flex-shrink-0">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate">
                    Vista Previa A4 • Legajo Técnico de Obra / Establecimiento
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                    {formData.empresa?.razonSocial || 'Establecimiento'} • Dec. 351/79 & Ley 19.587
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
                {/* Controles de Zoom */}
                <div className="flex items-center gap-1 bg-slate-700/60 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(z => Math.max(0.35, z - 0.1))}
                    className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-600 transition-colors"
                    title="Reducir Zoom"
                  >
                    <ZoomOut size={15} />
                  </button>
                  <span className="text-[11px] font-bold px-1.5 min-w-[38px] text-center text-slate-200">
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                    className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-600 transition-colors"
                    title="Aumentar Zoom"
                  >
                    <ZoomIn size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1)}
                    className="p-1 rounded text-slate-300 hover:text-white hover:bg-slate-600 transition-colors"
                    title="Restablecer Zoom"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => requirePro(() => printElementAsDocument('legajo-form-preview-modal', `Legajo_Tecnico_${formData.empresa?.razonSocial || 'Obra'}`))}
                    className="flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-bold text-slate-950 bg-gradient-to-r from-blue-400 to-indigo-500 hover:from-blue-500 hover:to-indigo-600 rounded-xl shadow-lg shadow-blue-500/20 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Printer size={15} /> <span className="hidden sm:inline">Imprimir / </span>Guardar PDF
                  </button>
                  <button
                    onClick={() => setPreviewModalOpen(false)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-2 sm:p-6 bg-slate-950/70 flex justify-center items-start">
              <div 
                style={{
                  zoom: previewZoom,
                  transformOrigin: 'top center'
                }}
                className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300"
              >
                <LegajoPdf
                  data={{ ...formData, professionalName: currentUser?.displayName || 'Profesional H&S' }}
                  customId="legajo-form-preview-modal"
                />
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-700/80 bg-slate-800/90 flex items-center justify-between text-xs text-slate-400">
              <span className="truncate">8 Capítulos Técnicos Reglamentarios • Dec. 351/79 & Dec. 911/96</span>
              <button
                onClick={() => setPreviewModalOpen(false)}
                className="px-3 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      </main>
    </div>
  </>);
}