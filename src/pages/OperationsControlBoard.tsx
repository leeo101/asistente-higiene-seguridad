import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import PremiumHeader from '../components/PremiumHeader';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import {
  TankHydroCertification,
  RiggingGearItem,
  HydroDriverCredential,
  CalibrationEquipmentItem,
  RIGGING_TYPE_LABELS,
  INSTRUMENT_TYPE_LABELS,
  DEFAULT_TANK_HYDRO_CERTS,
  DEFAULT_RIGGING_GEAR,
  DEFAULT_HYDRO_DRIVERS,
  DEFAULT_CALIBRATION_EQUIPMENT,
  computeExpiryStatus,
  ExpiryStatus
} from '../data/operationsControlData';
import {
  generateHydroDriverCredentialPdf,
  generateOperationsControlReportPdf
} from '../utils/operationsControlPdfGenerator';

type TabKey = 'summary' | 'tanks_hydros' | 'rigging' | 'drivers' | 'instruments';

const STORAGE_KEYS = {
  tanksHydros: 'ops_tanks_hydros_db',
  rigging: 'ops_rigging_gear_db',
  drivers: 'ops_hydro_drivers_db',
  instruments: 'ops_calibration_eq_db'
};

function loadOrSeed<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    localStorage.setItem(key, JSON.stringify(fallback));
  } catch {
    /* ignore */
  }
  return fallback;
}

function StatusPill({ status, days }: { status: ExpiryStatus; days: number }) {
  if (status === 'baja') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600">
        BAJA / F. SERVICIO
      </span>
    );
  }
  if (status === 'vencido') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-red-100 dark:bg-red-500/20 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-500/40">
        🔴 VENCIDO ({Math.abs(days)}d)
      </span>
    );
  }
  if (status === 'por_vencer') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
        🟡 VENCE EN {days} DÍAS
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40">
      🟢 VIGENTE ({days}d)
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
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const companyName = activeCompany?.name || 'Transporte y Servicios Operativos';
  const companyCuit = (activeCompany as any)?.cuit || '30-71548921-9';

  const [activeTab, setActiveTab] = useState<TabKey>('summary');
  const [searchTerm, setSearchTerm] = useState('');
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
    loadOrSeed(STORAGE_KEYS.tanksHydros, DEFAULT_TANK_HYDRO_CERTS)
  );
  const [riggingGear, setRiggingGear] = useState<RiggingGearItem[]>(() =>
    loadOrSeed(STORAGE_KEYS.rigging, DEFAULT_RIGGING_GEAR)
  );
  const [drivers, setDrivers] = useState<HydroDriverCredential[]>(() =>
    loadOrSeed(STORAGE_KEYS.drivers, DEFAULT_HYDRO_DRIVERS)
  );
  const [instruments, setInstruments] = useState<CalibrationEquipmentItem[]>(() =>
    loadOrSeed(STORAGE_KEYS.instruments, DEFAULT_CALIBRATION_EQUIPMENT)
  );

  // Persistencia reactiva + sincronización Cloud Firestore para notificaciones push en segundo plano
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tanksHydros, JSON.stringify(tanksHydros));
      syncCollection(STORAGE_KEYS.tanksHydros, tanksHydros).catch(() => {});
    } catch {}
  }, [tanksHydros]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.rigging, JSON.stringify(riggingGear));
      syncCollection(STORAGE_KEYS.rigging, riggingGear).catch(() => {});
    } catch {}
  }, [riggingGear]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.drivers, JSON.stringify(drivers));
      syncCollection(STORAGE_KEYS.drivers, drivers).catch(() => {});
    } catch {}
  }, [drivers]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.instruments, JSON.stringify(instruments));
      syncCollection(STORAGE_KEYS.instruments, instruments).catch(() => {});
    } catch {}
  }, [instruments]);

  // Confirmación de borrado
  const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; kind?: TabKey; id?: string }>({ open: false });

  // Modales de alta/edición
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
    brandOrNorm: 'ASME B30.9 / B30.26 / IRAM',
    serialNumber: '',
    wllTons: 3,
    lengthOrDiameter: '6 m x 75 mm',
    safetyFactor: '6:1',
    quarterColorCode: 'verde',
    certifyingEntity: 'Bureau Veritas / IPH',
    certificateNumber: '',
    lastCertificationDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    assignedUnit: 'Hidrogrúa HG-01',
    condition: 'apto',
    notes: ''
  });

  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [driverForm, setDriverForm] = useState<HydroDriverCredential>({
    id: '',
    fullName: '',
    dni: '',
    cuil: '',
    bloodType: '0 Rh+',
    credentialNumber: `HAB-HG-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    hydroCertEntity: 'Bureau Veritas / Cámara de Izaje',
    hydroCertNumber: '',
    hydroExpiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    lintiType: 'ambas',
    lintiExpiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    defensiveDrivingExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    medicalFitExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    h2sOrWellheadCourseExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    authorizedEquipment: [
      'Hidrogrúa Articulada sobre Camión',
      'Transporte de Cargas Sólidas y Material Tubular',
      'Transporte de Cargas Líquidas (Petróleo, Gasolina, Agua)'
    ],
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
    calibrationLab: 'INTI / Laboratorio ISO 17025',
    certificateNumber: '',
    calibrationDate: new Date().toISOString().slice(0, 10),
    expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    bumpTestOrCheckDate: new Date().toISOString().slice(0, 10),
    assignedSectorOrUnit: 'Operaciones y Tanques',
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

    tanksHydros.forEach((t) => {
      const st = computeExpiryStatus(
        [t.expiryDate, t.hydraulicOrThicknessExpiry],
        30,
        t.operationalState === 'fuera_de_servicio'
      );
      list.push({
        id: `th-${t.id}`,
        tab: 'tanks_hydros',
        categoryLabel: t.assetCategory === 'hidrogrua' ? 'Cert. Hidrogrúa' : 'Cert. Tanque Cisterna',
        title: `${t.internalCode} · ${t.brandModel} (${t.plateOrSerial})`,
        subtitle: `${t.cargoOrService} · Cert: ${t.certifyingEntity}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    riggingGear.forEach((r) => {
      const st = computeExpiryStatus([r.expiryDate], 30, r.condition === 'baja_descarte');
      list.push({
        id: `rig-${r.id}`,
        tab: 'rigging',
        categoryLabel: 'Elemento de Izaje',
        title: `${r.tagCode} · ${RIGGING_TYPE_LABELS[r.elementType]} (${r.wllTons} Tn)`,
        subtitle: `Asignado a: ${r.assignedUnit} · Serie: ${r.serialNumber}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    drivers.forEach((d) => {
      const st = computeExpiryStatus(
        [d.hydroExpiryDate, d.lintiExpiryDate, d.defensiveDrivingExpiry, d.medicalFitExpiry],
        30,
        !!d.suspended
      );
      list.push({
        id: `drv-${d.id}`,
        tab: 'drivers',
        categoryLabel: 'Carnet Chofer Hidrogrúa',
        title: `${d.fullName} (DNI ${d.dni})`,
        subtitle: `Unidad: ${d.assignedVehiclePlate || '-'} · Credencial ${d.credentialNumber}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    instruments.forEach((ins) => {
      const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
      list.push({
        id: `ins-${ins.id}`,
        tab: 'instruments',
        categoryLabel: 'Equipo de Medición / Calibración',
        title: `${ins.internalCode} · ${ins.name || INSTRUMENT_TYPE_LABELS[ins.instrumentType]}`,
        subtitle: `${ins.brandModel} (S/N ${ins.serialNumber}) · Lab: ${ins.calibrationLab}`,
        expiryDate: st.earliestDate,
        days: st.minDays,
        status: st.status
      });
    });

    return list.sort((a, b) => a.days - b.days);
  }, [tanksHydros, riggingGear, drivers, instruments]);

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
      wb.creator = 'Asistente H&S';

      const ws1 = wb.addWorksheet('Tanques_e_Hidrogruas');
      ws1.columns = [
        { header: 'Tipo (hidrogrua/tanque_cisterna)', key: 'assetCategory', width: 22 },
        { header: 'Código Interno', key: 'internalCode', width: 15 },
        { header: 'Dominio / Serie', key: 'plateOrSerial', width: 16 },
        { header: 'Marca y Modelo', key: 'brandModel', width: 34 },
        { header: 'Capacidad', key: 'capacitySpec', width: 22 },
        { header: 'Carga / Servicio', key: 'cargoOrService', width: 36 },
        { header: 'Ente Certificador', key: 'certifyingEntity', width: 24 },
        { header: 'N° Certificado', key: 'certificateNumber', width: 18 },
        { header: 'Última Inspección', key: 'lastInspectionDate', width: 16 },
        { header: 'Vto. Certificación', key: 'expiryDate', width: 16 },
        { header: 'Vto. PH / Espesores', key: 'hydraulicOrThicknessExpiry', width: 18 },
        { header: 'Base / Yacimiento', key: 'assignedBaseOrField', width: 24 }
      ];
      tanksHydros.forEach((r) => ws1.addRow(r));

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

      const ws3 = wb.addWorksheet('Choferes_Hidrogrua');
      ws3.columns = [
        { header: 'Apellido y Nombre', key: 'fullName', width: 28 },
        { header: 'DNI', key: 'dni', width: 14 },
        { header: 'CUIL', key: 'cuil', width: 16 },
        { header: 'N° Credencial', key: 'credentialNumber', width: 18 },
        { header: 'Ente Cert. Hidrogrúa', key: 'hydroCertEntity', width: 24 },
        { header: 'N° Cert. Hidrogrúa', key: 'hydroCertNumber', width: 18 },
        { header: 'Vto. Carnet Hidrogrúa', key: 'hydroExpiryDate', width: 18 },
        { header: 'Vto. LINTI', key: 'lintiExpiryDate', width: 16 },
        { header: 'Vto. Manejo Defensivo', key: 'defensiveDrivingExpiry', width: 18 },
        { header: 'Vto. Apto Médico', key: 'medicalFitExpiry', width: 16 },
        { header: 'Unidad Asignada', key: 'assignedVehiclePlate', width: 22 }
      ];
      drivers.forEach((r) => ws3.addRow(r));

      const ws4 = wb.addWorksheet('Equipos_Calibracion');
      ws4.columns = [
        { header: 'Código', key: 'internalCode', width: 14 },
        { header: 'Tipo', key: 'instrumentType', width: 26 },
        { header: 'Instrumento', key: 'name', width: 32 },
        { header: 'Marca / Modelo', key: 'brandModel', width: 22 },
        { header: 'N° Serie', key: 'serialNumber', width: 18 },
        { header: 'Rango', key: 'measurementRange', width: 26 },
        { header: 'Laboratorio', key: 'calibrationLab', width: 26 },
        { header: 'N° Certificado', key: 'certificateNumber', width: 18 },
        { header: 'Fecha Calibración', key: 'calibrationDate', width: 16 },
        { header: 'Vto. Calibración', key: 'expiryDate', width: 16 },
        { header: 'Sector / Unidad', key: 'assignedSectorOrUnit', width: 26 }
      ];
      instruments.forEach((r) => ws4.addRow(r));

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Tablero_Control_Hidrogruas_Tanques_Izaje_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Planilla Excel con las 4 hojas descargada');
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
    if (!tankForm.internalCode.trim() || !tankForm.brandModel.trim()) {
      toast.error('Completá el código interno y la marca/modelo');
      return;
    }
    if (tankForm.id) {
      setTanksHydros((prev) => prev.map((item) => (item.id === tankForm.id ? tankForm : item)));
      toast.success('Certificación actualizada');
    } else {
      setTanksHydros((prev) => [{ ...tankForm, id: `th-${Date.now()}` }, ...prev]);
      toast.success('Certificación de equipo registrada');
    }
    setTankModalOpen(false);
  };

  const saveRigging = (e: React.FormEvent) => {
    e.preventDefault();
    if (!riggingForm.tagCode.trim()) {
      toast.error('Completá el código / tag del elemento de izaje');
      return;
    }
    if (riggingForm.id) {
      setRiggingGear((prev) => prev.map((item) => (item.id === riggingForm.id ? riggingForm : item)));
      toast.success('Elemento de izaje actualizado');
    } else {
      setRiggingGear((prev) => [{ ...riggingForm, id: `rig-${Date.now()}` }, ...prev]);
      toast.success('Elemento de izaje agregado');
    }
    setRiggingModalOpen(false);
  };

  const saveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverForm.fullName.trim() || !driverForm.dni.trim()) {
      toast.error('Completá nombre completo y DNI del chofer');
      return;
    }
    if (driverForm.id) {
      setDrivers((prev) => prev.map((item) => (item.id === driverForm.id ? driverForm : item)));
      toast.success('Legajo de chofer actualizado');
    } else {
      setDrivers((prev) => [{ ...driverForm, id: `hd-${Date.now()}` }, ...prev]);
      toast.success('Chofer de hidrogrúa registrado');
    }
    setDriverModalOpen(false);
  };

  const saveInstrument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!instForm.internalCode.trim() || !instForm.brandModel.trim()) {
      toast.error('Completá código y marca/modelo del equipo');
      return;
    }
    if (instForm.id) {
      setInstruments((prev) => prev.map((item) => (item.id === instForm.id ? instForm : item)));
      toast.success('Calibración actualizada');
    } else {
      setInstruments((prev) => [
        { ...instForm, id: `cal-${Date.now()}`, name: instForm.name || INSTRUMENT_TYPE_LABELS[instForm.instrumentType] },
        ...prev
      ]);
      toast.success('Equipo de medición registrado');
    }
    setInstModalOpen(false);
  };

  const handleConfirmDelete = () => {
    const { kind, id } = confirmDelete;
    if (!id) return;
    if (kind === 'tanks_hydros') setTanksHydros((p) => p.filter((x) => x.id !== id));
    if (kind === 'rigging') setRiggingGear((p) => p.filter((x) => x.id !== id));
    if (kind === 'drivers') setDrivers((p) => p.filter((x) => x.id !== id));
    if (kind === 'instruments') setInstruments((p) => p.filter((x) => x.id !== id));
    toast.success('Registro eliminado');
    setConfirmDelete({ open: false });
  };

  const q = searchTerm.toLowerCase().trim();

  return (
    <AnimatedPage>
      <div
        className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-24 text-slate-800 dark:text-slate-100 transition-colors"
        style={{ paddingTop: '6.5rem' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <PremiumHeader
            title="Tablero de Control: Hidrogrúas, Tanques, Izaje y Calibraciones"
            subtitle="Seguimiento unificado de vencimientos para transporte de cargas líquidas (petróleo, gasolina, agua), material tubular e izaje."
            icon={<Truck size={28} />}
          />

          {/* ── MARGEN SUPERIOR DE CODIFICACIÓN DOCUMENTAL SGC (ISO 9001 / ISO 45001) ── */}
          <div className="mb-5 p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-400">
                📋 Codificación del Registro — Sistema de Gestión de Calidad (SGC / ISO 9001 / ISO 45001)
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Editable por el cliente · Se imprime en el encabezado del Reporte PDF Integral
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block mb-1 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                  Código de Registro (Ej: HHPG-02-01)
                </label>
                <input
                  type="text"
                  value={sgcHeader.sgcCode}
                  onChange={(e) => setSgcHeader({ ...sgcHeader, sgcCode: e.target.value.toUpperCase() })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-black text-xs text-blue-700 dark:text-blue-300 uppercase"
                />
              </div>
              <div>
                <label className="block mb-1 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                  Procedimiento Asociado
                </label>
                <input
                  type="text"
                  value={sgcHeader.sgcProcedure}
                  onChange={(e) => setSgcHeader({ ...sgcHeader, sgcProcedure: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block mb-1 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                  Revisión / Versión (Rev.)
                </label>
                <input
                  type="text"
                  value={sgcHeader.sgcRevision}
                  onChange={(e) => setSgcHeader({ ...sgcHeader, sgcRevision: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-black text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block mb-1 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                  Fecha de Vigencia SGC
                </label>
                <input
                  type="date"
                  value={sgcHeader.sgcValidityDate}
                  onChange={(e) => setSgcHeader({ ...sgcHeader, sgcValidityDate: e.target.value })}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* ── TARJETAS SEMÁFORO DE VENCIMIENTOS (ALTO CONTRASTE EN CLARO Y OSCURO) ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Seguimiento
                </span>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-0.5">
                  {metrics.total}
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Equipos, izaje y carnets
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                <ShieldAlert size={22} />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-500/40 dark:border-emerald-500/30 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  🟢 Al Día (&gt;30d)
                </span>
                <div className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {metrics.valid}
                </div>
                <span className="text-xs font-bold text-emerald-800/80 dark:text-emerald-300/80">
                  Habilitados para operar
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                <CheckCircle2 size={22} />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-500/50 dark:border-amber-500/30 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  🟡 Por Vencer (≤30d)
                </span>
                <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-300 mt-0.5">
                  {metrics.warning}
                </div>
                <span className="text-xs font-bold text-amber-800/80 dark:text-amber-200/80">
                  Programar renovación
                </span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Bell size={22} />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border-2 border-red-500/40 dark:border-red-500/30 shadow-xs flex items-center justify-between">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-red-700 dark:text-red-400">
                  🔴 Vencidos / Bloqueo
                </span>
                <div className="text-2xl sm:text-3xl font-black text-red-600 dark:text-red-300 mt-0.5">
                  {metrics.expired}
                </div>
                <span className="text-xs font-bold text-red-800/80 dark:text-red-300/80">No autorizados a salir</span>
              </div>
              <div className="w-11 h-11 rounded-xl bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
            </div>
          </div>

          {/* ── BARRA DE ACCIONES RÁPIDAS (PDF / EXCEL / BUSCADOR) ── */}
          <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs mb-5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)' }}
                  className="text-slate-400 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.5rem' }}
                  placeholder="Buscar por dominio, tag de eslinga, chofer, serie o ente certificador..."
                  className="w-full pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setStatusFilter((s) => (s === 'all' ? 'alerts' : 'all'))}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  statusFilter === 'alerts'
                    ? 'bg-amber-100 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500/50 text-amber-900 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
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
                className="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-extrabold text-xs cursor-pointer flex items-center gap-1.5"
              >
                <Upload size={15} /> Importar Excel
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer border-none flex items-center gap-1.5 shadow-xs"
              >
                <Download size={15} /> Exportar Excel (4 Hojas)
              </button>
              <button
                type="button"
                onClick={() =>
                  generateOperationsControlReportPdf({
                    companyName,
                    sgcHeader,
                    tanksAndHydros: tanksHydros,
                    riggingGear,
                    drivers,
                    instruments
                  })
                }
                className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs cursor-pointer border-none flex items-center gap-1.5 shadow-xs"
              >
                <FileText size={15} /> Reporte PDF Integral
              </button>
            </div>
          </div>

          {/* ── PESTAÑAS DEL TABLERO (SIN BARRA DE SCROLL FEA) ── */}
          <div className="flex flex-wrap gap-2 mb-6">
            {[
              {
                key: 'summary' as TabKey,
                label: `Resumen y Alertas (${metrics.expired + metrics.warning})`,
                icon: <Bell size={16} />
              },
              {
                key: 'tanks_hydros' as TabKey,
                label: `Tanques e Hidrogrúas (${tanksHydros.length})`,
                icon: <Container size={16} />
              },
              {
                key: 'rigging' as TabKey,
                label: `Elementos de Izaje (${riggingGear.length})`,
                icon: <Anchor size={16} />
              },
              {
                key: 'drivers' as TabKey,
                label: `Carnets Chofer Hidrogrúa (${drivers.length})`,
                icon: <UserCheck size={16} />
              },
              {
                key: 'instruments' as TabKey,
                label: `Equipos de Medición (${instruments.length})`,
                icon: <Gauge size={16} />
              }
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer border transition-all ${
                  activeTab === t.key
                    ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-600/20'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* ── TAB 1: RESUMEN UNIFICADO Y PRÓXIMOS VENCIMIENTOS ── */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="m-0 text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    🔔 Radar Automático de Vencimientos (Tanques, Hidrogrúas, Eslingas, Grilletes, Choferes y Calibraciones)
                  </h3>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Ordenado desde el vencimiento más urgente. Todos los vencimientos ≤ 30 días se sincronizan con la
                    campana de alertas y el Calendario Anual.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('tanks_hydros');
                      setTankModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold border-none cursor-pointer flex items-center gap-1"
                  >
                    <Plus size={14} /> Nuevo Equipo
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {allAlerts
                  .filter((a) => (statusFilter === 'alerts' ? a.status === 'vencido' || a.status === 'por_vencer' : true))
                  .filter(
                    (a) =>
                      !q ||
                      a.title.toLowerCase().includes(q) ||
                      a.subtitle.toLowerCase().includes(q) ||
                      a.categoryLabel.toLowerCase().includes(q)
                  )
                  .map((item) => (
                    <div
                      key={item.id}
                      onClick={() => setActiveTab(item.tab)}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                            {item.categoryLabel}
                          </span>
                          <span className="text-sm font-black text-slate-900 dark:text-white">{item.title}</span>
                        </div>
                        <p className="m-0 text-xs font-medium text-slate-600 dark:text-slate-400">{item.subtitle}</p>
                      </div>
                      <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                          Vto: <strong className="text-slate-900 dark:text-white">{item.expiryDate}</strong>
                        </span>
                        <StatusPill status={item.status} days={item.days} />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* ── TAB 2: CERTIFICACIONES DE TANQUES CISTERNA E HIDROGRÚAS ── */}
          {activeTab === 'tanks_hydros' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Certificaciones de Tanques Cisterna e Hidrogrúas
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Seguimiento de ensayos no destructivos (END), pruebas hidráulicas, espesores por ultrasonido,
                    válvulas P&amp;V y tablas de carga.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTankForm({
                      id: '',
                      assetCategory: 'hidrogrua',
                      internalCode: `HG-0${tanksHydros.length + 1}`,
                      plateOrSerial: '',
                      brandModel: '',
                      capacitySpec: '',
                      cargoOrService: 'Izaje y Transporte de Material Tubular',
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
                    setTankModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center gap-1.5 self-start"
                >
                  <Plus size={16} /> Agregar Tanque o Hidrogrúa
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {tanksHydros
                  .filter(
                    (t) =>
                      !q ||
                      t.internalCode.toLowerCase().includes(q) ||
                      t.plateOrSerial.toLowerCase().includes(q) ||
                      t.brandModel.toLowerCase().includes(q) ||
                      t.cargoOrService.toLowerCase().includes(q)
                  )
                  .map((item) => {
                    const st = computeExpiryStatus(
                      [item.expiryDate, item.hydraulicOrThicknessExpiry],
                      30,
                      item.operationalState === 'fuera_de_servicio'
                    );
                    return (
                      <div
                        key={item.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase mb-1 ${
                                  item.assetCategory === 'hidrogrua'
                                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30'
                                    : 'bg-sky-100 dark:bg-sky-500/20 text-sky-900 dark:text-sky-300 border border-sky-300 dark:border-sky-500/30'
                                }`}
                              >
                                {item.assetCategory === 'hidrogrua'
                                  ? '🏗️ Hidrogrúa / Grúa Articulada'
                                  : '🛢️ Tanque Cisterna (Petróleo / Gasolina / Agua)'}
                              </span>
                              <h3 className="m-0 text-base font-black text-slate-900 dark:text-white">
                                {item.internalCode} · {item.brandModel}
                              </h3>
                              <p className="m-0 text-xs text-slate-600 dark:text-slate-400 font-semibold">
                                Dominio / Serie:{' '}
                                <strong className="text-slate-900 dark:text-white">{item.plateOrSerial}</strong> ·
                                Capacidad: {item.capacitySpec}
                              </p>
                            </div>
                            <StatusPill status={st.status} days={st.minDays} />
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Carga / Servicio
                              </span>
                              <strong className="text-slate-900 dark:text-white">{item.cargoOrService}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Ente y Certificado
                              </span>
                              <strong className="text-slate-900 dark:text-white">
                                {item.certifyingEntity} ({item.certificateNumber})
                              </strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Vto. Certificación / END
                              </span>
                              <strong className="text-slate-900 dark:text-white">{item.expiryDate}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Vto. Prueba Hidráulica / Espesores
                              </span>
                              <strong className="text-slate-900 dark:text-white">
                                {item.hydraulicOrThicknessExpiry || item.expiryDate}
                              </strong>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                            <span
                              className={`px-2 py-0.5 rounded border ${
                                item.reliefValveOrLimitSwitchCheck
                                  ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                                  : 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/30'
                              }`}
                            >
                              {item.assetCategory === 'hidrogrua' ? '✓ Limitador Momento' : '✓ Válvulas Presión/Vacío'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border ${
                                item.groundingAndFlameArresterOk
                                  ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                                  : 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/30'
                              }`}
                            >
                              ✓ PAT Estática y Arrestallamas
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border ${
                                item.loadChartInCabin
                                  ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/30'
                                  : 'bg-red-100 dark:bg-red-500/15 text-red-800 dark:text-red-300 border-red-300 dark:border-red-500/30'
                              }`}
                            >
                              {item.assetCategory === 'hidrogrua' ? '✓ Tabla de Carga en Cabina' : '✓ Cartelería ONU/NFPA'}
                            </span>
                          </div>

                          {item.notes && (
                            <p className="m-0 text-xs text-slate-600 dark:text-slate-400 italic">{item.notes}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                            📍 {item.assignedBaseOrField}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTankForm(item);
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
                        </div>
                      </div>
                    );
                  })}
              </div>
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
                      tagCode: `ESL-00${riggingGear.length + 1}`,
                      elementType: 'faja_sintetica_plana',
                      brandOrNorm: 'ASME B30.9 / IRAM 5378',
                      serialNumber: '',
                      wllTons: 3,
                      lengthOrDiameter: '6 m x 75 mm',
                      safetyFactor: '6:1',
                      quarterColorCode: 'verde',
                      certifyingEntity: 'Bureau Veritas / IPH',
                      certificateNumber: '',
                      lastCertificationDate: new Date().toISOString().slice(0, 10),
                      expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      assignedUnit: 'Hidrogrúa HG-01',
                      condition: 'apto',
                      notes: ''
                    });
                    setRiggingModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center gap-1.5 self-start"
                >
                  <Plus size={16} /> Agregar Elemento de Izaje
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {riggingGear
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

          {/* ── TAB 4: CARNETS Y HABILITACIONES DE CHOFER DE HIDROGRÚA ── */}
          {activeTab === 'drivers' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Seguimiento de Carnets de Chofer de Hidrogrúa y Transporte
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Control cruzado de 4 vencimientos obligatorios (Carnet Hidrogrúa, LINTI Cargas/Peligrosas, Manejo
                    Defensivo y Apto Médico) + emisión de credencial PDF de bolsillo.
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
                      bloodType: '0 Rh+',
                      credentialNumber: `HAB-HG-${new Date().getFullYear()}-00${drivers.length + 1}`,
                      hydroCertEntity: 'Bureau Veritas / Cámara de Izaje',
                      hydroCertNumber: '',
                      hydroExpiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      lintiType: 'ambas',
                      lintiExpiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      defensiveDrivingExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      medicalFitExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      h2sOrWellheadCourseExpiry: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      authorizedEquipment: [
                        'Hidrogrúa Articulada sobre Camión',
                        'Transporte de Cargas Sólidas y Material Tubular',
                        'Transporte de Cargas Líquidas (Petróleo, Gasolina, Agua)'
                      ],
                      assignedVehiclePlate: '',
                      emergencyContact: '',
                      notes: ''
                    });
                    setDriverModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center gap-1.5 self-start"
                >
                  <Plus size={16} /> Agregar Chofer de Hidrogrúa
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {drivers
                  .filter(
                    (d) =>
                      !q ||
                      d.fullName.toLowerCase().includes(q) ||
                      d.dni.toLowerCase().includes(q) ||
                      d.assignedVehiclePlate.toLowerCase().includes(q)
                  )
                  .map((d) => {
                    const st = computeExpiryStatus(
                      [d.hydroExpiryDate, d.lintiExpiryDate, d.defensiveDrivingExpiry, d.medicalFitExpiry],
                      30,
                      !!d.suspended
                    );
                    return (
                      <div
                        key={d.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 mb-1">
                                🪪 Credencial {d.credentialNumber}
                              </span>
                              <h3 className="m-0 text-base font-black text-slate-900 dark:text-white">{d.fullName}</h3>
                              <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                                DNI: <strong className="text-slate-900 dark:text-white">{d.dni}</strong> · CUIL:{' '}
                                {d.cuil} · Unidad:{' '}
                                <strong className="text-slate-900 dark:text-white">
                                  {d.assignedVehiclePlate || '-'}
                                </strong>
                              </p>
                            </div>
                            <StatusPill status={st.status} days={st.minDays} />
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                1. Carnet Operador Hidrogrúa
                              </span>
                              <strong className="text-slate-900 dark:text-white">{d.hydroExpiryDate}</strong>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                {d.hydroCertEntity}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                2. LINTI / Cargas Peligrosas
                              </span>
                              <strong className="text-slate-900 dark:text-white">{d.lintiExpiryDate}</strong>
                              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                                {d.lintiType === 'ambas' ? 'Generales + Peligrosas' : d.lintiType}
                              </span>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                3. Manejo Defensivo
                              </span>
                              <strong className="text-slate-900 dark:text-white">{d.defensiveDrivingExpiry}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                4. Apto Médico (Res. 37/10)
                              </span>
                              <strong className="text-slate-900 dark:text-white">{d.medicalFitExpiry}</strong>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {d.authorizedEquipment.map((eq, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-500/25"
                              >
                                ✓ {eq}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => generateHydroDriverCredentialPdf(d, companyName, companyCuit)}
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs border-none cursor-pointer flex items-center gap-1.5"
                          >
                            <CreditCard size={14} /> Descargar Carnet PDF
                          </button>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setDriverForm(d);
                                setDriverModalOpen(true);
                              }}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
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
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ── TAB 5: EQUIPOS DE CALIBRACIÓN Y MEDICIÓN ── */}
          {activeTab === 'instruments' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                    Seguimiento de Equipos de Calibración y Medición
                  </h2>
                  <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                    Control de certificados de calibración trazables (INTI / SAC / ISO 17025) para detectores multigás,
                    ultrasonido de espesores, anemómetros, manómetros patrón, luxómetros, sonómetros y telurímetros.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setInstForm({
                      id: '',
                      internalCode: `INST-0${instruments.length + 1}`,
                      instrumentType: 'detector_multigas',
                      name: '',
                      brandModel: '',
                      serialNumber: '',
                      measurementRange: '',
                      calibrationLab: 'INTI / Laboratorio ISO 17025',
                      certificateNumber: '',
                      calibrationDate: new Date().toISOString().slice(0, 10),
                      expiryDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                      bumpTestOrCheckDate: new Date().toISOString().slice(0, 10),
                      assignedSectorOrUnit: 'Operaciones y Tanques',
                      notes: ''
                    });
                    setInstModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs border-none cursor-pointer flex items-center gap-1.5 self-start"
                >
                  <Plus size={16} /> Agregar Equipo de Medición
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {instruments
                  .filter(
                    (ins) =>
                      !q ||
                      ins.internalCode.toLowerCase().includes(q) ||
                      ins.brandModel.toLowerCase().includes(q) ||
                      ins.serialNumber.toLowerCase().includes(q) ||
                      (ins.name || '').toLowerCase().includes(q)
                  )
                  .map((ins) => {
                    const st = computeExpiryStatus([ins.expiryDate], 30, !!ins.outOfService);
                    return (
                      <div
                        key={ins.id}
                        className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase bg-purple-100 dark:bg-purple-500/20 text-purple-900 dark:text-purple-300 border border-purple-300 dark:border-purple-500/30 mb-1">
                                📟 {INSTRUMENT_TYPE_LABELS[ins.instrumentType]}
                              </span>
                              <h3 className="m-0 text-base font-black text-slate-900 dark:text-white">
                                {ins.internalCode} · {ins.brandModel}
                              </h3>
                              <p className="m-0 text-xs text-slate-600 dark:text-slate-400">
                                N° Serie: <strong className="text-slate-900 dark:text-white">{ins.serialNumber}</strong>{' '}
                                · Rango: {ins.measurementRange}
                              </p>
                            </div>
                            <StatusPill status={st.status} days={st.minDays} />
                          </div>

                          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Laboratorio Certificador
                              </span>
                              <strong className="text-slate-900 dark:text-white">{ins.calibrationLab}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                N° Certificado
                              </span>
                              <strong className="text-slate-900 dark:text-white">{ins.certificateNumber}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Fecha Calibración
                              </span>
                              <strong className="text-slate-900 dark:text-white">{ins.calibrationDate}</strong>
                            </div>
                            <div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block uppercase font-bold">
                                Vencimiento Calibración
                              </span>
                              <strong className="text-slate-900 dark:text-white">{ins.expiryDate}</strong>
                            </div>
                          </div>

                          {ins.notes && (
                            <p className="m-0 text-xs text-slate-600 dark:text-slate-400 italic">{ins.notes}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                            📍 {ins.assignedSectorOrUnit}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setInstForm(ins);
                                setInstModalOpen(true);
                              }}
                              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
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
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── MODAL 1: TANQUE CISTERNA O HIDROGRÚA ── */}
      {tankModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={saveTankHydro}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white">
                {tankForm.id ? 'Editar Certificación de Equipo' : 'Nueva Certificación de Tanque o Hidrogrúa'}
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
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Categoría</label>
                <select
                  value={tankForm.assetCategory}
                  onChange={(e) =>
                    setTankForm({
                      ...tankForm,
                      assetCategory: e.target.value as TankHydroCertification['assetCategory']
                    })
                  }
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="hidrogrua">Hidrogrúa / Grúa sobre Camión</option>
                  <option value="tanque_cisterna">Tanque Cisterna (Petróleo / Gasolina / Agua)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Código Interno
                </label>
                <input
                  required
                  value={tankForm.internalCode}
                  onChange={(e) => setTankForm({ ...tankForm, internalCode: e.target.value })}
                  placeholder="Ej: HG-01 o CIS-03"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Dominio / N° Serie
                </label>
                <input
                  required
                  value={tankForm.plateOrSerial}
                  onChange={(e) => setTankForm({ ...tankForm, plateOrSerial: e.target.value })}
                  placeholder="Ej: AF 412 KK"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Marca y Modelo
                </label>
                <input
                  required
                  value={tankForm.brandModel}
                  onChange={(e) => setTankForm({ ...tankForm, brandModel: e.target.value })}
                  placeholder="Ej: Palfinger PK 33002 / Cisterna Danes 32 m3"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Capacidad / Especificación
                </label>
                <input
                  value={tankForm.capacitySpec}
                  onChange={(e) => setTankForm({ ...tankForm, capacitySpec: e.target.value })}
                  placeholder="Ej: 33 Tn·m / 32.000 L (ONU 1267)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Carga / Servicio Asignado
                </label>
                <input
                  value={tankForm.cargoOrService}
                  onChange={(e) => setTankForm({ ...tankForm, cargoOrService: e.target.value })}
                  placeholder="Petróleo, Gasolina, Agua o Material Tubular"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Ente Certificador
                </label>
                <input
                  value={tankForm.certifyingEntity}
                  onChange={(e) => setTankForm({ ...tankForm, certifyingEntity: e.target.value })}
                  placeholder="INTI / Bureau Veritas / IRAM"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  N° de Certificado
                </label>
                <input
                  value={tankForm.certificateNumber}
                  onChange={(e) => setTankForm({ ...tankForm, certificateNumber: e.target.value })}
                  placeholder="BV-2026-4418"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Último Ensayo</label>
                <input
                  type="date"
                  value={tankForm.lastInspectionDate}
                  onChange={(e) => setTankForm({ ...tankForm, lastInspectionDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vencimiento Certificación / END
                </label>
                <input
                  type="date"
                  required
                  value={tankForm.expiryDate}
                  onChange={(e) => setTankForm({ ...tankForm, expiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. Prueba Hidráulica / Espesores
                </label>
                <input
                  type="date"
                  value={tankForm.hydraulicOrThicknessExpiry || ''}
                  onChange={(e) => setTankForm({ ...tankForm, hydraulicOrThicknessExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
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
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-extrabold border-none cursor-pointer"
              >
                Guardar Certificación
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
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100"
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
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-extrabold border-none cursor-pointer"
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
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100"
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
                  Apellido y Nombre
                </label>
                <input
                  required
                  value={driverForm.fullName}
                  onChange={(e) => setDriverForm({ ...driverForm, fullName: e.target.value })}
                  placeholder="Salazar Víctor Hugo"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">DNI</label>
                <input
                  required
                  value={driverForm.dni}
                  onChange={(e) => setDriverForm({ ...driverForm, dni: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">CUIL</label>
                <input
                  value={driverForm.cuil}
                  onChange={(e) => setDriverForm({ ...driverForm, cuil: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Ente Certificador Hidrogrúa
                </label>
                <input
                  value={driverForm.hydroCertEntity}
                  onChange={(e) => setDriverForm({ ...driverForm, hydroCertEntity: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  N° Certificado Hidrogrúa
                </label>
                <input
                  value={driverForm.hydroCertNumber}
                  onChange={(e) => setDriverForm({ ...driverForm, hydroCertNumber: e.target.value })}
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
                  placeholder="AF 412 KK (Hidrogrúa HG-01)"
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. Carnet Hidrogrúa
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
                  Vto. LINTI / Peligrosas
                </label>
                <input
                  type="date"
                  required
                  value={driverForm.lintiExpiryDate}
                  onChange={(e) => setDriverForm({ ...driverForm, lintiExpiryDate: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. Manejo Defensivo
                </label>
                <input
                  type="date"
                  required
                  value={driverForm.defensiveDrivingExpiry}
                  onChange={(e) => setDriverForm({ ...driverForm, defensiveDrivingExpiry: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Vto. Apto Médico
                </label>
                <input
                  type="date"
                  required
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
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-extrabold border-none cursor-pointer"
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
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto text-slate-900 dark:text-slate-100"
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
                  Fecha Calibración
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
                  Vencimiento Calibración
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
                  Sector / Unidad
                </label>
                <input
                  value={instForm.assignedSectorOrUnit}
                  onChange={(e) => setInstForm({ ...instForm, assignedSectorOrUnit: e.target.value })}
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
                className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-extrabold border-none cursor-pointer"
              >
                Guardar Equipo
              </button>
            </div>
          </form>
        </div>
      )}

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
