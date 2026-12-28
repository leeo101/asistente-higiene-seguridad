import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes, Plus, Search, Calendar, Download, Trash2,
  AlertTriangle, CheckCircle2, ShieldAlert,
  Edit2, Eye, FileSpreadsheet,
  Sliders, ShieldCheck,
  Building, Printer, X
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  getRackLocalTodayIso,
  getRackDatePlusOneYear,
  evaluateRackInspectionValidity,
  filterRacksByCompany,
  evaluateIram38500Deformation,
  buildRackInspectionCapaPayload,
  buildExpiredRackCapaPayload,
  escapeCsvCell,
} from '../utils/rackHelpers';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import toast from 'react-hot-toast';
import {
  RackSystem,
  RackInspectionReport,
  RackDamageItem,
  RackType,
  RackRiskLevel,
  RACK_TYPE_LABELS,
  RACK_RISK_INFO,
  DEFAULT_RACKS,
  DEFAULT_RACK_INSPECTIONS
} from '../data/rackInspectionData';
import {
  generateRackTechnicalReportPdf,
  generateRackLockoutTagPdf
} from '../utils/rackInspectionPdfGenerator';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import SignatureCanvas from '../components/SignatureCanvas';

const STORAGE_RACKS_KEY = 'hys_rack_systems_data';
const STORAGE_INSPECTIONS_KEY = 'hys_rack_inspections_data';

export default function RackInspectionManager(): React.ReactElement | null {
  useDocumentTitle('Inspección de Racks y Estanterías (IRAM 38500)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();

  // Tabs principales
  const [activeTab, setActiveTab] = useState<'racks' | 'inspections' | 'criteria'>('racks');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Estados de datos
  const [racks, setRacks] = useState<RackSystem[]>([]);
  const [inspections, setInspections] = useState<RackInspectionReport[]>([]);

  // Modales
  const [showRackModal, setShowRackModal] = useState(false);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [showInspectionDetailModal, setShowInspectionDetailModal] = useState(false);
  const [selectedInspectionForDetail, setSelectedInspectionForDetail] = useState<RackInspectionReport | null>(null);
  const [editingRack, setEditingRack] = useState<RackSystem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<{ type: 'rack' | 'inspection'; id: string } | null>(null);

  // Formulario de Rack
  const [rackForm, setRackForm] = useState<Partial<RackSystem>>({
    rackCode: 'RACK-04',
    warehouseSector: 'Nave Central - Pasillo 04',
    rackType: 'selectivo',
    manufacturer: 'Mecalux',
    installationYear: new Date().getFullYear(),
    totalBays: 6,
    totalLevels: 4,
    maxBayLoadKg: 12000,
    maxLevelLoadKg: 2000,
    lastInspectionDate: getRackLocalTodayIso(),
    nextInspectionDate: getRackDatePlusOneYear(),
    currentStatus: 'conforme'
  });

  // Formulario de Inspección
  const [inspectionForm, setInspectionForm] = useState<Partial<RackInspectionReport>>(() => {
    const pro = getSavedProfessionalData();
    return {
      rackId: '',
      rackCode: '',
      warehouseSector: '',
      inspectionDate: getRackLocalTodayIso(),
      inspectorTitle: pro.profession || 'INSPECTOR TÉCNICO IRAM 38500',
      inspectorName: pro.name || 'Lic. en Higiene y Seguridad',
      inspectorRegistration: pro.license || 'Mat. HyS Profesional',
      overallResult: 'conforme',
      generalChecks: {
        loadPlatesPresent: false,
        safetyPinsPresent: false,
        groundAnchorsSecured: false,
        columnProtectorsPresent: false,
        verticalityCompliant: false,
        clearAisles: false,
        palletConditionGood: false
      },
      damages: [],
      conclusions: 'La estantería inspeccionada cumple satisfactoriamente con los parámetros de la Norma IRAM 38500. Sin deformaciones de riesgo.',
      actionPlan: 'Continuar con las inspecciones periódicas anuales y chequeos visuales semanales por el personal de depósito.',
      immediateUnloadRequired: false
    };
  });

  // Estado temporal de daño a agregar en el modal de inspección
  const [newDamage, setNewDamage] = useState<Partial<RackDamageItem>>({
    bayNumber: 1,
    levelNumber: 1,
    component: 'puntal',
    componentLabel: 'Puntal en Plano de Pasillo',
    damageLevel: 'ambar',
    measuredDeformationMm: 4.5,
    allowableToleranceMm: 3.0,
    description: '',
    correctiveAction: 'Reparación o sustitución en menos de 4 semanas.',
    isResolved: false
  });

  // Calculadora interactiva de flechas IRAM (Pestaña Criterios)
  const [calcComponent, setCalcComponent] = useState<'puntal_trans' | 'puntal_long' | 'larguero'>('puntal_trans');
  const [calcMeasuredMm, setCalcMeasuredMm] = useState<number>(4.0);
  const [calcBeamLengthM, setCalcBeamLengthM] = useState<number>(2.7);

  // Carga inicial LocalStorage + sincronización
  useEffect(() => {
    const loadData = () => {
      try {
        const storedRacks = localStorage.getItem(STORAGE_RACKS_KEY);
        if (storedRacks) {
          const parsed = safeGetLocalStorage<RackSystem[]>(STORAGE_RACKS_KEY, DEFAULT_RACKS);
          setRacks(Array.isArray(parsed) ? parsed : DEFAULT_RACKS);
        } else {
          setRacks(DEFAULT_RACKS);
          localStorage.setItem(STORAGE_RACKS_KEY, JSON.stringify(DEFAULT_RACKS));
        }

        const storedInspections = localStorage.getItem(STORAGE_INSPECTIONS_KEY);
        if (storedInspections) {
          const parsed = safeGetLocalStorage<RackInspectionReport[]>(STORAGE_INSPECTIONS_KEY, DEFAULT_RACK_INSPECTIONS);
          setInspections(Array.isArray(parsed) ? parsed : DEFAULT_RACK_INSPECTIONS);
        } else {
          setInspections(DEFAULT_RACK_INSPECTIONS);
          localStorage.setItem(STORAGE_INSPECTIONS_KEY, JSON.stringify(DEFAULT_RACK_INSPECTIONS));
        }
      } catch {
        setRacks(DEFAULT_RACKS);
        setInspections(DEFAULT_RACK_INSPECTIONS);
      }
    };

    loadData();
    window.addEventListener('storage', loadData);
    return () => window.removeEventListener('storage', loadData);
  }, [syncPulse]);

  const saveRacks = (updated: RackSystem[]) => {
    setRacks(updated);
    localStorage.setItem(STORAGE_RACKS_KEY, JSON.stringify(updated));
    syncCollection(STORAGE_RACKS_KEY, updated);
  };

  const saveInspections = (updated: RackInspectionReport[]) => {
    setInspections(updated);
    localStorage.setItem(STORAGE_INSPECTIONS_KEY, JSON.stringify(updated));
    syncCollection(STORAGE_INSPECTIONS_KEY, updated);
  };

  const companyRacks = useMemo(
    () => filterRacksByCompany(racks, activeCompany),
    [racks, activeCompany]
  );

  const companyInspections = useMemo(
    () => filterRacksByCompany(inspections, activeCompany),
    [inspections, activeCompany]
  );

  const handleCreateInspectionCapa = (insp: RackInspectionReport) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildRackInspectionCapaPayload(insp, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción Correctiva (CAPA) generada por inspección IRAM 38500');
  };

  const handleCreateExpiredRackCapa = (rack: RackSystem) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildExpiredRackCapaPayload(rack, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`CAPA creada por inspección anual vencida en ${rack.rackCode}`);
  };

  // KPIs
  const totalRacks = companyRacks.length;
  const greenRacks = companyRacks.filter(r => r.currentStatus === 'conforme').length;
  const amberRacks = companyRacks.filter(r => r.currentStatus === 'riesgo_ambar').length;
  const redRacks = companyRacks.filter(r => r.currentStatus === 'peligro_rojo').length;

  // Filtrado de racks
  const filteredRacks = useMemo(() => {
    return companyRacks.filter(r => {
      const matchesSearch =
        r.rackCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.warehouseSector.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.manufacturer.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'all' || r.currentStatus === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [companyRacks, searchTerm, filterStatus]);

  // Filtrado de inspecciones
  const filteredInspections = useMemo(() => {
    return companyInspections.filter(i => {
      const matchesSearch =
        i.rackCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
        i.warehouseSector.toLowerCase().includes(searchTerm.toLowerCase()) ||
        i.inspectorName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        filterStatus === 'all' ||
        (filterStatus === 'conforme' && i.overallResult === 'conforme') ||
        (filterStatus === 'riesgo_ambar' && i.overallResult === 'riesgo_ambar') ||
        (filterStatus === 'peligro_rojo' && i.overallResult === 'peligro_rojo_descarga_inmediata');
      return matchesSearch && matchesStatus;
    });
  }, [companyInspections, searchTerm, filterStatus]);

  // Manejo de Rack (Crear/Editar)
  const handleOpenCreateRackModal = () => {
    setEditingRack(null);
    setRackForm({
      rackCode: `RACK-${String(companyRacks.length + 1).padStart(2, '0')}`,
      warehouseSector: 'Nave Central - Pasillo 01',
      rackType: 'selectivo',
      manufacturer: 'Mecalux / Estantería Metálica',
      installationYear: new Date().getFullYear(),
      totalBays: 6,
      totalLevels: 4,
      maxBayLoadKg: 12000,
      maxLevelLoadKg: 2000,
      lastInspectionDate: getRackLocalTodayIso(),
      nextInspectionDate: getRackDatePlusOneYear(),
      currentStatus: 'conforme'
    });
    setShowRackModal(true);
  };

  const handleEditRack = (r: RackSystem) => {
    setEditingRack(r);
    setRackForm({ ...r });
    setShowRackModal(true);
  };

  const handleSaveRack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackForm.rackCode || !rackForm.warehouseSector) {
      toast.error('Complete el código y sector del rack');
      return;
    }

    const typeKey = (rackForm.rackType || 'selectivo') as RackType;
    const typeLabel = RACK_TYPE_LABELS[typeKey] || 'Selectivo Convencional';

    if (editingRack) {
      const updated = racks.map(r =>
        r.id === editingRack.id
          ? ({
              ...r,
              ...rackForm,
              companyId: r.companyId || activeCompany?.id,
              rackType: typeKey,
              rackTypeLabel: typeLabel
            } as RackSystem)
          : r
      );
      saveRacks(updated);
      toast.success('Rack actualizado correctamente');
    } else {
      const newRack: RackSystem = {
        ...(rackForm as RackSystem),
        id: `rack-${Date.now()}`,
        companyId: activeCompany?.id,
        rackType: typeKey,
        rackTypeLabel: typeLabel,
        currentStatus: rackForm.currentStatus || 'conforme'
      };
      saveRacks([newRack, ...racks]);
      toast.success('Nuevo rack incorporado al inventario');
    }

    setShowRackModal(false);
  };

  // Manejo de Inspección
  const handleOpenCreateInspectionModal = (targetRack?: RackSystem) => {
    const defaultTarget = targetRack || companyRacks[0];
    if (!defaultTarget) {
      toast.error('Debe registrar al menos una estantería antes de inspeccionar');
      return;
    }

    const pro = getSavedProfessionalData();
    setInspectionForm({
      rackId: defaultTarget.id,
      rackCode: defaultTarget.rackCode,
      warehouseSector: defaultTarget.warehouseSector,
      inspectionDate: getRackLocalTodayIso(),
      inspectorTitle: pro.profession || 'INSPECTOR TÉCNICO IRAM 38500',
      inspectorName: pro.name || 'Lic. en Higiene y Seguridad',
      inspectorRegistration: pro.license || 'Mat. HyS Profesional',
      overallResult: 'conforme',
      generalChecks: {
        loadPlatesPresent: false,
        safetyPinsPresent: false,
        groundAnchorsSecured: false,
        columnProtectorsPresent: false,
        verticalityCompliant: false,
        clearAisles: false,
        palletConditionGood: false
      },
      damages: [],
      conclusions: 'La estructura responde a las exigencias normativas IRAM 38500 sin deformaciones críticas.',
      actionPlan: 'Mantener control visual preventivo y limpieza de pasillos.',
      immediateUnloadRequired: false
    });
    setShowInspectionModal(true);
  };

  // Agregar Daño al formulario de inspección
  const handleAddDamageToInspection = () => {
    if (!newDamage.description) {
      toast.error('Ingrese una breve descripción del daño observado');
      return;
    }

    const damageItem: RackDamageItem = {
      id: `dmg-${Date.now()}`,
      bayNumber: Number(newDamage.bayNumber) || 1,
      levelNumber: Number(newDamage.levelNumber) || 0,
      component: newDamage.component || 'puntal',
      componentLabel: newDamage.componentLabel || 'Puntal de Bastidor',
      damageLevel: newDamage.damageLevel || 'ambar',
      measuredDeformationMm: Number(newDamage.measuredDeformationMm) || 0,
      allowableToleranceMm: Number(newDamage.allowableToleranceMm) || 3.0,
      description: newDamage.description || '',
      correctiveAction: newDamage.correctiveAction || 'Reparar según norma.',
      isResolved: false
    };

    const updatedDamages = [...(inspectionForm.damages || []), damageItem];

    // Reevaluación automática de resultado global según daños
    const hasRed = updatedDamages.some(d => d.damageLevel === 'rojo');
    const hasAmber = updatedDamages.some(d => d.damageLevel === 'ambar');

    const newOverall = hasRed
      ? 'peligro_rojo_descarga_inmediata'
      : hasAmber
      ? 'riesgo_ambar'
      : 'conforme';

    setInspectionForm({
      ...inspectionForm,
      damages: updatedDamages,
      overallResult: newOverall,
      immediateUnloadRequired: hasRed,
      conclusions: hasRed
        ? 'ALTO RIESGO DE COLAPSO ESTRUCTURAL (Semáforo ROJO). Se constata daño severo que exige descarga inmediata de vanos afectados conforme a Norma IRAM 38500.'
        : hasAmber
        ? 'Estantería en Nivel Ámbar. Deformación superior a tolerancia sin colapso inminente. Prohibida la recarga tras retirar pallets.'
        : inspectionForm.conclusions
    });

    setNewDamage({
      bayNumber: 1,
      levelNumber: 1,
      component: 'puntal',
      componentLabel: 'Puntal de Bastidor',
      damageLevel: 'ambar',
      measuredDeformationMm: 4.5,
      allowableToleranceMm: 3.0,
      description: '',
      correctiveAction: 'Reparación o sustitución antes de 4 semanas.',
      isResolved: false
    });

    toast.success('Daño clasificado y añadido a la matriz de inspección');
  };

  const handleRemoveDamageFromInspection = (id: string) => {
    const updatedDamages = (inspectionForm.damages || []).filter(d => d.id !== id);
    const hasRed = updatedDamages.some(d => d.damageLevel === 'rojo');
    const hasAmber = updatedDamages.some(d => d.damageLevel === 'ambar');

    const newOverall = hasRed
      ? 'peligro_rojo_descarga_inmediata'
      : hasAmber
      ? 'riesgo_ambar'
      : 'conforme';

    setInspectionForm({
      ...inspectionForm,
      damages: updatedDamages,
      overallResult: newOverall,
      immediateUnloadRequired: hasRed
    });
  };

  // Guardar Inspección
  const handleSaveInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectionForm.rackId || !inspectionForm.inspectorName) {
      toast.error('Complete el inspector y seleccione el rack inspeccionado');
      return;
    }

    const newReport: RackInspectionReport = {
      ...(inspectionForm as RackInspectionReport),
      id: `insp-${Date.now()}`,
      companyId: activeCompany?.id,
      createdAt: getRackLocalTodayIso()
    };

    saveInspections([newReport, ...inspections]);

    // Actualizar también el status del Rack en la tabla de racks
    const newRackStatus =
      newReport.overallResult === 'peligro_rojo_descarga_inmediata'
        ? 'peligro_rojo'
        : newReport.overallResult === 'riesgo_ambar'
        ? 'riesgo_ambar'
        : 'conforme';

    const updatedRacks = racks.map(r =>
      r.id === newReport.rackId
        ? {
            ...r,
            currentStatus: newRackStatus as any,
            lastInspectionDate: newReport.inspectionDate,
            nextInspectionDate: getRackDatePlusOneYear(newReport.inspectionDate)
          }
        : r
    );
    saveRacks(updatedRacks);

    setShowInspectionModal(false);
    toast.success('Protocolo de inspección IRAM 38500 guardado exitosamente');
  };

  // Confirmar eliminación
  const handleConfirmDelete = () => {
    if (!confirmDeleteId) return;

    if (confirmDeleteId.type === 'rack') {
      const updated = racks.filter(r => r.id !== confirmDeleteId.id);
      saveRacks(updated);
      toast.success('Estantería eliminada del inventario');
    } else {
      const updated = inspections.filter(i => i.id !== confirmDeleteId.id);
      saveInspections(updated);
      toast.success('Protocolo de inspección eliminado');
    }

    setConfirmDeleteId(null);
  };

  // Generación de PDFs
  const handleDownloadTechnicalReport = (insp: RackInspectionReport) => {
    const rack = racks.find(r => r.id === insp.rackId);
    const companyName = activeCompany?.name || 'Establecimiento Logístico S.A.';
    const companyCuit = activeCompany?.cuit || '30-71234567-8';
    try {
      generateRackTechnicalReportPdf(insp, rack, companyName, companyCuit);
      toast.success('Informe técnico pericial en PDF generado');
    } catch (e) {
      console.error('Error generando PDF de Rack:', e);
      toast.error('No se pudo generar el documento');
    }
  };

  const handleDownloadLockoutTag = (insp: RackInspectionReport) => {
    const rack = racks.find(r => r.id === insp.rackId);
    const companyName = activeCompany?.name || 'Establecimiento Logístico S.A.';
    try {
      generateRackLockoutTagPdf(insp, rack, companyName);
      toast.success('Cartel A4 de Bloqueo/Habilitación generado');
    } catch (e) {
      console.error('Error generando Cartel de Rack:', e);
      toast.error('No se pudo generar el cartel');
    }
  };

  // Exportar a CSV
  const handleExportCSV = () => {
    if (companyRacks.length === 0) {
      toast.error('No hay datos para exportar');
      return;
    }

    const headers = [
      'Código',
      'Sector',
      'Tipo',
      'Fabricante',
      'Año',
      'Vanos',
      'Niveles',
      'Carga Nivel (Kg)',
      'Carga Vano (Kg)',
      'Última Inspección',
      'Próxima Inspección',
      'Estado',
    ];
    const rows = companyRacks.map(r => [
      escapeCsvCell(r.rackCode),
      escapeCsvCell(r.warehouseSector),
      escapeCsvCell(r.rackTypeLabel),
      escapeCsvCell(r.manufacturer),
      escapeCsvCell(r.installationYear),
      escapeCsvCell(r.totalBays),
      escapeCsvCell(r.totalLevels),
      escapeCsvCell(r.maxLevelLoadKg),
      escapeCsvCell(r.maxBayLoadKg),
      escapeCsvCell(r.lastInspectionDate),
      escapeCsvCell(r.nextInspectionDate),
      escapeCsvCell(r.currentStatus),
    ]);

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Inventario_Racks_IRAM38500_${getRackLocalTodayIso()}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Inventario de estanterías descargado en CSV');
  };

  // Cálculo en vivo de la calculadora IRAM
  const calcResult = useMemo(
    () => evaluateIram38500Deformation(calcComponent, calcMeasuredMm, calcBeamLengthM),
    [calcComponent, calcMeasuredMm, calcBeamLengthM]
  );

  const inputCls =
    'w-full px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors';

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        {/* Encabezado Industrial Técnico */}
        <ModuleHeader
          title="Inspección de Racks y Estanterías Metálicas"
          subtitle="Auditoría pericial y evaluación de deformaciones estructurales bajo Norma IRAM 38500 y UNE-EN 15635: clasificación Verde / Ámbar / Rojo, anclajes y cartelería oficial."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[var(--color-text-muted)] transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-[var(--color-text-muted)]" />
                Exportar CSV
              </button>
              <button
                onClick={handleOpenCreateRackModal}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors"
              >
                <Plus className="w-4 h-4 text-[#F59E0B]" />
                Nuevo Rack
              </button>
              <button
                onClick={() => handleOpenCreateInspectionModal()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Nueva Inspección
              </button>
            </div>
          }
        />

        {/* Tarjetas KPI de Semáforo IRAM 38500 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Total Estanterías</p>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{totalRacks}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Racks inventariados</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-muted)] shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'conforme' ? 'all' : 'conforme')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'conforme' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Semáforo Verde</p>
              <p className="text-2xl font-bold font-mono text-[#16A34A] mt-1">{greenRacks}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Operativos y conformes</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 flex items-center justify-center text-[#16A34A] shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'riesgo_ambar' ? 'all' : 'riesgo_ambar')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'riesgo_ambar' ? 'border-[#D97706]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Semáforo Ámbar</p>
              <p className="text-2xl font-bold font-mono text-[#D97706] mt-1">{amberRacks}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Reparar &lt; 4 semanas</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#D97706]/10 border border-[#D97706]/25 flex items-center justify-center text-[#D97706] shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'peligro_rojo' ? 'all' : 'peligro_rojo')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'peligro_rojo' ? 'border-[#DC2626]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">Semáforo Rojo</p>
              <p className={`text-2xl font-bold font-mono mt-1 ${redRacks > 0 ? 'text-[#DC2626]' : 'text-[var(--color-text)]'}`}>{redRacks}</p>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Descarga inmediata</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/25 flex items-center justify-center text-[#DC2626] shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </button>
        </div>

        {/* Selector de Pestañas */}
        <div className="flex border-b border-[var(--color-border)] gap-6 text-xs sm:text-sm font-semibold overflow-x-auto">
          <button
            onClick={() => setActiveTab('racks')}
            className={`pb-3 transition-colors relative flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'racks' ? 'text-[#F59E0B] border-b-2 border-[#F59E0B]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Boxes className="w-4 h-4" />
            Inventario de Racks (<span className="font-mono">{companyRacks.length}</span>)
          </button>
          <button
            onClick={() => setActiveTab('inspections')}
            className={`pb-3 transition-colors relative flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'inspections' ? 'text-[#F59E0B] border-b-2 border-[#F59E0B]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Protocolos IRAM (<span className="font-mono">{companyInspections.length}</span>)
          </button>
          <button
            onClick={() => setActiveTab('criteria')}
            className={`pb-3 transition-colors relative flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'criteria' ? 'text-[#F59E0B] border-b-2 border-[#F59E0B]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Calculadora IRAM 38500
          </button>
        </div>

        {/* PESTAÑA 1: INVENTARIO DE RACKS */}
        {activeTab === 'racks' && (
          <div className="space-y-4">
            {/* Filtros */}
            <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Buscar rack por código, pasillo o fabricante..."
                  className="w-full pl-9 pr-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>

              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                aria-label="Filtrar por estado del semáforo"
                className="px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
              >
                <option value="all">Todos los Semáforos</option>
                <option value="conforme">Verde (Conforme)</option>
                <option value="riesgo_ambar">Ámbar (Reparación)</option>
                <option value="peligro_rojo">Rojo (Descarga)</option>
              </select>
            </div>

            {filteredRacks.length === 0 ? (
              <EmptyStateIllustrated
                title="No se encontraron estanterías"
                description="Incorpore su primer rack para iniciar el seguimiento estructural IRAM 38500."
                actionLabel="Registrar Rack"
                onAction={handleOpenCreateRackModal}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRacks.map(rack => {
                  const isRed = rack.currentStatus === 'peligro_rojo';
                  const isAmber = rack.currentStatus === 'riesgo_ambar';
                  const validity = evaluateRackInspectionValidity(rack.nextInspectionDate);
                  const isExpired = validity.status === 'expired';
                  const isExpiring = validity.status === 'expiring';

                  const leftBorderClass = isRed || isExpired
                    ? 'border-l-[#DC2626]'
                    : isAmber || isExpiring
                    ? 'border-l-[#D97706]'
                    : 'border-l-[#16A34A]';

                  return (
                    <div
                      key={rack.id}
                      className={`bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 ${leftBorderClass} hover:border-[var(--color-text-muted)] rounded-lg p-4 flex flex-col justify-between transition-colors`}
                    >
                      <div>
                        {/* Header tarjeta */}
                        <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)]">
                            {rack.rackCode}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border ${
                                isRed
                                  ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                                  : isAmber
                                  ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                  : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                              }`}
                            >
                              {isRed ? 'Semáforo Rojo' : isAmber ? 'Semáforo Ámbar' : 'Conforme'}
                            </span>
                            {isExpired && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-[#DC2626] text-white">
                                Insp. Vencida
                              </span>
                            )}
                            {isExpiring && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-[#F59E0B] text-[#0B0D10]">
                                Vence en {validity.daysRemaining}d
                              </span>
                            )}
                          </div>
                        </div>

                        <h3 className="font-bold text-[var(--color-text)] text-sm mb-1">
                          {rack.warehouseSector}
                        </h3>

                        <p className="text-xs text-[var(--color-text-muted)] mb-3 flex items-center gap-1.5">
                          <Building className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{rack.rackTypeLabel} · {rack.manufacturer} ({rack.installationYear})</span>
                        </p>

                        {/* Ficha técnica de carga */}
                        <div className="bg-[var(--color-background)] p-3 rounded-md border border-[var(--color-border)] grid grid-cols-2 gap-2 text-xs mb-3">
                          <div>
                            <span className="text-[10px] text-[var(--color-text-muted)] block uppercase">Carga / Nivel</span>
                            <span className="font-mono font-bold text-[var(--color-text)]">
                              {rack.maxLevelLoadKg.toLocaleString('es-AR')} Kg
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[var(--color-text-muted)] block uppercase">Carga / Vano</span>
                            <span className="font-mono font-bold text-[var(--color-text)]">
                              {rack.maxBayLoadKg.toLocaleString('es-AR')} Kg
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[var(--color-text-muted)] block uppercase">Vanos</span>
                            <span className="font-mono font-bold text-[var(--color-text)]">{rack.totalBays}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[var(--color-text-muted)] block uppercase">Niveles</span>
                            <span className="font-mono font-bold text-[var(--color-text)]">{rack.totalLevels}</span>
                          </div>
                        </div>

                        <div className="text-[11px] font-mono text-[var(--color-text-muted)] flex items-center justify-between mb-3 px-0.5">
                          <span>Últ: {rack.lastInspectionDate}</span>
                          <span className={isExpired ? 'text-[#DC2626] font-semibold' : isExpiring ? 'text-[#D97706] font-semibold' : ''}>
                            Vence: {rack.nextInspectionDate}
                          </span>
                        </div>
                      </div>

                      {/* Acciones */}
                      <div className="pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-1">
                          <button
                            onClick={() => handleOpenCreateInspectionModal(rack)}
                            className="flex-1 py-1.5 px-3 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                            Inspeccionar
                          </button>

                          {isExpired && (
                            <button
                              onClick={() => handleCreateExpiredRackCapa(rack)}
                              title="Generar CAPA por inspección anual vencida"
                              className="py-1.5 px-2.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-[11px] font-bold transition-colors flex items-center gap-1 shrink-0"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              CAPA
                            </button>
                          )}
                        </div>

                        <TableActions
                          actions={[
                            {
                              id: 'edit',
                              label: 'Editar datos del rack',
                              icon: <Edit2 className="w-4 h-4" />,
                              onClick: () => handleEditRack(rack),
                            },
                            {
                              id: 'delete',
                              label: 'Eliminar rack',
                              icon: <Trash2 className="w-4 h-4" />,
                              onClick: () => setConfirmDeleteId({ type: 'rack', id: rack.id }),
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 2: PROTOCOLOS DE INSPECCIÓN */}
        {activeTab === 'inspections' && (
          <div className="space-y-4">
            <div className="bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Buscar acta por rack o inspector..."
                  className="w-full pl-9 pr-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg text-xs text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B]"
                />
              </div>

              <button
                onClick={() => handleOpenCreateInspectionModal()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus className="w-4 h-4" />
                Registrar Nueva Inspección
              </button>
            </div>

            {filteredInspections.length === 0 ? (
              <EmptyStateIllustrated
                title="Sin protocolos de inspección"
                description="No hay inspecciones que coincidan con la búsqueda. Realice la primera auditoría IRAM 38500."
                actionLabel="Nueva Inspección"
                onAction={() => handleOpenCreateInspectionModal()}
              />
            ) : (
              <div className="space-y-3">
                {filteredInspections.map(insp => {
                  const isRed = insp.overallResult === 'peligro_rojo_descarga_inmediata';
                  const isAmber = insp.overallResult === 'riesgo_ambar';
                  const leftBorderClass = isRed
                    ? 'border-l-[#DC2626]'
                    : isAmber
                    ? 'border-l-[#D97706]'
                    : 'border-l-[#16A34A]';

                  return (
                    <div
                      key={insp.id}
                      className={`bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 ${leftBorderClass} rounded-lg p-4 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 hover:border-[var(--color-text-muted)] transition-colors`}
                    >
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)]">
                            {insp.rackCode}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border ${
                              isRed
                                ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                                : isAmber
                                ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            }`}
                          >
                            {isRed ? 'Peligro Rojo (Descarga)' : isAmber ? 'Riesgo Ámbar' : 'Conforme'}
                          </span>
                          <span className="text-xs font-mono text-[var(--color-text-muted)] flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> {insp.inspectionDate}
                          </span>
                        </div>

                        <h4 className="font-bold text-[var(--color-text)] text-sm">
                          {insp.warehouseSector}
                        </h4>

                        <p className="text-xs text-[var(--color-text-muted)] line-clamp-1">
                          Inspector: <strong className="text-[var(--color-text)]">{insp.inspectorName}</strong> ({insp.inspectorRegistration})
                          {insp.damages.length > 0 && ` · ${insp.damages.length} daño(s) clasificado(s)`}
                        </p>
                      </div>

                      {/* Botones de acción del protocolo */}
                      <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-border)]">
                        {(isRed || isAmber) && (
                          <button
                            onClick={() => handleCreateInspectionCapa(insp)}
                            title="Generar Acción Correctiva (CAPA) por desvío estructural IRAM 38500"
                            className="px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold transition-colors flex items-center gap-1"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" /> CAPA
                          </button>
                        )}
                        <button
                          onClick={() => handleDownloadTechnicalReport(insp)}
                          className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[#F59E0B]" /> Informe PDF
                        </button>
                        <button
                          onClick={() => handleDownloadLockoutTag(insp)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors flex items-center gap-1.5 border ${
                            isRed
                              ? 'bg-[#DC2626] text-white border-[#DC2626] hover:opacity-90'
                              : isAmber
                              ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] hover:bg-[#D97706]'
                              : 'bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)] hover:border-[#16A34A]'
                          }`}
                          title="Descargar Cartel A4 para colgar en el rack"
                        >
                          <Printer className="w-3.5 h-3.5" /> Cartel A4
                        </button>

                        <TableActions
                          actions={[
                            {
                              id: 'detail',
                              label: 'Ver detalle del acta',
                              icon: <Eye className="w-4 h-4" />,
                              onClick: () => {
                                setSelectedInspectionForDetail(insp);
                                setShowInspectionDetailModal(true);
                              },
                            },
                            {
                              id: 'delete',
                              label: 'Eliminar protocolo',
                              icon: <Trash2 className="w-4 h-4" />,
                              onClick: () => setConfirmDeleteId({ type: 'inspection', id: insp.id }),
                              danger: true,
                            },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA 3: CALCULADORA Y CRITERIOS TÉCNICOS IRAM 38500 */}
        {activeTab === 'criteria' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Calculadora en vivo */}
            <div className="lg:col-span-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-5">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[#F59E0B]" />
                <h3 className="font-bold text-[var(--color-text)] text-sm uppercase tracking-wide">Calculador de Tolerancias</h3>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Ingrese la deformación medida con regla de 1 metro para clasificar el semáforo normativo automáticamente.
              </p>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Componente Estructural</label>
                <select
                  value={calcComponent}
                  onChange={e => setCalcComponent(e.target.value as any)}
                  className={inputCls}
                >
                  <option value="puntal_trans">Puntal: Plano del Bastidor (Transversal / Fondo)</option>
                  <option value="puntal_long">Puntal: Plano del Pasillo (Longitudinal / Frente)</option>
                  <option value="larguero">Larguero: Flecha Vertical bajo Carga (L/200)</option>
                </select>
              </div>

              {calcComponent === 'larguero' && (
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                    Luz del Larguero: <strong className="font-mono text-[#F59E0B]">{calcBeamLengthM} m</strong>
                  </label>
                  <input
                    type="range"
                    min="1.5"
                    max="4.0"
                    step="0.1"
                    value={calcBeamLengthM}
                    onChange={e => setCalcBeamLengthM(Number(e.target.value))}
                    className="w-full accent-[#F59E0B]"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
                    <span>1.5m</span>
                    <span>2.7m (3 pallets)</span>
                    <span>4.0m</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">
                  Flecha / Deformación Medida: <strong className="font-mono text-[#F59E0B]">{calcMeasuredMm} mm</strong>
                </label>
                <input
                  type="range"
                  min="0"
                  max="25"
                  step="0.5"
                  value={calcMeasuredMm}
                  onChange={e => setCalcMeasuredMm(Number(e.target.value))}
                  className="w-full accent-[#F59E0B]"
                />
                <div className="flex justify-between text-[10px] font-mono text-[var(--color-text-muted)] mt-1">
                  <span>0 mm</span>
                  <span>10 mm</span>
                  <span>25 mm</span>
                </div>
              </div>

              {/* Dictamen Resultante */}
              <div
                className={`p-4 rounded-lg border ${
                  calcResult.level === 'rojo'
                    ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
                    : calcResult.level === 'ambar'
                    ? 'bg-[#D97706]/10 border-[#D97706]/30 text-[#D97706]'
                    : 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A]'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-xs uppercase tracking-wider">{calcResult.label}</span>
                  <span className="text-[11px] font-mono font-bold">Tol: {calcResult.tol} mm</span>
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-text)]">{calcResult.text}</p>
              </div>
            </div>

            {/* Cuadro de Normas y Criterios Oficiales IRAM 38500 */}
            <div className="lg:col-span-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
              <h3 className="font-bold text-[var(--color-text)] text-sm uppercase tracking-wide flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
                Criterios de Tolerancia y Desplome IRAM 38500 / EN 15635
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                  <h4 className="font-bold text-[#F59E0B]">Puntal en Plano del Bastidor (Fondo)</h4>
                  <p className="text-[var(--color-text-muted)]">
                    Con una regla de acero de 1.000 mm apoyada en el puntal, la flecha máxima admisible en el plano de la celosía es de <strong className="font-mono text-[var(--color-text)]">3,0 mm</strong>.
                  </p>
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] bg-[var(--color-surface)] p-2 rounded border border-[var(--color-border)]">
                    • &gt; 3,0 mm y &lt; 6,0 mm: Semáforo Ámbar.<br />
                    • &gt; 6,0 mm: Semáforo Rojo (descarga).
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                  <h4 className="font-bold text-[#F59E0B]">Puntal en Plano del Pasillo (Frente)</h4>
                  <p className="text-[var(--color-text-muted)]">
                    Con una regla de 1.000 mm en la cara frontal expuesta a las uñas del autoelevador, la flecha máxima admisible es de <strong className="font-mono text-[var(--color-text)]">5,0 mm</strong>.
                  </p>
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] bg-[var(--color-surface)] p-2 rounded border border-[var(--color-border)]">
                    • &gt; 5,0 mm y &lt; 10,0 mm: Semáforo Ámbar.<br />
                    • &gt; 10,0 mm: Semáforo Rojo (descarga).
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                  <h4 className="font-bold text-[#16A34A]">Largueros (Flecha Vertical)</h4>
                  <p className="text-[var(--color-text-muted)]">
                    Bajo carga máxima nominal, la flecha elástica no debe superar <strong className="font-mono text-[var(--color-text)]">L / 200</strong>.
                  </p>
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] bg-[var(--color-surface)] p-2 rounded border border-[var(--color-border)]">
                    Ej: Vano de 2.700 mm → flecha máx. 13,5 mm.
                  </div>
                </div>

                <div className="p-3.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                  <h4 className="font-bold text-[var(--color-text)]">Verticalidad y Desplome</h4>
                  <p className="text-[var(--color-text-muted)]">
                    El desaplomo de los bastidores no debe superar <strong className="font-mono text-[var(--color-text)]">H / 200</strong> desde la solera hasta la coronación.
                  </p>
                  <div className="text-[11px] font-mono text-[var(--color-text-muted)] bg-[var(--color-surface)] p-2 rounded border border-[var(--color-border)]">
                    Ej: Rack de 8 m de altura → desvío máx. 40 mm.
                  </div>
                </div>
              </div>

              {/* Explicación de las 3 fases del semáforo */}
              <div className="pt-3 border-t border-[var(--color-border)] space-y-2.5">
                <h4 className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                  Significado Oficial de los Niveles de Daño
                </h4>
                <div className="p-3 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 text-xs">
                  <strong className="text-[#16A34A] block mb-0.5">{RACK_RISK_INFO.verde.title}</strong>
                  <span className="text-[var(--color-text)]">{RACK_RISK_INFO.verde.actionDescription}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#D97706]/10 border border-[#D97706]/25 text-xs">
                  <strong className="text-[#D97706] block mb-0.5">{RACK_RISK_INFO.ambar.title}</strong>
                  <span className="text-[var(--color-text)]">{RACK_RISK_INFO.ambar.actionDescription}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/25 text-xs">
                  <strong className="text-[#DC2626] block mb-0.5">{RACK_RISK_INFO.rojo.title}</strong>
                  <span className="text-[var(--color-text)]">{RACK_RISK_INFO.rojo.actionDescription}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL 1: NUEVO / EDITAR RACK */}
        {showRackModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <Boxes className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">
                      {editingRack ? 'Editar Estantería / Rack' : 'Nueva Estantería Industrial'}
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)]">Registro técnico para control IRAM 38500</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRackModal(false)}
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveRack} className="flex-1 overflow-y-auto p-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Código Identificatorio *</label>
                    <input
                      type="text"
                      required
                      value={rackForm.rackCode || ''}
                      onChange={e => setRackForm({ ...rackForm, rackCode: e.target.value })}
                      placeholder="Ej: RACK-A01"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Tipo de Estantería</label>
                    <select
                      value={rackForm.rackType || 'selectivo'}
                      onChange={e => setRackForm({ ...rackForm, rackType: e.target.value as RackType })}
                      className={inputCls}
                    >
                      {Object.entries(RACK_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Sector y Pasillo de Almacén *</label>
                  <input
                    type="text"
                    required
                    value={rackForm.warehouseSector || ''}
                    onChange={e => setRackForm({ ...rackForm, warehouseSector: e.target.value })}
                    placeholder="Ej: Nave Central - Pasillo 03 (Cabecera Logística)"
                    className={inputCls}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Fabricante del Sistema</label>
                    <input
                      type="text"
                      value={rackForm.manufacturer || ''}
                      onChange={e => setRackForm({ ...rackForm, manufacturer: e.target.value })}
                      placeholder="Ej: Mecalux / Sotic / AR Racking"
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Año de Montaje</label>
                    <input
                      type="number"
                      value={rackForm.installationYear || new Date().getFullYear()}
                      onChange={e => setRackForm({ ...rackForm, installationYear: Number(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Cantidad Vanos</label>
                    <input
                      type="number"
                      value={rackForm.totalBays || 6}
                      onChange={e => setRackForm({ ...rackForm, totalBays: Number(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Niveles Altura</label>
                    <input
                      type="number"
                      value={rackForm.totalLevels || 4}
                      onChange={e => setRackForm({ ...rackForm, totalLevels: Number(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Carga Nivel (Kg)</label>
                    <input
                      type="number"
                      value={rackForm.maxLevelLoadKg || 2000}
                      onChange={e => setRackForm({ ...rackForm, maxLevelLoadKg: Number(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Carga Vano (Kg)</label>
                    <input
                      type="number"
                      value={rackForm.maxBayLoadKg || 12000}
                      onChange={e => setRackForm({ ...rackForm, maxBayLoadKg: Number(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--color-border)] flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowRackModal(false)}
                    className="px-4 py-2 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold hover:border-[var(--color-text-muted)] transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors"
                  >
                    {editingRack ? 'Guardar Cambios' : 'Registrar Estantería'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 2: NUEVA INSPECCIÓN IRAM 38500 */}
        {showInspectionModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-4xl max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">Protocolo de Inspección IRAM 38500 / EN 15635</h3>
                    <p className="text-xs text-[var(--color-text-muted)]">Relevamiento pericial y categorización de semáforo</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowInspectionModal(false)}
                  className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveInspection} className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Rack e Inspector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Estantería a Inspeccionar *</label>
                    <select
                      value={inspectionForm.rackId || ''}
                      onChange={e => {
                        const target = racks.find(r => r.id === e.target.value);
                        if (target) {
                          setInspectionForm({
                            ...inspectionForm,
                            rackId: target.id,
                            rackCode: target.rackCode,
                            warehouseSector: target.warehouseSector
                          });
                        }
                      }}
                      className={inputCls}
                    >
                      {racks.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.rackCode} — {r.warehouseSector}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Fecha de Inspección</label>
                    <input
                      type="date"
                      value={inspectionForm.inspectionDate || ''}
                      onChange={e => setInspectionForm({ ...inspectionForm, inspectionDate: e.target.value })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Inspector / Profesional *</label>
                    <input
                      type="text"
                      required
                      value={inspectionForm.inspectorName || ''}
                      onChange={e => setInspectionForm({ ...inspectionForm, inspectorName: e.target.value })}
                      placeholder="Lic. / Ing. Especialista"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* 1. Checklist de 7 puntos */}
                <div className="space-y-3 pt-3 border-t border-[var(--color-border)]">
                  <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider">
                    1. Verificación de Dispositivos y Condiciones Generales
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {[
                      { key: 'loadPlatesPresent', label: 'Placas de carga admisible visibles en cabeceras' },
                      { key: 'safetyPinsPresent', label: '100% de pasadores/clavijas de seguridad colocados' },
                      { key: 'groundAnchorsSecured', label: 'Anclajes a solera firmes y sin roturas' },
                      { key: 'columnProtectorsPresent', label: 'Protectores de puntal en esquinas y túneles' },
                      { key: 'verticalityCompliant', label: 'Verticalidad y plomo dentro de tolerancia (H/200)' },
                      { key: 'clearAisles', label: 'Pasillos libres de obstáculos y acopios en suelo' },
                      { key: 'palletConditionGood', label: 'Pallets utilizados en buen estado (sin roturas)' }
                    ].map(item => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] cursor-pointer hover:border-[#F59E0B] transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={!!(inspectionForm.generalChecks as any)?.[item.key]}
                          onChange={e =>
                            setInspectionForm({
                              ...inspectionForm,
                              generalChecks: {
                                ...inspectionForm.generalChecks!,
                                [item.key]: e.target.checked
                              }
                            })
                          }
                          className="rounded accent-[#F59E0B]"
                        />
                        <span className="text-[var(--color-text)]">{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* 2. Matriz de Daños y Clasificación de Semáforo */}
                <div className="space-y-4 pt-3 border-t border-[var(--color-border)]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider">
                      2. Registro de Deformaciones y Clasificación por Semáforo
                    </h4>
                    <span className="text-xs font-mono text-[var(--color-text-muted)]">
                      {inspectionForm.damages?.length || 0} daño(s)
                    </span>
                  </div>

                  {/* Formulario para añadir daño */}
                  <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Vano #</label>
                        <input
                          type="number"
                          value={newDamage.bayNumber}
                          onChange={e => setNewDamage({ ...newDamage, bayNumber: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md font-mono text-[var(--color-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Nivel #</label>
                        <input
                          type="number"
                          value={newDamage.levelNumber}
                          onChange={e => setNewDamage({ ...newDamage, levelNumber: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md font-mono text-[var(--color-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Elemento</label>
                        <select
                          value={newDamage.component}
                          onChange={e => {
                            const val = e.target.value as any;
                            const label =
                              val === 'puntal'
                                ? 'Puntal de Bastidor'
                                : val === 'larguero'
                                ? 'Larguero'
                                : val === 'diagonal_arriostramiento'
                                ? 'Diagonal de Bastidor'
                                : val === 'placa_base'
                                ? 'Placa Base / Anclaje'
                                : 'Clavija de Seguridad';
                            setNewDamage({ ...newDamage, component: val, componentLabel: label });
                          }}
                          className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-[var(--color-text)]"
                        >
                          <option value="puntal">Puntal</option>
                          <option value="larguero">Larguero</option>
                          <option value="diagonal_arriostramiento">Diagonal Bastidor</option>
                          <option value="placa_base">Placa Base</option>
                          <option value="clavija_seguridad">Clavija Conector</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Semáforo</label>
                        <select
                          value={newDamage.damageLevel}
                          onChange={e => setNewDamage({ ...newDamage, damageLevel: e.target.value as RackRiskLevel })}
                          className={`w-full px-2.5 py-1.5 border rounded-md font-bold ${
                            newDamage.damageLevel === 'rojo'
                              ? 'bg-[#DC2626]/10 border-[#DC2626] text-[#DC2626]'
                              : newDamage.damageLevel === 'ambar'
                              ? 'bg-[#D97706]/10 border-[#D97706] text-[#D97706]'
                              : 'bg-[#16A34A]/10 border-[#16A34A] text-[#16A34A]'
                          }`}
                        >
                          <option value="verde">Verde (Vigilancia)</option>
                          <option value="ambar">Ámbar (Reparar)</option>
                          <option value="rojo">Rojo (Descarga Inmediata)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Flecha / Deformación Medida (mm)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={newDamage.measuredDeformationMm}
                          onChange={e => setNewDamage({ ...newDamage, measuredDeformationMm: Number(e.target.value) })}
                          placeholder="Ej: 5.5"
                          className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md font-mono text-[var(--color-text)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[var(--color-text-muted)] mb-1">Descripción del Impacto / Daño</label>
                        <input
                          type="text"
                          value={newDamage.description}
                          onChange={e => setNewDamage({ ...newDamage, description: e.target.value })}
                          placeholder="Ej: Abolladura a 50cm de solera por impacto de uña"
                          className="w-full px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-[var(--color-text)]"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <input
                        type="text"
                        value={newDamage.correctiveAction}
                        onChange={e => setNewDamage({ ...newDamage, correctiveAction: e.target.value })}
                        placeholder="Acción correctiva obligatoria..."
                        className="flex-1 px-2.5 py-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddDamageToInspection}
                        className="px-4 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors shrink-0"
                      >
                        + Añadir Daño
                      </button>
                    </div>
                  </div>

                  {/* Lista de daños cargados */}
                  {inspectionForm.damages && inspectionForm.damages.length > 0 && (
                    <div className="space-y-2">
                      {inspectionForm.damages.map(dmg => (
                        <div
                          key={dmg.id}
                          className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between text-xs gap-3"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                                dmg.damageLevel === 'rojo'
                                  ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                                  : dmg.damageLevel === 'ambar'
                                  ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                  : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                              }`}
                            >
                              {dmg.damageLevel}
                            </span>
                            <span className="font-bold text-[var(--color-text)]">
                              Vano {dmg.bayNumber} / Niv {dmg.levelNumber} — {dmg.componentLabel}
                            </span>
                            <span className="text-[var(--color-text-muted)] text-[11px] font-mono">
                              ({dmg.measuredDeformationMm} mm): {dmg.description}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveDamageFromInspection(dmg.id)}
                            className="text-[var(--color-text-muted)] hover:text-[#DC2626] p-1"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Dictamen Global y Conclusiones */}
                <div className="space-y-3 pt-3 border-t border-[var(--color-border)]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider">
                      3. Dictamen Pericial Global
                    </h4>
                    <span
                      className={`text-xs font-bold px-3 py-1 rounded ${
                        inspectionForm.overallResult === 'peligro_rojo_descarga_inmediata'
                          ? 'bg-[#DC2626] text-white'
                          : inspectionForm.overallResult === 'riesgo_ambar'
                          ? 'bg-[#F59E0B] text-[#0B0D10]'
                          : 'bg-[#16A34A] text-white'
                      }`}
                    >
                      {inspectionForm.overallResult === 'peligro_rojo_descarga_inmediata'
                        ? 'PELIGRO ROJO (DESCARGA INMEDIATA)'
                        : inspectionForm.overallResult === 'riesgo_ambar'
                        ? 'RIESGO ÁMBAR (REPARAR < 4 SEM)'
                        : 'CONFORME (OPERATIVO)'}
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Conclusiones del Inspector</label>
                    <textarea
                      rows={2}
                      value={inspectionForm.conclusions || ''}
                      onChange={e => setInspectionForm({ ...inspectionForm, conclusions: e.target.value })}
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Plan de Acción / Medidas Exigidas</label>
                    <textarea
                      rows={2}
                      value={inspectionForm.actionPlan || ''}
                      onChange={e => setInspectionForm({ ...inspectionForm, actionPlan: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* 4. Firmas de Responsabilidad Técnica */}
                <div className="space-y-3 pt-3 border-t border-[var(--color-border)]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <h4 className="text-xs font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                      4. Firmas y Responsables (Digital o Convencional)
                    </h4>
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      Opcional: si no firma en pantalla, se imprimirán recuadros físicos
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Título / Rama Profesional</label>
                      <input
                        type="text"
                        value={inspectionForm.inspectorTitle || ''}
                        onChange={e => setInspectionForm({ ...inspectionForm, inspectorTitle: e.target.value })}
                        placeholder="Ej: Lic. en Higiene y Seguridad"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Nombre Inspector HyS</label>
                      <input
                        type="text"
                        value={inspectionForm.inspectorName || ''}
                        onChange={e => setInspectionForm({ ...inspectionForm, inspectorName: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1">Matrícula Profesional</label>
                      <input
                        type="text"
                        value={inspectionForm.inspectorRegistration || ''}
                        onChange={e => setInspectionForm({ ...inspectionForm, inspectorRegistration: e.target.value })}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="bg-[var(--color-background)] p-2.5 rounded-lg border border-[var(--color-border)]">
                      <SignatureCanvas
                        label="Firma Inspector Técnico HyS"
                        initialImage={inspectionForm.inspectorSignature}
                        onSave={(sig) => setInspectionForm(prev => ({ ...prev, inspectorSignature: sig || undefined }))}
                        height={110}
                      />
                    </div>
                    <div className="bg-[var(--color-background)] p-2.5 rounded-lg border border-[var(--color-border)]">
                      <SignatureCanvas
                        label="Firma Responsable Almacén / Logística"
                        initialImage={inspectionForm.responsibleSignature}
                        onSave={(sig) => setInspectionForm(prev => ({ ...prev, responsibleSignature: sig || undefined }))}
                        height={110}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer Modal Actions */}
                <div className="pt-4 border-t border-[var(--color-border)] flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowInspectionModal(false)}
                    className="px-4 py-2 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold hover:border-[var(--color-text-muted)] transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold transition-colors"
                  >
                    Guardar Protocolo IRAM 38500
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 3: DETALLE DE INSPECCIÓN */}
        {showInspectionDetailModal && selectedInspectionForDetail && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
              <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between bg-[var(--color-background)]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <Boxes className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--color-text)] text-base">
                      Acta IRAM 38500: <span className="font-mono">{selectedInspectionForDetail.rackCode}</span>
                    </h3>
                    <p className="text-xs text-[var(--color-text-muted)] font-mono">
                      {selectedInspectionForDetail.inspectionDate} · Inspector: {selectedInspectionForDetail.inspectorName}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleDownloadTechnicalReport(selectedInspectionForDetail)}
                    className="px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    onClick={() => setShowInspectionDetailModal(false)}
                    className="p-2 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface)] transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[var(--color-text)]">
                <div>
                  <h5 className="font-bold text-[#F59E0B] uppercase tracking-wider mb-1.5">Conclusiones Periciales</h5>
                  <p className="p-3 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] leading-relaxed">
                    {selectedInspectionForDetail.conclusions}
                  </p>
                </div>

                {selectedInspectionForDetail.actionPlan && (
                  <div>
                    <h5 className="font-bold text-[#F59E0B] uppercase tracking-wider mb-1.5">Plan de Acción Exigido</h5>
                    <p className="p-3 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] leading-relaxed whitespace-pre-line">
                      {selectedInspectionForDetail.actionPlan}
                    </p>
                  </div>
                )}

                <div>
                  <h5 className="font-bold text-[#F59E0B] uppercase tracking-wider mb-2">
                    Daños Estructurales Registrados (<span className="font-mono">{selectedInspectionForDetail.damages.length}</span>)
                  </h5>
                  {selectedInspectionForDetail.damages.length === 0 ? (
                    <p className="text-[#16A34A] italic">No se hallaron deformaciones mecánicas. Estantería conforme.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedInspectionForDetail.damages.map(d => (
                        <div key={d.id} className="p-3 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] space-y-1">
                          <div className="flex items-center justify-between font-bold text-[var(--color-text)]">
                            <span>Vano {d.bayNumber} / Nivel {d.levelNumber} — {d.componentLabel}</span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded uppercase border ${
                                d.damageLevel === 'rojo'
                                  ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                                  : d.damageLevel === 'ambar'
                                  ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                  : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                              }`}
                            >
                              Semáforo {d.damageLevel}
                            </span>
                          </div>
                          <p className="text-[var(--color-text-muted)] font-mono">
                            Deformación: {d.measuredDeformationMm} mm (Tolerancia: {d.allowableToleranceMm} mm)
                          </p>
                          <p className="text-[var(--color-text)]"><strong>Observación:</strong> {d.description}</p>
                          <p className="text-[#D97706]"><strong>Medida:</strong> {d.correctiveAction}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal de confirmación para eliminar */}
        <ConfirmModal
          isOpen={!!confirmDeleteId}
          title={confirmDeleteId?.type === 'rack' ? '¿Eliminar Estantería?' : '¿Eliminar Protocolo?'}
          message="Esta acción no se puede deshacer. Los registros físicos y PDF emitidos conservarán su validez."
          confirmText="Eliminar Definitivamente"
          onConfirm={handleConfirmDelete}
          onClose={() => setConfirmDeleteId(null)}
          type="danger"
        />
      </div>
    </AnimatedPage>
  );
}
