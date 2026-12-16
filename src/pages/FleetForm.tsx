import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save,
  CarFront,
  AlertTriangle,
  ShieldCheck,
  Printer,
  Share2,
  ClipboardList,
  FileText,
  Pencil,
  Search,
  Plus,
  Trash2,
  Calendar,
  CheckCircle2,
  RotateCcw,
  Truck,
  User,
  MapPin,
  Download,
  Eye,
  Copy,
  ShieldAlert,
  X
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import PremiumHeader from '../components/PremiumHeader';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import { usePaywall } from '../hooks/usePaywall';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import FleetPdfGenerator from '../components/FleetPdfGenerator';
import ConfirmModal from '../components/ConfirmModal';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import { ModuleFormLayout, ModuleFormDocument, ModuleFormSection, ModuleActionBar } from '../components/module';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import {
  evaluateFleetInspectionStatus,
  summarizeFleetHistory,
  cloneFleetInspectionForShift,
  buildFleetCapaPayload,
  formatFleetCsv
} from '../utils/fleetHelpers';

const BASE_CHECKLIST_ITEMS = [
  { category: 'Documentación', id: 'docs_vtv', label: 'VTV / RTO y Documentación de la unidad y chofer completa' },
  { category: 'Documentación', id: 'docs_insurance', label: 'Seguro y Cédula Vigentes' },
  { category: 'Documentación', id: 'docs_license', label: 'Licencia / LINTI y Habilitación del Chofer Vigente' },
  {
    category: 'Documentación',
    id: 'docs_certifications',
    label: 'Certificaciones Vigentes (Operador, Tanque, Hidrogrúa, Elementos de izaje)'
  },
  { category: 'Documentación', id: 'docs_credentials', label: 'Cuenta con credenciales de circulación en vigencia' },

  { category: 'Exterior', id: 'ext_tires', label: 'Neumáticos en buen estado y bulones completos (>1.6 mm)' },
  {
    category: 'Exterior',
    id: 'ext_lights',
    label: 'Luces en buenas condiciones (Altas, Bajas, Giro, Freno, Retroceso, Baliza)'
  },
  { category: 'Exterior', id: 'ext_mirrors', label: 'Espejos Retrovisores Sanos y Regulados' },
  { category: 'Exterior', id: 'ext_windshield', label: 'Parabrisas sin roturas' },
  { category: 'Exterior', id: 'ext_signage', label: 'Unidad con cartelería en condiciones' },
  { category: 'Exterior', id: 'ext_clean_greased', label: 'La Unidad se encuentra limpia y engrasada' },

  { category: 'Interior', id: 'int_seatbelts', label: 'Cinturones de Seguridad Inerciales Funcionales' },
  { category: 'Interior', id: 'int_horn', label: 'Bocina y Alarma Acústica de Retroceso' },
  { category: 'Interior', id: 'int_wipers', label: 'Limpiaparabrisas y Sapito' },

  {
    category: 'Elementos de Seguridad',
    id: 'sec_extinguisher',
    label: 'Matafuegos en condiciones (Triclase ABC con carga y marbete vigentes)'
  },
  { category: 'Elementos de Seguridad', id: 'sec_chocks', label: 'Calzas colocadas (En buen estado)' },
  { category: 'Elementos de Seguridad', id: 'sec_cones', label: 'Conos / Balizas colocados (En buen estado)' },
  { category: 'Elementos de Seguridad', id: 'sec_firstaid', label: 'Botiquín de Primeros Auxilios (En buen estado)' },
  {
    category: 'Elementos de Seguridad',
    id: 'sec_flame_arrester',
    label: 'Arresta-llama colocado (En buen estado) y corte general de corriente operativo'
  },
  {
    category: 'Elementos de Seguridad',
    id: 'sec_tools_rigging',
    label: 'Herramientas en condiciones (Manguerotes, acoples, filtros, fajas, eslingas, sogas, elementos de izaje)'
  },
  {
    category: 'Elementos de Seguridad',
    id: 'sec_h2s_detector',
    label: 'Detector de H2S — Funcionamiento y Calibración vigente'
  }
];

const FIELD_OPERATIONS_ITEMS = [
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_estacionada_senalizada',
    label: 'Unidad estacionada esperando tarea (Señalizada)'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_planilla_ingreso',
    label: 'Se registró el personal en planilla de ingreso'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_estacionada_retroceso',
    label: 'Unidad estacionada en retroceso'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_unidad_operando',
    label: 'Unidad operando'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_personal_presente',
    label: 'El personal se encuentra presente en la operación'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_epp',
    label: 'Operador/es con los EPP colocados y en condiciones'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_po_tarea',
    label: '¿Conoce y opera bajo el P.O. (Procedimiento Operativo) de la tarea?'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_ipcr_ar2',
    label: 'Cuenta con IPCR / AR2 (Análisis de Riesgos Vigentes)'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_peligros_riesgos',
    label: 'Conoce los Peligros / Riesgos de la tarea que está realizando'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_roles_llamada',
    label: 'Cuenta con los Roles de llamada — ¿Los conoce?'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_10_reglas',
    label: 'Conoce las 10 Reglas para Salvar Vidas (YPF / Vista)'
  },
  {
    category: 'Operaciones en Campo y Seguridad (Yacimiento)',
    id: 'campo_instalacion_cliente',
    label: 'La instalación del cliente se encuentra en condiciones'
  }
];

const LIQUID_CARGO_ITEMS = [
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_cert_tank',
    label: 'Certificación Anual de Tanque Cisterna, Prueba Hidráulica y Espesores Vigente'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_un_placards',
    label: 'Cartelería ONU / Panel Naranja y Rombo NFPA Colocados (ej. ONU 1267 Petróleo / 1203 Gasolina)'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_fds_sheet',
    label: 'Hoja de Seguridad de Petróleo (FDS) / Ficha de Intervención y Remito de Carga en Cabina'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_grounding',
    label: 'Sistema de Pinza PAT (Puesta a Tierra) colocada y en condiciones'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_hose_connected',
    label: 'Manguerote conectado correctamente y sin pérdidas'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_valves_hatches',
    label: 'Válvulas de Descarga, Válvulas Presión/Vacío y Escotillas Superiores Estancas sin Fugas'
  },
  {
    category: 'Cargas Líquidas (Petróleo / Gasolina / Agua)',
    id: 'liq_spill_kit',
    label: 'Kit Antiderrames (Paños Absorbentes, Bandeja Ecológica, Barrera y Pala Antichispa)'
  }
];

const SOLID_TUBULAR_ITEMS = [
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_lifting_plan',
    label: 'Cuenta con Plan de izaje vigente y aprobado'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_stakes_cradles',
    label: 'Estacas Laterales Contenedoras y Cunas Portacaños Certificadas sin Fisuras'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_straps_chains',
    label: 'Fajas Sintéticas, Eslingas, Cadenas y Tensores Certificados y con Protectores Anticorte'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_spacers_chocks',
    label: 'Separadores / Tacos de Madera o Polímero entre Camadas de Material Tubular y Cuñas Traba'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_thread_protectors',
    label: 'Protectores de Rosca Colocados en Extremos de Tubulares y Altura no Supera Estacas'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_overhang_flag',
    label: 'Señalización Reglamentaria de Carga Sobresaliente y Distribución Uniforme de Peso'
  },
  {
    category: 'Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)',
    id: 'sol_hydro_rigging',
    label: 'Hidrogrúa con Certificación END Vigente, Estabilizadores Operativos y Vientos Guía (Sogas)'
  }
];

const CHECKLIST_ITEMS = [
  ...BASE_CHECKLIST_ITEMS,
  ...FIELD_OPERATIONS_ITEMS,
  ...LIQUID_CARGO_ITEMS,
  ...SOLID_TUBULAR_ITEMS
];

const CARGO_MODE_PRESETS: Record<
  string,
  { code: string; revision?: string; procedure?: string; vehicleType: string; substance: string; badge: string }
> = {
  general: {
    code: 'HHPG-01-01',
    revision: '00',
    procedure: 'Procedimiento de Gestión 01',
    vehicleType: 'Camioneta',
    substance: 'Transporte de Personal / Herramientas Livianas',
    badge: 'Flota Liviana / General'
  },
  liquida: {
    code: 'HHPG-01-02',
    revision: '00',
    procedure: 'Procedimiento de Gestión 01',
    vehicleType: 'Camión Cisterna (Cargas Líquidas)',
    substance: 'Petróleo Crudo (ONU 1267) / Gasolina / Agua',
    badge: 'Cargas Líquidas (Cisterna)'
  },
  solida_tubular: {
    code: 'HHPG-01-03',
    revision: '00',
    procedure: 'Procedimiento de Gestión 01',
    vehicleType: 'Camión con Hidrogrúa',
    substance: 'Material Tubular (Cañería / Casing / Tubing)',
    badge: 'Cargas Sólidas / Tubulares'
  },
  operaciones_campo: {
    code: 'HH-PO 01-17',
    revision: '04',
    procedure: 'Inspección de Operaciones en Campo',
    vehicleType: 'Camión Cisterna (Cargas Líquidas)',
    substance: 'Operación en Campo / Yacimiento',
    badge: 'Operaciones en Campo (HH-PO 01-17)'
  },
  mixta_ambas: {
    code: 'HHPG-01-04',
    revision: '00',
    procedure: 'Procedimiento de Gestión 01',
    vehicleType: 'Semirremolque / Carretón Tubulares',
    substance: 'Cargas Líquidas y Sólidas (Control Integral)',
    badge: 'Checklist Integral'
  }
};

export default function FleetForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const navigate = useNavigate();
  const location = useLocation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'apto' | 'no_apto'>('all');
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  useDocumentTitle(isEdit ? 'Editar Inspección de Vehículo' : 'Control de Flota y Transporte de Cargas');

  const initialChecklist = CHECKLIST_ITEMS.reduce((acc, item) => ({ ...acc, [item.id]: 'ok' }), {});

  const [isFormVisible, setIsFormVisible] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [inspections, setInspections] = useState<any[]>([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const load = () => {
      const saved = safeGetLocalStorage<any[]>('fleet_inspections_db', []);
      setInspections(saved);
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, [isFormVisible, syncPulse]);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = inspections.filter((p: any) => p.id !== confirmModal.payload);
      localStorage.setItem('fleet_inspections_db', JSON.stringify(updated));
      syncCollection('fleet_inspections_db', updated);
      setInspections(updated);
      toast.success('Registro eliminado');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const companyInspections = useMemo(() => {
    if (!activeCompany) return inspections;
    const compName = (activeCompany.name || '').trim().toLowerCase();
    return inspections.filter((p: any) => {
      if (p.companyId) return p.companyId === activeCompany.id;
      const pName = String(p.companyName || '').trim().toLowerCase();
      return !pName || !compName || pName.includes(compName);
    });
  }, [inspections, activeCompany]);

  const fleetSummary = useMemo(() => summarizeFleetHistory(companyInspections), [companyInspections]);

  const filteredInspections = useMemo(() => {
    return companyInspections.filter((p: any) => {
      if (filterStatus === 'apto' && p.status !== 'Apto') return false;
      if (filterStatus === 'no_apto' && p.status === 'Apto') return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        p.plate?.toLowerCase().includes(q) ||
        p.driver?.toLowerCase().includes(q) ||
        p.brandModel?.toLowerCase().includes(q) ||
        p.sgcCode?.toLowerCase().includes(q) ||
        p.cargoSubstance?.toLowerCase().includes(q)
      );
    });
  }, [companyInspections, filterStatus, searchTerm]);

  const handleExportCsv = () => {
    if (companyInspections.length === 0) {
      toast.error('No hay inspecciones de flota para exportar.');
      return;
    }
    const csvContent = formatFleetCsv(companyInspections);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Control_Flota_Inspecciones_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success('Historial de flota exportado a CSV.');
  };

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const plateSlug = (item.plate || 'Vehiculo').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `Checklist_${item.sgcCode || 'HHPG-01-01'}_${plateSlug}.pdf`;
        const blob = await generatePdfBlob('pdf-preview-fleet');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir A4.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('PDF descargado correctamente');
      } catch (e) {
        console.error(e);
        toast.error('Error al descargar el PDF');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  // Ítems editables por el usuario (migración limpia a v2 con preguntas completas sin códigos por fila)
  const [customChecklistItems, setCustomChecklistItems] = useState<
    Array<{ category: string; id: string; label: string }>
  >(() => {
    const savedV2 = safeGetLocalStorage<any[]>('fleet_custom_checklist_items_v2', []);
    if (Array.isArray(savedV2) && savedV2.length > 0) {
      return savedV2.map((it) => ({
        id: it.id,
        category:
          it.category === 'sec_cones' || it.category === 'sec_firstaid' ? 'Elementos de Seguridad' : it.category,
        label: it.label
      }));
    }
    // Conservar puntos personalizados (custom_*) que el usuario haya creado antes en v1
    const savedV1 = safeGetLocalStorage<any[]>('fleet_custom_checklist_items_v1', []);
    const userCustomFromV1 = Array.isArray(savedV1)
      ? savedV1
          .filter((it) => typeof it?.id === 'string' && it.id.startsWith('custom_'))
          .map((it) => ({
            id: it.id,
            category:
              it.category === 'sec_cones' || it.category === 'sec_firstaid' ? 'Elementos de Seguridad' : it.category,
            label: it.label
          }))
      : [];
    return [...CHECKLIST_ITEMS, ...userCustomFromV1];
  });
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemCategory, setNewItemCategory] = useState('Elementos de Seguridad');

  useEffect(() => {
    try {
      localStorage.setItem('fleet_custom_checklist_items_v2', JSON.stringify(customChecklistItems));
    } catch {}
  }, [customChecklistItems]);

  const activeItemsForMode = (cargoMode?: string) => {
    if (cargoMode === 'liquida') {
      return customChecklistItems.filter((i) => !i.category.startsWith('Cargas Sólidas'));
    }
    if (cargoMode === 'solida_tubular') {
      return customChecklistItems.filter((i) => !i.category.startsWith('Cargas Líquidas'));
    }
    if (cargoMode === 'general') {
      return customChecklistItems.filter(
        (i) =>
          !i.category.startsWith('Cargas Líquidas') &&
          !i.category.startsWith('Cargas Sólidas') &&
          !i.category.startsWith('Operaciones en Campo')
      );
    }
    return customChecklistItems;
  };

  const getCurrentTimeHHMM = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const [form, setForm] = useState<any>({
    sgcCode: 'HH-PO 01-17',
    sgcProcedure: 'Inspección de Operaciones en Campo',
    sgcRevision: '04',
    sgcValidityDate: new Date().toISOString().split('T')[0],
    vehicleId: '',
    vehicleType: 'Camión Cisterna (Cargas Líquidas)',
    cargoMode: 'operaciones_campo',
    cargoSubstance: 'Petróleo Crudo (ONU 1267)',
    cargoVolumeOrWeight: '',
    trailerPlate: '',
    originDestination: '',
    fieldLocation: '',
    optCard: 'si',
    brandModel: '',
    plate: '',
    mileage: '',
    date: new Date().toISOString().split('T')[0],
    time: getCurrentTimeHHMM(),
    driver: '',
    inspector: '',
    checklist: initialChecklist,
    observations: '',
    status: 'Apto',
    signatures: {
      driver: '',
      inspector: ''
    },
    driverSignature: '',
    professionalSignature: '',
    supervisorSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  });

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null
  });

  const setShowSignatures = (updater: any) => {
    setForm((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = form.showSignatures || { operator: true, professional: true, supervisor: true };

  useEffect(() => {
    const savedData = safeGetLocalStorage<any>('personalData', null);
    const savedSigData = safeGetLocalStorage<any>('signatureStampData', null);
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData && typeof savedSigData === 'object') {
      signature = savedSigData.signature || signature;
      stamp = savedSigData.stamp || null;
    }

    if (savedData && typeof savedData === 'object') {
      setProfessional({
        name: savedData.fullName || savedData.name || '',
        license: savedData.matricula || savedData.license || '',
        signature: signature,
        stamp: stamp
      });
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }
  }, []);

  useEffect(() => {
    if (location.state?.editData) {
      const editData = location.state.editData;
      setForm({
        sgcCode: 'HHPG-01-01',
        sgcProcedure: 'Procedimiento de Gestión 01',
        sgcRevision: '00',
        ...editData,
        driverSignature: editData.driverSignature || editData.signatures?.driver || '',
        professionalSignature: editData.professionalSignature || '',
        supervisorSignature: editData.supervisorSignature || editData.signatures?.inspector || '',
        showSignatures: editData.showSignatures || { operator: true, professional: true, supervisor: true }
      });
      setIsEdit(true);
      setIsFormVisible(true);
    }
  }, [location.state]);

  const activeItems = useMemo(
    () => activeItemsForMode(form.cargoMode),
    [customChecklistItems, form.cargoMode]
  );

  // Recalcular estado Apto / No Apto sólo según los ítems activos del modo elegido
  const updateChecklist = (id: string, value: string) => {
    setForm((prev: any) => {
      const newChecklist = { ...prev.checklist, [id]: value };
      const itemsToCheck = activeItemsForMode(prev.cargoMode);
      const hasFailures = itemsToCheck.some((it) => newChecklist[it.id] === 'fail');
      return {
        ...prev,
        checklist: newChecklist,
        status: hasFailures ? 'No Apto' : 'Apto'
      };
    });
  };

  const handleClone = (item: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const cloned = cloneFleetInspectionForShift(item);
    setForm({
      sgcCode: 'HHPG-01-01',
      sgcProcedure: 'Procedimiento de Gestión 01',
      sgcRevision: '00',
      ...cloned,
      showSignatures: item.showSignatures || { operator: true, professional: true, supervisor: true }
    });
    setIsEdit(false);
    setIsFormVisible(true);
    window.scrollTo(0, 0);
    toast.success('Inspección clonada para nueva jornada (firmas y observaciones reiniciadas)');
  };

  const handleCreateCapa = (item: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const itemsForCard = activeItemsForMode(item.cargoMode);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildFleetCapaPayload(item, itemsForCard, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`CAPA creada por bloqueo preventivo de unidad ${item.plate || ''}`);
  };

  const handleSave = () => {
    const cleanPlate = String(form.plate || '').trim().toUpperCase();
    const cleanDriver = String(form.driver || '').trim();
    if (!cleanPlate || !cleanDriver) {
      toast.error('Completá el Dominio/Patente y el Conductor Asignado');
      return;
    }

    const saved = safeGetLocalStorage<any[]>('fleet_inspections_db', []);
    let updated;
    const evalStatus = evaluateFleetInspectionStatus(form.checklist, activeItems);

    const formWithSignatures = {
      ...form,
      plate: cleanPlate,
      driver: cleanDriver,
      status: evalStatus.status,
      companyId: form.companyId || activeCompany?.id,
      companyName: form.companyName || activeCompany?.name || '',
      professionalSignature: form.professionalSignature || professional.signature,
      professionalName: form.professionalName || professional.name,
      professionalLicense: form.professionalLicense || professional.license,
      professionalStamp: form.professionalStamp || professional.stamp,
      signatures: {
        driver: form.driverSignature,
        inspector: form.supervisorSignature
      }
    };

    if (isEdit) {
      updated = saved.map((p: any) => (p.id === (form as any).id ? formWithSignatures : p));
      toast.success('Inspección actualizada');
    } else {
      const newForm = {
        ...formWithSignatures,
        id: `FLEET-${Date.now()}`,
        createdAt: new Date().toISOString()
      };
      updated = [newForm, ...saved];
      toast.success('Inspección guardada');
    }

    localStorage.setItem('fleet_inspections_db', JSON.stringify(updated));
    syncCollection('fleet_inspections_db', updated);
    setInspections(updated);

    setIsFormVisible(false);
    setIsEdit(false);
    setForm({
      sgcCode: 'HH-PO 01-17',
      sgcProcedure: 'Inspección de Operaciones en Campo',
      sgcRevision: '04',
      sgcValidityDate: new Date().toISOString().split('T')[0],
      vehicleId: '',
      vehicleType: 'Camión Cisterna (Cargas Líquidas)',
      cargoMode: 'operaciones_campo',
      cargoSubstance: 'Petróleo Crudo (ONU 1267)',
      cargoVolumeOrWeight: '',
      trailerPlate: '',
      originDestination: '',
      fieldLocation: '',
      optCard: 'si',
      brandModel: '',
      plate: '',
      mileage: '',
      date: new Date().toISOString().split('T')[0],
      time: getCurrentTimeHHMM(),
      driver: '',
      inspector: '',
      checklist: initialChecklist,
      observations: '',
      status: 'Apto',
      signatures: { driver: '', inspector: '' },
      driverSignature: '',
      professionalSignature: '',
      supervisorSignature: '',
      showSignatures: { operator: true, professional: true, supervisor: true }
    });
    window.scrollTo(0, 0);
  };

  // Estadísticas del checklist activo
  const stats = useMemo(() => {
    const total = activeItems.length;
    const ok = activeItems.filter((it) => (form.checklist?.[it.id] || 'ok') === 'ok').length;
    const fail = activeItems.filter((it) => form.checklist?.[it.id] === 'fail').length;
    const na = activeItems.filter((it) => form.checklist?.[it.id] === 'na').length;
    return { total, ok, fail, na };
  }, [activeItems, form.checklist]);

  const groupedCategories = useMemo(
    () => Array.from(new Set(activeItems.map((i) => i.category))),
    [activeItems]
  );

  // ─── VISTA 1: LISTADO E HISTORIAL DE INSPECCIONES ───────────────────────────
  if (!isFormVisible && !isEdit) {
    return (
      <div
        className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-28 text-slate-900 dark:text-slate-100"
        style={{ paddingTop: '6.5rem' }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <PremiumHeader
            title="Control de Flota y Transporte de Cargas (Líquidas y Sólidas)"
            subtitle="Checklists pre-operacionales codificados (SGC) para vehículos livianos, cisternas (petróleo, gasolina, agua) y material tubular / hidrogrúa."
            icon={<CarFront size={32} color="#ffffff" />}
            logoSrc="/logos/flota-cargas.png"
            color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)"
          />

          <main className="pb-8 space-y-5">
            {/* Banner de salto al Tablero de Vencimientos */}
            <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  🏗️ ¿Buscás el seguimiento de vencimientos de Tanques, Hidrogrúas, Eslingas, Carnets de Chofer y
                  Calibraciones?
                </div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                  Abrí el Tablero de Control Técnico con semáforo automático de alertas e importador de Excel.
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/operations-control')}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs border-none cursor-pointer shrink-0 shadow-xs"
              >
                Ir al Tablero de Vencimientos →
              </button>
            </div>

            {/* 4 Tarjetas KPI de Flota */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div
                onClick={() => setFilterStatus('all')}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  filterStatus === 'all'
                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                }`}
              >
                <div className="text-[11px] font-bold uppercase text-slate-500">Total Inspecciones</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{fleetSummary.total}</div>
              </div>
              <div
                onClick={() => setFilterStatus('apto')}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  filterStatus === 'apto'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
                }`}
              >
                <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Unidades Aptas</div>
                <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{fleetSummary.aptas}</div>
              </div>
              <div
                onClick={() => setFilterStatus('no_apto')}
                className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                  filterStatus === 'no_apto'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-400'
                }`}
              >
                <div className="text-[11px] font-bold uppercase text-rose-700 dark:text-rose-400">No Aptas / Bloqueadas</div>
                <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">{fleetSummary.noAptas}</div>
              </div>
              <div className="p-4 rounded-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">Cumplimiento Flota</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{fleetSummary.compliancePct}%</div>
              </div>
            </div>

            {/* Barra de búsqueda, filtros y botones */}
            <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search
                    size={18}
                    style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }}
                    className="text-slate-400 pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Buscar por patente, conductor, modelo o código SGC (ej. HHPG-01-01)..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ paddingLeft: '2.6rem' }}
                    className="w-full pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="px-4 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Download size={16} /> Exportar CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFormVisible(true)}
                    className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm border-none cursor-pointer shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 shrink-0"
                  >
                    <Plus size={18} strokeWidth={2.5} /> Nueva Inspección Vehicular
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {([
                  { id: 'all', label: `Todas (${fleetSummary.total})` },
                  { id: 'apto', label: `Aptas (${fleetSummary.aptas})` },
                  { id: 'no_apto', label: `No Aptas (${fleetSummary.noAptas})` },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer border transition-all ${
                      filterStatus === tab.id
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grilla de registros */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredInspections.length === 0 ? (
                <div className="col-span-full text-center py-14 px-6 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
                  <CarFront size={44} className="text-slate-400 mx-auto mb-3" />
                  <h3 className="m-0 text-base font-black text-slate-800 dark:text-slate-100">
                    No hay inspecciones vehiculares registradas
                  </h3>
                  <p className="m-0 mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Hacé clic en “Nueva Inspección Vehicular” para emitir el primer checklist codificado.
                  </p>
                </div>
              ) : (
                filteredInspections.map((item: any) => {
                  const isApto = item.status === 'Apto';
                  const presetBadge =
                    CARGO_MODE_PRESETS[item.cargoMode || 'general']?.badge || 'Inspección Vehicular';
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setForm({
                          sgcCode: 'HHPG-01-01',
                          sgcProcedure: 'Procedimiento de Gestión 01',
                          sgcRevision: '00',
                          ...item,
                          showSignatures: item.showSignatures || {
                            operator: true,
                            professional: true,
                            supervisor: true
                          }
                        });
                        setIsEdit(true);
                        setIsFormVisible(true);
                      }}
                      className="cursor-pointer p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all shadow-xs flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                                {item.sgcCode || 'HHPG-01-01'} · Rev.{item.sgcRevision ?? '00'}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300">
                                {presetBadge}
                              </span>
                            </div>
                            <h3 className="m-0 text-lg font-black uppercase text-slate-900 dark:text-white">
                              {item.plate}
                            </h3>
                            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                              <Calendar size={13} />{' '}
                              {item.date ? new Date(item.date + 'T12:00:00').toLocaleDateString('es-AR') : '-'}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-black flex items-center gap-1 ${
                              isApto
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40'
                                : 'bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-500/40'
                            }`}
                          >
                            {isApto ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                            {item.status?.toUpperCase() || 'APTO'}
                          </span>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Unidad / Modelo:</span>
                            <strong className="text-slate-900 dark:text-white text-right">
                              {item.vehicleType} {item.brandModel ? `· ${item.brandModel}` : ''}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Conductor:</span>
                            <strong className="text-slate-900 dark:text-white">{item.driver}</strong>
                          </div>
                          {item.cargoSubstance && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400">Carga:</span>
                              <strong className="text-slate-900 dark:text-white text-right truncate max-w-[180px]">
                                {item.cargoSubstance}
                              </strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-end gap-1.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewItem(item);
                          }}
                          title="Vista Previa A4 y Descargar PDF"
                          className="py-2 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold border-none flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye size={13} /> PDF A4
                        </button>
                        {!isApto && (
                          <button
                            type="button"
                            onClick={(e) => handleCreateCapa(item, e)}
                            title="Crear CAPA por unidad No Apta"
                            className="py-2 px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold border-none flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <ShieldAlert size={13} /> CAPA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleClone(item, e)}
                          title="Clonar inspección para nueva jornada"
                          className="p-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white border-none cursor-pointer flex items-center justify-center"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setForm({
                              sgcCode: 'HHPG-01-01',
                              sgcProcedure: 'Procedimiento de Gestión 01',
                              sgcRevision: '00',
                              ...item,
                              showSignatures: item.showSignatures || {
                                operator: true,
                                professional: true,
                                supervisor: true
                              }
                            });
                            setIsEdit(true);
                            setIsFormVisible(true);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold border-none flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FileText size={14} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(item.id, e)}
                          title="Eliminar inspección"
                          className="p-2 rounded-xl bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-400 border border-red-300 dark:border-red-500/30 cursor-pointer flex items-center justify-center"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </main>
        </div>

        {/* Modal de Vista Previa A4 */}
        {previewItem && (
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md">
            <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80 bg-slate-800/90">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white leading-tight m-0">
                      Vista Previa A4 • Checklist Pre-Operacional de Flota
                    </h2>
                    <p className="text-xs text-slate-400 m-0">
                      {previewItem.plate || 'Vehículo'} • {previewItem.sgcCode || 'HHPG-01-01'} Rev.{previewItem.sgcRevision ?? '00'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                    disabled={isDownloadingPdf}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                  >
                    <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => requirePro(() => printElementAsDocument('pdf-preview-fleet', `Checklist_${previewItem.plate || 'Flota'}`))}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                  >
                    <Printer size={15} /> Imprimir A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950/70 flex justify-center">
                <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                  <FleetPdfGenerator
                    customId="pdf-preview-fleet"
                    data={{
                      ...previewItem,
                      professionalSignature: previewItem.professionalSignature || professional.signature,
                      professionalName: previewItem.professionalName || professional.name,
                      professionalLicense: previewItem.professionalLicense || professional.license,
                      professionalStamp: previewItem.professionalStamp || professional.stamp,
                      signatures: {
                        driver: previewItem.driverSignature || previewItem.signatures?.driver || '',
                        inspector: previewItem.supervisorSignature || previewItem.signatures?.inspector || ''
                      }
                    }}
                    checklistItems={activeItemsForMode(previewItem.cargoMode)}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar registro?"
          message="Esta acción no se puede deshacer."
          iconEmoji="🗑️"
        />
      </div>
    );
  }

  // ─── VISTA 2: FORMULARIO DE INSPECCIÓN VEHICULAR Y CONTROL DE CARGA ─────────
  const isApto = form.status === 'Apto';

  return (
    <div
      className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16 text-slate-900 dark:text-slate-100"
      style={{ paddingTop: '6.5rem' }}
    >
      <div className="max-w-[1040px] mx-auto px-4">
        <PremiumHeader
          onBack={() => {
            setIsFormVisible(false);
            setIsEdit(false);
          }}
          title={isEdit ? 'Editar Inspección Vehicular y de Carga' : 'Nueva Inspección Vehicular y de Carga'}
          subtitle="Checklist pre-operacional codificado (SGC) con puntos 100% editables para flota liviana, cargas líquidas y material tubular."
          logoSrc="/logos/flota-cargas.png"
          icon={<CarFront size={32} color="#ffffff" />}
          color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)"
        />

        <main className="py-4">
          <ModuleFormLayout maxWidth={1040}>
            <ModuleFormDocument>
              {/* ── 1. MARGEN SUPERIOR: CODIFICACIÓN SGC (ISO 9001 / ISO 45001) ── */}
              <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-blue-50/70 dark:bg-slate-800/90 border-2 border-blue-200 dark:border-slate-700">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-black uppercase tracking-wider text-blue-800 dark:text-blue-400">
                      📋 1. Encabezado de Codificación Documental (Sistema de Gestión de Calidad / SGC)
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      {form.includeSgcCoding !== false
                        ? 'Activada: sale impreso en el cuadro superior del PDF oficial.'
                        : 'Desactivada: NO saldrá en el PDF.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, includeSgcCoding: form.includeSgcCoding === false })}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 cursor-pointer transition-all border shrink-0 ${
                      form.includeSgcCoding !== false
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block w-2.5 h-2.5 rounded-full ${
                        form.includeSgcCoding !== false ? 'bg-emerald-300' : 'bg-slate-400'
                      }`}
                    />
                    {form.includeSgcCoding !== false ? 'Incluir en PDF: SÍ' : 'Incluir en PDF: NO'}
                  </button>
                </div>
                {form.includeSgcCoding !== false && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                    <div>
                      <label className="block mb-1 text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Código de Registro *
                      </label>
                      <input
                        type="text"
                        value={form.sgcCode ?? 'HHPG-01-01'}
                        onChange={(e) => setForm({ ...form, sgcCode: e.target.value.toUpperCase() })}
                        placeholder="Ej: HHPG-01-01"
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-black text-sm"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Procedimiento Asociado
                      </label>
                      <input
                        type="text"
                        value={form.sgcProcedure ?? 'Procedimiento de Gestión 01'}
                        onChange={(e) => setForm({ ...form, sgcProcedure: e.target.value })}
                        placeholder="Ej: Procedimiento de Gestión 01"
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold text-sm"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Revisión / Versión (Rev.)
                      </label>
                      <input
                        type="text"
                        value={form.sgcRevision ?? '00'}
                        onChange={(e) => setForm({ ...form, sgcRevision: e.target.value })}
                        placeholder="Ej: 00 o 01"
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono font-black text-sm"
                      />
                    </div>
                    <div>
                      <label className="block mb-1 text-[11px] font-black uppercase text-slate-700 dark:text-slate-300">
                        Fecha de Vigencia SGC
                      </label>
                      <input
                        type="date"
                        value={form.sgcValidityDate || form.date}
                        onChange={(e) => setForm({ ...form, sgcValidityDate: e.target.value })}
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* ── 2. MODALIDAD DE TRANSPORTE Y DATOS DEL VEHÍCULO ── */}
              <div className="mb-6 p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200 dark:border-slate-800 pb-3">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Truck size={16} /> 2. Datos de la Unidad, Conductor y Tipo de Carga
                  </span>
                  {/* Botones rápidos de modalidad */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'operaciones_campo', label: '📋 Operaciones en Campo (HH-PO 01-17)' },
                      { id: 'general', label: '🚙 Vehículo Liviano (HHPG-01-01)' },
                      { id: 'liquida', label: '🛢️ Cargas Líquidas (Petróleo/Gasolina/Agua)' },
                      { id: 'solida_tubular', label: '🔩 Cargas Sólidas / Material Tubular' },
                      { id: 'mixta_ambas', label: '🏗️ Integral (Ambas)' }
                    ].map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          const preset = CARGO_MODE_PRESETS[m.id];
                          setForm((prev: any) => ({
                            ...prev,
                            cargoMode: m.id,
                            sgcCode: preset.code,
                            sgcRevision: preset.revision ?? prev.sgcRevision,
                            sgcProcedure: preset.procedure ?? prev.sgcProcedure,
                            vehicleType: preset.vehicleType,
                            cargoSubstance: preset.substance
                          }));
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-all ${
                          form.cargoMode === m.id
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Unidad / Dominio (Patente) *
                    </label>
                    <input
                      type="text"
                      value={form.plate}
                      onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })}
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-black uppercase text-sm"
                      placeholder="Ej: AF 412 KK / INT-14"
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Tipo de Vehículo / Unidad
                    </label>
                    <select
                      value={form.vehicleType}
                      onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm"
                    >
                      <option value="Camión Cisterna (Cargas Líquidas)">
                        Camión Cisterna (Petróleo / Gasolina / Agua)
                      </option>
                      <option value="Camión con Hidrogrúa">Camión con Hidrogrúa Articulada</option>
                      <option value="Semirremolque / Carretón Tubulares">
                        Semirremolque / Carretón (Material Tubular)
                      </option>
                      <option value="Camión Cargas Generales">Camión Cargas Sólidas / Generales</option>
                      <option value="Camioneta">Camioneta / Pick-up (Vehículo Liviano)</option>
                      <option value="Automóvil">Automóvil Liviano</option>
                      <option value="Maquinaria">Maquinaria Vial / Pesada</option>
                    </select>
                  </div>
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Marca y Modelo
                    </label>
                    <input
                      type="text"
                      value={form.brandModel}
                      onChange={(e) => setForm({ ...form, brandModel: e.target.value })}
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                      placeholder="Ej: Scania P410 / Toyota Hilux"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Conductor / Chofer Asignado *
                    </label>
                    <input
                      type="text"
                      value={form.driver}
                      onChange={(e) => setForm({ ...form, driver: e.target.value })}
                      placeholder="Apellido y Nombre del Chofer"
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Inspector / Supervisor de Control
                    </label>
                    <input
                      type="text"
                      value={form.inspector || ''}
                      onChange={(e) => setForm({ ...form, inspector: e.target.value })}
                      placeholder="Nombre del Supervisor / HyS"
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                        Km / Hs
                      </label>
                      <input
                        type="number"
                        value={form.mileage}
                        onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                        placeholder="120500"
                        className="w-full py-2.5 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                      />
                    </div>
                    <div>
                      <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                        Fecha
                      </label>
                      <input
                        type="date"
                        value={form.date}
                        onChange={(e) => setForm({ ...form, date: e.target.value })}
                        className="w-full py-2.5 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs"
                      />
                    </div>
                    <div>
                      <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                        Hora
                      </label>
                      <input
                        type="time"
                        value={form.time || ''}
                        onChange={(e) => setForm({ ...form, time: e.target.value })}
                        className="w-full py-2.5 px-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Bloque de Datos de Despacho de Carga y Campo */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block mb-1 text-[11px] font-black uppercase text-amber-800 dark:text-amber-400">
                      Yacimiento / Origen → Destino
                    </label>
                    <input
                      type="text"
                      value={form.originDestination || ''}
                      onChange={(e) => setForm({ ...form, originDestination: e.target.value })}
                      placeholder="Ej: Loma Campana / Bajada del Palo"
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[11px] font-black uppercase text-amber-800 dark:text-amber-400">
                      Lugar / Locación
                    </label>
                    <input
                      type="text"
                      value={form.fieldLocation || ''}
                      onChange={(e) => setForm({ ...form, fieldLocation: e.target.value })}
                      placeholder="Ej: Pad 12 / Batería 3 / Base"
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[11px] font-black uppercase text-amber-800 dark:text-amber-400">
                      Producto / Tipo de Carga
                    </label>
                    <input
                      type="text"
                      value={form.cargoSubstance || ''}
                      onChange={(e) => setForm({ ...form, cargoSubstance: e.target.value })}
                      placeholder="Petróleo ONU 1267 / Gasolina / Agua"
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[11px] font-black uppercase text-amber-800 dark:text-amber-400">
                      Volumen (m³ / L) o Peso (Tn)
                    </label>
                    <input
                      type="text"
                      value={form.cargoVolumeOrWeight || ''}
                      onChange={(e) => setForm({ ...form, cargoVolumeOrWeight: e.target.value })}
                      placeholder="Ej: 32 m³ / 24 Tn"
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 text-[11px] font-black uppercase text-amber-800 dark:text-amber-400">
                      Cisterna / Semi / Hidrogrúa
                    </label>
                    <input
                      type="text"
                      value={form.trailerPlate || ''}
                      onChange={(e) => setForm({ ...form, trailerPlate: e.target.value.toUpperCase() })}
                      placeholder="Ej: CIS-01 / HG-01"
                      className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold"
                    />
                  </div>
                </div>

                {/* Tarjeta OPT (Observación Preventiva de Tareas) */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <span className="text-xs font-black uppercase text-slate-800 dark:text-slate-200">
                      ¿Realizó Tarjeta OPT (Observación Preventiva de Tareas)?
                    </span>
                    <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Requisito de control en campo / yacimiento (se refleja en el encabezado del PDF).
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[
                      { value: 'si', label: 'SÍ' },
                      { value: 'no', label: 'NO' },
                      { value: 'na', label: 'N/A' }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setForm({ ...form, optCard: opt.value })}
                        style={{
                          margin: 0,
                          padding: '0.4rem 0.9rem',
                          fontSize: '0.75rem',
                          lineHeight: 1.2,
                          borderRadius: '8px',
                          boxShadow: 'none'
                        }}
                        className={`font-black border cursor-pointer transition-colors ${
                          (form.optCard || 'si') === opt.value
                            ? opt.value === 'si'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : opt.value === 'no'
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-slate-600 text-white border-slate-600'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── 3. DICTAMEN EN VIVO Y RESUMEN DE PUNTOS ── */}
              <div
                className={`mb-6 p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isApto
                    ? 'bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700'
                    : 'bg-red-50 border-red-300 dark:bg-red-950/30 dark:border-red-700'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0 ${
                      isApto ? 'bg-emerald-600' : 'bg-red-600'
                    }`}
                  >
                    {isApto ? <ShieldCheck size={24} /> : <AlertTriangle size={24} />}
                  </div>
                  <div>
                    <h3
                      className={`m-0 text-base font-black ${
                        isApto ? 'text-emerald-900 dark:text-emerald-200' : 'text-red-900 dark:text-red-200'
                      }`}
                    >
                      {isApto
                        ? 'UNIDAD APTA PARA SALIDA Y OPERACIÓN'
                        : `UNIDAD NO APTA — ${stats.fail} FALLA(S) DETECTADA(S)`}
                    </h3>
                    <p
                      className={`m-0 text-xs font-semibold ${
                        isApto ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'
                      }`}
                    >
                      Evaluados: {stats.total} puntos · ✓ OK: {stats.ok} · ✗ Falla: {stats.fail} · N/A: {stats.na}
                    </p>
                  </div>
                </div>
                <div
                  className={`py-2 px-5 text-white font-black rounded-full text-sm tracking-wider self-start sm:self-center ${
                    isApto ? 'bg-emerald-600' : 'bg-red-600'
                  }`}
                >
                  {form.status.toUpperCase()}
                </div>
              </div>

              {/* ── 4. CHECKLIST PRE-OPERACIONAL AGRUPADO Y 100% EDITABLE ── */}
              <ModuleFormSection
                title="3. Puntos del Checklist Pre-Operacional (Hacé clic en cualquier punto para editarlo)"
                icon={<ClipboardList size={22} />}
              >
                {/* Barra claramente etiquetada para agregar nuevos puntos o restaurar la plantilla */}
                <div className="mb-5 p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      ➕ Agregar un nuevo punto personalizado al checklist
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomChecklistItems(CHECKLIST_ITEMS);
                        toast.success('Checklist original restaurado');
                      }}
                      style={{
                        margin: 0,
                        padding: '0.35rem 0.7rem',
                        fontSize: '0.72rem',
                        lineHeight: 1.2,
                        borderRadius: '8px',
                        boxShadow: 'none'
                      }}
                      className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-300 hover:border-blue-500 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RotateCcw size={13} /> Restaurar puntos por defecto
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-4">
                      <label className="block mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        1° Sección / Categoría:
                      </label>
                      <select
                        value={newItemCategory}
                        onChange={(e) => setNewItemCategory(e.target.value)}
                        style={{ margin: 0, padding: '0.55rem 0.75rem', height: '40px', borderRadius: '10px' }}
                        className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                      >
                        <option value="Documentación">📁 Documentación</option>
                        <option value="Exterior">🚗 Exterior del Vehículo</option>
                        <option value="Interior">💺 Interior y Cabina</option>
                        <option value="Elementos de Seguridad">🧯 Elementos de Seguridad</option>
                        <option value="Operaciones en Campo y Seguridad (Yacimiento)">
                          📋 Operaciones en Campo y Seguridad (Yacimiento)
                        </option>
                        <option value="Cargas Líquidas (Petróleo / Gasolina / Agua)">
                          🛢️ Cargas Líquidas (Petróleo / Gasolina / Agua)
                        </option>
                        <option value="Cargas Sólidas y Material Tubular (Cañería / Casing / Tubing)">
                          🔩 Cargas Sólidas y Material Tubular
                        </option>
                      </select>
                    </div>
                    <div className="sm:col-span-6">
                      <label className="block mb-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        2° Escribí la pregunta o punto a verificar:
                      </label>
                      <input
                        type="text"
                        value={newItemLabel}
                        onChange={(e) => setNewItemLabel(e.target.value)}
                        placeholder="Ej: Pértiga con banderín y luz LED para ingreso a yacimiento..."
                        style={{ margin: 0, padding: '0.55rem 0.75rem', height: '40px', borderRadius: '10px' }}
                        className="w-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newItemLabel.trim()) {
                            toast.error('Escribí el texto del punto que querés agregar');
                            return;
                          }
                          const newId = `custom_${Date.now()}`;
                          setCustomChecklistItems((prev) => [
                            ...prev,
                            { category: newItemCategory, id: newId, label: newItemLabel.trim() }
                          ]);
                          updateChecklist(newId, 'ok');
                          setNewItemLabel('');
                          toast.success('Punto agregado al checklist');
                        }}
                        style={{
                          margin: 0,
                          padding: '0 0.75rem',
                          height: '40px',
                          fontSize: '0.78rem',
                          borderRadius: '10px',
                          boxShadow: 'none'
                        }}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold border-none cursor-pointer flex items-center justify-center gap-1"
                      >
                        <Plus size={15} /> Agregar
                      </button>
                    </div>
                  </div>
                </div>

                {/* Lista de puntos agrupados por categoría */}
                <div className="space-y-5">
                  {groupedCategories.map((cat) => {
                    const catItems = activeItems.filter((i) => i.category === cat);
                    return (
                      <div
                        key={cat}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xs"
                      >
                        <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                            {cat}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {catItems.length} {catItems.length === 1 ? 'punto' : 'puntos'}
                          </span>
                        </div>

                        <div className="divide-y divide-slate-200 dark:divide-slate-800">
                          {catItems.map((item, idx) => {
                            const statusVal = form.checklist?.[item.id] || 'ok';
                            return (
                              <div
                                key={item.id}
                                className="px-3.5 py-2.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                  <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono font-black text-xs flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={item.label}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setCustomChecklistItems((prev) =>
                                        prev.map((it) => (it.id === item.id ? { ...it, label: val } : it))
                                      );
                                    }}
                                    title="Hacé clic para editar esta pregunta del checklist"
                                    style={{
                                      margin: 0,
                                      padding: '0.35rem 0.5rem',
                                      border: '1px solid transparent',
                                      background: 'transparent',
                                      boxShadow: 'none',
                                      borderRadius: '8px',
                                      width: '100%',
                                      minWidth: 0
                                    }}
                                    className="hover:bg-slate-100/70 dark:hover:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 outline-none text-sm font-semibold text-slate-900 dark:text-slate-100"
                                  />
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap md:flex-nowrap justify-end shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => updateChecklist(item.id, 'ok')}
                                    style={{
                                      margin: 0,
                                      padding: '0.4rem 0.7rem',
                                      fontSize: '0.73rem',
                                      lineHeight: 1.2,
                                      borderRadius: '8px',
                                      whiteSpace: 'nowrap',
                                      boxShadow: 'none'
                                    }}
                                    className={`font-black cursor-pointer border transition-colors ${
                                      statusVal === 'ok'
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                                    }`}
                                  >
                                    ✓ SÍ / OK
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateChecklist(item.id, 'fail')}
                                    style={{
                                      margin: 0,
                                      padding: '0.4rem 0.7rem',
                                      fontSize: '0.73rem',
                                      lineHeight: 1.2,
                                      borderRadius: '8px',
                                      whiteSpace: 'nowrap',
                                      boxShadow: 'none'
                                    }}
                                    className={`font-black cursor-pointer border transition-colors ${
                                      statusVal === 'fail'
                                        ? 'bg-red-600 text-white border-red-600'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                                    }`}
                                  >
                                    ✗ NO / FALLA
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateChecklist(item.id, 'na')}
                                    style={{
                                      margin: 0,
                                      padding: '0.4rem 0.65rem',
                                      fontSize: '0.73rem',
                                      lineHeight: 1.2,
                                      borderRadius: '8px',
                                      whiteSpace: 'nowrap',
                                      boxShadow: 'none'
                                    }}
                                    className={`font-black cursor-pointer border transition-colors ${
                                      statusVal === 'na'
                                        ? 'bg-slate-600 text-white border-slate-600'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                                    }`}
                                  >
                                    N/A
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomChecklistItems((prev) => prev.filter((it) => it.id !== item.id))
                                    }
                                    title="Quitar este punto del checklist"
                                    style={{
                                      margin: 0,
                                      padding: '0.42rem',
                                      lineHeight: 1,
                                      borderRadius: '8px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      boxShadow: 'none'
                                    }}
                                    className="bg-red-50 dark:bg-red-500/10 hover:bg-red-100 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 cursor-pointer"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Observaciones */}
                <div className="mt-6">
                  <label className="text-sm font-black uppercase text-slate-700 dark:text-slate-300 flex items-center gap-2 mb-2">
                    <FileText size={18} className="text-blue-600" /> Observaciones Técnicas / Hallazgos / Restricciones
                  </label>
                  <textarea
                    value={form.observations}
                    onChange={(e) => setForm({ ...form, observations: e.target.value })}
                    className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none min-h-[110px] resize-y"
                    placeholder="Describí cualquier novedad, número de precinto, estado de eslingas o elemento faltante..."
                  />
                </div>
              </ModuleFormSection>

              {/* ── 5. FIRMAS Y AUTORIZACIONES ── */}
              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2.5 mb-4">
                  <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400">
                    <Pencil size={20} />
                  </div>
                  <h3 className="m-0 text-base font-black uppercase text-slate-900 dark:text-white">
                    4. Firmas y Autorizaciones del Checklist
                  </h3>
                </div>

                {/* Toggles de firmas */}
                <div className="no-print mb-6 p-4 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
                  <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                    Incluir firmas en el PDF:
                  </span>
                  <div className="flex gap-2 flex-wrap justify-center">
                    {[
                      { id: 'operator', label: 'Conductor / Chofer' },
                      { id: 'professional', label: 'Profesional' },
                      { id: 'supervisor', label: 'Inspector / Control' }
                    ].map((sig) => {
                      const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                      return (
                        <label
                          key={sig.id}
                          className={`flex items-center gap-2 cursor-pointer select-none px-3.5 py-1.5 rounded-full font-extrabold text-xs border transition-all ${
                            isChecked
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => setShowSignatures((s: any) => ({ ...s, [sig.id]: e.target.checked }))}
                            className="hidden"
                          />
                          <CheckCircle2 size={14} />
                          {sig.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Vista previa en hoja de las firmas */}
                <div className="mb-6">
                  <PdfSignatures
                    data={{
                      ...form,
                      professionalSignature: professional.signature,
                      professionalName: professional.name,
                      professionalLicense: professional.license,
                      professionalStamp: professional.stamp
                    }}
                    box1={
                      showSignatures.operator
                        ? {
                            title: 'CONDUCTOR ASIGNADO',
                            subtitle: (form.driver || 'Firma del Conductor').toUpperCase(),
                            signatureUrl: form.driverSignature || null,
                            isProfessional: false
                          }
                        : null
                    }
                    box2={
                      showSignatures.professional
                        ? {
                            title: 'PROFESIONAL',
                            subtitle: (professional.name || 'Profesional').toUpperCase(),
                            signatureUrl: form.professionalSignature || professional.signature || null,
                            stampUrl: form.professionalStamp || professional.stamp || null,
                            isProfessional: true,
                            license: professional.license
                          }
                        : null
                    }
                    box3={
                      showSignatures.supervisor
                        ? {
                            title: 'INSPECTOR / CONTROL',
                            subtitle: (form.inspector || 'Firma del Inspector').toUpperCase(),
                            signatureUrl: form.supervisorSignature || null,
                            isProfessional: false
                          }
                        : null
                    }
                  />

                  <PdfBrandingFooter />
                </div>

                {/* Paneles de dibujo de firma en pantalla */}
                <div className="no-print grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                  {showSignatures.operator && (
                    <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 mb-2">
                        Firma del Conductor
                      </div>
                      <SignatureCanvas
                        onSave={(sig) => setForm((prev: any) => ({ ...prev, driverSignature: sig || '' }))}
                        initialImage={form.driverSignature}
                        label=""
                      />
                    </div>
                  )}

                  {showSignatures.professional && (
                    <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 mb-2">
                        Firma del Profesional
                      </div>
                      <SignatureCanvas
                        onSave={(sig) => setForm((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                        initialImage={form.professionalSignature || professional.signature}
                        label=""
                      />
                    </div>
                  )}

                  {showSignatures.supervisor && (
                    <div className="rounded-2xl p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 mb-2">
                        Firma del Inspector / Control
                      </div>
                      <SignatureCanvas
                        onSave={(sig) => setForm((prev: any) => ({ ...prev, supervisorSignature: sig || '' }))}
                        initialImage={form.supervisorSignature}
                        label=""
                      />
                    </div>
                  )}
                </div>
              </div>
            </ModuleFormDocument>
          </ModuleFormLayout>
        </main>
      </div>

      <ModuleActionBar
        actions={[
          {
            id: 'preview',
            label: 'PREVIA A4',
            icon: <Eye size={18} />,
            variant: 'secondary',
            onClick: () => setPreviewItem(form)
          },
          {
            id: 'share',
            label: 'COMPARTIR',
            icon: <Share2 size={18} />,
            variant: 'info',
            onClick: () => requirePro(() => setShowShareModal(true))
          },
          {
            id: 'print',
            label: 'IMPRIMIR PDF',
            icon: <Printer size={18} />,
            variant: 'warning',
            onClick: () => requirePro(() => printElementAsDocument('pdf-share-fleet', `Checklist_${form.plate || 'Flota'}`))
          },
          {
            id: 'save',
            label: 'GUARDAR',
            icon: <Save size={18} />,
            variant: 'primary',
            onClick: (e) => {
              e.preventDefault();
              requirePro(handleSave);
            }
          }
        ]}
      />

      {previewItem && (
        <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/80 bg-slate-800/90">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-500/20 text-amber-400 rounded-xl">
                  <FileText size={20} />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-white leading-tight m-0">
                    Vista Previa A4 • Checklist Pre-Operacional de Flota
                  </h2>
                  <p className="text-xs text-slate-400 m-0">
                    {previewItem.plate || 'Vehículo'} • {previewItem.sgcCode || 'HHPG-01-01'} Rev.{previewItem.sgcRevision ?? '00'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPreviewPdf(previewItem)}
                  disabled={isDownloadingPdf}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                >
                  <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => requirePro(() => printElementAsDocument('pdf-preview-fleet', `Checklist_${previewItem.plate || 'Flota'}`))}
                  className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-500 rounded-xl transition-colors cursor-pointer"
                >
                  <Printer size={15} /> Imprimir A4
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-950/70 flex justify-center">
              <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                <FleetPdfGenerator
                  customId="pdf-preview-fleet"
                  data={{
                    ...previewItem,
                    professionalSignature: previewItem.professionalSignature || professional.signature,
                    professionalName: previewItem.professionalName || professional.name,
                    professionalLicense: previewItem.professionalLicense || professional.license,
                    professionalStamp: previewItem.professionalStamp || professional.stamp,
                    signatures: {
                      driver: previewItem.driverSignature || previewItem.signatures?.driver || '',
                      inspector: previewItem.supervisorSignature || previewItem.signatures?.inspector || ''
                    }
                  }}
                  checklistItems={activeItems}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        elementIdToPrint="pdf-share-fleet"
        title="Inspección Vehicular"
        text={`Inspección Vehículo ${form.plate} (${form.sgcCode || 'HHPG-01-01'}) - Estado: ${form.status}`}
        rawMessage={`Inspección Vehículo ${form.plate} (${form.sgcCode || 'HHPG-01-01'}) - Estado: ${form.status}`}
        fileName={`Checklist_${form.sgcCode || 'HHPG-01-01'}_${form.plate || 'Vehiculo'}.pdf`}
      />

      <div className="ats-pdf-offscreen" aria-hidden="true">
        <FleetPdfGenerator
          customId="pdf-share-fleet"
          data={{
            ...form,
            professionalSignature: form.professionalSignature || professional.signature,
            professionalName: form.professionalName || professional.name,
            professionalLicense: form.professionalLicense || professional.license,
            professionalStamp: form.professionalStamp || professional.stamp,
            signatures: {
              driver: form.driverSignature || form.signatures?.driver || '',
              inspector: form.supervisorSignature || form.signatures?.inspector || ''
            }
          }}
          checklistItems={activeItems}
        />
      </div>
    </div>
  );
}
