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
import ModuleHeader from '../components/ModuleHeader';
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
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import {
  evaluateFleetInspectionStatus,
  validateFleetInspectionForEmission,
  summarizeFleetHistory,
  cloneFleetInspectionForShift,
  buildFleetCapaPayload,
  formatFleetCsv,
  formatFleetArgDate,
  generateSequentialFleetCode,
  buildFleetPdfFileName,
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
    label: 'Conoce las 10 Reglas para Salvar Vidas (IOGP / Operadora)'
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
  const { activeCompany, companies } = useCompany();
  const hasActiveCompany = Boolean(activeCompany && activeCompany.id !== 'all');
  const navigate = useNavigate();
  const location = useLocation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'apto' | 'no_apto'>('all');
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  useDocumentTitle(isEdit ? 'Editar Inspección de Vehículo' : 'Control de Flota y Transporte de Cargas');

  // Todos los puntos inician sin responder (Pendiente) — nunca pre-aprobados
  const initialChecklist: Record<string, string> = {};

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
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Historial de flota exportado a CSV.');
  };

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const fileName = `${buildFleetPdfFileName(item)}.pdf`;
        const blob = await generatePdfBlob('pdf-preview-fleet');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir A4.');
          return;
        }
        await deliverPdfBlob(blob, fileName);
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
        label: String(it.label || '').replace(/\(YPF\s*\/\s*Vista\)/gi, '(IOGP / Operadora)')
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

  const activeItemsForMode = (cargoMode?: string, vehicleType?: string) => {
    const vt = String(vehicleType || '').toLowerCase();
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
    if (cargoMode === 'operaciones_campo') {
      if (vt.includes('cisterna')) {
        return customChecklistItems.filter((i) => !i.category.startsWith('Cargas Sólidas'));
      }
      if (vt.includes('hidrogr') || vt.includes('tubular') || vt.includes('generales')) {
        return customChecklistItems.filter((i) => !i.category.startsWith('Cargas Líquidas'));
      }
      if (vt.includes('camioneta') || vt.includes('autom')) {
        return customChecklistItems.filter(
          (i) => !i.category.startsWith('Cargas Líquidas') && !i.category.startsWith('Cargas Sólidas')
        );
      }
    }
    return customChecklistItems;
  };

  const getCurrentTimeHHMM = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const buildEmptyFleetForm = () => ({
    sgcCode: 'HH-PO 01-17',
    sgcProcedure: 'Inspección de Operaciones en Campo',
    sgcRevision: '04',
    sgcValidityDate: new Date().toISOString().split('T')[0],
    companyId: hasActiveCompany ? activeCompany?.id || '' : '',
    companyName: hasActiveCompany ? activeCompany?.name || '' : '',
    vehicleId: '',
    vehicleType: 'Camión Cisterna (Cargas Líquidas)',
    cargoMode: 'operaciones_campo',
    cargoSubstance: '',
    cargoVolumeOrWeight: '',
    trailerPlate: '',
    originDestination: '',
    fieldLocation: '',
    optCard: '',
    brandModel: '',
    plate: '',
    mileage: '',
    date: new Date().toISOString().split('T')[0],
    time: getCurrentTimeHHMM(),
    driver: '',
    inspector: '',
    checklist: initialChecklist,
    observations: '',
    status: 'Pendiente',
    signatures: {
      driver: '',
      inspector: ''
    },
    driverSignature: '',
    professionalSignature: '',
    supervisorSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  });

  const [form, setForm] = useState<any>(() => buildEmptyFleetForm());

  useEffect(() => {
    if (!isEdit && hasActiveCompany && activeCompany) {
      setForm((prev: any) => ({
        ...prev,
        companyId: prev.companyId || activeCompany.id || '',
        companyName: prev.companyName || activeCompany.name || '',
      }));
    }
  }, [activeCompany, hasActiveCompany, isEdit]);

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
    () => activeItemsForMode(form.cargoMode, form.vehicleType),
    [customChecklistItems, form.cargoMode, form.vehicleType]
  );

  // Recalcular estado Apto / No Apto / Pendiente y evitar estados mutuamente excluyentes en Operaciones en Campo
  const updateChecklist = (id: string, value: string) => {
    setForm((prev: any) => {
      const newChecklist = { ...prev.checklist, [id]: value };
      if (id === 'campo_estacionada_senalizada' && value === 'ok' && newChecklist.campo_unidad_operando === 'ok') {
        newChecklist.campo_unidad_operando = 'na';
      } else if (id === 'campo_unidad_operando' && value === 'ok' && newChecklist.campo_estacionada_senalizada === 'ok') {
        newChecklist.campo_estacionada_senalizada = 'na';
      }
      const itemsToCheck = activeItemsForMode(prev.cargoMode, prev.vehicleType);
      const evalRes = evaluateFleetInspectionStatus(newChecklist, itemsToCheck);
      return {
        ...prev,
        checklist: newChecklist,
        status: evalRes.status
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
    const itemsForCard = activeItemsForMode(item.cargoMode, item.vehicleType);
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
    const cleanCompany = String(form.companyName || (hasActiveCompany ? activeCompany?.name : '') || '').trim();

    const validation = validateFleetInspectionForEmission(
      { ...form, companyName: cleanCompany, plate: cleanPlate, driver: cleanDriver },
      activeItems
    );

    if (!validation.valid) {
      toast.error(validation.errors[0], { duration: 5000 });
      return;
    }

    const saved = safeGetLocalStorage<any[]>('fleet_inspections_db', []);
    let updated;
    const evalStatus = validation.evalResult;
    const inspectionCode = form.inspectionCode || generateSequentialFleetCode(saved);

    const formWithSignatures = {
      ...form,
      inspectionCode,
      plate: cleanPlate,
      driver: cleanDriver,
      status: evalStatus.status,
      companyId: form.companyId || (hasActiveCompany ? activeCompany?.id : ''),
      companyName: cleanCompany,
      company: cleanCompany,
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
        id: inspectionCode,
        createdAt: new Date().toISOString()
      };
      updated = [newForm, ...saved];
      toast.success(
        evalStatus.status === 'No Apto'
          ? `Inspección ${inspectionCode} guardada como NO APTA / BLOQUEADA`
          : `Inspección ${inspectionCode} guardada como APTA`
      );
    }

    localStorage.setItem('fleet_inspections_db', JSON.stringify(updated));
    syncCollection('fleet_inspections_db', updated);
    setInspections(updated);

    setIsFormVisible(false);
    setIsEdit(false);
    setForm(buildEmptyFleetForm());
    window.scrollTo(0, 0);
  };

  // Estadísticas del checklist activo (sin asumir 'ok' en ítems sin responder)
  const stats = useMemo(() => {
    const ev = evaluateFleetInspectionStatus(form.checklist, activeItems);
    return {
      total: activeItems.length,
      ok: ev.okCount,
      fail: ev.failCount,
      na: ev.naCount,
      pending: ev.pendingCount,
      status: ev.status,
    };
  }, [activeItems, form.checklist]);

  const groupedCategories = useMemo(
    () => Array.from(new Set(activeItems.map((i) => i.category))),
    [activeItems]
  );

  // ─── VISTA 1: LISTADO E HISTORIAL DE INSPECCIONES ───────────────────────────
  if (!isFormVisible && !isEdit) {
    return (
      <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text)] pb-24">
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <ModuleHeader
            breadcrumbs={[
              { label: 'Inicio', to: '/' },
              { label: 'Control de Flota y Transporte' }
            ]}
            title="Control de Flota y Transporte de Cargas"
            subtitle="Checklists pre-operacionales codificados (SGC) para vehículos livianos, cisternas (petróleo, gasolina, agua) y material tubular / hidrogrúa."
            action={
              <button
                type="button"
                onClick={() => setIsFormVisible(true)}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <Plus size={16} strokeWidth={2.5} /> Nueva Inspección
              </button>
            }
          />

          <main className="space-y-4">
            {/* Acceso directo al Tablero de Vencimientos */}
            <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wide text-[var(--color-text)]">
                  Seguimiento de vencimientos de Tanques, Hidrogrúas, Eslingas y Carnets
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  Abrí el Tablero de Control Técnico con semáforo automático de alertas e importador de Excel.
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('/operations-control')}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-3.5 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs border border-[var(--color-border)] cursor-pointer shrink-0 transition-colors"
              >
                Ir al Tablero de Vencimientos →
              </button>
            </div>

            {/* 4 Tarjetas KPI de Flota */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div
                onClick={() => setFilterStatus('all')}
                className={`p-4 rounded-lg border cursor-pointer transition-colors bg-[var(--color-surface)] ${
                  filterStatus === 'all'
                    ? 'border-[#F59E0B]'
                    : 'border-[var(--color-border)] hover:border-[#F59E0B]/60'
                }`}
              >
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Total Inspecciones
                </div>
                <div className="font-mono text-2xl font-black text-[var(--color-text)] mt-1">{fleetSummary.total}</div>
              </div>
              <div
                onClick={() => setFilterStatus('apto')}
                className={`p-4 rounded-lg border cursor-pointer transition-colors bg-[var(--color-surface)] ${
                  filterStatus === 'apto'
                    ? 'border-[#16A34A]'
                    : 'border-[var(--color-border)] hover:border-[#16A34A]/60'
                }`}
              >
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#16A34A]">
                  Unidades Aptas
                </div>
                <div className="font-mono text-2xl font-black text-[#16A34A] mt-1">{fleetSummary.aptas}</div>
              </div>
              <div
                onClick={() => setFilterStatus('no_apto')}
                className={`p-4 rounded-lg border cursor-pointer transition-colors bg-[var(--color-surface)] ${
                  filterStatus === 'no_apto'
                    ? 'border-[#DC2626]'
                    : 'border-[var(--color-border)] hover:border-[#DC2626]/60'
                }`}
              >
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                  No Aptas / Bloqueadas
                </div>
                <div className="font-mono text-2xl font-black text-[#DC2626] mt-1">{fleetSummary.noAptas}</div>
              </div>
              <div className="p-4 rounded-lg border bg-[var(--color-surface)] border-[var(--color-border)]">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Cumplimiento Flota
                </div>
                <div className="font-mono text-2xl font-black text-[var(--color-text)] mt-1">
                  {fleetSummary.compliancePct !== null ? `${fleetSummary.compliancePct}%` : '—'}
                </div>
              </div>
            </div>

            {/* Barra de búsqueda, filtros y exportación */}
            <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
                    className="text-[var(--color-text-muted)] pointer-events-none"
                  />
                  <input
                    type="text"
                    placeholder="Buscar por patente, conductor, modelo o código SGC (ej. HHPG-01-01)..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ paddingLeft: '2.35rem', marginBottom: 0 }}
                    className="w-full pr-3 h-10 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium focus:border-[#F59E0B] focus:outline-none transition-colors"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 h-10 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs border border-[var(--color-border)] cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                >
                  <Download size={14} /> Exportar CSV
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {([
                  { id: 'all', label: `Todas (${fleetSummary.total})` },
                  { id: 'apto', label: `Aptas (${fleetSummary.aptas})` },
                  { id: 'no_apto', label: `No Aptas (${fleetSummary.noAptas})` },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer border transition-colors ${
                      filterStatus === tab.id
                        ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                        : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grilla de registros */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredInspections.length === 0 ? (
                <div className="col-span-full text-center py-12 px-6 bg-[var(--color-surface)] rounded-lg border border-dashed border-[var(--color-border)]">
                  <CarFront size={40} className="text-[var(--color-text-muted)] opacity-50 mx-auto mb-3" />
                  <h3 className="m-0 text-sm font-bold text-[var(--color-text)]">
                    No hay inspecciones vehiculares registradas
                  </h3>
                  <p className="m-0 mt-1 text-xs text-[var(--color-text-muted)]">
                    Hacé clic en “Nueva Inspección” para emitir el primer checklist codificado.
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
                      style={{ borderLeft: `3px solid ${isApto ? '#16A34A' : '#DC2626'}` }}
                      className="cursor-pointer p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-1">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                                {item.sgcCode || 'HHPG-01-01'} · Rev.{item.sgcRevision ?? '00'}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                {presetBadge}
                              </span>
                            </div>
                            <h3 className="m-0 text-base font-mono font-black uppercase text-[var(--color-text)] truncate">
                              {item.plate}
                            </h3>
                            <span className="text-[11px] font-mono text-[var(--color-text-muted)] flex items-center gap-1 mt-0.5">
                              <Calendar size={12} />{' '}
                              {formatFleetArgDate(item.date, '—')}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-black uppercase inline-flex items-center gap-1 shrink-0 border ${
                              isApto
                                ? 'bg-emerald-500/10 text-[#16A34A] border-[#16A34A]/30'
                                : 'bg-red-500/10 text-[#DC2626] border-[#DC2626]/30'
                            }`}
                          >
                            {isApto ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                            {item.status || 'APTO'}
                          </span>
                        </div>

                        <div className="p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="text-[var(--color-text-muted)]">Unidad:</span>
                            <strong className="text-[var(--color-text)] text-right truncate">
                              {item.vehicleType} {item.brandModel ? `· ${item.brandModel}` : ''}
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-[var(--color-text-muted)]">Conductor:</span>
                            <strong className="text-[var(--color-text)] truncate">{item.driver}</strong>
                          </div>
                          {item.cargoSubstance && (
                            <div className="flex justify-between gap-2">
                              <span className="text-[var(--color-text-muted)]">Carga:</span>
                              <strong className="text-[var(--color-text)] text-right truncate max-w-[180px]">
                                {item.cargoSubstance}
                              </strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--color-border)]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewItem(item);
                          }}
                          title="Vista Previa A4 y Descargar PDF"
                          style={{ boxShadow: 'none', marginBottom: 0 }}
                          className="py-1.5 px-2.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-[11px] font-bold border border-[var(--color-border)] inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <Eye size={13} /> PDF A4
                        </button>
                        {!isApto && (
                          <button
                            type="button"
                            onClick={(e) => handleCreateCapa(item, e)}
                            title="Crear CAPA por unidad No Apta"
                            style={{ boxShadow: 'none', marginBottom: 0 }}
                            className="py-1.5 px-2.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-bold border-none inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <ShieldAlert size={13} /> CAPA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleClone(item, e)}
                          title="Clonar inspección para nueva jornada"
                          style={{ boxShadow: 'none', marginBottom: 0 }}
                          className="p-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] cursor-pointer inline-flex items-center justify-center transition-colors"
                        >
                          <Copy size={13} />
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
                          style={{ boxShadow: 'none', marginBottom: 0 }}
                          className="flex-1 py-1.5 px-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-[11px] font-bold border-none inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                        >
                          <FileText size={13} /> Editar
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(item.id, e)}
                          title="Eliminar inspección"
                          style={{ boxShadow: 'none', marginBottom: 0 }}
                          className="p-1.5 rounded-md bg-[var(--color-background)] text-[#DC2626] border border-[#DC2626]/35 hover:bg-red-500/10 cursor-pointer inline-flex items-center justify-center transition-colors"
                        >
                          <Trash2 size={13} />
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
          <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs">
            <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#232830] bg-[#11151B]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-1.5 bg-[#F59E0B]/15 text-[#F59E0B] rounded-md shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-white leading-tight m-0 truncate">
                      Vista Previa A4 · Checklist Pre-Operacional de Flota
                    </h2>
                    <p className="font-mono text-[11px] text-slate-400 m-0 truncate">
                      {previewItem.plate || 'Vehículo'} · {previewItem.sgcCode || 'HHPG-01-01'} Rev.{previewItem.sgcRevision ?? '00'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                    disabled={isDownloadingPdf}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1E242C] hover:border-[#F59E0B] border border-[#2E3642] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => requirePro(() => printElementAsDocument('pdf-preview-fleet', buildFleetPdfFileName(previewItem), false))}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                  >
                    <Printer size={14} /> Imprimir A4
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className="p-1.5 text-slate-400 hover:text-white bg-transparent border border-transparent hover:border-[#2E3642] rounded-md transition-colors cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10]">
                <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md shadow-2xl border border-slate-300 h-fit">
                  <FleetPdfGenerator
                    customId="pdf-preview-fleet"
                    data={{
                      ...previewItem,
                      company: previewItem.company || activeCompany?.name || '',
                      professionalSignature: previewItem.professionalSignature || professional.signature,
                      professionalName: previewItem.professionalName || professional.name,
                      professionalLicense: previewItem.professionalLicense || professional.license,
                      professionalStamp: previewItem.professionalStamp || professional.stamp,
                      signatures: {
                        driver: previewItem.driverSignature || previewItem.signatures?.driver || '',
                        inspector: previewItem.supervisorSignature || previewItem.signatures?.inspector || ''
                      }
                    }}
                    checklistItems={activeItemsForMode(previewItem.cargoMode, previewItem.vehicleType)}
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
  const isApto = stats.status === 'Apto';
  const isPending = stats.status === 'Pendiente';

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text)] pb-16">
      <div className="container max-w-[1060px] mx-auto px-4">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Control de Flota', onClick: () => { setIsFormVisible(false); setIsEdit(false); } },
            { label: isEdit ? 'Editar Inspección' : 'Nueva Inspección' }
          ]}
          title={isEdit ? 'Editar Inspección Vehicular y de Carga' : 'Nueva Inspección Vehicular y de Carga'}
          subtitle="Checklist pre-operacional codificado (SGC) con puntos 100% editables para flota liviana, cargas líquidas y material tubular."
          action={
            <button
              type="button"
              onClick={() => {
                setIsFormVisible(false);
                setIsEdit(false);
              }}
              style={{ boxShadow: 'none', marginBottom: 0 }}
              className="px-3.5 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs border border-[var(--color-border)] cursor-pointer transition-colors"
            >
              ← Volver al listado
            </button>
          }
        />

        <main className="py-2">
          <ModuleFormLayout maxWidth={1060}>
            <ModuleFormDocument>
              {/* ── 1. MARGEN SUPERIOR: CODIFICACIÓN SGC (ISO 9001 / ISO 45001) ── */}
              <div className="mb-5 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
                      01 · Codificación Documental (Sistema de Gestión de Calidad / SGC)
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {form.includeSgcCoding !== false
                        ? 'Activada: sale impresa en el cuadro superior del PDF oficial.'
                        : 'Desactivada: no saldrá en el PDF.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, includeSgcCoding: form.includeSgcCoding === false })}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors border shrink-0 ${
                      form.includeSgcCoding !== false
                        ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                        : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                    }`}
                  >
                    <span
                      className={`inline-block w-2 h-2 rounded-full ${
                        form.includeSgcCoding !== false ? 'bg-[#0B0D10]' : 'bg-slate-400'
                      }`}
                    />
                    {form.includeSgcCoding !== false ? 'Incluir en PDF: SÍ' : 'Incluir en PDF: NO'}
                  </button>
                </div>
                {form.includeSgcCoding !== false && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 mt-3 pt-3 border-t border-[var(--color-border)]">
                    <div className="lg:col-span-3">
                      <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Código de Registro *
                      </label>
                      <input
                        type="text"
                        value={form.sgcCode ?? 'HHPG-01-01'}
                        onChange={(e) => setForm({ ...form, sgcCode: e.target.value.toUpperCase() })}
                        placeholder="Ej: HH-PO 01-17"
                        className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:border-[#F59E0B] outline-none"
                      />
                    </div>
                    <div className="lg:col-span-5">
                      <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Procedimiento Asociado
                      </label>
                      <input
                        type="text"
                        value={form.sgcProcedure ?? 'Procedimiento de Gestión 01'}
                        onChange={(e) => setForm({ ...form, sgcProcedure: e.target.value })}
                        placeholder="Ej: Inspección de Operaciones en Campo"
                        className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold text-xs focus:border-[#F59E0B] outline-none"
                      />
                    </div>
                    <div className="lg:col-span-1">
                      <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Rev.
                      </label>
                      <input
                        type="text"
                        value={form.sgcRevision ?? '00'}
                        onChange={(e) => setForm({ ...form, sgcRevision: e.target.value })}
                        placeholder="04"
                        className="w-full h-10 px-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs text-center focus:border-[#F59E0B] outline-none"
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <label className="block mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Fecha de Vigencia SGC
                      </label>
                      <input
                        type="date"
                        value={form.sgcValidityDate || form.date}
                        onChange={(e) => setForm({ ...form, sgcValidityDate: e.target.value })}
                        className="w-full h-10 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold text-xs focus:border-[#F59E0B] outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* ── 2. MODALIDAD DE TRANSPORTE Y DATOS DEL VEHÍCULO ── */}
              <div className="mb-5 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--color-border)] pb-3">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
                    <Truck size={15} className="text-[#F59E0B]" /> 02 · Datos de la Unidad, Conductor y Tipo de Carga
                  </span>
                  {/* Botones rápidos de modalidad */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'operaciones_campo', label: 'Operaciones en Campo (HH-PO 01-17)' },
                      { id: 'general', label: 'Vehículo Liviano (HHPG-01-01)' },
                      { id: 'liquida', label: 'Cargas Líquidas' },
                      { id: 'solida_tubular', label: 'Sólidas / Tubular' },
                      { id: 'mixta_ambas', label: 'Integral (Ambas)' }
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
                            vehicleType: preset.vehicleType
                          }));
                        }}
                        style={{ boxShadow: 'none', marginBottom: 0 }}
                        className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold border cursor-pointer transition-colors ${
                          form.cargoMode === m.id
                            ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                            : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Empresa / Razón Social *
                    </label>
                    {companies && companies.length > 0 ? (
                      <select
                        value={form.companyId || ''}
                        onChange={(e) => {
                          const sel = companies.find((c: any) => c.id === e.target.value);
                          setForm((prev: any) => ({
                            ...prev,
                            companyId: sel ? sel.id : '',
                            companyName: sel ? sel.name : prev.companyName,
                          }));
                        }}
                        className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs mb-1.5"
                      >
                        <option value="">-- Seleccionar empresa cliente --</option>
                        {companies.map((c: any) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <input
                      type="text"
                      value={form.companyName || ''}
                      onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                      placeholder="Razón social de la empresa"
                    />
                  </div>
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
                      className="w-full py-2.5 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-xs"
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
                      Supervisor / Control Despacho
                    </label>
                    <input
                      type="text"
                      value={form.inspector || ''}
                      onChange={(e) => setForm({ ...form, inspector: e.target.value })}
                      placeholder="Nombre del Supervisor / Control"
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-sm"
                    />
                  </div>
                </div>

                {/* Fila dedicada de KM / Fecha / Hora (sin cortes horizontales) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Kilometraje / Horómetro (Km / Hs) *
                    </label>
                    <input
                      type="number"
                      value={form.mileage}
                      onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                      placeholder="Ej: 120500"
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block mb-1.5 text-xs font-black uppercase text-slate-700 dark:text-slate-300">
                      Fecha de Inspección *
                    </label>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold text-sm"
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
                      className="w-full py-2.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-semibold text-sm"
                    />
                  </div>
                </div>

                {/* Bloque de Datos de Despacho de Carga y Campo (alineado inferiormente) */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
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
                          form.optCard === opt.value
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
                style={{ borderLeft: `4px solid ${isApto ? '#16A34A' : isPending ? '#F59E0B' : '#DC2626'}` }}
                className="mb-5 p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-md flex items-center justify-center text-white shrink-0 ${
                      isApto ? 'bg-[#16A34A]' : isPending ? 'bg-[#D97706]' : 'bg-[#DC2626]'
                    }`}
                  >
                    {isApto ? <ShieldCheck size={20} /> : <AlertTriangle size={20} />}
                  </div>
                  <div>
                    <h3 className="m-0 text-sm font-black uppercase tracking-tight text-[var(--color-text)]">
                      {isApto
                        ? 'UNIDAD APTA PARA SALIDA Y OPERACIÓN'
                        : isPending
                        ? `PENDIENTE DE INSPECCIÓN — ${stats.pending} ${stats.pending === 1 ? 'PUNTO' : 'PUNTOS'} SIN VERIFICAR`
                        : `NO APTA / BLOQUEADA — ${stats.fail} ${stats.fail === 1 ? 'FALLA DETECTADA' : 'FALLAS DETECTADAS'}`}
                    </h3>
                    <p className="m-0 font-mono text-[11px] font-semibold text-[var(--color-text-muted)]">
                      Total: {stats.total} · Sí/OK: {stats.ok} · Falla: {stats.fail} · Pend.: {stats.pending} · N/A: {stats.na}
                    </p>
                  </div>
                </div>
                <div
                  className={`py-1.5 px-3.5 text-white font-mono font-black rounded-md text-xs tracking-wider self-start sm:self-center ${
                    isApto ? 'bg-[#16A34A]' : isPending ? 'bg-[#D97706]' : 'bg-[#DC2626]'
                  }`}
                >
                  {isApto ? 'APTA' : isPending ? 'PENDIENTE' : 'NO APTA'}
                </div>
              </div>

              {/* ── 4. CHECKLIST PRE-OPERACIONAL AGRUPADO Y 100% EDITABLE ── */}
              <ModuleFormSection
                title="03 · Puntos del Checklist Pre-Operacional (Hacé clic en cualquier punto para editarlo)"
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
                          borderRadius: '6px',
                          boxShadow: 'none'
                        }}
                        className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold border-none cursor-pointer flex items-center justify-center gap-1"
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
                            const statusVal = form.checklist?.[item.id] || '';
                            return (
                              <div
                                key={item.id}
                                className="px-3.5 py-2.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                  <span className="w-6 h-6 mt-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono font-black text-xs flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  <textarea
                                    rows={item.label.length > 68 ? 2 : 1}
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
                                      padding: '0.25rem 0.5rem',
                                      border: '1px solid transparent',
                                      background: 'transparent',
                                      boxShadow: 'none',
                                      borderRadius: '8px',
                                      width: '100%',
                                      minWidth: 0
                                    }}
                                    className="hover:bg-slate-100/70 dark:hover:bg-slate-800/70 focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 outline-none text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-normal leading-snug resize-none"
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
                  <div className="p-1.5 rounded-md bg-[#F59E0B]/15 text-[#F59E0B]">
                    <Pencil size={18} />
                  </div>
                  <h3 className="m-0 font-mono text-sm font-bold uppercase tracking-wider text-[var(--color-text)]">
                    04 · Firmas y Autorizaciones del Checklist
                  </h3>
                </div>

                {/* Toggles de firmas */}
                <div className="no-print mb-5 p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg flex flex-col sm:flex-row items-center justify-between gap-3">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Incluir firmas en el PDF:
                  </span>
                  <div className="flex gap-1.5 flex-wrap justify-center">
                    {[
                      { id: 'operator', label: 'Conductor / Chofer' },
                      { id: 'professional', label: 'Profesional HyS' },
                      { id: 'supervisor', label: 'Supervisor / Control Despacho' }
                    ].map((sig) => {
                      const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                      return (
                        <button
                          key={sig.id}
                          type="button"
                          onClick={() => setShowSignatures((s: any) => ({ ...s, [sig.id]: !isChecked }))}
                          style={{ boxShadow: 'none', marginBottom: 0, minHeight: 'unset' }}
                          className={`inline-flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-md font-bold text-xs border transition-colors ${
                            isChecked
                              ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                              : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                          }`}
                        >
                          <CheckCircle2 size={14} className="shrink-0" />
                          <span>{sig.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Vista previa en hoja de las firmas (un solo QR y pie legal propio de Flota) */}
                <div className="mb-6">
                  <PdfSignatures
                    compact={true}
                    hideFooter={true}
                    hideQr={true}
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
                            title: 'CONDUCTOR / CHOFER ASIGNADO',
                            subtitle: (form.driver || 'Firma y Aclaración').toUpperCase(),
                            signatureUrl: form.driverSignature || null,
                            isProfessional: false
                          }
                        : null
                    }
                    box2={
                      showSignatures.professional
                        ? {
                            title: 'PROFESIONAL HYS',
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
                            title: 'SUPERVISOR / CONTROL DESPACHO',
                            subtitle: (form.inspector || 'Firma y Aclaración').toUpperCase(),
                            signatureUrl: form.supervisorSignature || null,
                            isProfessional: false
                          }
                        : null
                    }
                  />

                  <PdfBrandingFooter
                    legalVariant="fleet"
                    compact={true}
                    signedBy={professional.name || undefined}
                    timestamp={formatFleetArgDate(new Date())}
                  />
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
                        Firma Supervisor / Control Despacho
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
            onClick: () =>
              requirePro(() =>
                printElementAsDocument('pdf-share-fleet', buildFleetPdfFileName(form), false)
              )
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
        <div className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs">
          <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#232830] bg-[#11151B]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 bg-[#F59E0B]/15 text-[#F59E0B] rounded-md shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white leading-tight m-0 truncate">
                    Vista Previa A4 · Checklist Pre-Operacional de Flota
                  </h2>
                  <p className="font-mono text-[11px] text-slate-400 m-0 truncate">
                    {previewItem.plate || 'Vehículo'} · {previewItem.sgcCode || 'HHPG-01-01'} Rev.{previewItem.sgcRevision ?? '00'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadPreviewPdf(previewItem)}
                  disabled={isDownloadingPdf}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#1E242C] hover:border-[#F59E0B] border border-[#2E3642] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => requirePro(() => printElementAsDocument('pdf-preview-fleet', `Checklist_${previewItem.plate || 'Flota'}`))}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                >
                  <Printer size={14} /> Imprimir A4
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="p-1.5 text-slate-400 hover:text-white bg-transparent border border-transparent hover:border-[#2E3642] rounded-md transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10]">
              <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md shadow-2xl border border-slate-300 h-fit">
                <FleetPdfGenerator
                  customId="pdf-preview-fleet"
                  data={{
                    ...previewItem,
                    company: previewItem.company || activeCompany?.name || '',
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
        fileName={`${buildFleetPdfFileName(form)}.pdf`}
      />

      <div className="ats-pdf-offscreen" aria-hidden="true">
        <FleetPdfGenerator
          customId="pdf-share-fleet"
          data={{
            ...form,
            company: form.company || activeCompany?.name || '',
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
