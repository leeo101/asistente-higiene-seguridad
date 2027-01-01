import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Truck, ArrowLeft, Save, Eye, Printer, Share2, CheckCircle2,
  AlertOctagon, AlertTriangle, User, Calendar, Clock, Gauge,
  Shield, MapPin, Pencil, Award, Check, X, ShieldAlert, Sparkles
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormDocument,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import ForkliftInspectionPdf from '../components/ForkliftInspectionPdf';
import ShareModal from '../components/ShareModal';
import {
  ForkliftVehicle,
  ForkliftDriver,
  ForkliftDailyCheck,
  DAILY_INSPECTION_ITEMS,
  DEFAULT_FORKLIFT_VEHICLES,
  DEFAULT_FORKLIFT_DRIVERS,
  validateForkliftDriverEligibility,
  validateForkliftVehicleReadiness
} from '../data/forkliftSrt960Data';

export default function ForkliftDailyCheckForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const { requirePro } = usePaywall();

  useDocumentTitle('Checklist Pre-operacional de Autoelevador - Res. SRT 960/15');

  // Estados de datos maestros
  const [vehicles, setVehicles] = useState<ForkliftVehicle[]>([]);
  const [drivers, setDrivers] = useState<ForkliftDriver[]>([]);
  const [isMobile, setIsMobile] = useState(false);

  // Estados del formulario de check
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [shift, setShift] = useState<'manana' | 'tarde' | 'noche'>('manana');
  const [startHours, setStartHours] = useState<number>(0);
  const [sectorLocation, setSectorLocation] = useState('');
  const [observations, setObservations] = useState('');
  const [sgcCode, setSgcCode] = useState('HHPG-01-02');
  const [sgcProcedure, setSgcProcedure] = useState('Procedimiento de Gestión 01');
  const [sgcRevision, setSgcRevision] = useState('00');
  const [responses, setResponses] = useState<{ [itemId: string]: 'conforme' | 'no_conforme' | 'no_aplica' }>({});

  // Firmas y autorizaciones
  const [showSignatures, setShowSignatures] = useState({
    driver: true,
    supervisor: true,
    professional: true
  });
  const [driverSignature, setDriverSignature] = useState<string | null>(null);
  const [supervisorSignature, setSupervisorSignature] = useState<string | null>(null);
  const [professionalSignature, setProfessionalSignature] = useState<string | null>(null);
  const [professionalStamp, setProfessionalStamp] = useState<string | null>(null);
  const [professionalName, setProfessionalName] = useState('');
  const [professionalLicense, setProfessionalLicense] = useState('');
  const [professionalRole, setProfessionalRole] = useState('Profesional de Higiene y Seguridad');

  // Modales
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  // Responsive listener
  useEffect(() => {
    const checkResize = () => setIsMobile(window.innerWidth < 768);
    checkResize();
    window.addEventListener('resize', checkResize);
    return () => window.removeEventListener('resize', checkResize);
  }, []);

  // Carga inicial de datos maestros y firmas
  useEffect(() => {
    const rawV = safeGetLocalStorage<ForkliftVehicle[]>('forklift_vehicles_db', DEFAULT_FORKLIFT_VEHICLES);
    const rawD = safeGetLocalStorage<ForkliftDriver[]>('forklift_drivers_db', DEFAULT_FORKLIFT_DRIVERS);
    setVehicles(rawV);
    setDrivers(rawD);

    // Seleccionar vehículo inicial (si vino por location state o el primero)
    const passedVehId = location.state?.vehicleId;
    const targetVeh = rawV.find(v => v.id === passedVehId) || rawV[0];
    if (targetVeh) {
      setSelectedVehicleId(targetVeh.id);
      setStartHours(targetVeh.currentHours || 100);
      setSectorLocation(targetVeh.sectorLocation || 'Depósito Central');
    }

    if (rawD.length > 0) {
      setSelectedDriverId(rawD[0].id);
    }

    // Inicializar respuestas en 'conforme' por defecto
    const initialResponses: { [key: string]: 'conforme' } = {};
    DAILY_INSPECTION_ITEMS.forEach(item => {
      initialResponses[item.id] = 'conforme';
    });
    setResponses(initialResponses);

    // Cargar perfil profesional (safeGetLocalStorage ya devuelve objeto parseado)
    const savedData = safeGetLocalStorage<any>('personalData', null);
    const savedSigData =
      safeGetLocalStorage<any>('signatureStampData', null) ||
      safeGetLocalStorage<any>('signature_stamp_data', null);
    const legacySig =
      localStorage.getItem('capturedSignature') ||
      localStorage.getItem('digital_signature') ||
      null;

    let sig: string | null = legacySig;
    let stp: string | null = null;
    if (savedSigData) {
      if (typeof savedSigData === 'string') {
        if (savedSigData.startsWith('data:')) sig = savedSigData;
      } else if (typeof savedSigData === 'object') {
        sig = savedSigData.signature || sig;
        stp = savedSigData.stamp || null;
      }
    }

    if (savedData && typeof savedData === 'object') {
      const userProf = savedData.profession || savedData.profesion || '';
      const defaultRole =
        userProf && userProf.trim() !== '' && userProf !== 'Técnico' && userProf !== 'PROFESIONAL'
          ? userProf.trim()
          : 'Técnico Universitario en Higiene y Seguridad Laboral';

      setProfessionalName(savedData.name || savedData.fullName || '');
      setProfessionalLicense(savedData.license || savedData.matricula || '');
      setProfessionalRole(defaultRole);
    }
    setProfessionalSignature(sig);
    setProfessionalStamp(stp);
  }, [location.state]);

  // Selección de vehículo actual
  const currentVehicle = useMemo(() => {
    return vehicles.find(v => v.id === selectedVehicleId) || vehicles[0];
  }, [vehicles, selectedVehicleId]);

  // Selección de conductor actual
  const currentDriver = useMemo(() => {
    return drivers.find(d => d.id === selectedDriverId) || drivers[0];
  }, [drivers, selectedDriverId]);

  const driverEligibility = useMemo(
    () => (currentDriver ? validateForkliftDriverEligibility(currentDriver) : null),
    [currentDriver]
  );

  const vehicleReadiness = useMemo(
    () => (currentVehicle ? validateForkliftVehicleReadiness(currentVehicle) : null),
    [currentVehicle]
  );

  // Validación cruzada de vencimiento del extintor respecto a la fecha del checklist
  const isExtinguisherExpired = useMemo(() => {
    const exp = currentVehicle?.fireExtinguisherExpiry?.slice(0, 10);
    const refDate = (date || new Date().toISOString().split('T')[0]).slice(0, 10);
    return Boolean(exp && exp < refDate);
  }, [currentVehicle?.fireExtinguisherExpiry, date]);

  const formatDateArLocal = (iso?: string) => {
    if (!iso) return '—';
    const raw = String(iso).slice(0, 10);
    const parts = raw.split('-');
    return parts.length === 3 && parts[0].length === 4 ? `${parts[2]}/${parts[1]}/${parts[0]}` : raw;
  };

  // Si el extintor asignado está vencido, forzar automáticamente ítem 12 (matafuego) a NO CONFORME
  useEffect(() => {
    if (isExtinguisherExpired) {
      setResponses(prev =>
        prev.matafuego === 'no_conforme' ? prev : { ...prev, matafuego: 'no_conforme' }
      );
    }
  }, [isExtinguisherExpired, currentVehicle?.id]);

  // Detección de fallas críticas y cálculo de KPIs
  const kpis = useMemo(() => {
    let conformities = 0;
    let nonConformities = 0;
    let naCount = 0;
    let hasCriticalFailure = false;
    const criticalFailures: string[] = [];

    DAILY_INSPECTION_ITEMS.forEach(item => {
      const rawState = responses[item.id] || 'conforme';
      const state = item.id === 'matafuego' && isExtinguisherExpired ? 'no_conforme' : rawState;
      if (state === 'conforme') conformities++;
      else if (state === 'no_conforme') {
        nonConformities++;
        if (item.isCritical) {
          hasCriticalFailure = true;
          criticalFailures.push(item.title);
        }
      } else {
        naCount++;
      }
    });

    const evaluated = conformities + nonConformities;
    const complianceRate = evaluated > 0 ? Math.round((conformities / evaluated) * 100) : 100;

    return {
      conformities,
      nonConformities,
      naCount,
      hasCriticalFailure,
      criticalFailures,
      complianceRate
    };
  }, [responses, isExtinguisherExpired]);

  // Cambio de respuesta para un ítem
  const handleItemChange = (itemId: string, status: 'conforme' | 'no_conforme' | 'no_aplica') => {
    if (itemId === 'matafuego' && status !== 'no_conforme' && isExtinguisherExpired) {
      toast.error(
        `BLOQUEO ART. 6: El extintor (${currentVehicle?.fireExtinguisherNumber || 'asignado'}) venció el ${formatDateArLocal(currentVehicle?.fireExtinguisherExpiry)}. Regularice el vencimiento en la ficha del equipo antes de marcar CONFORME.`,
        { duration: 5500 }
      );
      return;
    }
    setResponses(prev => ({ ...prev, [itemId]: status }));
  };

  // Marcar todos conformes con 1 clic
  const handleMarkAllConforme = () => {
    const allConforme: { [key: string]: 'conforme' | 'no_conforme' } = {};
    DAILY_INSPECTION_ITEMS.forEach(item => {
      allConforme[item.id] = item.id === 'matafuego' && isExtinguisherExpired ? 'no_conforme' : 'conforme';
    });
    setResponses(allConforme);
    if (isExtinguisherExpired) {
      toast.error(
        `Se marcaron los demás ítems como CONFORME, pero el ítem 12 (Matafuego) permanece NO CONFORME por extintor vencido el ${formatDateArLocal(currentVehicle?.fireExtinguisherExpiry)}.`,
        { duration: 5500 }
      );
    } else {
      toast.success('Todos los puntos de control marcados como CONFORME');
    }
  };

  // Guardar check preoperacional
  const handleSave = () => {
    if (!currentVehicle) {
      toast.error('Seleccione un autoelevador válido');
      return;
    }
    if (!currentDriver) {
      toast.error('Seleccione un conductor habilitado');
      return;
    }
    if (driverEligibility && !driverEligibility.eligible) {
      toast.error(`BLOQUEO RES. SRT 960/15: ${driverEligibility.reasons[0]}`, { duration: 6000 });
      return;
    }
    if (Number(startHours) < (currentVehicle.currentHours || 0)) {
      toast.error(
        `El horómetro ingresado (${startHours} hs) no puede ser menor al último registrado (${currentVehicle.currentHours} hs).`
      );
      return;
    }

    const checkResult = kpis.hasCriticalFailure 
      ? 'bloqueado_fuera_de_servicio' 
      : kpis.nonConformities > 0 
        ? 'aprobado_con_observacion' 
        : 'aprobado';

    const newCheck: ForkliftDailyCheck = {
      id: `check-${Date.now()}`,
      companyId: activeCompany?.id,
      vehicleId: currentVehicle.id,
      vehicleCode: currentVehicle.internalCode,
      driverId: currentDriver.id,
      driverName: currentDriver.fullName,
      driverCuil: currentDriver.cuil,
      date: date || new Date().toISOString().split('T')[0],
      shift: shift,
      startHours: Number(startHours) || currentVehicle.currentHours || 0,
      responses: responses,
      observations: observations,
      hasCriticalFailure: kpis.hasCriticalFailure,
      result: checkResult,
      driverSignatureName: currentDriver.fullName,
      driverSignature: driverSignature || undefined,
      supervisorSignatureName: professionalName || 'Supervisor / Higiene y Seguridad',
      supervisorSignature: supervisorSignature || professionalSignature || undefined,
      resolved: !kpis.hasCriticalFailure,
      createdAt: new Date().toISOString()
    };

    // 1. Guardar en checklist db y sincronizar
    const savedChecks = safeGetLocalStorage<ForkliftDailyCheck[]>('forklift_daily_checks_db', []);
    const updatedChecks = [newCheck, ...savedChecks];
    localStorage.setItem('forklift_daily_checks_db', JSON.stringify(updatedChecks));
    syncCollection('forklift_daily_checks_db', updatedChecks);

    // 2. Si hay falla crítica, inmovilizar el autoelevador en el padrón inmediatamente (Art. 6)
    const savedVehicles = safeGetLocalStorage<ForkliftVehicle[]>('forklift_vehicles_db', vehicles);
    const updatedVehicles = savedVehicles.map(v => {
      if (v.id === currentVehicle.id) {
        return {
          ...v,
          currentHours: Number(startHours) || v.currentHours,
          status: kpis.hasCriticalFailure ? ('fuera_de_servicio' as const) : v.status
        };
      }
      return v;
    });
    localStorage.setItem('forklift_vehicles_db', JSON.stringify(updatedVehicles));
    syncCollection('forklift_vehicles_db', updatedVehicles);

    if (kpis.hasCriticalFailure) {
      toast.error(
        '¡EQUIPO BLOQUEADO! Detección de no conformidad en ítem crítico. Inmovilizado según Res. SRT 960/15 Art. 6.',
        { duration: 6000 }
      );
    } else {
      toast.success('Checklist pre-operacional guardado exitosamente.');
    }

    navigate('/autoelevadores');
  };

  // Impresión directa
  const handleDirectPrint = async () => {
    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión de planilla oficial...');
    try {
      await new Promise(r => setTimeout(r, 400));
      const targetId = document.getElementById('pdf-sheet-forklift') ? 'pdf-sheet-forklift' : 'pdf-content-forklift';
      const element = document.getElementById(targetId);
      if (!element) throw new Error('Elemento de impresión no encontrado');
      await printElementAsDocument(targetId, `Checklist_${currentVehicle?.internalCode || 'AE'}_${date}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[ForkliftCheckForm] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  // Objeto preparado para renderizar en PDF
  const pdfPayload = useMemo(() => ({
    id: `CHK-${Date.now()}`,
    vehicleCode: currentVehicle?.internalCode || 'AE-01',
    driverName: currentDriver?.fullName || 'Conductor',
    driverCuil: currentDriver?.cuil || '',
    date: date,
    shift: shift,
    startHours: startHours,
    sectorLocation: sectorLocation,
    responses: responses,
    observations: observations,
    hasCriticalFailure: kpis.hasCriticalFailure,
    complianceRate: kpis.complianceRate,
    showSignatures: showSignatures,
    driverSignature: driverSignature,
    supervisorSignature: supervisorSignature,
    supervisorName: 'Supervisión de Turno',
    professionalSignature: professionalSignature,
    professionalStamp: professionalStamp,
    professionalName: professionalName,
    professionalLicense: professionalLicense,
    professionalRole: professionalRole,
    companyName: activeCompany?.name,
    sgcCode,
    sgcProcedure,
    sgcRevision
  }), [
    currentVehicle, currentDriver, date, shift, startHours, sectorLocation,
    responses, observations, kpis, showSignatures, driverSignature,
    supervisorSignature, professionalSignature, professionalStamp,
    professionalName, professionalLicense, professionalRole, activeCompany,
    sgcCode, sgcProcedure, sgcRevision
  ]);

  return (
    <>
      <ModuleFormLayout>
        <ModuleFormToolbar
          title="Checklist Pre-operacional Diario"
          subtitle="Verificación obligatoria previa al turno de trabajo — Resolución S.R.T. N° 960/15 Art. 6"
          icon={<Truck size={20} className="text-amber-500" />}
          onBack={() => navigate('/autoelevadores')}
        />

        <ModuleFormDocument>
          {/* Alerta de bloqueo preventivo inmediato si existe falla crítica */}
          {kpis.hasCriticalFailure && (
            <div className="mb-5 p-4 rounded-lg bg-red-500/10 border border-red-500/50 border-l-4 border-l-red-600 text-[var(--color-text)] flex items-start gap-3">
              <AlertOctagon size={20} className="text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-mono font-bold text-xs uppercase tracking-wider text-red-600 dark:text-red-400 m-0">
                  INMOVILIZACIÓN OBLIGATORIA DEL EQUIPO (ART. 6 RES. SRT 960/15)
                </h4>
                <p className="text-xs mt-1 text-[var(--color-text)] leading-relaxed m-0">
                  Se detectó no conformidad en componente crítico: <strong>{kpis.criticalFailures.join(', ')}</strong>.
                  El autoelevador no puede ser operado hasta su intervención y liberación por servicio técnico habilitado.
                </p>
              </div>
            </div>
          )}

          {/* Sección 1: Selección de Equipo, Conductor y Turno */}
          <ModuleFormSection title="Codificación Documental (SGC) y Datos del Turno" icon={<Calendar size={18} />}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3 p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Código SGC del Registro
                </label>
                <input
                  type="text"
                  value={sgcCode}
                  onChange={(e) => setSgcCode(e.target.value.toUpperCase())}
                  placeholder="Ej: HHPG-01-02"
                  className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono font-bold text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Procedimiento Asociado
                </label>
                <input
                  type="text"
                  value={sgcProcedure}
                  onChange={(e) => setSgcProcedure(e.target.value)}
                  placeholder="Procedimiento de Gestión 01"
                  className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Revisión / Versión (Rev.)
                </label>
                <input
                  type="text"
                  value={sgcRevision}
                  onChange={(e) => setSgcRevision(e.target.value)}
                  placeholder="00"
                  className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono font-bold text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[var(--color-background)] p-4 rounded-lg border border-[var(--color-border)]">
              {/* Autoelevador */}
              <div>
                <label className="flex items-center gap-1.5 mb-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <Truck size={13} className="opacity-75" /> Autoelevador *
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => {
                    setSelectedVehicleId(e.target.value);
                    const v = vehicles.find(x => x.id === e.target.value);
                    if (v) {
                      setStartHours(v.currentHours || 100);
                      setSectorLocation(v.sectorLocation || 'Depósito Central');
                    }
                  }}
                  style={{ marginBottom: 0 }}
                  className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-semibold text-xs text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                >
                  {vehicles.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.internalCode} — {v.brand} {v.model} ({v.capacityKg} kg)
                    </option>
                  ))}
                </select>
                {currentVehicle && (
                  <p className="font-mono text-[11px] text-[var(--color-text-muted)] mt-1.5">
                    Horómetro: <strong>{currentVehicle.currentHours} hs</strong> · {currentVehicle.sectorLocation}
                  </p>
                )}
              </div>

              {/* Conductor Habilitado */}
              <div>
                <label className="flex items-center gap-1.5 mb-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <User size={13} className="opacity-75" /> Conductor Habilitado *
                </label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  style={{ marginBottom: 0 }}
                  className="w-full p-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-semibold text-xs text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                >
                  {drivers.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} (DNI {d.dni})
                    </option>
                  ))}
                </select>
                {currentDriver && (
                  <p className="font-mono text-[11px] text-[var(--color-text-muted)] mt-1.5">
                    CUIL {currentDriver.cuil} · Carnet: <span className="text-[#16A34A] font-bold">{currentDriver.licenseNumber}</span>
                  </p>
                )}
              </div>

              {/* Turno, Fecha y Horómetro */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    style={{ marginBottom: 0 }}
                    className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>
                <div>
                  <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Turno
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as any)}
                    style={{ marginBottom: 0 }}
                    className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  >
                    <option value="manana">Mañana</option>
                    <option value="tarde">Tarde</option>
                    <option value="noche">Noche</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="flex items-center gap-1 mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <Gauge size={12} className="opacity-75" /> Horómetro Inicio de Turno (hs)
                  </label>
                  <input
                    type="number"
                    value={startHours}
                    onChange={(e) => setStartHours(Number(e.target.value))}
                    style={{ marginBottom: 0 }}
                    className="w-full p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-mono font-bold text-[var(--color-text)] focus:border-[#F59E0B] outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Alertas en vivo de Habilitación del Conductor (Art. 4) y Estado del Equipo (Art. 6) */}
            {driverEligibility && !driverEligibility.eligible && (
              <div className="mt-4 p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border-2 border-red-400 dark:border-red-700 text-red-900 dark:text-red-200 space-y-1">
                <div className="text-xs font-black uppercase flex items-center gap-2">
                  <AlertOctagon size={16} className="shrink-0" /> BLOQUEO ART. 4 RES. SRT 960/15 — CONDUCTOR NO HABILITADO
                </div>
                <ul className="m-0 pl-5 list-disc text-xs font-semibold space-y-0.5">
                  {driverEligibility.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {vehicleReadiness && vehicleReadiness.alerts.length > 0 && (
              <div className="mt-3 p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 space-y-1">
                <div className="text-xs font-black uppercase flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" /> Alertas técnicas del equipo seleccionado
                </div>
                <ul className="m-0 pl-5 list-disc text-xs font-semibold space-y-0.5">
                  {vehicleReadiness.alerts.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </ModuleFormSection>

          {/* Sección 2: Checklist Pre-operacional Táctil */}
          <ModuleFormSection 
            title="Puntos de Control Técnico (Res. SRT 960/15)" 
            icon={<CheckCircle2 size={18} />}
          >
            {/* Barra de estado y acción rápida */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg mb-4">
              <div className="flex items-center gap-3">
                <div className="px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] border border-[#F59E0B] text-[#D97706] dark:text-[#F59E0B] font-mono font-extrabold text-sm">
                  {kpis.complianceRate}%
                </div>
                <div>
                  <span className="text-xs font-bold text-[var(--color-text)] block">
                    Cumplimiento del Checklist: {kpis.conformities} Conformes de {DAILY_INSPECTION_ITEMS.length}
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)] font-medium">
                    {kpis.nonConformities > 0 
                      ? `${kpis.nonConformities} desvío(s) detectado(s)` 
                      : 'Todos los ítems verificados conformes'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleMarkAllConforme}
                style={{ boxShadow: 'none' }}
                className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#16A34A] text-[var(--color-text)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Check size={14} className="text-[#16A34A]" />
                Marcar Todos Conformes
              </button>
            </div>

            {/* Listado de ítems responsive */}
            <div className="space-y-3">
              {DAILY_INSPECTION_ITEMS.map((item, idx) => {
                const status = responses[item.id] || 'conforme';
                const isFail = status === 'no_conforme';
                const isNa = status === 'no_aplica';

                return (
                  <div
                    key={item.id}
                    style={{
                      borderLeft: `3px solid ${isFail ? '#dc2626' : isNa ? '#64748b' : '#16A34A'}`
                    }}
                    className={`p-3.5 rounded-lg border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isFail
                        ? 'border-red-500/40 bg-red-500/5'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)]'
                    }`}
                  >
                    <div className="space-y-1 flex-1 pr-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-[var(--color-text-muted)] font-mono">#{String(idx + 1).padStart(2, '0')}</span>
                        <span className="font-bold text-sm text-[var(--color-text)] leading-tight">
                          {item.title}
                        </span>
                        {item.isCritical && (
                          <span className="px-2 py-0.5 rounded font-mono text-[9px] font-extrabold uppercase tracking-wider bg-red-600 text-white border border-red-700">
                            Crítico (Art. 6)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--color-text-muted)] leading-snug m-0">
                        {item.description}
                      </p>
                      {item.id === 'matafuego' && isExtinguisherExpired && (
                        <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600/10 border border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-bold">
                          <AlertOctagon size={13} className="shrink-0" />
                          Extintor {currentVehicle?.fireExtinguisherNumber || ''} vencido el {formatDateArLocal(currentVehicle?.fireExtinguisherExpiry)} — Bloqueo automático Art. 6 (no se puede liberar al 100%).
                        </div>
                      )}
                    </div>

                    {/* Segmented selector responsive */}
                    <div className="grid grid-cols-3 sm:flex w-full sm:w-auto bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-1 gap-1 h-fit shrink-0">
                      <button
                        type="button"
                        onClick={() => handleItemChange(item.id, 'conforme')}
                        style={{ boxShadow: 'none', margin: 0 }}
                        className={`flex-1 sm:flex-initial py-1.5 px-2.5 text-center text-[11px] font-bold rounded border cursor-pointer uppercase transition-colors whitespace-nowrap flex items-center justify-center ${
                          status === 'conforme'
                            ? 'bg-[#16A34A] text-white border-[#16A34A]'
                            : 'bg-transparent text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text)]'
                        }`}
                      >
                        ✓ Conforme
                      </button>
                      <button
                        type="button"
                        onClick={() => handleItemChange(item.id, 'no_conforme')}
                        style={{ boxShadow: 'none', margin: 0 }}
                        className={`flex-1 sm:flex-initial py-1.5 px-2.5 text-center text-[11px] font-bold rounded border cursor-pointer uppercase transition-colors whitespace-nowrap flex items-center justify-center ${
                          status === 'no_conforme'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-transparent text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text)]'
                        }`}
                      >
                        ✗ Desvío
                      </button>
                      <button
                        type="button"
                        onClick={() => handleItemChange(item.id, 'no_aplica')}
                        style={{ boxShadow: 'none', margin: 0 }}
                        className={`flex-1 sm:flex-initial py-1.5 px-2.5 text-center text-[11px] font-bold rounded border cursor-pointer uppercase transition-colors whitespace-nowrap flex items-center justify-center ${
                          status === 'no_aplica'
                            ? 'bg-slate-600 text-white border-slate-600'
                            : 'bg-transparent text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text)]'
                        }`}
                      >
                        • N/A
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Observaciones */}
            <div className="mt-4">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                Observaciones del Turno / Evidencias o Hallazgos Detectados:
              </label>
              <textarea
                rows={3}
                placeholder="Detalle cualquier desvío, ruido anómalo, estado de mangueras, baterías o advertencias para el próximo turno..."
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                className="w-full p-3 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-white font-medium focus:ring-2 focus:ring-amber-500 outline-none"
              />
            </div>
          </ModuleFormSection>

          {/* Sección 3: Firmas y Autorizaciones Digitales (Idéntico a ATS) */}
          <ModuleFormSection title="Firmas y Autorizaciones Reglamentarias" icon={<Pencil size={18} />}>
            {/* Switches de firmas a incluir en el documento */}
            <div className="no-print mb-6 p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col gap-3 items-center">
              <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 tracking-wider">
                INCLUIR FIRMAS EN LA PLANILLA OFICIAL:
              </span>
              <div className="flex gap-2 flex-wrap justify-center">
                {[
                  { id: 'driver', label: 'Conductor Habilitado' },
                  { id: 'professional', label: professionalRole },
                  { id: 'supervisor', label: 'Supervisión / Responsable Planta' }
                ].map((sig) => {
                  const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setShowSignatures(prev => ({ ...prev, [sig.id]: !isChecked }))}
                      style={{ boxShadow: 'none' }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        isChecked
                          ? 'bg-[var(--color-surface)] text-[var(--color-text)] border-[#F59E0B]'
                          : 'bg-transparent text-[var(--color-text-muted)] border-[var(--color-border)]'
                      }`}
                    >
                      <div className={`w-3.5 h-3.5 rounded flex items-center justify-center ${
                        isChecked ? 'bg-[#F59E0B] text-[#0B0D10]' : 'border border-[var(--color-border)]'
                      }`}>
                        {isChecked && <Check size={10} className="stroke-[3]" />}
                      </div>
                      {sig.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vista previa viva del recuadro de firmas (Idéntica a ATS) */}
            <div className="mb-6">
              <PdfSignatures
                data={pdfPayload}
                compact={false}
                box1={showSignatures.driver ? {
                  title: 'CONDUCTOR HABILITADO',
                  subtitle: (currentDriver?.fullName || 'Firma de Conductor').toUpperCase(),
                  signatureUrl: driverSignature,
                  isProfessional: false
                } : null}
                box2={showSignatures.professional ? {
                  title: professionalRole.toUpperCase(),
                  subtitle: (professionalName || 'Profesional').toUpperCase(),
                  signatureUrl: professionalSignature,
                  stampUrl: professionalStamp,
                  isProfessional: true,
                  license: professionalLicense
                } : null}
                box3={showSignatures.supervisor ? {
                  title: 'SUPERVISIÓN / RESPONSABLE PLANTA',
                  subtitle: 'Aprobación de Turno',
                  signatureUrl: supervisorSignature,
                  isProfessional: false
                } : null}
              />
              <PdfBrandingFooter />
            </div>

            {/* Lienzos interactivos para firmar digitalmente */}
            <div className="no-print mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {showSignatures.driver && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <SignatureCanvas
                    label={`Firma de ${currentDriver?.fullName || 'Conductor'}`}
                    initialImage={driverSignature || undefined}
                    onSave={(sig) => setDriverSignature(sig || null)}
                    height={130}
                  />
                </div>
              )}

              {showSignatures.professional && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <SignatureCanvas
                    label={`Firma y Sello de ${professionalRole}`}
                    initialImage={professionalSignature || undefined}
                    onSave={(sig) => setProfessionalSignature(sig || null)}
                    height={130}
                  />
                </div>
              )}

              {showSignatures.supervisor && (
                <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <SignatureCanvas
                    label="Firma de Supervisión / Responsable de Turno"
                    initialImage={supervisorSignature || undefined}
                    onSave={(sig) => setSupervisorSignature(sig || null)}
                    height={130}
                  />
                </div>
              )}
            </div>
          </ModuleFormSection>
        </ModuleFormDocument>

        {/* Barra de acción inferior flotante */}
        <ModuleActionBar
          actions={[
            {
              id: 'save',
              label: isMobile ? 'GUARDAR' : 'GUARDAR REGISTRO',
              icon: <Save size={18} />,
              variant: 'primary',
              onClick: () => requirePro(handleSave)
            },
            {
              id: 'preview',
              label: isMobile ? 'PREVIA' : 'PREVISUALIZAR',
              icon: <Eye size={18} />,
              variant: 'info',
              onClick: () => setShowPreviewModal(true)
            },
            {
              id: 'print',
              label: isMobile ? 'IMPRIMIR' : 'IMPRIMIR PLANILLA',
              icon: <Printer size={18} />,
              variant: 'warning',
              onClick: () => requirePro(handleDirectPrint)
            },
            {
              id: 'share',
              label: 'COMPARTIR',
              icon: <Share2 size={18} />,
              variant: 'secondary',
              onClick: () => requirePro(() => setShowShareModal(true))
            }
          ]}
        />
      </ModuleFormLayout>

      {/* Modal de Previsualización A4 en Vivo */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-[#0B0D10]/85">
          <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#13161B] border border-[#232830] rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#13161B] select-none shrink-0 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Truck size={17} className="text-[#F59E0B] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#F8FAFC] leading-tight truncate m-0">
                    Planilla de Control Pre-operacional (Res. SRT 960/15)
                  </h2>
                  <p className="font-mono text-[11px] text-[#94A3B8] m-0 truncate">
                    Formato A4 oficial · {currentVehicle?.internalCode || 'Autoelevador'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowPreviewModal(false);
                    handleDirectPrint();
                  }}
                  style={{ margin: 0, boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                >
                  <Printer size={14} /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  style={{ margin: 0, padding: 0, width: '32px', height: '32px', boxShadow: 'none' }}
                  className="inline-flex items-center justify-center bg-[#1E242D] text-[#F8FAFC] border border-[#2D3542] rounded-md cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10]">
              <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md border border-[#232830] h-fit">
                <ForkliftInspectionPdf
                  data={pdfPayload}
                  vehicle={currentVehicle}
                  driver={currentDriver}
                  customId="preview-pdf-forklift"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor offscreen para renderizado de impresión directa oficial */}
      <div className="ats-pdf-offscreen" id="pdf-content-forklift">
        <ForkliftInspectionPdf
          data={pdfPayload}
          vehicle={currentVehicle}
          driver={currentDriver}
          customId="pdf-sheet-forklift"
        />
      </div>

      {/* Modal para Compartir */}
      <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={`Check Pre-operacional - ${currentVehicle?.internalCode || 'AE'} (${date})`}
        text={`📋 Control Pre-operacional Res. SRT 960/15\n🚜 Autoelevador: ${currentVehicle?.internalCode || ''}\n👤 Conductor: ${currentDriver?.fullName || ''}\n📅 Fecha: ${date}\n✅ Resultado: ${kpis.hasCriticalFailure ? 'BLOQUEADO' : 'APROBADO'}`}
        rawMessage={`Control Pre-operacional Res. SRT 960/15 - Autoelevador: ${currentVehicle?.internalCode} - Resultado: ${kpis.hasCriticalFailure ? 'BLOQUEADO' : 'APROBADO'}`}
        elementIdToPrint="pdf-sheet-forklift"
        fileName={`Checklist_${currentVehicle?.internalCode || 'AE'}_${date}.pdf`}
      />
    </>
  );
}
