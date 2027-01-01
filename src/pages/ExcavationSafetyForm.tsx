import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Pickaxe, ArrowLeft, Save, AlertTriangle, ShieldCheck,
  CheckCircle2, Check, Printer, Download, Eye, Share2,
  User, Calendar, MapPin, Layers, Ruler, ShieldAlert,
  Clock, X, Pencil, Award, FileText
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import ExcavationPdf from '../components/ExcavationPdf';
import ShareModal from '../components/ShareModal';
import { printElementAsDocument } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { ExcavationPermitData, ExcavationWeatherCondition, SOIL_TYPES_INFO } from '../data/excavationData';
import {
  validateExcavationPermit,
  buildExcavationPdfFileName,
  WEATHER_CONDITION_LABELS,
  isExcavationAuthorized,
} from '../utils/excavationHelpers';
import toast from 'react-hot-toast';

export default function ExcavationSafetyForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const routeLocation = useLocation();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();

  const editData = (routeLocation.state as any)?.editData as ExcavationPermitData | undefined;
  const cloneData = (routeLocation.state as any)?.cloneData as Partial<ExcavationPermitData> | undefined;
  const initialData = editData || cloneData;
  const isEditMode = Boolean(editData?.id);

  const hasActiveCompany = Boolean(activeCompany && activeCompany.id !== 'all');

  // Estados del permiso (sin precargas ficticias de geometría ni entibado)
  const [permitNumber] = useState(
    editData?.permitNumber || cloneData?.permitNumber || `EXC-${Date.now().toString().slice(-6)}`
  );
  const [date, setDate] = useState(initialData?.date || new Date().toISOString().split('T')[0]);
  const [companyName, setCompanyName] = useState(
    initialData?.companyName || (hasActiveCompany ? activeCompany?.name || '' : '')
  );
  const [cuit, setCuit] = useState(
    initialData?.cuit || (hasActiveCompany ? activeCompany?.cuit || '' : '')
  );
  const [art, setArt] = useState(
    initialData?.art || (hasActiveCompany ? activeCompany?.art || '' : '')
  );
  const [avisoObraArt, setAvisoObraArt] = useState(initialData?.avisoObraArt || '');
  const [weatherCondition, setWeatherCondition] = useState<ExcavationWeatherCondition>(
    initialData?.weatherCondition || 'seco'
  );
  const [location, setLocation] = useState(initialData?.location || '');
  const [projectOrSite, setProjectOrSite] = useState(initialData?.projectOrSite || '');
  const [depthStr, setDepthStr] = useState<string>(
    initialData?.depthMeters ? String(initialData.depthMeters) : ''
  );
  const [widthStr, setWidthStr] = useState<string>(
    initialData?.widthMeters ? String(initialData.widthMeters) : ''
  );
  const [lengthStr, setLengthStr] = useState<string>(
    initialData?.lengthMeters ? String(initialData.lengthMeters) : ''
  );
  const [soilType, setSoilType] = useState<'A' | 'B' | 'C' | ''>(initialData?.soilType || '');
  const [shoringType, setShoringType] = useState<ExcavationPermitData['shoringType']>(
    initialData?.shoringType || ''
  );

  const depthMeters = parseFloat(depthStr) || 0;
  const widthMeters = parseFloat(widthStr) || 0;
  const lengthMeters = parseFloat(lengthStr) || 0;

  // Puntos críticos de control en terreno (inician en false para verificación real - Dec. 911/96 y Res. SRT 550/11)
  const [checklist, setChecklist] = useState({
    utilitiesLocated: Boolean(initialData?.checklist?.utilitiesLocated),
    soilClassificationVerified: Boolean(initialData?.checklist?.soilClassificationVerified),
    spoilDistance1m: Boolean(initialData?.checklist?.spoilDistance1m),
    safeAccessLadders7m: Boolean(initialData?.checklist?.safeAccessLadders7m),
    machineryDistanceSafe: Boolean(initialData?.checklist?.machineryDistanceSafe),
    perimeterBarricades: Boolean(initialData?.checklist?.perimeterBarricades),
    waterControlInstalled: Boolean(initialData?.checklist?.waterControlInstalled),
    atmosphereTested: Boolean(initialData?.checklist?.atmosphereTested)
  });

  // Datos de responsables
  const [operatorName, setOperatorName] = useState(initialData?.operatorName || '');
  const [supervisorName, setSupervisorName] = useState(initialData?.supervisorName || '');
  const [competentPersonName, setCompetentPersonName] = useState(initialData?.competentPersonName || '');
  const [notes, setNotes] = useState(initialData?.notes || '');

  // Firmas táctiles / digitales
  const [operatorSig, setOperatorSig] = useState<string | null>(editData?.operatorSignature || null);
  const [supervisorSig, setSupervisorSig] = useState<string | null>(editData?.supervisorSignature || null);
  const [competentSig, setCompetentSig] = useState<string | null>(editData?.competentPersonSignature || null);

  // Perfil del profesional heredado de localStorage (igual que en ATS)
  const [professionalName, setProfessionalName] = useState('');
  const [professionalLicense, setProfessionalLicense] = useState('');
  const [professionalRole, setProfessionalRole] = useState('Profesional de Higiene y Seguridad');
  const [professionalSignature, setProfessionalSignature] = useState<string | null>(null);
  const [professionalStamp, setProfessionalStamp] = useState<string | null>(null);

  // Switches para incluir firmas en el documento oficial (Idéntico a ATS)
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    professional: true,
    supervisor: true
  });

  // Modales de impresión y compartir
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  const isDeep = depthMeters > 1.20;
  const soilInfo = soilType ? SOIL_TYPES_INFO[soilType] : null;

  // Sincronizar empresa si cambia el selector global en un permiso nuevo
  useEffect(() => {
    if (!isEditMode && activeCompany && activeCompany.id !== 'all') {
      setCompanyName((prev) => prev || activeCompany.name || '');
      setCuit((prev) => prev || activeCompany.cuit || '');
      setArt((prev) => prev || activeCompany.art || '');
    }
  }, [activeCompany, isEditMode]);

  // Carga automática del perfil profesional y sellos digitales
  useEffect(() => {
    window.scrollTo(0, 0);
    try {
      const lsPersonal = localStorage.getItem('personalData');
      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        const name = pd.name || pd.fullName || '';
        const lic = pd.license || pd.matricula || '';
        const prof = pd.profession || pd.profesion || '';

        setProfessionalName(name);
        setProfessionalLicense(lic);
        setCompetentPersonName(prev => prev || name);

        setProfessionalRole(
          prof && prof.trim() !== '' && prof !== 'Técnico' && prof !== 'PROFESIONAL'
            ? prof.trim()
            : 'Técnico Universitario en Higiene y Seguridad Laboral'
        );
      }

      // Cargar sello y firma digitalizada guardada
      const lsStamp = localStorage.getItem('signatureStampData') || localStorage.getItem('signature_stamp_data');
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        if (parsed.signature) {
          setProfessionalSignature(parsed.signature);
          setCompetentSig(prev => prev || parsed.signature);
        }
        if (parsed.stamp) setProfessionalStamp(parsed.stamp);
      } else {
        const legacySig = localStorage.getItem('capturedSignature') || localStorage.getItem('digital_signature');
        if (legacySig) {
          setProfessionalSignature(legacySig);
          setCompetentSig(prev => prev || legacySig);
        }
      }
    } catch (e) {
      console.warn('Error loading professional data:', e);
    }
  }, []);

  const checklistItems = [
    { key: 'utilitiesLocated', label: 'Interferencias subterráneas sondeadas (Gas, Luz, Agua, Telecomunicaciones)', desc: 'Planos consultados y cateos manuales preventivos antes de ingresar retroexcavadora.', law: 'Dec. 911/96 Cap. 8 (Art. 141 y ss.)' },
    { key: 'soilClassificationVerified', label: 'Clasificación de suelo y ángulo de reposo verificado en terreno', desc: 'Resistencia cohesiva comprobada. Pendiente de talud compatible con el tipo de suelo.', law: 'Res. SRT 550/11 (Anexos I y II)' },
    { key: 'spoilDistance1m', label: 'Acopio de tierra extraída a más de 1.00 m del borde superior de la zanja', desc: 'Previene sobrecarga en la cresta del talud y caída de piedras o terrones al fondo.', law: 'Dec. 911/96 Cap. 8 Art. 143' },
    { key: 'safeAccessLadders7m', label: 'Escaleras reglamentarias de egreso rápido cada 7.50 m (sobresalen 1.00 m)', desc: 'Firmemente amarradas y sobresaliendo un metro por encima del nivel de la coronación.', law: 'Dec. 911/96 Cap. 8 Art. 147' },
    { key: 'machineryDistanceSafe', label: 'Distancia de seguridad para tránsito y radio de giro de maquinaria pesada', desc: 'Evita colapso por peso o vibración en cercanías del borde de excavación.', law: 'Res. SRT 550/11 (Anexos I y II)' },
    { key: 'perimeterBarricades', label: 'Vallado perimetral rígido (1.00 m de altura), rodapié y señalización de advertencia', desc: 'Protección perimetral continua contra caídas de personas y vehículos al pozo.', law: 'Dec. 911/96 Cap. 8 Art. 145' },
    { key: 'waterControlInstalled', label: 'Control de agua, napas freáticas y drenajes o bombas de achique disponibles', law: 'Dec. 911/96 Cap. 8 Art. 148', desc: 'Verificación de napas freáticas o escorrentías para evitar ablandamiento del fondo.' },
    { key: 'atmosphereTested', label: 'Monitoreo de atmósfera peligrosa / gases pesados en zanjas profundas (> 1.20 m)', desc: 'Control de oxígeno (>19.5%) y gases tóxicos en cercanías de cañerías cloacales o de gas.', law: 'Dec. 911/96 Art. 150 · Res. SRT 503/14' }
  ];

  const totalChecks = checklistItems.length;
  const completedChecks = checklistItems.filter(item => (checklist as any)[item.key]).length;
  const allCompleted = completedChecks === totalChecks;

  const toggleCheck = (key: string) => {
    setChecklist(prev => ({ ...prev, [key]: !(prev as any)[key] }));
  };

  // Payload listo para PDF y vista previa (sin fallbacks inventados)
  const pdfPayload = useMemo(() => ({
    id: permitNumber,
    permitNumber,
    date,
    companyName: companyName.trim(),
    cuit: cuit.trim(),
    art: art.trim(),
    avisoObraArt: avisoObraArt.trim(),
    weatherCondition,
    location: location.trim(),
    projectOrSite: projectOrSite.trim(),
    depthMeters,
    widthMeters,
    lengthMeters,
    soilType,
    shoringType,
    requiresShoring: isDeep,
    checklist,
    operatorName: operatorName.trim(),
    supervisorName: supervisorName.trim(),
    competentPersonName: competentPersonName.trim() || professionalName,
    professionalName: professionalName || competentPersonName.trim(),
    professionalLicense: professionalLicense,
    professionalRole: professionalRole,
    professionalStamp: professionalStamp,
    competentPersonSignature: competentSig || professionalSignature,
    supervisorSignature: supervisorSig,
    operatorSignature: operatorSig,
    showSignatures,
    notes: notes.trim(),
    status: (isExcavationAuthorized({ depthMeters, shoringType, checklist, status: 'active' }) ? 'active' : 'suspended') as ExcavationPermitData['status'],
    createdAt: new Date().toISOString()
  }), [
    permitNumber, date, companyName, cuit, art, avisoObraArt, weatherCondition,
    location, projectOrSite, depthMeters, widthMeters, lengthMeters, soilType,
    shoringType, isDeep, checklist, operatorName, supervisorName, competentPersonName,
    professionalName, professionalLicense, professionalRole, professionalStamp,
    competentSig, professionalSignature, supervisorSig, operatorSig, showSignatures, notes
  ]);

  const pdfDocTitle = buildExcavationPdfFileName(pdfPayload);

  // Impresión directa del documento A4 oficial (con neutralización de offscreen)
  const handleDirectPrint = async () => {
    const validation = validateExcavationPermit({
      companyName,
      projectOrSite,
      location,
      soilType,
      supervisorName,
      depthMeters,
      shoringType,
      weatherCondition,
      checklist,
    });
    if (!validation.valid) {
      toast.error(`Permiso NO HABILITADO: ${validation.errors[0]}`, { duration: 5000 });
      return;
    }

    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión de permiso oficial...');
    try {
      await new Promise(r => setTimeout(r, 400));
      const targetId = document.getElementById('pdf-sheet-excavation') ? 'pdf-sheet-excavation' : 'pdf-content-excavation';
      const element = document.getElementById(targetId);
      if (!element) throw new Error('Elemento de impresión no encontrado');
      await printElementAsDocument(targetId, pdfDocTitle, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[ExcavationForm] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  const handleSave = (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const validation = validateExcavationPermit({
      companyName,
      projectOrSite,
      location,
      soilType,
      supervisorName,
      depthMeters,
      shoringType,
      weatherCondition,
      checklist,
    });
    if (!validation.valid) {
      toast.error(validation.errors[0], { duration: 5000 });
      return;
    }
    if (validation.warnings.length > 0) {
      toast(validation.warnings[0], { icon: '⚠️', duration: 5000 });
    }

    const newPermit: ExcavationPermitData = {
      id: isEditMode && editData ? editData.id : `exc_${Date.now()}`,
      companyId: editData?.companyId || (hasActiveCompany ? activeCompany?.id : undefined),
      companyName: companyName.trim(),
      cuit: cuit.trim() || undefined,
      art: art.trim() || undefined,
      avisoObraArt: avisoObraArt.trim() || undefined,
      weatherCondition,
      permitNumber,
      date: date || new Date().toISOString().split('T')[0],
      location: location.trim(),
      projectOrSite: projectOrSite.trim(),
      depthMeters,
      widthMeters,
      lengthMeters,
      soilType,
      slopeRatio: soilInfo ? soilInfo.maxSlope : '',
      shoringType: shoringType || (isDeep ? '' : 'none'),
      requiresShoring: isDeep,
      checklist,
      operatorName: operatorName.trim(),
      supervisorName: supervisorName.trim(),
      competentPersonName: competentPersonName.trim() || professionalName || 'Profesional de Higiene y Seguridad',
      competentPersonSignature: competentSig || professionalSignature || undefined,
      supervisorSignature: supervisorSig || undefined,
      operatorSignature: operatorSig || undefined,
      professionalName: professionalName || competentPersonName.trim(),
      professionalLicense: professionalLicense || undefined,
      professionalRole: professionalRole || undefined,
      professionalStamp: professionalStamp || undefined,
      showSignatures,
      status: isEditMode && editData ? editData.status : 'active',
      notes: notes.trim() || undefined,
      createdAt: isEditMode && editData ? editData.createdAt : new Date().toISOString()
    };

    const savedPermits = safeGetLocalStorage<ExcavationPermitData[]>('excavation_permits_db', []);
    const updatedPermits = isEditMode
      ? savedPermits.map((p) => (p.id === newPermit.id ? newPermit : p))
      : [newPermit, ...savedPermits];

    localStorage.setItem('excavation_permits_db', JSON.stringify(updatedPermits));
    syncCollection('excavation_permits_db', updatedPermits);

    toast.success(isEditMode ? 'Permiso de excavación actualizado' : 'Permiso de excavación guardado exitosamente');
    navigate('/excavations');
  };

  return (
    <AnimatedPage>
      <div className="container pb-[5.5rem] min-h-[100vh] flex flex-col" style={{ paddingTop: '6.25rem' }}>
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Excavaciones y Zanjas', to: '/excavations' },
            { label: isEditMode ? 'Editar Permiso' : 'Nuevo Permiso' }
          ]}
          title={isEditMode ? 'Editar Permiso de Excavaciones y Zanjas' : 'Permiso de Excavaciones y Zanjas'}
          subtitle="Habilitación diaria de seguridad, cálculo geotécnico de talud y entibados · Dec. 911/96 Cap. 8 · Res. SRT 550/11 · Res. SRT 503/14"
          action={
            <button
              type="button"
              onClick={() => navigate('/excavations')}
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                border: '1px solid var(--color-border)',
                padding: '8px 14px',
                borderRadius: '6px',
                fontSize: '0.8rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer',
                boxShadow: 'none',
                marginBottom: 0
              }}
            >
              <ArrowLeft size={15} /> Volver al Listado
            </button>
          }
        />

        <div className="max-w-4xl mx-auto w-full">
          <form onSubmit={handleSave} noValidate className="space-y-5">
            {/* BLOQUE 1: Datos de la Excavación y Localización */}
            <div
              className="rounded-lg p-5 sm:p-6 space-y-4"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center gap-3 pb-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
                >
                  <Pickaxe size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text)] m-0">
                    1. Datos de la Excavación y Localización
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] m-0">
                    Identificación de la zanja o pozo, fecha de habilitación y obra
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    N° de Permiso
                  </label>
                  <input
                    type="text"
                    value={permitNumber}
                    readOnly
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono font-bold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Fecha de Habilitación *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-semibold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Empresa / Razón Social *
                  </label>
                  <input
                    type="text"
                    placeholder="Razón social del contratista / comitente"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-semibold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    CUIT Empresa
                  </label>
                  <input
                    type="text"
                    placeholder="30-12345678-9"
                    value={cuit}
                    onChange={e => setCuit(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    A.R.T.
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Prevención ART / Galeno ART"
                    value={art}
                    onChange={e => setArt(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-medium px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Obra / Proyecto *
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre de la obra o planta"
                    value={projectOrSite}
                    onChange={e => setProjectOrSite(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-medium px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    N° Aviso de Obra / Prog. ART
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. AO-2026-04512 (Res. 550/11)"
                    value={avisoObraArt}
                    onChange={e => setAvisoObraArt(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Ubicación Exacta de la Zanja / Pozo *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Frente de obra manzana 4, traza de cañería de gas sector Este"
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-medium px-3 py-2.5 rounded-md outline-none"
                  />
                </div>
              </div>
            </div>

            {/* BLOQUE 2: Dimensiones y Clasificación de Suelo */}
            <div
              className="rounded-lg p-5 sm:p-6 space-y-4"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center gap-3 pb-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
                >
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text)] m-0">
                    2. Dimensiones y Clasificación Geotécnica de Suelo
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] m-0">
                    Cálculo de estabilidad, ángulo de reposo y exigencia reglamentaria de entibado
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Profundidad Máxima (metros) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    placeholder="Ej. 1.5"
                    value={depthStr}
                    onChange={e => setDepthStr(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono font-bold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Ancho de la Zanja (metros)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    placeholder="Ej. 1.0"
                    value={widthStr}
                    onChange={e => setWidthStr(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono font-bold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Longitud Estimada (metros)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    placeholder="Ej. 10.0"
                    value={lengthStr}
                    onChange={e => setLengthStr(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-mono font-bold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Condición Climática / Lluvias Últimas 24 hs
                  </label>
                  <select
                    value={weatherCondition}
                    onChange={e => setWeatherCondition(e.target.value as ExcavationWeatherCondition)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-semibold px-3 py-2.5 rounded-md outline-none cursor-pointer"
                  >
                    {Object.entries(WEATHER_CONDITION_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[10px] font-mono font-bold mb-2 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Tipo de Suelo * (Clasificación Geotécnica OSHA / Dec. 911/96 Cap. 8)
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {(['A', 'B', 'C'] as const).map(t => {
                      const isSelected = soilType === t;
                      return (
                        <div
                          key={t}
                          onClick={() => setSoilType(t)}
                          style={{
                            background: isSelected ? 'rgba(245, 158, 11, 0.1)' : 'var(--color-background)',
                            border: isSelected ? '1.5px solid #F59E0B' : '1px solid var(--color-border)',
                            borderRadius: '6px'
                          }}
                          className="p-3.5 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs font-bold text-[var(--color-text)]">
                              Suelo Tipo {t}
                            </span>
                            <span
                              className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                              style={{
                                background: isSelected ? '#F59E0B' : 'var(--color-surface)',
                                color: isSelected ? '#0B0D10' : 'var(--color-text-muted)',
                                border: isSelected ? '1px solid #D97706' : '1px solid var(--color-border)'
                              }}
                            >
                              Talud: {SOIL_TYPES_INFO[t].maxSlope}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--color-text-muted)] leading-snug m-0">
                            {SOIL_TYPES_INFO[t].description}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Alerta de exigencia normativa */}
              <div
                className="p-3.5 rounded-md flex items-start gap-3"
                style={
                  isDeep
                    ? { background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.4)', color: 'var(--color-text)' }
                    : { background: 'rgba(22, 163, 74, 0.08)', border: '1px solid rgba(22, 163, 74, 0.35)', color: 'var(--color-text)' }
                }
              >
                {isDeep ? (
                  <AlertTriangle style={{ color: '#D97706' }} className="shrink-0 mt-0.5" size={18} />
                ) : (
                  <CheckCircle2 style={{ color: '#16A34A' }} className="shrink-0 mt-0.5" size={18} />
                )}
                <div>
                  <strong className="text-xs font-bold block" style={{ color: isDeep ? '#D97706' : '#16A34A' }}>
                    {isDeep
                      ? 'Exigencia Reglamentaria: Profundidad > 1.20 metros'
                      : 'Profundidad Menor a 1.20 metros (Superficial)'}
                  </strong>
                  <p className="text-[11px] mt-0.5 leading-snug m-0 text-[var(--color-text-muted)]">
                    {isDeep
                      ? `Bajo el Decreto 911/96 Cap. 8 Art. 142, Res. SRT 550/11 y Res. SRT 503/14, toda excavación superior a 1.20 m exige entibamiento continuo, tablestacado, caja metálica blindada o un talud con pendiente máxima de ${soilInfo ? soilInfo.maxSlope : 'según tipo de suelo'}.`
                      : 'Zanja superficial exenta de entibado obligatorio salvo que existan vibraciones de tránsito pesado o falta de cohesión en las paredes.'}
                  </p>
                </div>
              </div>

              {isDeep && (
                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Sistema de Protección o Entibado a Utilizar *
                  </label>
                  <select
                    value={shoringType}
                    onChange={e => setShoringType(e.target.value as ExcavationPermitData['shoringType'])}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-semibold px-3 py-2.5 rounded-md outline-none"
                  >
                    <option value="">-- Seleccionar sistema de protección / entibado --</option>
                    <option value="trench_box">Caja de Zanja Metálica Blindada (Trench Box)</option>
                    <option value="timber_shoring">Entibado de Madera Continuo con Puntales</option>
                    <option value="sheet_piling">Tablestacado Metálico Hincado</option>
                    <option value="hydraulic">Entibado Hidráulico de Aluminio</option>
                    <option value="sloped_only">Talud Inclinado Reglamentario sin entibado</option>
                  </select>
                </div>
              )}
            </div>

            {/* BLOQUE 3: Verificaciones de Seguridad Críticas en Terreno */}
            <div
              className="rounded-lg p-5 sm:p-6 space-y-4"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div
                className="flex items-center justify-between flex-wrap gap-3 pb-3"
                style={{ borderBottom: '1px solid var(--color-border)' }}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
                  >
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[var(--color-text)] m-0">
                      3. Verificaciones de Seguridad Críticas en Terreno
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0">
                      Control operativo preventivo según Decreto 911/96 Cap. 8, Res. SRT 550/11 y Res. SRT 503/14
                    </p>
                  </div>
                </div>

                <div
                  className="px-2.5 py-1 rounded font-mono font-bold text-[11px] flex items-center gap-1.5"
                  style={
                    allCompleted
                      ? { background: 'rgba(22, 163, 74, 0.1)', color: '#16A34A', border: '1px solid rgba(22, 163, 74, 0.35)' }
                      : { background: 'rgba(245, 158, 11, 0.1)', color: '#D97706', border: '1px solid rgba(245, 158, 11, 0.35)' }
                  }
                >
                  {allCompleted ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                  <span>{completedChecks} / {totalChecks} ({Math.round((completedChecks / totalChecks) * 100)}%)</span>
                </div>
              </div>

              {/* Barra de Progreso */}
              <div
                className="w-full h-1.5 rounded-full overflow-hidden"
                style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: ((completedChecks / totalChecks) * 100) + '%',
                    backgroundColor: allCompleted ? '#16A34A' : '#F59E0B'
                  }}
                />
              </div>

              {/* Lista Interactiva de Puntos Críticos */}
              <div className="space-y-2">
                {checklistItems.map(item => {
                  const isChecked = Boolean((checklist as any)[item.key]);

                  return (
                    <div
                      key={item.key}
                      onClick={() => toggleCheck(item.key)}
                      style={{
                        background: isChecked ? 'rgba(22, 163, 74, 0.08)' : 'var(--color-background)',
                        border: isChecked ? '1px solid rgba(22, 163, 74, 0.45)' : '1px solid var(--color-border)',
                        borderRadius: '6px'
                      }}
                      className="p-3 transition-colors cursor-pointer flex items-center justify-between gap-3 select-none"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div
                          style={{
                            background: isChecked ? '#16A34A' : 'var(--color-surface)',
                            border: isChecked ? '1px solid #16A34A' : '1px solid var(--color-border)',
                            color: '#FFFFFF'
                          }}
                          className="w-5 h-5 rounded flex items-center justify-center shrink-0"
                        >
                          {isChecked && <Check size={13} strokeWidth={3} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold leading-tight m-0 text-[var(--color-text)]">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-muted)] leading-snug m-0 mt-0.5">
                            {item.desc}
                          </p>
                          <span className="text-[10px] text-[var(--color-text-muted)] font-mono block mt-0.5">
                            {item.law}
                          </span>
                        </div>
                      </div>

                      <span
                        className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded shrink-0"
                        style={
                          isChecked
                            ? { background: 'rgba(22, 163, 74, 0.12)', color: '#16A34A' }
                            : { background: 'var(--color-surface)', color: 'var(--color-text-muted)', border: '1px solid var(--color-border)' }
                        }
                      >
                        {isChecked ? 'VERIFICADO' : 'PENDIENTE'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* BLOQUE 4: Personal Responsable y Firmas Digitales */}
            <div
              className="rounded-lg p-5 sm:p-6 space-y-4"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center gap-3 pb-3" style={{ borderBottom: '1px solid var(--color-border)' }}>
                <div
                  className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text-muted)' }}
                >
                  <Pencil size={18} />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-[var(--color-text)] m-0">
                    4. Firmas y Autorizaciones Digitales
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] m-0">
                    Habilitación de maniobras, selección de roles y firma digitalizada reglamentaria
                  </p>
                </div>
              </div>

              {/* Nombres de los responsables */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Operador / Maquinista
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre del maquinista"
                    value={operatorName}
                    onChange={e => setOperatorName(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-medium px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    {professionalRole} *
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre del especialista HyS"
                    value={competentPersonName}
                    onChange={e => setCompetentPersonName(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-bold px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Supervisión / Capataz de Obra *
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre del supervisor"
                    value={supervisorName}
                    onChange={e => setSupervisorName(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs font-medium px-3 py-2.5 rounded-md outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[10px] font-mono font-bold mb-1.5 uppercase tracking-wider text-[var(--color-text-muted)]">
                    Observaciones Técnicas Adicionales
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Condiciones climáticas, proximidad de lluvias, vibraciones cercanas o turnos especiales..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                    className="w-full text-xs px-3 py-2 rounded-md outline-none"
                  />
                </div>
              </div>

              {/* Switches para incluir firmas */}
              <div
                className="no-print p-3.5 rounded-md flex flex-col gap-2.5 items-center"
                style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
              >
                <span className="text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] tracking-wider">
                  INCLUIR FIRMAS EN EL PERMISO OFICIAL:
                </span>
                <div className="flex gap-2 flex-wrap justify-center">
                  {[
                    { id: 'operator', label: 'Operador / Maquinista' },
                    { id: 'professional', label: professionalRole },
                    { id: 'supervisor', label: 'Supervisión de Obra / Capataz' }
                  ].map((sig) => {
                    const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                    return (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => setShowSignatures(prev => ({ ...prev, [sig.id]: !isChecked }))}
                        style={{
                          padding: '6px 11px',
                          minHeight: 'unset',
                          background: isChecked ? '#F59E0B' : 'var(--color-surface)',
                          color: isChecked ? '#0B0D10' : 'var(--color-text-muted)',
                          border: isChecked ? '1px solid #D97706' : '1px solid var(--color-border)',
                          borderRadius: '6px',
                          boxShadow: 'none',
                          marginBottom: 0
                        }}
                        className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {isChecked && <CheckCircle2 size={13} />}
                        <span>{sig.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visualización oficial de firmas */}
              <div className="border border-slate-200 rounded-md p-4 bg-white">
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                  <span className="text-[10px] font-mono font-bold uppercase text-slate-500 tracking-wider">
                    Vista Previa Oficial de Firmas (Idéntico a Impresión):
                  </span>
                </div>

                <PdfSignatures
                  data={pdfPayload}
                  hideFooter={true}
                  box1={showSignatures.operator ? {
                    title: 'OPERADOR / MAQUINISTA',
                    subtitle: (operatorName || 'Operador de Excavación').toUpperCase(),
                    signatureUrl: operatorSig || null,
                    isProfessional: false
                  } : null}
                  box2={showSignatures.professional ? {
                    title: (professionalRole || 'PROFESIONAL DE HIGIENE Y SEGURIDAD').toUpperCase(),
                    subtitle: (competentPersonName || professionalName || 'Profesional').toUpperCase(),
                    signatureUrl: competentSig || professionalSignature || null,
                    stampUrl: professionalStamp || null,
                    isProfessional: true,
                    license: professionalLicense || null
                  } : null}
                  box3={showSignatures.supervisor ? {
                    title: 'SUPERVISIÓN / CAPATAZ DE OBRA',
                    subtitle: (supervisorName || 'Aprobación de Frente').toUpperCase(),
                    signatureUrl: supervisorSig || null,
                    isProfessional: false
                  } : null}
                />
              </div>

              {/* Lienzos interactivos de firma táctil / mouse */}
              <div className="pt-1">
                <span className="block text-[10px] font-mono font-bold uppercase tracking-wider mb-3 text-[var(--color-text-muted)]">
                  Lienzo de Firma Táctil / Digital en Pantalla:
                </span>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {showSignatures.operator && (
                    <SignatureCanvas
                      title="Firma Operador / Maquinista"
                      onSave={setOperatorSig}
                      initialImage={operatorSig || undefined}
                    />
                  )}

                  {showSignatures.professional && (
                    <SignatureCanvas
                      title={`Firma ${professionalRole}`}
                      onSave={setCompetentSig}
                      initialImage={competentSig || professionalSignature || undefined}
                    />
                  )}

                  {showSignatures.supervisor && (
                    <SignatureCanvas
                      title="Firma Supervisión / Capataz"
                      onSave={setSupervisorSig}
                      initialImage={supervisorSig || undefined}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* BARRA DE BOTONES FINAL SOBRIA */}
            <div
              className="flex items-center justify-between flex-wrap gap-3 pt-4"
              style={{ borderTop: '1px solid var(--color-border)' }}
            >
              <button
                type="button"
                onClick={() => navigate('/excavations')}
                style={{
                  padding: '9px 14px',
                  minHeight: 'unset',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Cancelar</span>
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  style={{
                    padding: '9px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Eye size={15} />
                  <span>Previsualizar A4</span>
                </button>

                <button
                  type="button"
                  onClick={handleDirectPrint}
                  disabled={isPrinting}
                  style={{
                    padding: '9px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer size={15} />
                  <span>Imprimir Permiso</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowShareModal(true)}
                  style={{
                    padding: '9px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 size={15} />
                  <span>Compartir</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  style={{
                    padding: '9px 18px',
                    minHeight: 'unset',
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Save size={15} />
                  <span>Guardar Permiso</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Modal de Previsualización A4 en Vivo */}
      {showPreviewModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4"
          style={{ backgroundColor: 'rgba(11, 13, 16, 0.76)' }}
        >
          <div
            className="relative w-full max-w-[960px] h-[92dvh] flex flex-col rounded-lg overflow-hidden"
            style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <div
              className="flex items-center justify-between px-4 sm:px-5 py-3 select-none shrink-0 gap-2"
              style={{ borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="p-2 rounded-md shrink-0"
                  style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                >
                  <Pickaxe size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold leading-tight truncate m-0 text-[var(--color-text)]">
                    Vista Previa del Permiso de Excavación y Zanjas
                  </h2>
                  <p className="text-xs text-[var(--color-text-muted)] truncate m-0">
                    Formato A4 oficial idéntico al documento final impreso (Dec. 911/96)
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
                  style={{
                    padding: '8px 14px',
                    minHeight: 'unset',
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Printer size={15} /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  style={{
                    padding: 0,
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="w-8 h-8 flex items-center justify-center cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-200 dark:bg-slate-950">
              <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md border border-slate-300 h-fit">
                <ExcavationPdf data={pdfPayload} customId="preview-pdf-excavation" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Contenedor offscreen para renderizado de impresión directa */}
      <div className="ats-pdf-offscreen" id="pdf-content-excavation">
        <ExcavationPdf data={pdfPayload} customId="pdf-sheet-excavation" />
      </div>

      {/* Modal para Compartir */}
      <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        title={`Permiso Excavación - ${permitNumber}`}
        text={`Permiso Oficial de Excavaciones y Zanjas\nN°: ${permitNumber}\nUbicación: ${location}\nProfundidad: ${depthMeters} m\nFecha: ${date}`}
        rawMessage={`Permiso de Excavaciones y Zanjas ${permitNumber} - Ubicación: ${location} - Profundidad: ${depthMeters} m`}
        elementIdToPrint="pdf-sheet-excavation"
        fileName={`${pdfDocTitle}.pdf`}
      />
    </AnimatedPage>
  );
}
