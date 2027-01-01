import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  Plus,
  Search,
  FileText,
  Download,
  Upload,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  UserCheck,
  Gauge,
  Anchor,
  Container,
  Pencil,
  X,
  CreditCard,
  Bell,
  Filter
} from 'lucide-react';
import ExcelJS from 'exceljs';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import {
  TankHydroCertification,
  CisternPinCertification,
  RiggingGearItem,
  HydroDriverCredential,
  CalibrationEquipmentItem,
  RIGGING_TYPE_LABELS,
  INSTRUMENT_TYPE_LABELS,
  DEFAULT_TANK_HYDRO_CERTS,
  DEFAULT_CISTERN_PIN_CERTS,
  DEFAULT_RIGGING_GEAR,
  DEFAULT_HYDRO_DRIVERS,
  DEFAULT_CALIBRATION_EQUIPMENT,
  computeExpiryStatus,
  computeCisternStatus,
  getCisternPinExpiryDates,
  getDaysRemaining,
  formatOpsArgDate,
  getCurrentQuarterInspectionColor,
  buildDriverAuthorizedEquipment,
  ExpiryStatus
} from '../data/operationsControlData';
import OperationsPdfExportModal from '../components/OperationsPdfExportModal';

type TabKey = 'summary' | 'tanks_hydros' | 'cisterns' | 'rigging' | 'drivers' | 'instruments';

const STORAGE_KEYS = {
  tanksHydros: 'ops_tanks_hydros_db',
  cisterns: 'ops_cistern_pins_db',
  rigging: 'ops_rigging_gear_db',
  drivers: 'ops_hydro_drivers_db',
  instruments: 'ops_calibration_eq_db'
};

function loadStoredArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return [];
}

function StatusPill({ status, days }: { status: ExpiryStatus; days: number }) {
  if (status === 'baja') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
        BAJA / F. SERVICIO
      </span>
    );
  }
  if (status === 'pendiente') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/35">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        PENDIENTE / SIN CERT.
      </span>
    );
  }
  if (status === 'vencido') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-red-500/10 text-[#DC2626] border border-[#DC2626]/35">
        <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
        VENCIDO ({Math.abs(days)}d)
      </span>
    );
  }
  if (status === 'por_vencer') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-[#F59E0B]/40">
        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
        VENCE EN {days}d
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-emerald-500/10 text-[#16A34A] border border-[#16A34A]/35">
      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
      VIGENTE ({days}d)
    </span>
  );
}

const QUARTER_COLORS: Record<RiggingGearItem['quarterColorCode'], { label: string; dot: string }> = {
  azul: { label: 'Azul (1° Trim.)', dot: 'bg-blue-600' },
  amarillo: { label: 'Amarillo (2° Trim.)', dot: 'bg-amber-500' },
  verde: { label: 'Verde (3° Trim.)', dot: 'bg-emerald-600' },
  rojo: { label: 'Rojo (4° Trim.)', dot: 'bg-rose-600' }
};

export default function OperationsControlBoard(): React.ReactElement {
  useDocumentTitle('Tablero de Control: Hidrogrúas, Tanques, Izaje y Calibraciones');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const hasActiveCompany = Boolean(activeCompany && activeCompany.id !== 'all');
  const activeCompanyId = hasActiveCompany ? activeCompany?.id : undefined;
  const companyName = hasActiveCompany ? activeCompany?.name || '' : '';
  const companyCuit = hasActiveCompany ? (activeCompany as any)?.cuit || '' : '';

  const [pdfExportState, setPdfExportState] = useState<{
    mode: 'carnet' | 'report' | null;
    driver?: HydroDriverCredential | null;
  }>({ mode: null, driver: null });

  const [activeTab, setActiveTab] = useState<TabKey>('summary');
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [statusFilter, setStatusFilter] = useState<'all' | 'alerts'>('all');
  const [sgcHeader, setSgcHeader] = useState<{
    sgcCode: string;
    sgcProcedure: string;
    sgcRevision: string;
    sgcValidityDate: string;
  }>(() => {
    try {
      const saved = localStorage.getItem('ops_control_sgc_header_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      sgcCode: 'HHPG-02-01',
      sgcProcedure: 'Procedimiento de Gestión 02 — Control de Vencimientos e Izaje',
      sgcRevision: '00',
      sgcValidityDate: new Date().toISOString().slice(0, 10)
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem('ops_control_sgc_header_v1', JSON.stringify(sgcHeader));
    } catch {}
  }, [sgcHeader]);

  const [tanksHydros, setTanksHydros] = useState<TankHydroCertification[]>(() =>
    loadStoredArray<TankHydroCertification>(STORAGE_KEYS.tanksHydros)
  );
  const [cisterns, setCisterns] = useState<CisternPinCertification[]>(() =>
    loadStoredArray<CisternPinCertification>(STORAGE_KEYS.cisterns)
  );
  const [riggingGear, setRiggingGear] = useState<RiggingGearItem[]>(() =>
    loadStoredArray<RiggingGearItem>(STORAGE_KEYS.rigging)
  );
  const [drivers, setDrivers] = useState<HydroDriverCredential[]>(() =>
    loadStoredArray<HydroDriverCredential>(STORAGE_KEYS.drivers)
  );
  const [instruments, setInstruments] = useState<CalibrationEquipmentItem[]>(() =>
    loadStoredArray<CalibrationEquipmentItem>(STORAGE_KEYS.instruments)
  );

  // Filtrado estricto por empresa seleccionada (y solo hidrogrúas en el rubro Hidrogrúas)
  const matchesCompany = (itemCompanyId?: string) => {
    if (!hasActiveCompany || !activeCompanyId) return true;
    return !itemCompanyId || itemCompanyId === activeCompanyId;
  };

  const scopedHydros = useMemo(
    () => tanksHydros.filter((t) => t.assetCategory === 'hidrogrua' && matchesCompany(t.companyId)),
    [tanksHydros, hasActiveCompany, activeCompanyId]
  );
  const scopedCisterns = useMemo(
    () => cisterns.filter((c) => matchesCompany(c.companyId)),
    [cisterns, hasActiveCompany, activeCompanyId]
  );
  const scopedRigging = useMemo(
    () => riggingGear.filter((r) => matchesCompany(r.companyId)),
    [riggingGear, hasActiveCompany, activeCompanyId]
  );
  const scopedDrivers = useMemo(
    () => drivers.filter((d) => matchesCompany(d.companyId)),
    [drivers, hasActiveCompany, activeCompanyId]
  );
  const scopedInstruments = useMemo(
    () => instruments.filter((i) => matchesCompany(i.companyId)),
    [instruments, hasActiveCompany, activeCompanyId]
  );

  const handleLoadDemoData = () => {
    const stamp = <T extends { companyId?: string }>(arr: T[]) =>
      arr.map((it) => ({ ...it, companyId: activeCompanyId }));
    setTanksHydros(stamp(DEFAULT_TANK_HYDRO_CERTS));
    setCisterns(stamp(DEFAULT_CISTERN_PIN_CERTS));
    setRiggingGear(stamp(DEFAULT_RIGGING_GEAR));
    setDrivers(stamp(DEFAULT_HYDRO_DRIVERS));
    setInstruments(stamp(DEFAULT_CALIBRATION_EQUIPMENT));
    toast.success('Datos de ejemplo cargados para probar semáforos y reportes.');
  };

  // Persistencia reactiva + sincronización Cloud Firestore para notificaciones push en segundo plano
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tanksHydros, JSON.stringify(tanksHydros));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEYS.tanksHydros, tanksHydros).catch(() => {});
    } catch {}
  }, [tanksHydros]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cisterns, JSON.stringify(cisterns));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEYS.cisterns, cisterns).catch(() => {});
    } catch {}
  }, [cisterns]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.rigging, JSON.stringify(riggingGear));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEYS.rigging, riggingGear).catch(() => {});
    } catch {}
  }, [riggingGear]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.drivers, JSON.stringify(drivers));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEYS.drivers, drivers).catch(() => {});
    } catch {}
  }, [drivers]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.instruments, JSON.stringify(instruments));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEYS.instruments, instruments).catch(() => {});
    } catch {}
  }, [instruments]);

  // Confirmación de borrado
  const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; kind?: TabKey; id?: string }>({ open: false });

  // Modales de alta/edición
  const [cisternModalOpen, setCisternModalOpen] = useState(false);
  const [cisternForm, setCisternForm] = useState<CisternPinCertification>({
    id: '',
    tractorUnit: '',
    tankCode: '',
    internalVisualExpiry: '',
    externalVisualExpiry: '',
    tightnessTestExpiry: '',
    thicknessControlExpiry: '',
    pinPlateFirstDate: '',
    pinPlateSecondDate: '',
    pinPlateNotApplicable: false,
    operationalState: 'operativo',
    observations: ''
  });

  const [tankModalOpen, setTankModalOpen] = useState(false);
  const [tankForm, setTankForm] = useState<TankHydroCertification>({
    id: '',
    assetCategory: 'hidrogrua',
    internalCode: '',
    plateOrSerial: '',
    brandModel: '',
    capacitySpec: '',
    cargoOrService: 'Transporte de Material Tubular (Cargas Sólidas)',
    certifyingEntity: 'Bureau Veritas / INTI',
    certificateNumber: '',
    lastInspectionDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    hydraulicOrThicknessExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    reliefValveOrLimitSwitchCheck: true,
    groundingAndFlameArresterOk: true,
    loadChartInCabin: true,
    assignedBaseOrField: 'Base Operativa',
    operationalState: 'operativo',
    notes: ''
  });

  const [riggingModalOpen, setRiggingModalOpen] = useState(false);
  const [riggingForm, setRiggingForm] = useState<RiggingGearItem>({
    id: '',
    tagCode: '',
    elementType: 'faja_sintetica_plana',
    brandOrNorm: '',
    serialNumber: '',
    wllTons: 0,
    lengthOrDiameter: '',
    safetyFactor: '',
    quarterColorCode: getCurrentQuarterInspectionColor(),
    certifyingEntity: '',
    certificateNumber: '',
    lastCertificationDate: '',
    expiryDate: '',
    assignedUnit: '',
    condition: 'apto',
    notes: ''
  });

  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [driverForm, setDriverForm] = useState<HydroDriverCredential>({
    id: '',
    fullName: '',
    dni: '',
    cuil: '',
    bloodType: '',
    credentialNumber: '',
    evaluationDate: '',
    occupationSector: '',
    hydroCertEntity: '',
    hydroCertNumber: '',
    hydroExpiryDate: '',
    lintiType: 'ambas',
    lintiExpiryDate: '',
    defensiveDrivingExpiry: '',
    medicalFitExpiry: '',
    h2sOrWellheadCourseExpiry: '',
    authorizedEquipment: [],
    authorizedHydro: true,
    maxCraneCapacityTnm: '',
    authorizedSolidTubular: false,
    authorizedLiquidHazmat: false,
    assignedVehiclePlate: '',
    emergencyContact: '',
    notes: ''
  });

  const [instModalOpen, setInstModalOpen] = useState(false);
  const [instForm, setInstForm] = useState<CalibrationEquipmentItem>({
    id: '',
    internalCode: '',
    instrumentType: 'detector_multigas',
    name: '',
    brandModel: '',
    serialNumber: '',
    measurementRange: '',
    calibrationLab: '',
    certificateNumber: '',
    calibrationDate: '',
    expiryDate: '',
    bumpTestOrCheckDate: '',
    assignedSectorOrUnit: '',
    notes: ''
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── CONSOLIDADO DE ALERTAS Y SEMÁFORO ──────────────────────────────────────
  const allAlerts = useMemo(() => {
    const list: Array<{
      id: string;
      tab: TabKey;
      categoryLabel: string;
      title: string;
      subtitle: string;
      expiryDate: string;
      days: number;
      status: ExpiryStatus;
    }> = [];

    scopedHydros.forEach((t) => {
      const st = computeExpiryStatus(
        [t.expiryDate],
        30,
        t.operationalState === 'fuera_de_servicio'
      );
      list.push({
        id: `th-${t.id}`,
        tab: 'tanks_hydros',
        categoryLabel: 'Hidrogrúa',
        title: `${t.mountedUnit || t.internalCode} · ${t.brand ? `${t.brand} ${t.model || ''}` : t.brandModel}`,
        subtitle: `Serie: ${t.serialNumber || '-'} · Cert: ${t.certificateNumber || '-'} · Cap: ${t.capacitySpec || '-'}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    scopedCisterns.forEach((c) => {
      const st = computeCisternStatus(c);
      list.push({
        id: `cis-${c.id}`,
        tab: 'cisterns',
        categoryLabel: 'Cisterna / Control Pernos',
        title: `${c.tankCode} ${c.tractorUnit ? `· Tractor ${c.tractorUnit}` : ''}`,
        subtitle: `${st.earliestLabel}${c.observations ? ` · ${c.observations}` : ''}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    scopedRigging.forEach((r) => {
      const st = computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte');
      list.push({
        id: `rig-${r.id}`,
        tab: 'rigging',
        categoryLabel: 'Elemento de Izaje',
        title: `${r.tagCode} · ${RIGGING_TYPE_LABELS[r.elementType]} (${r.wllTons} Tn)`,
        subtitle: `Asignado a: ${r.assignedUnit || '-'} · Serie: ${r.serialNumber || '-'}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    scopedDrivers.forEach((d) => {
      const st = computeExpiryStatus(
        [d.hydroExpiryDate, d.lintiExpiryDate, d.defensiveDrivingExpiry, d.medicalFitExpiry].filter(Boolean),
        30,
        !!d.suspended
      );
      list.push({
        id: `drv-${d.id}`,
        tab: 'drivers',
        categoryLabel: 'Carnet Chofer Hidrogrúa',
        title: `${d.fullName}${d.dni ? ` (DNI ${d.dni})` : ''}`,
        subtitle: `Unidad: ${d.assignedVehiclePlate || '-'} · Credencial ${d.credentialNumber || '-'}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    scopedInstruments.forEach((ins) => {
      const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
      list.push({
        id: `ins-${ins.id}`,
        tab: 'instruments',
        categoryLabel: 'Equipo de Medición / Calibración',
        title: `${ins.internalCode} · ${ins.name || INSTRUMENT_TYPE_LABELS[ins.instrumentType]}`,
        subtitle: `${ins.brandModel} (S/N ${ins.serialNumber || '-'}) · Lab: ${ins.calibrationLab || '-'}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    return list.sort((a, b) => a.days - b.days);
  }, [scopedHydros, scopedCisterns, scopedRigging, scopedDrivers, scopedInstruments]);

  const metrics = useMemo(() => {
    const total = allAlerts.length;
    const expired = allAlerts.filter((a) => a.status === 'vencido').length;
    const warning = allAlerts.filter((a) => a.status === 'por_vencer').length;
    const valid = allAlerts.filter((a) => a.status === 'vigente').length;
    return { total, expired, warning, valid };
  }, [allAlerts]);

  // ─── EXPORTAR E IMPORTAR EXCEL (.XLSX) ─────────────────────────────────────
  const handleExportExcel = async () => {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Asistente HYS';

      const ws1 = wb.addWorksheet('Hidrogruas');
      ws1.columns = [
        { header: 'Montada sobre unidad', key: 'mountedUnit', width: 22 },
        { header: 'Serie N°', key: 'serialNumber', width: 16 },
        { header: 'Certificado N°', key: 'certificateNumber', width: 20 },
        { header: 'Vto. Certificación', key: 'expiryDate', width: 16 },
        { header: 'Marca', key: 'brand', width: 18 },
        { header: 'Modelo', key: 'model', width: 18 },
        { header: 'Capacidad', key: 'capacitySpec', width: 22 },
        { header: 'Observaciones', key: 'notes', width: 30 }
      ];
      tanksHydros.forEach((r) =>
        ws1.addRow({
          ...r,
          mountedUnit: r.mountedUnit || `${r.internalCode} (${r.plateOrSerial})`,
          brand: r.brand || r.brandModel,
          model: r.model || ''
        })
      );

      const wsCis = wb.addWorksheet('Cisternas_y_Pernos');
      wsCis.columns = [
        { header: 'Tractor', key: 'tractorUnit', width: 22 },
        { header: 'TK', key: 'tankCode', width: 20 },
        { header: 'Insp. Visual Interna (2 años)', key: 'internalVisualExpiry', width: 24 },
        { header: 'Insp. Visual Externa (1 año)', key: 'externalVisualExpiry', width: 24 },
        { header: 'Prueba Estanqueidad (5 años)', key: 'tightnessTestExpiry', width: 24 },
        { header: 'Control Espesores (4 años)', key: 'thicknessControlExpiry', width: 24 },
        { header: 'Perno y Plato 1era (Proveedor)', key: 'pinPlateFirstDate', width: 24 },
        { header: 'Perno y Plato 2da (Interna)', key: 'pinPlateSecondDate', width: 24 },
        { header: 'Observaciones', key: 'observations', width: 32 }
      ];
      cisterns.forEach((c) =>
        wsCis.addRow({
          ...c,
          pinPlateFirstDate: c.pinPlateNotApplicable ? 'N/A' : c.pinPlateFirstDate || '',
          pinPlateSecondDate: c.pinPlateNotApplicable ? 'N/A' : c.pinPlateSecondDate || ''
        })
      );

      const ws2 = wb.addWorksheet('Elementos_Izaje');
      ws2.columns = [
        { header: 'Tag / Código', key: 'tagCode', width: 14 },
        { header: 'Tipo Elemento', key: 'elementType', width: 24 },
        { header: 'Marca / Norma', key: 'brandOrNorm', width: 32 },
        { header: 'N° Serie', key: 'serialNumber', width: 18 },
        { header: 'WLL (Tn)', key: 'wllTons', width: 12 },
        { header: 'Largo / Diámetro', key: 'lengthOrDiameter', width: 20 },
        { header: 'Color Trimestral', key: 'quarterColorCode', width: 16 },
        { header: 'Ente Certificador', key: 'certifyingEntity', width: 22 },
        { header: 'N° Certificado', key: 'certificateNumber', width: 18 },
        { header: 'Vto. Certificación', key: 'expiryDate', width: 16 },
        { header: 'Unidad Asignada', key: 'assignedUnit', width: 26 }
      ];
      riggingGear.forEach((r) => ws2.addRow(r));

      const ws3 = wb.addWorksheet('Operadores_Hidrogruas');
      ws3.columns = [
        { header: 'Nombre', key: 'fullName', width: 28 },
        { header: 'Fecha de Evaluación', key: 'evaluationDate', width: 18 },
        { header: 'Fecha de Vencimiento', key: 'hydroExpiryDate', width: 18 },
        { header: 'Sector de Ocupación', key: 'occupationSector', width: 24 },
        { header: 'Empresa que Capacita', key: 'hydroCertEntity', width: 24 },
        { header: 'N° de Certificado', key: 'hydroCertNumber', width: 18 },
        { header: 'Estado', key: 'estado', width: 16 },
        { header: 'DNI', key: 'dni', width: 14 },
        { header: 'Vto. LINTI', key: 'lintiExpiryDate', width: 16 },
        { header: 'Vto. Apto Médico', key: 'medicalFitExpiry', width: 16 }
      ];
      drivers.forEach((r) => {
        const st = computeExpiryStatus([r.hydroExpiryDate], 30, !!r.suspended);
        ws3.addRow({
          ...r,
          estado: st.status === 'vigente' ? 'VIGENTE' : st.status === 'por_vencer' ? 'POR VENCER' : 'VENCIDO'
        });
      });

      const ws4 = wb.addWorksheet('Equipos_Calibrados');
      ws4.columns = [
        { header: 'Fecha de Calibración', key: 'calibrationDate', width: 18 },
        { header: 'Vencimiento', key: 'expiryDate', width: 16 },
        { header: 'Ubicación', key: 'assignedSectorOrUnit', width: 20 },
        { header: 'Tipo de Instrumento', key: 'tipoLabel', width: 22 },
        { header: 'N° de ID de Equipo', key: 'internalCode', width: 18 },
        { header: 'Marca', key: 'brandModel', width: 22 },
        { header: 'Último Chequeo', key: 'bumpTestOrCheckDate', width: 16 },
        { header: 'Observaciones', key: 'notes', width: 28 }
      ];
      instruments.forEach((r) =>
        ws4.addRow({
          ...r,
          tipoLabel: INSTRUMENT_TYPE_LABELS[r.instrumentType] || r.instrumentType
        })
      );

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Tablero_Control_Operativo_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Planilla Excel con las 5 hojas descargada');
    } catch (e) {
      console.error(e);
      toast.error('No se pudo generar el Excel');
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buf);
      let importedCount = 0;

      const toDateStr = (v: any): string => {
        if (!v) return new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        const s = String(v).trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
        const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
        if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        return new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
      };

      const ws1 = wb.getWorksheet('Tanques_e_Hidrogruas');
      if (ws1 && ws1.rowCount > 1) {
        const list: TankHydroCertification[] = [];
        ws1.eachRow((row, idx) => {
          if (idx === 1) return;
          const code = String(row.getCell(2).value || '').trim();
          if (!code) return;
          const catRaw = String(row.getCell(1).value || '').toLowerCase();
          list.push({
            id: `th-imp-${Date.now()}-${idx}`,
            assetCategory: catRaw.includes('tanque') || catRaw.includes('cisterna') ? 'tanque_cisterna' : 'hidrogrua',
            internalCode: code,
            plateOrSerial: String(row.getCell(3).value || '-'),
            brandModel: String(row.getCell(4).value || 'Equipo Importado'),
            capacitySpec: String(row.getCell(5).value || '-'),
            cargoOrService: String(row.getCell(6).value || 'Transporte y Servicios'),
            certifyingEntity: String(row.getCell(7).value || 'Ente Habilitado'),
            certificateNumber: String(row.getCell(8).value || '-'),
            lastInspectionDate: toDateStr(row.getCell(9).value),
            expiryDate: toDateStr(row.getCell(10).value),
            hydraulicOrThicknessExpiry: toDateStr(row.getCell(11).value || row.getCell(10).value),
            reliefValveOrLimitSwitchCheck: true,
            groundingAndFlameArresterOk: true,
            loadChartInCabin: true,
            assignedBaseOrField: String(row.getCell(12).value || 'Base Operativa'),
            operationalState: 'operativo'
          });
        });
        if (list.length) {
          setTanksHydros((prev) => [...list, ...prev]);
          importedCount += list.length;
        }
      }

      const ws2 = wb.getWorksheet('Elementos_Izaje');
      if (ws2 && ws2.rowCount > 1) {
        const list: RiggingGearItem[] = [];
        ws2.eachRow((row, idx) => {
          if (idx === 1) return;
          const tag = String(row.getCell(1).value || '').trim();
          if (!tag) return;
          list.push({
            id: `rig-imp-${Date.now()}-${idx}`,
            tagCode: tag,
            elementType: (String(row.getCell(2).value || 'faja_sintetica_plana') as any) in RIGGING_TYPE_LABELS
              ? (String(row.getCell(2).value) as any)
              : 'faja_sintetica_plana',
            brandOrNorm: String(row.getCell(3).value || 'ASME B30.9 / IRAM'),
            serialNumber: String(row.getCell(4).value || '-'),
            wllTons: Number(row.getCell(5).value) || 3,
            lengthOrDiameter: String(row.getCell(6).value || '-'),
            safetyFactor: '6:1',
            quarterColorCode: 'verde',
            certifyingEntity: String(row.getCell(8).value || 'Ente Certificador'),
            certificateNumber: String(row.getCell(9).value || '-'),
            lastCertificationDate: new Date().toISOString().slice(0, 10),
            expiryDate: toDateStr(row.getCell(10).value),
            assignedUnit: String(row.getCell(11).value || 'Hidrogrúa'),
            condition: 'apto'
          });
        });
        if (list.length) {
          setRiggingGear((prev) => [...list, ...prev]);
          importedCount += list.length;
        }
      }

      const ws3 = wb.getWorksheet('Choferes_Hidrogrua');
      if (ws3 && ws3.rowCount > 1) {
        const list: HydroDriverCredential[] = [];
        ws3.eachRow((row, idx) => {
          if (idx === 1) return;
          const name = String(row.getCell(1).value || '').trim();
          if (!name) return;
          list.push({
            id: `drv-imp-${Date.now()}-${idx}`,
            fullName: name,
            dni: String(row.getCell(2).value || '-'),
            cuil: String(row.getCell(3).value || '-'),
            bloodType: '0 Rh+',
            credentialNumber: String(row.getCell(4).value || `HAB-HG-${idx}`),
            hydroCertEntity: String(row.getCell(5).value || 'Ente Certificador'),
            hydroCertNumber: String(row.getCell(6).value || '-'),
            hydroExpiryDate: toDateStr(row.getCell(7).value),
            lintiType: 'ambas',
            lintiExpiryDate: toDateStr(row.getCell(8).value),
            defensiveDrivingExpiry: toDateStr(row.getCell(9).value),
            medicalFitExpiry: toDateStr(row.getCell(10).value),
            authorizedEquipment: [
              'Hidrogrúa Articulada sobre Camión',
              'Transporte de Cargas Sólidas y Material Tubular',
              'Transporte de Cargas Líquidas (Petróleo, Gasolina, Agua)'
            ],
            assignedVehiclePlate: String(row.getCell(11).value || '-'),
            emergencyContact: '-'
          });
        });
        if (list.length) {
          setDrivers((prev) => [...list, ...prev]);
          importedCount += list.length;
        }
      }

      const ws4 = wb.getWorksheet('Equipos_Calibracion');
      if (ws4 && ws4.rowCount > 1) {
        const list: CalibrationEquipmentItem[] = [];
        ws4.eachRow((row, idx) => {
          if (idx === 1) return;
          const code = String(row.getCell(1).value || '').trim();
          if (!code) return;
          list.push({
            id: `cal-imp-${Date.now()}-${idx}`,
            internalCode: code,
            instrumentType:
              (String(row.getCell(2).value || 'detector_multigas') as any) in INSTRUMENT_TYPE_LABELS
                ? (String(row.getCell(2).value) as any)
                : 'detector_multigas',
            name: String(row.getCell(3).value || 'Instrumento de Medición'),
            brandModel: String(row.getCell(4).value || '-'),
            serialNumber: String(row.getCell(5).value || '-'),
            measurementRange: String(row.getCell(6).value || '-'),
            calibrationLab: String(row.getCell(7).value || 'INTI / ISO 17025'),
            certificateNumber: String(row.getCell(8).value || '-'),
            calibrationDate: toDateStr(row.getCell(9).value),
            expiryDate: toDateStr(row.getCell(10).value),
            assignedSectorOrUnit: String(row.getCell(11).value || 'Operaciones')
          });
        });
        if (list.length) {
          setInstruments((prev) => [...list, ...prev]);
          importedCount += list.length;
        }
      }

      if (importedCount > 0) {
        toast.success(`Se importaron ${importedCount} registros desde el Excel`);
      } else {
        toast('Usá el botón "Exportar Excel" para bajar la plantilla con las 4 pestañas.', { icon: 'ℹ️' });
      }
    } catch (err) {
      console.error(err);
      toast.error('No se pudo leer el archivo Excel (.xlsx)');
    } finally {
      e.target.value = '';
    }
  };

  // ─── GUARDAR Y BORRAR REGISTROS ─────────────────────────────────────────────
  const saveTankHydro = (e: React.FormEvent) => {
    e.preventDefault();
    const combinedBrandModel = [tankForm.brand, tankForm.model].filter(Boolean).join(' ').trim() || tankForm.brandModel;
    const normalized: TankHydroCertification = {
      ...tankForm,
      companyId: tankForm.companyId || activeCompanyId,
      assetCategory: 'hidrogrua',
      internalCode: tankForm.internalCode.trim() || tankForm.mountedUnit?.split(' ')[0] || 'U-00',
      mountedUnit: tankForm.mountedUnit?.trim() || `${tankForm.internalCode} (${tankForm.plateOrSerial})`,
      brandModel: combinedBrandModel
    };
    if (!normalized.mountedUnit || !normalized.brandModel) {
      toast.error('Completá la unidad montada y la marca/modelo');
      return;
    }
    if (normalized.id) {
      setTanksHydros((prev) => prev.map((item) => (item.id === normalized.id ? normalized : item)));
      toast.success('Hidrogrúa actualizada');
    } else {
      setTanksHydros((prev) => [{ ...normalized, id: `hg-${Date.now()}` }, ...prev]);
      toast.success('Hidrogrúa registrada');
    }
    setTankModalOpen(false);
  };

  const saveCistern = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cisternForm.tankCode.trim()) {
      toast.error('Completá el código de cisterna (TK)');
      return;
    }
    const withComp = { ...cisternForm, companyId: cisternForm.companyId || activeCompanyId };
    if (withComp.id) {
      setCisterns((prev) => prev.map((item) => (item.id === withComp.id ? withComp : item)));
      toast.success('Cisterna actualizada');
    } else {
      setCisterns((prev) => [{ ...withComp, id: `cis-${Date.now()}` }, ...prev]);
      toast.success('Cisterna registrada');
    }
    setCisternModalOpen(false);
  };

  const saveRigging = (e: React.FormEvent) => {
    e.preventDefault();
    if (!riggingForm.tagCode.trim()) {
      toast.error('Completá el código / tag del elemento de izaje');
      return;
    }
    const withComp = { ...riggingForm, companyId: riggingForm.companyId || activeCompanyId };
    if (withComp.id) {
      setRiggingGear((prev) => prev.map((item) => (item.id === withComp.id ? withComp : item)));
      toast.success('Elemento de izaje actualizado');
    } else {
      setRiggingGear((prev) => [{ ...withComp, id: `rig-${Date.now()}` }, ...prev]);
      toast.success('Elemento de izaje agregado');
    }
    setRiggingModalOpen(false);
  };

  const saveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverForm.fullName.trim()) {
      toast.error('Completá el nombre del operador');
      return;
    }
    const normalizedDriver: HydroDriverCredential = {
      ...driverForm,
      companyId: driverForm.companyId || activeCompanyId,
      credentialNumber:
        driverForm.credentialNumber?.trim() ||
        `HAB-HG-${new Date().getFullYear()}-${String(drivers.length + 1).padStart(3, '0')}`,
      authorizedEquipment: buildDriverAuthorizedEquipment(driverForm),
    };
    if (normalizedDriver.id) {
      setDrivers((prev) => prev.map((item) => (item.id === normalizedDriver.id ? normalizedDriver : item)));
      toast.success('Operador actualizado');
    } else {
      setDrivers((prev) => [{ ...normalizedDriver, id: `hd-${Date.now()}` }, ...prev]);
      toast.success('Operador de hidrogrúa registrado');
    }
    setDriverModalOpen(false);
  };

  const saveInstrument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instForm.internalCode.trim() || !instForm.brandModel.trim()) {
      toast.error('Completá código y marca/modelo del equipo');
      return;
    }
    const withComp: CalibrationEquipmentItem = {
      ...instForm,
      companyId: instForm.companyId || activeCompanyId,
      name: instForm.name || INSTRUMENT_TYPE_LABELS[instForm.instrumentType],
    };
    if (withComp.id) {
      setInstruments((prev) => prev.map((item) => (item.id === withComp.id ? withComp : item)));
      toast.success('Calibración actualizada');
    } else {
      setInstruments((prev) => [{ ...withComp, id: `cal-${Date.now()}` }, ...prev]);
      toast.success('Equipo de medición registrado');
    }
    setInstModalOpen(false);
  };

  const handleConfirmDelete = () => {
    const { kind, id } = confirmDelete;
    if (!id) return;
    if (kind === 'tanks_hydros') setTanksHydros((p) => p.filter((x) => x.id !== id));
    if (kind === 'cisterns') setCisterns((p) => p.filter((x) => x.id !== id));
    if (kind === 'rigging') setRiggingGear((p) => p.filter((x) => x.id !== id));
    if (kind === 'drivers') setDrivers((p) => p.filter((x) => x.id !== id));
    if (kind === 'instruments') setInstruments((p) => p.filter((x) => x.id !== id));
    toast.success('Registro eliminado');
    setConfirmDelete({ open: false });
  };

  const q = searchTerm.toLowerCase().trim();

  return (
    <AnimatedPage>
      <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text)] pb-24 transition-colors">
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <ModuleHeader
            breadcrumbs={[
              { label: 'Inicio', to: '/' },
              { label: 'Hidrogrúas, Tanques e Izaje' }
            ]}
            title="Hidrogrúas, Tanques, Izaje y Calibraciones"
            subtitle="Seguimiento unificado de vencimientos para transporte de cargas líquidas (petróleo, gasolina, agua), material tubular, operadores y calibraciones."
            action={
              <div className="flex items-center gap-2 flex-wrap">
                {metrics.total === 0 && (
                  <button
                    type="button"
                    onClick={handleLoadDemoData}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Cargar datos de ejemplo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPdfExportState({ mode: 'report', driver: null })}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <FileText size={15} /> Reporte PDF Integral
                </button>
              </div>
            }
          />

          {/* ── TARJETAS SEMÁFORO DE VENCIMIENTOS (INDUSTRIAL TÉCNICO) ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Total Seguimiento
                </span>
                <div className="font-mono text-2xl sm:text-3xl font-black text-[var(--color-text)] mt-0.5">
                  {metrics.total}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">Equipos, izaje y carnets</span>
              </div>
              <div className="w-10 h-10 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] flex items-center justify-center shrink-0">
                <ShieldAlert size={20} />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#16A34A] flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#16A34A]">
                  Al Día (&gt;30d)
                </span>
                <div className="font-mono text-2xl sm:text-3xl font-black text-[#16A34A] mt-0.5">
                  {metrics.valid}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">Habilitados para operar</span>
              </div>
              <div className="w-10 h-10 rounded-md bg-emerald-500/10 text-[#16A34A] flex items-center justify-center shrink-0">
                <CheckCircle2 size={20} />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Por Vencer (≤30d)
                </span>
                <div className="font-mono text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 mt-0.5">
                  {metrics.warning}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">Programar renovación</span>
              </div>
              <div className="w-10 h-10 rounded-md bg-amber-500/15 text-[#F59E0B] flex items-center justify-center shrink-0">
                <Bell size={20} />
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#DC2626] flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#DC2626]">
                  Vencidos / Bloqueo
                </span>
                <div className="font-mono text-2xl sm:text-3xl font-black text-[#DC2626] mt-0.5">
                  {metrics.expired}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">No autorizados a salir</span>
              </div>
              <div className="w-10 h-10 rounded-md bg-red-500/10 text-[#DC2626] flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
            </div>
          </div>

          {/* ── BARRA DE ACCIONES RÁPIDAS (EXCEL / BUSCADOR / FILTROS) ── */}
          <div className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
                  className="text-[var(--color-text-muted)] pointer-events-none"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.35rem', marginBottom: 0 }}
                  placeholder="Buscar por dominio, tag de eslinga, chofer, serie o ente certificador..."
                  className="w-full pr-3 h-10 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
                />
              </div>
              <button
                type="button"
                onClick={() => setStatusFilter((s) => (s === 'all' ? 'alerts' : 'all'))}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className={`px-3 h-10 rounded-md text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                  statusFilter === 'alerts'
                    ? 'bg-[#F59E0B] border-[#D97706] text-[#0B0D10]'
                    : 'bg-[var(--color-background)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                <Filter size={14} />
                {statusFilter === 'alerts' ? 'Solo Alertas (≤30d)' : 'Todos'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input ref={fileInputRef} type="file" accept=".xlsx" onChange={handleImportExcel} className="hidden" />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-3 h-10 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Upload size={14} /> Importar Excel
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-3 h-10 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Download size={14} /> Exportar Excel (5 Hojas)
              </button>
              <button
                type="button"
                onClick={() => navigate('/alcohol-drug-control')}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-3 h-10 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <ShieldAlert size={14} className="text-[#F59E0B]" /> Alcoholemia y P.S.A.
              </button>
            </div>
          </div>

          {/* ── PESTAÑAS DEL TABLERO ── */}
          <div className="flex flex-wrap gap-1.5">
            {[
              {
                key: 'summary' as TabKey,
                label: `Resumen y Alertas (${metrics.expired + metrics.warning})`,
                icon: <Bell size={14} />
              },
              {
                key: 'tanks_hydros' as TabKey,
                label: `Hidrogrúas (${scopedHydros.length})`,
                icon: <Truck size={14} />
              },
              {
                key: 'cisterns' as TabKey,
                label: `Cisternas y Pernos (${scopedCisterns.length})`,
                icon: <Container size={14} />
              },
              {
                key: 'drivers' as TabKey,
                label: `Operadores (${scopedDrivers.length})`,
                icon: <UserCheck size={14} />
              },
              {
                key: 'instruments' as TabKey,
                label: `Calibraciones (${scopedInstruments.length})`,
                icon: <Gauge size={14} />
              },
              {
                key: 'rigging' as TabKey,
                label: `Izaje (${scopedRigging.length})`,
                icon: <Anchor size={14} />
              }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className={`px-3.5 py-2 rounded-md font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border transition-colors ${
                  activeTab === t.key
                    ? 'bg-[#F59E0B] text-[#0B0D10] border-[#D97706]'
                    : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* ── TAB 1: RESUMEN UNIFICADO Y PRÓXIMOS VENCIMIENTOS ── */}
          {activeTab === 'summary' && (
            <div className="space-y-3.5">
              <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="m-0 text-sm font-bold text-[var(--color-text)]">
                    Radar Automático de Vencimientos (Tanques, Hidrogrúas, Eslingas, Choferes y Calibraciones)
                  </h3>
                  <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                    Ordenado desde el vencimiento más urgente. Los vencimientos ≤ 30 días se sincronizan con la campana de alertas y el Calendario Anual.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('tanks_hydros');
                      setTankModalOpen(true);
                    }}
                    style={{ boxShadow: 'none', marginBottom: 0 }}
                    className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus size={14} /> Nuevo Equipo
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] divide-y divide-[var(--color-border)] overflow-hidden">
                {allAlerts
                  .filter((a) => (statusFilter === 'alerts' ? a.status === 'vencido' || a.status === 'por_vencer' : true))
                  .filter(
                    (a) =>
                      !q ||
                      a.title.toLowerCase().includes(q) ||
                      a.subtitle.toLowerCase().includes(q) ||
                      a.categoryLabel.toLowerCase().includes(q)
                  )
                  .map((item) => {
                    const accent =
                      item.status === 'vencido' ? '#DC2626' : item.status === 'por_vencer' ? '#F59E0B' : '#16A34A';
                    return (
                      <div
                        key={item.id}
                        onClick={() => setActiveTab(item.tab)}
                        style={{ borderLeft: `3px solid ${accent}` }}
                        className="px-3.5 py-3 hover:bg-[var(--color-background)] transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
                              {item.categoryLabel}
                            </span>
                            <span className="text-sm font-bold text-[var(--color-text)] truncate">{item.title}</span>
                          </div>
                          <p className="m-0 text-xs text-[var(--color-text-muted)]">{item.subtitle}</p>
                        </div>
                        <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                          <span className="font-mono text-xs text-[var(--color-text-muted)]">
                            Vto: <strong className="text-[var(--color-text)]">{formatOpsArgDate(item.expiryDate)}</strong>
                          </span>
                          <StatusPill status={item.status} days={item.days} />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ── TAB 2: HIDROGRÚAS (PLANILLA DE CERTIFICACIONES) ── */}
          {activeTab === 'tanks_hydros' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Hidrogrúas — Control de Certificaciones
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Seguimiento por unidad montada, N° de serie, N° de certificado, vencimiento (con alertas), marca, modelo y capacidad.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTankForm({
                      id: '',
                      assetCategory: 'hidrogrua',
                      internalCode: `U-${100 + tanksHydros.length + 1}`,
                      plateOrSerial: '',
                      mountedUnit: '',
                      serialNumber: '',
                      brand: '',
                      model: '',
                      brandModel: '',
                      capacitySpec: '',
                      cargoOrService: 'Izaje y Cargas Generales',
                      certifyingEntity: 'Organismo Certificador',
                      certificateNumber: '',
                      lastInspectionDate: new Date().toISOString().slice(0, 10),
                      expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      hydraulicOrThicknessExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      reliefValveOrLimitSwitchCheck: true,
                      groundingAndFlameArresterOk: true,
                      loadChartInCabin: true,
                      assignedBaseOrField: 'Base Operativa',
                      operationalState: 'operativo',
                      notes: ''
                    });
                    setTankModalOpen(true);
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 self-start transition-colors"
                >
                  <Plus size={15} /> Agregar Hidrogrúa
                </button>
              </div>

              {/* Vista móvil Hidrogrúas */}
              {isMobile ? (
              <div className="space-y-3">
                {scopedHydros
                  .filter(
                    (t) =>
                      !q ||
                      (t.mountedUnit || '').toLowerCase().includes(q) ||
                      t.internalCode.toLowerCase().includes(q) ||
                      t.plateOrSerial.toLowerCase().includes(q) ||
                      (t.serialNumber || '').toLowerCase().includes(q) ||
                      (t.certificateNumber || '').toLowerCase().includes(q) ||
                      t.brandModel.toLowerCase().includes(q)
                  )
                  .map((item) => {
                    const st = computeExpiryStatus([item.expiryDate], 30, item.operationalState === 'fuera_de_servicio');
                    return (
                      <div key={`mob-hg-${item.id}`} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">
                              {item.mountedUnit || `${item.internalCode} (${item.plateOrSerial})`}
                            </div>
                            <div className="text-slate-600 dark:text-slate-400 font-semibold">
                              {item.brand || item.brandModel} {item.model || ''} · {item.capacitySpec || '-'}
                            </div>
                          </div>
                          <StatusPill status={st.status} days={st.minDays} />
                        </div>
                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Serie N°</span><strong>{item.serialNumber || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Certificado N°</span><strong>{item.certificateNumber || '-'}</strong></div>
                          <div className="col-span-2"><span className="text-[10px] text-slate-500 block uppercase font-bold">Vto. Certificación</span><strong>{item.expiryDate || '-'}</strong></div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button type="button" onClick={() => { setTankForm({ ...item, mountedUnit: item.mountedUnit || `${item.internalCode} (${item.plateOrSerial})`, brand: item.brand || item.brandModel.split(' ')[0] || '', model: item.model || item.brandModel.split(' ').slice(1).join(' ') || '' }); setTankModalOpen(true); }} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer inline-flex items-center gap-1"><Pencil size={13} /> Editar</button>
                          <button type="button" onClick={() => setConfirmDelete({ open: true, kind: 'tanks_hydros', id: item.id })} className="px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 font-bold cursor-pointer inline-flex items-center gap-1"><Trash2 size={13} /> Eliminar</button>
                        </div>
                      </div>
                    );
                  })}
              </div>
              ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 uppercase text-[11px] font-black border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-3">Ítem</th>
                      <th className="py-3 px-3">Montada sobre unidad</th>
                      <th className="py-3 px-3">Serie N°</th>
                      <th className="py-3 px-3">Certificado N°</th>
                      <th className="py-3 px-3">Vto. Certificación</th>
                      <th className="py-3 px-3">Marca</th>
                      <th className="py-3 px-3">Modelo</th>
                      <th className="py-3 px-3">Capacidad</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {scopedHydros
                      .filter(
                        (t) =>
                          !q ||
                          (t.mountedUnit || '').toLowerCase().includes(q) ||
                          t.internalCode.toLowerCase().includes(q) ||
                          t.plateOrSerial.toLowerCase().includes(q) ||
                          (t.serialNumber || '').toLowerCase().includes(q) ||
                          (t.certificateNumber || '').toLowerCase().includes(q) ||
                          t.brandModel.toLowerCase().includes(q)
                      )
                      .map((item, idx) => {
                        const st = computeExpiryStatus(
                          [item.expiryDate],
                          30,
                          item.operationalState === 'fuera_de_servicio'
                        );
                        const vtoCellBg =
                          st.status === 'vencido'
                            ? 'bg-red-100 dark:bg-red-500/20 text-red-900 dark:text-red-200'
                            : st.status === 'por_vencer'
                            ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200'
                            : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-200';
                        return (
                          <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-3 px-3 font-bold text-slate-500">{idx + 1}</td>
                            <td className="py-3 px-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {item.mountedUnit || `${item.internalCode} (${item.plateOrSerial})`}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                              {item.serialNumber || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {item.certificateNumber || '-'}
                            </td>
                            <td className={`py-3 px-3 font-black whitespace-nowrap ${vtoCellBg}`}>
                              <div>{item.expiryDate || '-'}</div>
                              <div className="mt-1">
                                <StatusPill status={st.status} days={st.minDays} />
                              </div>
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                              {item.brand || item.brandModel}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                              {item.model || '-'}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                              {item.capacitySpec || '-'}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTankForm({
                                      ...item,
                                      mountedUnit: item.mountedUnit || `${item.internalCode} (${item.plateOrSerial})`,
                                      brand: item.brand || item.brandModel.split(' ')[0] || '',
                                      model: item.model || item.brandModel.split(' ').slice(1).join(' ') || ''
                                    });
                                    setTankModalOpen(true);
                                  }}
                                  className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  title="Editar"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ open: true, kind: 'tanks_hydros', id: item.id })}
                                  className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}

          {/* ── TAB 2B: CERTIFICACIÓN DE CISTERNAS - CONTROL DE PERNOS - CARGAS PELIGROSAS ── */}
          {activeTab === 'cisterns' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Certificación de Cisternas — Control de Pernos — Equipos de Cargas Peligrosas
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Control de inspección visual interna (2 años), externa (1 año), estanqueidad (5 años), espesores (4 años) y perno/plato (c/ 6 meses). Todos conectados a la campana de alertas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCisternForm({
                      id: '',
                      tractorUnit: '',
                      tankCode: '',
                      internalVisualExpiry: '',
                      externalVisualExpiry: '',
                      tightnessTestExpiry: '',
                      thicknessControlExpiry: '',
                      pinPlateFirstDate: '',
                      pinPlateSecondDate: '',
                      pinPlateNotApplicable: false,
                      operationalState: 'operativo',
                      observations: ''
                    });
                    setCisternModalOpen(true);
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 self-start transition-colors"
                >
                  <Plus size={16} /> Agregar Cisterna
                </button>
              </div>

              {/* Vista móvil Cisternas y Pernos */}
              {isMobile ? (
              <div className="space-y-3">
                {scopedCisterns
                  .filter(
                    (c) =>
                      !q ||
                      c.tractorUnit.toLowerCase().includes(q) ||
                      c.tankCode.toLowerCase().includes(q) ||
                      (c.observations || '').toLowerCase().includes(q)
                  )
                  .map((c) => {
                    const st = computeCisternStatus(c);
                    const prog = c.operationalState === 'a_programar';
                    const pinExpiryObj = getCisternPinExpiryDates(c).find((x) => x.key === 'pin_plate');
                    return (
                      <div key={`mob-cis-${c.id}`} className={`p-4 rounded-2xl border shadow-xs space-y-2.5 text-xs ${prog ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">{c.tankCode}</div>
                            <div className="text-slate-600 dark:text-slate-400 font-semibold">Tractor: {c.tractorUnit || '-'}</div>
                          </div>
                          <StatusPill status={st.status} days={st.minDays} />
                        </div>
                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Visual Int. (2a)</span><strong>{prog ? 'a programar' : c.internalVisualExpiry || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Visual Ext. (1a)</span><strong>{prog ? 'a programar' : c.externalVisualExpiry || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Estanqueidad (5a)</span><strong>{prog ? 'a programar' : c.tightnessTestExpiry || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Espesores (4a)</span><strong>{prog ? 'a programar' : c.thicknessControlExpiry || '-'}</strong></div>
                          <div className="col-span-2">
                            <span className="text-[10px] text-slate-500 block uppercase font-bold">Perno y Plato (c/ 6m)</span>
                            <strong>{c.pinPlateNotApplicable ? 'N/A' : prog ? 'a programar' : `1era: ${c.pinPlateFirstDate || '-'} · 2da: ${c.pinPlateSecondDate || '-'}${pinExpiryObj?.date ? ` (Vto: ${pinExpiryObj.date})` : ''}`}</strong>
                          </div>
                        </div>
                        {c.observations && <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{c.observations}</div>}
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button type="button" onClick={() => { setCisternForm(c); setCisternModalOpen(true); }} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer inline-flex items-center gap-1"><Pencil size={13} /> Editar</button>
                          <button type="button" onClick={() => setConfirmDelete({ open: true, kind: 'cisterns', id: c.id })} className="px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 font-bold cursor-pointer inline-flex items-center gap-1"><Trash2 size={13} /> Eliminar</button>
                        </div>
                      </div>
                    );
                  })}
              </div>
              ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 uppercase text-[10px] font-black border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-2.5">Tractor</th>
                      <th className="py-3 px-2.5">TK</th>
                      <th className="py-3 px-2.5">Insp. Visual Interna (2 años)</th>
                      <th className="py-3 px-2.5">Insp. Visual Externa (1 año)</th>
                      <th className="py-3 px-2.5">Prueba Estanqueidad (5 años)</th>
                      <th className="py-3 px-2.5">Control Espesores (4 años)</th>
                      <th className="py-3 px-2.5">Perno y Plato 1era (Proveedor)</th>
                      <th className="py-3 px-2.5">Perno y Plato 2da (Interna)</th>
                      <th className="py-3 px-2.5">Estado / Observaciones</th>
                      <th className="py-3 px-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {scopedCisterns
                      .filter(
                        (c) =>
                          !q ||
                          c.tractorUnit.toLowerCase().includes(q) ||
                          c.tankCode.toLowerCase().includes(q) ||
                          (c.observations || '').toLowerCase().includes(q)
                      )
                      .map((c) => {
                        const st = computeCisternStatus(c);
                        const isToSchedule = c.operationalState === 'a_programar';
                        const rowTone = isToSchedule
                          ? 'bg-red-100/90 dark:bg-red-950/50'
                          : st.status === 'vencido'
                          ? 'bg-red-50/70 dark:bg-red-950/30'
                          : st.status === 'por_vencer'
                          ? 'bg-amber-50/60 dark:bg-amber-950/20'
                          : 'bg-emerald-50/40 dark:bg-emerald-950/15';

                        const renderDateCell = (dt?: string) => {
                          if (isToSchedule) {
                            return <span className="font-black text-red-700 dark:text-red-300">a programar</span>;
                          }
                          if (!dt) return <span className="text-slate-400">-</span>;
                          const days = getDaysRemaining(dt);
                          const cls =
                            days < 0
                              ? 'text-red-700 dark:text-red-300 font-black'
                              : days <= 30
                              ? 'text-amber-700 dark:text-amber-300 font-black'
                              : 'text-emerald-800 dark:text-emerald-300 font-bold';
                          return <span className={cls}>{dt}</span>;
                        };

                        const pinExpiryObj = getCisternPinExpiryDates(c).find((x) => x.key === 'pin_plate');

                        return (
                          <tr key={c.id} className={`${rowTone} hover:brightness-95 transition-all`}>
                            <td className="py-3 px-2.5 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {c.tractorUnit || '-'}
                            </td>
                            <td className="py-3 px-2.5 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {c.tankCode}
                            </td>
                            <td className="py-3 px-2.5 whitespace-nowrap">{renderDateCell(c.internalVisualExpiry)}</td>
                            <td className="py-3 px-2.5 whitespace-nowrap">{renderDateCell(c.externalVisualExpiry)}</td>
                            <td className="py-3 px-2.5 whitespace-nowrap">{renderDateCell(c.tightnessTestExpiry)}</td>
                            <td className="py-3 px-2.5 whitespace-nowrap">{renderDateCell(c.thicknessControlExpiry)}</td>
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              {c.pinPlateNotApplicable ? (
                                <span className="font-bold text-slate-500">N/A</span>
                              ) : isToSchedule ? (
                                <span className="font-black text-red-700 dark:text-red-300">a programar</span>
                              ) : (
                                <div>
                                  <div className="font-bold text-slate-900 dark:text-white">{c.pinPlateFirstDate || '-'}</div>
                                  {pinExpiryObj?.date && (
                                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                      Vto c/6m: {renderDateCell(pinExpiryObj.date)}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-2.5 whitespace-nowrap">
                              {c.pinPlateNotApplicable ? (
                                <span className="font-bold text-slate-500">N/A</span>
                              ) : (
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  {c.pinPlateSecondDate || '-'}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-2.5 min-w-[180px]">
                              <div className="mb-1">
                                <StatusPill status={st.status} days={st.minDays} />
                              </div>
                              {c.observations && (
                                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                                  {c.observations}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCisternForm(c);
                                    setCisternModalOpen(true);
                                  }}
                                  className="p-2 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  title="Editar"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ open: true, kind: 'cisterns', id: c.id })}
                                  className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}

          {/* ── TAB 3: ELEMENTOS DE IZAJE (ESLINGAS, GRILLETES, SOGAS, FAJAS) ── */}
          {activeTab === 'rigging' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Seguimiento de Elementos de Izaje (Eslingas, Grilletes, Fajas y Sogas)
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Control individual por Tag/Serie, Carga Máxima de Trabajo (WLL), código de color trimestral y
                    vencimiento de certificación ASME B30.9 / B30.26.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRiggingForm({
                      id: '',
                      tagCode: '',
                      elementType: 'faja_sintetica_plana',
                      brandOrNorm: '',
                      serialNumber: '',
                      wllTons: 0,
                      lengthOrDiameter: '',
                      safetyFactor: '',
                      quarterColorCode: getCurrentQuarterInspectionColor(),
                      certifyingEntity: '',
                      certificateNumber: '',
                      lastCertificationDate: '',
                      expiryDate: '',
                      assignedUnit: '',
                      condition: 'apto',
                      notes: ''
                    });
                    setRiggingModalOpen(true);
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 self-start transition-colors"
                >
                  <Plus size={16} /> Agregar Elemento de Izaje
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scopedRigging
                  .filter(
                    (r) =>
                      !q ||
                      r.tagCode.toLowerCase().includes(q) ||
                      r.serialNumber.toLowerCase().includes(q) ||
                      r.assignedUnit.toLowerCase().includes(q) ||
                      RIGGING_TYPE_LABELS[r.elementType].toLowerCase().includes(q)
                  )
                  .map((r) => {
                    const st = computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte');
                    const qc = QUARTER_COLORS[r.quarterColorCode];
                    return (
                      <div
                        key={r.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-teal-100 dark:bg-teal-500/20 text-teal-900 dark:text-teal-300 border border-teal-300 dark:border-teal-500/30">
                                  {RIGGING_TYPE_LABELS[r.elementType]}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                  <span className={`w-2.5 h-2.5 rounded-full ${qc.dot}`} />
                                  {qc.label}
                                </span>
                              </div>
                              <h3 className="m-0 text-base font-black text-slate-900 dark:text-white">
                                Tag {r.tagCode} · WLL {r.wllTons} Tn
                              </h3>
                              <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                                {r.brandOrNorm} · S/N:{' '}
                                <strong className="text-slate-900 dark:text-white">{r.serialNumber}</strong>
                              </p>
                            </div>
                            <StatusPill status={st.status} days={st.minDays} />
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Medida / Diámetro
                              </span>
                              <strong className="text-slate-900 dark:text-white">
                                {r.lengthOrDiameter} (FS {r.safetyFactor})
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Unidad Asignada
                              </span>
                              <strong className="text-slate-900 dark:text-white">{r.assignedUnit}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Certificado N°
                              </span>
                              <strong className="text-slate-900 dark:text-white">
                                {r.certifyingEntity} ({r.certificateNumber})
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Vencimiento Anual
                              </span>
                              <strong className="text-slate-900 dark:text-white">{r.expiryDate}</strong>
                            </div>
                          </div>

                          {r.notes && (
                            <p className="m-0 text-xs text-slate-600 dark:text-slate-400 italic">{r.notes}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setRiggingForm(r);
                              setRiggingModalOpen(true);
                            }}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                            title="Editar"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ open: true, kind: 'rigging', id: r.id })}
                            className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ── TAB 4: OPERADORES DE HIDROGRÚAS ── */}
          {activeTab === 'drivers' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Operadores de Hidrogrúas
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Control de evaluación, fecha de vencimiento (con notificaciones automáticas), sector de ocupación, empresa certificadora, N° de certificado, estado y emisión de carnet PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDriverForm({
                      id: '',
                      fullName: '',
                      dni: '',
                      cuil: '',
                      bloodType: '',
                      credentialNumber: `HAB-HG-${new Date().getFullYear()}-${String(drivers.length + 1).padStart(3, '0')}`,
                      evaluationDate: '',
                      occupationSector: '',
                      hydroCertEntity: '',
                      hydroCertNumber: '',
                      hydroExpiryDate: '',
                      lintiType: 'ambas',
                      lintiExpiryDate: '',
                      defensiveDrivingExpiry: '',
                      medicalFitExpiry: '',
                      h2sOrWellheadCourseExpiry: '',
                      authorizedEquipment: [],
                      authorizedHydro: true,
                      maxCraneCapacityTnm: '',
                      authorizedSolidTubular: false,
                      authorizedLiquidHazmat: false,
                      assignedVehiclePlate: '',
                      emergencyContact: '',
                      notes: ''
                    });
                    setDriverModalOpen(true);
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 self-start transition-colors"
                >
                  <Plus size={16} /> Agregar Operador
                </button>
              </div>

              {/* Vista móvil Operadores de Hidrogrúas */}
              {isMobile ? (
              <div className="space-y-3">
                {scopedDrivers
                  .filter(
                    (d) =>
                      !q ||
                      d.fullName.toLowerCase().includes(q) ||
                      (d.dni || '').toLowerCase().includes(q) ||
                      (d.occupationSector || '').toLowerCase().includes(q) ||
                      (d.hydroCertEntity || '').toLowerCase().includes(q) ||
                      (d.hydroCertNumber || '').toLowerCase().includes(q)
                  )
                  .map((d) => {
                    const st = computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended);
                    return (
                      <div key={`mob-drv-${d.id}`} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">{d.fullName}</div>
                            <div className="text-slate-600 dark:text-slate-400 font-semibold">{d.occupationSector || 'Sin sector'} · {d.hydroCertEntity || '-'}</div>
                          </div>
                          <StatusPill status={st.status} days={st.minDays} />
                        </div>
                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Evaluación</span><strong>{d.evaluationDate || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Vencimiento</span><strong>{d.hydroExpiryDate || '-'}</strong></div>
                          <div className="col-span-2"><span className="text-[10px] text-slate-500 block uppercase font-bold">N° Certificado</span><strong>{d.hydroCertNumber || '-'}</strong></div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button type="button" onClick={() => setPdfExportState({ mode: 'carnet', driver: d })} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black cursor-pointer border-none inline-flex items-center gap-1"><CreditCard size={13} /> Carnet PDF</button>
                          <div className="flex gap-1.5">
                            <button type="button" onClick={() => { setDriverForm(d); setDriverModalOpen(true); }} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"><Pencil size={14} /></button>
                            <button type="button" onClick={() => setConfirmDelete({ open: true, kind: 'drivers', id: d.id })} className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"><Trash2 size={14} /></button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
              ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 uppercase text-[11px] font-black border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-3">Ítem</th>
                      <th className="py-3 px-3">Nombre</th>
                      <th className="py-3 px-3">Fecha de Evaluación</th>
                      <th className="py-3 px-3">Fecha de Vencimiento</th>
                      <th className="py-3 px-3">Sector de Ocupación</th>
                      <th className="py-3 px-3">Empresa que Capacita</th>
                      <th className="py-3 px-3">N° de Certificado</th>
                      <th className="py-3 px-3">Estado</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {scopedDrivers
                      .filter(
                        (d) =>
                          !q ||
                          d.fullName.toLowerCase().includes(q) ||
                          (d.dni || '').toLowerCase().includes(q) ||
                          (d.occupationSector || '').toLowerCase().includes(q) ||
                          (d.hydroCertEntity || '').toLowerCase().includes(q) ||
                          (d.hydroCertNumber || '').toLowerCase().includes(q)
                      )
                      .map((d, idx) => {
                        const st = computeExpiryStatus([d.hydroExpiryDate], 30, !!d.suspended);
                        const rowBg =
                          st.status === 'vencido'
                            ? 'bg-red-50/70 dark:bg-red-950/30'
                            : st.status === 'por_vencer'
                            ? 'bg-amber-50/60 dark:bg-amber-950/20'
                            : 'bg-emerald-50/40 dark:bg-emerald-950/15';
                        return (
                          <tr key={d.id} className={`${rowBg} hover:brightness-95 transition-all`}>
                            <td className="py-3 px-3 font-bold text-slate-500">{idx + 1}</td>
                            <td className="py-3 px-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {d.fullName}
                              {d.dni && <div className="text-[10px] font-semibold text-slate-500">DNI: {d.dni}</div>}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {d.evaluationDate || '-'}
                            </td>
                            <td className="py-3 px-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {d.hydroExpiryDate || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                              {d.occupationSector || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                              {d.hydroCertEntity || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {d.hydroCertNumber || '-'}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <StatusPill status={st.status} days={st.minDays} />
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPdfExportState({ mode: 'carnet', driver: d })}
                                  className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] border-none cursor-pointer inline-flex items-center gap-1"
                                  title="Descargar Carnet PDF"
                                >
                                  <CreditCard size={13} /> Carnet
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDriverForm(d);
                                    setDriverModalOpen(true);
                                  }}
                                  className="p-2 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  title="Editar"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ open: true, kind: 'drivers', id: d.id })}
                                  className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}

          {/* ── TAB 5: CONTROL DE EQUIPOS CALIBRADOS ── */}
          {activeTab === 'instruments' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Control de Equipos Calibrados
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Registro de detectores Mono gas, 4 gases e instrumentos de medición: fecha de calibración, ubicación, ID de equipo, marca, último chequeo y vencimiento con alertas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInstForm({
                      id: '',
                      internalCode: '',
                      instrumentType: 'detector_monogas',
                      name: '',
                      brandModel: '',
                      serialNumber: '',
                      measurementRange: '',
                      calibrationLab: '',
                      certificateNumber: '',
                      calibrationDate: '',
                      expiryDate: '',
                      bumpTestOrCheckDate: '',
                      assignedSectorOrUnit: '',
                      notes: ''
                    });
                    setInstModalOpen(true);
                  }}
                  style={{ boxShadow: 'none', marginBottom: 0 }}
                  className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 self-start transition-colors"
                >
                  <Plus size={16} /> Agregar Equipo Calibrado
                </button>
              </div>

              {/* Vista móvil Equipos Calibrados */}
              {isMobile ? (
              <div className="space-y-3">
                {scopedInstruments
                  .filter(
                    (ins) =>
                      !q ||
                      ins.internalCode.toLowerCase().includes(q) ||
                      ins.brandModel.toLowerCase().includes(q) ||
                      ins.serialNumber.toLowerCase().includes(q) ||
                      ins.assignedSectorOrUnit.toLowerCase().includes(q) ||
                      (INSTRUMENT_TYPE_LABELS[ins.instrumentType] || '').toLowerCase().includes(q)
                  )
                  .map((ins) => {
                    const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
                    return (
                      <div key={`mob-ins-${ins.id}`} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-black text-slate-900 dark:text-white">{ins.internalCode || ins.serialNumber} · {ins.brandModel}</div>
                            <div className="text-slate-600 dark:text-slate-400 font-semibold">{INSTRUMENT_TYPE_LABELS[ins.instrumentType] || ins.instrumentType} · 📍 {ins.assignedSectorOrUnit || '-'}</div>
                          </div>
                          <StatusPill status={st.status} days={st.minDays} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Calibración</span><strong>{ins.calibrationDate || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Vencimiento</span><strong>{ins.expiryDate || '-'}</strong></div>
                          <div><span className="text-[10px] text-slate-500 block uppercase font-bold">Últ. Chequeo</span><strong>{ins.bumpTestOrCheckDate || '-'}</strong></div>
                        </div>
                        {ins.notes && <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{ins.notes}</div>}
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                          <button type="button" onClick={() => { setInstForm(ins); setInstModalOpen(true); }} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer inline-flex items-center gap-1"><Pencil size={13} /> Editar</button>
                          <button type="button" onClick={() => setConfirmDelete({ open: true, kind: 'instruments', id: ins.id })} className="px-3 py-1.5 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 font-bold cursor-pointer inline-flex items-center gap-1"><Trash2 size={13} /> Eliminar</button>
                        </div>
                      </div>
                    );
                  })}
              </div>
              ) : (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 uppercase text-[11px] font-black border-b border-slate-200 dark:border-slate-700">
                      <th className="py-3 px-3">Fecha de Calibración</th>
                      <th className="py-3 px-3">Vencimiento</th>
                      <th className="py-3 px-3">Ubicación</th>
                      <th className="py-3 px-3">Tipo de Instrumento</th>
                      <th className="py-3 px-3">N° de ID de Equipo</th>
                      <th className="py-3 px-3">Marca</th>
                      <th className="py-3 px-3">Último Chequeo</th>
                      <th className="py-3 px-3">Estado / Observaciones</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {scopedInstruments
                      .filter(
                        (ins) =>
                          !q ||
                          ins.internalCode.toLowerCase().includes(q) ||
                          ins.brandModel.toLowerCase().includes(q) ||
                          ins.serialNumber.toLowerCase().includes(q) ||
                          ins.assignedSectorOrUnit.toLowerCase().includes(q) ||
                          (INSTRUMENT_TYPE_LABELS[ins.instrumentType] || '').toLowerCase().includes(q)
                      )
                      .map((ins) => {
                        const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
                        const rowBg =
                          st.status === 'vencido'
                            ? 'bg-red-50/70 dark:bg-red-950/30'
                            : st.status === 'por_vencer'
                            ? 'bg-amber-50/60 dark:bg-amber-950/20'
                            : 'bg-emerald-50/40 dark:bg-emerald-950/15';
                        return (
                          <tr key={ins.id} className={`${rowBg} hover:brightness-95 transition-all`}>
                            <td className="py-3 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              {ins.calibrationDate || '-'}
                            </td>
                            <td className="py-3 px-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {ins.expiryDate || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {ins.assignedSectorOrUnit || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {INSTRUMENT_TYPE_LABELS[ins.instrumentType] || ins.instrumentType}
                            </td>
                            <td className="py-3 px-3 font-black text-slate-900 dark:text-white whitespace-nowrap">
                              {ins.internalCode || ins.serialNumber || '-'}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {ins.brandModel || '-'}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {ins.bumpTestOrCheckDate || '-'}
                            </td>
                            <td className="py-3 px-3">
                              <div className="mb-1">
                                <StatusPill status={st.status} days={st.minDays} />
                              </div>
                              {ins.notes && (
                                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                  {ins.notes}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInstForm(ins);
                                    setInstModalOpen(true);
                                  }}
                                  className="p-2 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                                  title="Editar"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ open: true, kind: 'instruments', id: ins.id })}
                                  className="p-2 rounded-lg bg-red-100 dark:bg-red-500/15 border border-red-300 dark:border-red-500/30 text-red-700 dark:text-red-400 cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── MODAL 1: HIDROGRÚA ── */}
      {tankModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveTankHydro}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {tankForm.id ? 'Editar Hidrogrúa' : 'Nueva Hidrogrúa'}
              </h3>
              <button
                type="button"
                onClick={() => setTankModalOpen(false)}
                className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Montada sobre unidad *
                </label>
                <input
                  required
                  value={tankForm.mountedUnit || ''}
                  onChange={(e) => setTankForm({ ...tankForm, mountedUnit: e.target.value, internalCode: e.target.value.split(' ')[0] || tankForm.internalCode })}
                  placeholder="Ej: U-101 (AA 123 BB)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Serie N°
                </label>
                <input
                  value={tankForm.serialNumber || ''}
                  onChange={(e) => setTankForm({ ...tankForm, serialNumber: e.target.value })}
                  placeholder="Ej: SN-40112"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Certificado N°
                </label>
                <input
                  value={tankForm.certificateNumber}
                  onChange={(e) => setTankForm({ ...tankForm, certificateNumber: e.target.value })}
                  placeholder="Ej: CERT-HG-2026-001"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Marca *
                </label>
                <input
                  required
                  value={tankForm.brand || ''}
                  onChange={(e) => setTankForm({ ...tankForm, brand: e.target.value, brandModel: `${e.target.value} ${tankForm.model || ''}`.trim() })}
                  placeholder="Ej: Palfinger / Hidrogrubert"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Modelo
                </label>
                <input
                  value={tankForm.model || ''}
                  onChange={(e) => setTankForm({ ...tankForm, model: e.target.value, brandModel: `${tankForm.brand || ''} ${e.target.value}`.trim() })}
                  placeholder="Ej: PK 26000 / N-25000"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Capacidad
                </label>
                <input
                  value={tankForm.capacitySpec}
                  onChange={(e) => setTankForm({ ...tankForm, capacitySpec: e.target.value })}
                  placeholder="Ej: 9.100 kg a 2,60 m"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. Certificación *
                </label>
                <input
                  type="date"
                  required
                  value={tankForm.expiryDate}
                  onChange={(e) => setTankForm({ ...tankForm, expiryDate: e.target.value, hydraulicOrThicknessExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Estado Operativo
                </label>
                <select
                  value={tankForm.operationalState}
                  onChange={(e) => setTankForm({ ...tankForm, operationalState: e.target.value as any })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="operativo">Operativo</option>
                  <option value="fuera_de_servicio">Fuera de Servicio</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTankModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer transition-colors"
              >
                Guardar Hidrogrúa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL 1B: CISTERNAS - CONTROL DE PERNOS - CARGAS PELIGROSAS ── */}
      {cisternModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveCistern}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {cisternForm.id ? 'Editar Cisterna / Control de Pernos' : 'Nueva Cisterna — Cargas Peligrosas'}
              </h3>
              <button
                type="button"
                onClick={() => setCisternModalOpen(false)}
                className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Tractor (Interno + Patente)
                </label>
                <input
                  value={cisternForm.tractorUnit}
                  onChange={(e) => setCisternForm({ ...cisternForm, tractorUnit: e.target.value })}
                  placeholder="Ej: UP-101 (AA 111 AA)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  TK / Cisterna *
                </label>
                <input
                  required
                  value={cisternForm.tankCode}
                  onChange={(e) => setCisternForm({ ...cisternForm, tankCode: e.target.value })}
                  placeholder="Ej: TK-01 (AB 222 BB)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Estado
                </label>
                <select
                  value={cisternForm.operationalState}
                  onChange={(e) => setCisternForm({ ...cisternForm, operationalState: e.target.value as any })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="operativo">Operativo</option>
                  <option value="a_programar">A programar (Pendiente)</option>
                  <option value="solo_agua">Solo agua</option>
                  <option value="fuera_de_servicio">Fuera de servicio</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Insp. Visual Interna (2 años)
                </label>
                <input
                  type="date"
                  value={cisternForm.internalVisualExpiry || ''}
                  onChange={(e) => setCisternForm({ ...cisternForm, internalVisualExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Insp. Visual Externa (1 año)
                </label>
                <input
                  type="date"
                  value={cisternForm.externalVisualExpiry || ''}
                  onChange={(e) => setCisternForm({ ...cisternForm, externalVisualExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Prueba Estanqueidad (5 años)
                </label>
                <input
                  type="date"
                  value={cisternForm.tightnessTestExpiry || ''}
                  onChange={(e) => setCisternForm({ ...cisternForm, tightnessTestExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Control Espesores (4 años)
                </label>
                <input
                  type="date"
                  value={cisternForm.thicknessControlExpiry || ''}
                  onChange={(e) => setCisternForm({ ...cisternForm, thicknessControlExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">
                  Control de Perno y Plato (c/ 6 meses)
                </span>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={!!cisternForm.pinPlateNotApplicable}
                    onChange={(e) => setCisternForm({ ...cisternForm, pinPlateNotApplicable: e.target.checked })}
                    className="w-4 h-4 rounded shrink-0"
                  />
                  <span>No Aplica (N/A)</span>
                </label>
              </div>
              {!cisternForm.pinPlateNotApplicable && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      1era Inspección (Proveedor)
                    </label>
                    <input
                      type="date"
                      value={cisternForm.pinPlateFirstDate || ''}
                      onChange={(e) => setCisternForm({ ...cisternForm, pinPlateFirstDate: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                      2da Inspección (Interna)
                    </label>
                    <input
                      type="date"
                      value={cisternForm.pinPlateSecondDate || ''}
                      onChange={(e) => setCisternForm({ ...cisternForm, pinPlateSecondDate: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Observaciones
              </label>
              <input
                value={cisternForm.observations || ''}
                onChange={(e) => setCisternForm({ ...cisternForm, observations: e.target.value })}
                placeholder="Ej: Certificación realizada el... / Realizar urgente / Queda para agua"
                className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCisternModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer transition-colors"
              >
                Guardar Cisterna
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL 2: ELEMENTO DE IZAJE ── */}
      {riggingModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveRigging}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {riggingForm.id ? 'Editar Elemento de Izaje' : 'Nuevo Elemento de Izaje (Eslinga / Grillete / Soga)'}
              </h3>
              <button
                type="button"
                onClick={() => setRiggingModalOpen(false)}
                className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Tag / Código</label>
                <input
                  required
                  value={riggingForm.tagCode}
                  onChange={(e) => setRiggingForm({ ...riggingForm, tagCode: e.target.value })}
                  placeholder="ESL-001 / GRI-014"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Tipo de Elemento
                </label>
                <select
                  value={riggingForm.elementType}
                  onChange={(e) =>
                    setRiggingForm({ ...riggingForm, elementType: e.target.value as RiggingGearItem['elementType'] })
                  }
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  {Object.entries(RIGGING_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">N° de Serie</label>
                <input
                  value={riggingForm.serialNumber}
                  onChange={(e) => setRiggingForm({ ...riggingForm, serialNumber: e.target.value })}
                  placeholder="SN-88412"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Carga Máxima WLL (Toneladas)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={riggingForm.wllTons}
                  onChange={(e) => setRiggingForm({ ...riggingForm, wllTons: Number(e.target.value) })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Largo / Diámetro
                </label>
                <input
                  value={riggingForm.lengthOrDiameter}
                  onChange={(e) => setRiggingForm({ ...riggingForm, lengthOrDiameter: e.target.value })}
                  placeholder='6 m x 75 mm / Ø 7/8"'
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Color Trimestral Inspección
                </label>
                <select
                  value={riggingForm.quarterColorCode}
                  onChange={(e) =>
                    setRiggingForm({
                      ...riggingForm,
                      quarterColorCode: e.target.value as RiggingGearItem['quarterColorCode']
                    })
                  }
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="azul">Azul (1° Trimestre)</option>
                  <option value="amarillo">Amarillo (2° Trimestre)</option>
                  <option value="verde">Verde (3° Trimestre)</option>
                  <option value="rojo">Rojo (4° Trimestre)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Ente Certificador
                </label>
                <input
                  value={riggingForm.certifyingEntity}
                  onChange={(e) => setRiggingForm({ ...riggingForm, certifyingEntity: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vencimiento Certificación
                </label>
                <input
                  type="date"
                  required
                  value={riggingForm.expiryDate}
                  onChange={(e) => setRiggingForm({ ...riggingForm, expiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Unidad Asignada
                </label>
                <input
                  value={riggingForm.assignedUnit}
                  onChange={(e) => setRiggingForm({ ...riggingForm, assignedUnit: e.target.value })}
                  placeholder="Hidrogrúa HG-01"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRiggingModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer transition-colors"
              >
                Guardar Elemento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL 3: CARNET DE CHOFER DE HIDROGRÚA ── */}
      {driverModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveDriver}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {driverForm.id ? 'Editar Carnet de Chofer de Hidrogrúa' : 'Nuevo Chofer de Hidrogrúa y Cargas'}
              </h3>
              <button
                type="button"
                onClick={() => setDriverModalOpen(false)}
                className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Nombre y Apellido *
                </label>
                <input
                  required
                  value={driverForm.fullName}
                  onChange={(e) => setDriverForm({ ...driverForm, fullName: e.target.value })}
                  placeholder="Gómez Carlos Alberto"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Sector de Ocupación
                </label>
                <input
                  value={driverForm.occupationSector || ''}
                  onChange={(e) => setDriverForm({ ...driverForm, occupationSector: e.target.value })}
                  placeholder="Ej: Operadora Norte / Planta Sur"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">DNI (Opcional)</label>
                <input
                  value={driverForm.dni}
                  onChange={(e) => setDriverForm({ ...driverForm, dni: e.target.value })}
                  placeholder="30.111.222"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  CUIL
                </label>
                <input
                  value={driverForm.cuil || ''}
                  onChange={(e) => setDriverForm({ ...driverForm, cuil: e.target.value })}
                  placeholder="20-30111222-3"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Grupo Sanguíneo
                </label>
                <input
                  value={driverForm.bloodType || ''}
                  onChange={(e) => setDriverForm({ ...driverForm, bloodType: e.target.value })}
                  placeholder="Ej: 0 Rh+ / A Rh-"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Contacto de Emergencia
                </label>
                <input
                  value={driverForm.emergencyContact || ''}
                  onChange={(e) => setDriverForm({ ...driverForm, emergencyContact: e.target.value })}
                  placeholder="Nombre y Teléfono"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Empresa que Capacita / Certifica
                </label>
                <input
                  value={driverForm.hydroCertEntity}
                  onChange={(e) => setDriverForm({ ...driverForm, hydroCertEntity: e.target.value })}
                  placeholder="Ej: Instituto de Izaje / Bureau Veritas"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  N° de Certificado
                </label>
                <input
                  value={driverForm.hydroCertNumber}
                  onChange={(e) => setDriverForm({ ...driverForm, hydroCertNumber: e.target.value })}
                  placeholder="Ej: CERT-OP-1001"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Unidad / Camión Asignado
                </label>
                <input
                  value={driverForm.assignedVehiclePlate}
                  onChange={(e) => setDriverForm({ ...driverForm, assignedVehiclePlate: e.target.value })}
                  placeholder="U-101 (AA 101 BB)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Alcance de Habilitación Editable */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <span className="text-xs font-black uppercase text-slate-700 dark:text-slate-200 block">
                Alcance de Habilitación (se imprime en el dorso del Carnet)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!driverForm.authorizedHydro}
                    onChange={(e) => setDriverForm({ ...driverForm, authorizedHydro: e.target.checked })}
                    className="w-4 h-4 rounded shrink-0"
                  />
                  <span>Hidrogrúa Articulada</span>
                </label>
                {driverForm.authorizedHydro && (
                  <input
                    type="text"
                    value={driverForm.maxCraneCapacityTnm || ''}
                    onChange={(e) => setDriverForm({ ...driverForm, maxCraneCapacityTnm: e.target.value })}
                    placeholder="Capacidad máx. (Ej: 25 o 45 Tn·m)"
                    className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                )}
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!driverForm.authorizedSolidTubular}
                    onChange={(e) => setDriverForm({ ...driverForm, authorizedSolidTubular: e.target.checked })}
                    className="w-4 h-4 rounded shrink-0"
                  />
                  <span>Cargas Sólidas / Material Tubular</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!driverForm.authorizedLiquidHazmat}
                    onChange={(e) => setDriverForm({ ...driverForm, authorizedLiquidHazmat: e.target.checked })}
                    className="w-4 h-4 rounded shrink-0"
                  />
                  <span>Cargas Líquidas / Peligrosas</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Fecha Evaluación
                </label>
                <input
                  type="date"
                  value={driverForm.evaluationDate || ''}
                  onChange={(e) => setDriverForm({ ...driverForm, evaluationDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Fecha Vencimiento *
                </label>
                <input
                  type="date"
                  required
                  value={driverForm.hydroExpiryDate}
                  onChange={(e) => setDriverForm({ ...driverForm, hydroExpiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. LINTI (Opc.)
                </label>
                <input
                  type="date"
                  value={driverForm.lintiExpiryDate}
                  onChange={(e) => setDriverForm({ ...driverForm, lintiExpiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Man. Def. (Opc.)
                </label>
                <input
                  type="date"
                  value={driverForm.defensiveDrivingExpiry}
                  onChange={(e) => setDriverForm({ ...driverForm, defensiveDrivingExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Apto Méd. (Opc.)
                </label>
                <input
                  type="date"
                  value={driverForm.medicalFitExpiry}
                  onChange={(e) => setDriverForm({ ...driverForm, medicalFitExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDriverModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer transition-colors"
              >
                Guardar Chofer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL 4: EQUIPO DE CALIBRACIÓN Y MEDICIÓN ── */}
      {instModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveInstrument}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90dvh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {instForm.id ? 'Editar Equipo de Medición' : 'Nuevo Equipo de Calibración / Medición'}
              </h3>
              <button
                type="button"
                onClick={() => setInstModalOpen(false)}
                className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Código Interno
                </label>
                <input
                  required
                  value={instForm.internalCode}
                  onChange={(e) => setInstForm({ ...instForm, internalCode: e.target.value })}
                  placeholder="INST-MG-01"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Tipo de Instrumento
                </label>
                <select
                  value={instForm.instrumentType}
                  onChange={(e) =>
                    setInstForm({
                      ...instForm,
                      instrumentType: e.target.value as CalibrationEquipmentItem['instrumentType']
                    })
                  }
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  {Object.entries(INSTRUMENT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Marca y Modelo
                </label>
                <input
                  required
                  value={instForm.brandModel}
                  onChange={(e) => setInstForm({ ...instForm, brandModel: e.target.value })}
                  placeholder="MSA Altair 4XR / Olympus 38DL"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">N° de Serie</label>
                <input
                  value={instForm.serialNumber}
                  onChange={(e) => setInstForm({ ...instForm, serialNumber: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Laboratorio Certificador
                </label>
                <input
                  value={instForm.calibrationLab}
                  onChange={(e) => setInstForm({ ...instForm, calibrationLab: e.target.value })}
                  placeholder="INTI / SAC ISO 17025"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  N° Certificado
                </label>
                <input
                  value={instForm.certificateNumber}
                  onChange={(e) => setInstForm({ ...instForm, certificateNumber: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Fecha de Calibración
                </label>
                <input
                  type="date"
                  value={instForm.calibrationDate}
                  onChange={(e) => setInstForm({ ...instForm, calibrationDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vencimiento Calibración *
                </label>
                <input
                  type="date"
                  required
                  value={instForm.expiryDate}
                  onChange={(e) => setInstForm({ ...instForm, expiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Último Chequeo
                </label>
                <input
                  type="date"
                  value={instForm.bumpTestOrCheckDate || ''}
                  onChange={(e) => setInstForm({ ...instForm, bumpTestOrCheckDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Ubicación (Unidad / Sector)
                </label>
                <input
                  value={instForm.assignedSectorOrUnit}
                  onChange={(e) => setInstForm({ ...instForm, assignedSectorOrUnit: e.target.value })}
                  placeholder="Ej: Unidad 101"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Observaciones
                </label>
                <input
                  value={instForm.notes || ''}
                  onChange={(e) => setInstForm({ ...instForm, notes: e.target.value })}
                  placeholder="Ej: CALIBRADO"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setInstModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-transparent border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ boxShadow: 'none', marginBottom: 0 }}
                className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer transition-colors"
              >
                Guardar Equipo
              </button>
            </div>
          </form>
        </div>
      )}

      <OperationsPdfExportModal
        mode={pdfExportState.mode}
        driver={pdfExportState.driver}
        onClose={() => setPdfExportState({ mode: null, driver: null })}
        companyName={companyName}
        companyCuit={companyCuit}
        sgcHeader={sgcHeader}
        tanksAndHydros={scopedHydros}
        cisterns={scopedCisterns}
        riggingGear={scopedRigging}
        drivers={scopedDrivers}
        instruments={scopedInstruments}
      />

      <ConfirmModal
        isOpen={confirmDelete.open}
        title="Eliminar registro"
        message="¿Confirmás que querés eliminar este elemento del tablero de seguimiento?"
        onConfirm={handleConfirmDelete}
        onClose={() => setConfirmDelete({ open: false })}
      />
    </AnimatedPage>
  );
}
