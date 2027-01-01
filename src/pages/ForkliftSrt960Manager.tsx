import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck, Plus, Search, Calendar, FileText, Download,
  Trash2, AlertTriangle, CheckCircle2, ShieldAlert,
  Activity, User, MapPin, Clock, ArrowRight,
  FileSpreadsheet, Eye, X, ShieldCheck, Printer, Check,
  QrCode, Wrench, AlertOctagon, Award, RefreshCw, Key,
  Sparkles, Info, ChevronRight, Ban, Shield, Volume2, Sun, Lightbulb
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import SignatureCanvas from '../components/SignatureCanvas';
import toast from 'react-hot-toast';
import {
  ForkliftVehicle,
  ForkliftDriver,
  ForkliftDailyCheck,
  ForkliftMaintenance,
  DAILY_INSPECTION_ITEMS,
  DEFAULT_FORKLIFT_VEHICLES,
  DEFAULT_FORKLIFT_DRIVERS,
  DEFAULT_FORKLIFT_CHECKS,
  validateForkliftDriverEligibility,
  validateForkliftVehicleReadiness
} from '../data/forkliftSrt960Data';
import {
  generateForkliftCredentialPdf,
  generateForkliftInspectionPdf,
  generateForkliftEquipmentTagPdf
} from '../utils/forkliftPdfGenerator';

const SAFETY_DEVICES = [
  { key: 'hasSeatbelt', label: 'Cinturón de Seguridad', subtitle: 'Obligatorio inercial o pélvico', icon: <Shield size={16} /> },
  { key: 'hasBackupAlarm', label: 'Alarma de Marcha Atrás', subtitle: 'Acústica intermitente audible', icon: <AlertTriangle size={16} /> },
  { key: 'hasStrobeLight', label: 'Baliza Ámbar 360°', subtitle: 'Destellante estroboscópica', icon: <Sun size={16} /> },
  { key: 'hasBlueSpotlight', label: 'Luz Blue Light Peatonal', subtitle: 'Proyector preventivo a piso', icon: <Lightbulb size={16} /> },
  { key: 'hasRopsFops', label: 'Cabina ROPS / FOPS', subtitle: 'Antivuelco y caída de carga', icon: <ShieldAlert size={16} /> },
  { key: 'hasLoadChart', label: 'Placa de Carga Legible', subtitle: 'Capacidad y centro de gravedad', icon: <FileText size={16} /> },
  { key: 'hasMirrors', label: 'Espejos Retrovisores', subtitle: 'Panorámica lateral y posterior', icon: <Eye size={16} /> },
  { key: 'hasHorn', label: 'Bocina / Claxon Operativo', subtitle: 'Advertencia acústica obligatoria', icon: <Volume2 size={16} /> },
  { key: 'hasFrontLights', label: 'Luces de Trabajo / Freno', subtitle: 'Focos delanteros y stop', icon: <Sun size={16} /> },
];

export default function ForkliftSrt960Manager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();

  // Tabs de navegación
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers' | 'checks' | 'maintenance'>('vehicles');
  const [searchTerm, setSearchTerm] = useState('');

  // Estados de datos
  const [vehicles, setVehicles] = useState<ForkliftVehicle[]>([]);
  const [drivers, setDrivers] = useState<ForkliftDriver[]>([]);
  const [checks, setChecks] = useState<ForkliftDailyCheck[]>([]);
  const [maintenances, setMaintenances] = useState<ForkliftMaintenance[]>([]);

  // Modales
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<ForkliftVehicle | null>(null);
  const [vehicleForm, setVehicleForm] = useState<Partial<ForkliftVehicle>>({
    internalCode: '',
    brand: '',
    model: '',
    serialNumber: '',
    year: new Date().getFullYear(),
    type: 'combustion_glp',
    capacityKg: 2500,
    maxLiftHeightMeters: 4.5,
    mastType: 'triplex',
    tireType: 'solidas_macizas',
    status: 'operativo',
    currentHours: 100,
    lastServiceHours: 0,
    nextServiceHours: 250,
    fireExtinguisherNumber: 'EXT-ABC-01',
    fireExtinguisherExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    sectorLocation: 'Depósito Central',
    hasRopsFops: true,
    hasSeatbelt: true,
    hasBackupAlarm: true,
    hasStrobeLight: true,
    hasBlueSpotlight: true,
    hasLoadChart: true,
    notes: ''
  });

  const [showDriverModal, setShowDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<ForkliftDriver | null>(null);
  const [driverForm, setDriverForm] = useState<Partial<ForkliftDriver>>({
    fullName: '',
    dni: '',
    cuil: '',
    licenseNumber: `SRT960-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    issueDate: new Date().toISOString().split('T')[0],
    expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    courseHours: 10,
    courseEntity: 'Servicio de Higiene y Seguridad / Instituto Homologado',
    courseCertificateNumber: 'CERT-960-001',
    medicalFitDate: new Date().toISOString().split('T')[0],
    medicalFitExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    medicalFitStatus: 'apto',
    authorizedVehicleTypes: ['Autoelevador Frontal (GLP/Diésel)'],
    bloodType: '0 Rh+',
    emergencyContact: '',
    notes: ''
  });



  const [showMaintenanceModal, setShowMaintenanceModal] = useState(false);
  const [maintenanceForm, setMaintenanceForm] = useState<Partial<ForkliftMaintenance>>({
    vehicleId: '',
    date: new Date().toISOString().split('T')[0],
    type: 'preventivo_programado',
    operatingHours: 0,
    provider: 'Taller Central / Servicio Técnico Oficial',
    technicianName: '',
    description: 'Cambio de filtros de aceite y aire, lubricación de cadenas del mástil, ajuste de frenos y revisión de mangueras hidráulicas.',
    replacedItems: 'Filtro de aceite, filtro hidráulico, aceite ISO VG 68.',
    nextDueHours: 250,
    status: 'completado'
  });

  const [qrModalVehicle, setQrModalVehicle] = useState<ForkliftVehicle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'vehicle' | 'driver' | 'check' | 'maintenance'; id: string } | null>(null);
  const [tagWarningTarget, setTagWarningTarget] = useState<{ vehicle: ForkliftVehicle; warnings: string[] } | null>(null);

  const formatDateArLocal = (iso?: string) => {
    if (!iso) return '—';
    const raw = String(iso).slice(0, 10);
    const parts = raw.split('-');
    return parts.length === 3 && parts[0].length === 4 ? `${parts[2]}/${parts[1]}/${parts[0]}` : raw;
  };

  const handleDownloadEquipmentTag = (vehicle: ForkliftVehicle) => {
    const warnings: string[] = [];
    const todayIso = new Date().toISOString().split('T')[0];

    if (vehicle.fireExtinguisherExpiry && vehicle.fireExtinguisherExpiry.slice(0, 10) < todayIso) {
      warnings.push(
        `• Extintor asignado (${vehicle.fireExtinguisherNumber || 'Sin código'}) vencido el ${formatDateArLocal(vehicle.fireExtinguisherExpiry)}.`
      );
    }
    if (vehicle.nextServiceHours > 0 && vehicle.currentHours >= vehicle.nextServiceHours) {
      warnings.push(
        `• Service preventivo vencido (${vehicle.currentHours} hs registradas vs. próximo service a las ${vehicle.nextServiceHours} hs).`
      );
    }
    if (vehicle.status === 'fuera_de_servicio') {
      warnings.push('• El equipo figura actualmente FUERA DE SERVICIO.');
    }

    const companyNameClean = (activeCompany?.name || '').trim();
    if (!companyNameClean || companyNameClean.toLowerCase() === 'establecimiento industrial') {
      warnings.push('• No hay una empresa/planta activa seleccionada: el campo de establecimiento saldrá en blanco para completar manualmente.');
    }

    if (warnings.length > 0) {
      setTagWarningTarget({ vehicle, warnings });
      return;
    }

    generateForkliftEquipmentTagPdf(vehicle, companyNameClean);
  };

  // Carga inicial
  useEffect(() => {
    window.scrollTo(0, 0);

    const rawV = localStorage.getItem('forklift_vehicles_db');
    if (rawV) {
      try { setVehicles(JSON.parse(rawV)); } catch (e) { setVehicles(DEFAULT_FORKLIFT_VEHICLES); }
    } else {
      setVehicles(DEFAULT_FORKLIFT_VEHICLES);
      localStorage.setItem('forklift_vehicles_db', JSON.stringify(DEFAULT_FORKLIFT_VEHICLES));
    }

    const rawD = localStorage.getItem('forklift_drivers_db');
    if (rawD) {
      try { setDrivers(JSON.parse(rawD)); } catch (e) { setDrivers(DEFAULT_FORKLIFT_DRIVERS); }
    } else {
      setDrivers(DEFAULT_FORKLIFT_DRIVERS);
      localStorage.setItem('forklift_drivers_db', JSON.stringify(DEFAULT_FORKLIFT_DRIVERS));
    }

    const rawC = localStorage.getItem('forklift_daily_checks_db');
    if (rawC) {
      try { setChecks(JSON.parse(rawC)); } catch (e) { setChecks(DEFAULT_FORKLIFT_CHECKS); }
    } else {
      setChecks(DEFAULT_FORKLIFT_CHECKS);
      localStorage.setItem('forklift_daily_checks_db', JSON.stringify(DEFAULT_FORKLIFT_CHECKS));
    }

    const rawM = localStorage.getItem('forklift_maintenance_db');
    if (rawM) {
      try { setMaintenances(JSON.parse(rawM)); } catch (e) { setMaintenances([]); }
    } else {
      setMaintenances([]);
    }
  }, [syncPulse]);

  // Guardado en storage + sincronización nube
  const saveVehicles = (data: ForkliftVehicle[]) => {
    setVehicles(data);
    localStorage.setItem('forklift_vehicles_db', JSON.stringify(data));
    syncCollection('forklift_vehicles_db', data);
  };

  const saveDrivers = (data: ForkliftDriver[]) => {
    setDrivers(data);
    localStorage.setItem('forklift_drivers_db', JSON.stringify(data));
    syncCollection('forklift_drivers_db', data);
  };

  const saveChecks = (data: ForkliftDailyCheck[]) => {
    setChecks(data);
    localStorage.setItem('forklift_daily_checks_db', JSON.stringify(data));
    syncCollection('forklift_daily_checks_db', data);
  };

  const saveMaintenances = (data: ForkliftMaintenance[]) => {
    setMaintenances(data);
    localStorage.setItem('forklift_maintenance_db', JSON.stringify(data));
    syncCollection('forklift_maintenance_db', data);
  };

  // KPIs
  const metrics = useMemo(() => {
    const totalVehicles = vehicles.length;
    const operativeVehicles = vehicles.filter(v => v.status === 'operativo').length;
    const outOfServiceVehicles = vehicles.filter(v => v.status === 'fuera_de_servicio' || v.status === 'mantenimiento').length;
    const operativePercent = totalVehicles > 0 ? Math.round((operativeVehicles / totalVehicles) * 100) : 100;

    const todayStr = new Date().toISOString().split('T')[0];
    const activeDrivers = drivers.filter(d => d.expiryDate >= todayStr && d.medicalFitStatus === 'apto').length;
    const expiringSoonDrivers = drivers.filter(d => {
      const days = (new Date(d.expiryDate).getTime() - Date.now()) / (1000 * 3600 * 24);
      return days >= 0 && days <= 30;
    }).length;
    const expiredDrivers = drivers.filter(d => d.expiryDate < todayStr).length;

    const totalChecks = checks.length;
    const checksWithFailure = checks.filter(c => c.hasCriticalFailure).length;
    const complianceRate = totalChecks > 0 ? Math.round(((totalChecks - checksWithFailure) / totalChecks) * 100) : 100;

    return {
      totalVehicles,
      operativeVehicles,
      outOfServiceVehicles,
      operativePercent,
      totalDrivers: drivers.length,
      activeDrivers,
      expiringSoonDrivers,
      expiredDrivers,
      totalChecks,
      checksWithFailure,
      complianceRate
    };
  }, [vehicles, drivers, checks]);

  // Manejo de vehículos
  const handleOpenNewVehicle = () => {
    setEditingVehicle(null);
    setVehicleForm({
      internalCode: `AE-0${vehicles.length + 1}`,
      brand: 'Toyota',
      model: '8FGU25',
      serialNumber: `SN-${Math.floor(10000 + Math.random() * 90000)}`,
      year: new Date().getFullYear(),
      type: 'combustion_glp',
      capacityKg: 2500,
      maxLiftHeightMeters: 4.5,
      mastType: 'triplex',
      tireType: 'solidas_macizas',
      status: 'operativo',
      currentHours: 100,
      lastServiceHours: 0,
      nextServiceHours: 250,
      fireExtinguisherNumber: 'EXT-ABC',
      fireExtinguisherExpiry: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      sectorLocation: 'Depósito Central',
      hasRopsFops: true,
      hasSeatbelt: true,
      hasBackupAlarm: true,
      hasStrobeLight: true,
      hasBlueSpotlight: true,
      hasLoadChart: true,
      hasMirrors: true,
      hasHorn: true,
      hasFrontLights: true,
      notes: ''
    });
    setShowVehicleModal(true);
  };

  const handleEditVehicle = (veh: ForkliftVehicle) => {
    setEditingVehicle(veh);
    setVehicleForm(veh);
    setShowVehicleModal(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleForm.internalCode || !vehicleForm.brand) {
      toast.error('Complete el código y la marca del autoelevador');
      return;
    }

    if (editingVehicle) {
      const updated = vehicles.map(v => v.id === editingVehicle.id ? { ...v, ...vehicleForm } as ForkliftVehicle : v);
      saveVehicles(updated);
      toast.success('Autoelevador actualizado correctamente');
    } else {
      const newV: ForkliftVehicle = {
        ...vehicleForm,
        id: `forklift-v-${Date.now()}`,
        companyId: activeCompany?.id,
        createdAt: new Date().toISOString().split('T')[0]
      } as ForkliftVehicle;
      saveVehicles([newV, ...vehicles]);
      toast.success('Nuevo autoelevador registrado en el padrón');
    }
    setShowVehicleModal(false);
  };

  // Manejo de conductores
  const handleOpenNewDriver = () => {
    setEditingDriver(null);
    setDriverForm({
      fullName: '',
      dni: '',
      cuil: '',
      licenseNumber: `SRT960-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      issueDate: new Date().toISOString().split('T')[0],
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      courseHours: 10,
      courseEntity: 'Servicio HyS Propio / Instituto Certificado',
      courseCertificateNumber: `CERT-960-${Math.floor(1000 + Math.random() * 9000)}`,
      medicalFitDate: new Date().toISOString().split('T')[0],
      medicalFitExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      medicalFitStatus: 'apto',
      authorizedVehicleTypes: ['Autoelevador Frontal (GLP/Diésel)'],
      bloodType: '0 Rh+',
      emergencyContact: '',
      notes: ''
    });
    setShowDriverModal(true);
  };

  const handleEditDriver = (driver: ForkliftDriver) => {
    setEditingDriver(driver);
    setDriverForm(driver);
    setShowDriverModal(true);
  };

  const handleSaveDriver = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverForm.fullName || !driverForm.cuil) {
      toast.error('Complete el nombre y CUIL del conductor');
      return;
    }

    const eligibility = validateForkliftDriverEligibility(driverForm);
    if (Number(driverForm.courseHours ?? 0) < 10) {
      toast.error('Art. 4 Res. SRT 960/15: la capacitación teórico-práctica mínima obligatoria es de 10 horas.');
      return;
    }
    if (driverForm.medicalFitStatus === 'no_apto' && driverForm.status === 'habilitado') {
      toast.error('No se puede habilitar un conductor con aptitud médica NO APTO (Res. SRT 37/10).');
      return;
    }

    const finalStatus = eligibility.computedStatus;

    if (editingDriver) {
      const updated = drivers.map(d =>
        d.id === editingDriver.id ? ({ ...d, ...driverForm, status: finalStatus } as ForkliftDriver) : d
      );
      saveDrivers(updated);
      toast.success('Conductor actualizado con éxito');
    } else {
      const newD: ForkliftDriver = {
        ...driverForm,
        id: `forklift-d-${Date.now()}`,
        companyId: activeCompany?.id,
        status: finalStatus
      } as ForkliftDriver;
      saveDrivers([newD, ...drivers]);
      toast.success(
        finalStatus === 'habilitado'
          ? 'Conductor habilitado según Res. SRT 960/15'
          : `Conductor registrado con estado ${finalStatus.toUpperCase()}`
      );
    }
    setShowDriverModal(false);
  };

  // Check Pre-operacional (Navegación al nuevo apartado dedicado)
  const handleOpenNewCheck = (defaultVehicleId?: string) => {
    navigate('/autoelevadores/check', { state: { vehicleId: defaultVehicleId } });
  };

    // Mantenimiento
  const handleOpenMaintenance = (vehId?: string) => {
    const targetVeh = vehicles.find(v => v.id === vehId) || vehicles[0];
    setMaintenanceForm({
      vehicleId: targetVeh ? targetVeh.id : '',
      date: new Date().toISOString().split('T')[0],
      type: 'preventivo_programado',
      operatingHours: targetVeh ? targetVeh.currentHours : 100,
      provider: 'Servicio Técnico Autorizado',
      technicianName: '',
      description: 'Mantenimiento preventivo programado según horas de funcionamiento.',
      replacedItems: 'Filtros, lubricantes, revisión de presión de neumáticos.',
      nextDueHours: targetVeh ? targetVeh.currentHours + 250 : 250,
      status: 'completado'
    });
    setShowMaintenanceModal(true);
  };

  const handleSaveMaintenance = (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find(v => v.id === maintenanceForm.vehicleId);
    if (!veh) {
      toast.error('Seleccione un autoelevador válido');
      return;
    }

    const newM: ForkliftMaintenance = {
      id: `maint-${Date.now()}`,
      companyId: activeCompany?.id,
      vehicleId: veh.id,
      vehicleCode: veh.internalCode,
      date: maintenanceForm.date || new Date().toISOString().split('T')[0],
      type: maintenanceForm.type || 'preventivo_programado',
      operatingHours: maintenanceForm.operatingHours || veh.currentHours,
      provider: maintenanceForm.provider || '',
      technicianName: maintenanceForm.technicianName || '',
      description: maintenanceForm.description || '',
      replacedItems: maintenanceForm.replacedItems || '',
      nextDueHours: maintenanceForm.nextDueHours || veh.currentHours + 250,
      status: 'completado',
      createdAt: new Date().toISOString()
    };

    saveMaintenances([newM, ...maintenances]);

    // Actualizar vehículo a operativo y registrar horas
    const updatedVehicles = vehicles.map(v => {
      if (v.id === veh.id) {
        return {
          ...v,
          currentHours: Math.max(v.currentHours || 0, newM.operatingHours),
          lastServiceHours: newM.operatingHours,
          nextServiceHours: newM.nextDueHours,
          status: 'operativo' as const
        };
      }
      return v;
    });
    saveVehicles(updatedVehicles);

    // Resolver automáticamente checks diarios bloqueados de este equipo
    const hasPendingBlocked = checks.some(c => c.vehicleId === veh.id && !c.resolved);
    if (hasPendingBlocked) {
      const updatedChecks = checks.map(c =>
        c.vehicleId === veh.id && !c.resolved ? { ...c, resolved: true } : c
      );
      saveChecks(updatedChecks);
    }

    toast.success('Reparación/Service registrado. Equipo liberado y operativo ✅');
    setShowMaintenanceModal(false);
  };

  // Eliminación con confirmación
  const confirmDelete = () => {
    if (!deleteTarget) return;

    if (deleteTarget.type === 'vehicle') {
      saveVehicles(vehicles.filter(v => v.id !== deleteTarget.id));
      toast.success('Autoelevador eliminado del padrón');
    } else if (deleteTarget.type === 'driver') {
      saveDrivers(drivers.filter(d => d.id !== deleteTarget.id));
      toast.success('Conductor eliminado del registro');
    } else if (deleteTarget.type === 'check') {
      saveChecks(checks.filter(c => c.id !== deleteTarget.id));
      toast.success('Registro de checklist eliminado');
    } else if (deleteTarget.type === 'maintenance') {
      saveMaintenances(maintenances.filter(m => m.id !== deleteTarget.id));
      toast.success('Registro de mantenimiento eliminado');
    }

    setDeleteTarget(null);
  };

  // Exportar todo a CSV
  const exportAllToCsv = () => {
    const csvRows = [
      'TIPO_REGISTRO,CODIGO,NOMBRE_O_DESCRIPCION,ESTADO,FECHA_O_VIGENCIA,HORAS_MOTOR',
      ...vehicles.map(v => `AUTOELEVADOR,"${v.internalCode}","${v.brand} ${v.model}","${v.status}","${v.year}","${v.currentHours}"`),
      ...drivers.map(d => `CONDUCTOR,"${d.dni}","${d.fullName}","${d.status}","${d.expiryDate}","${d.courseHours} hs"`),
      ...checks.map(c => `CHECK_DIARIO,"${c.vehicleCode}","${c.driverName}","${c.result}","${c.date}","${c.startHours} hs"`)
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Reporte_Res960_Autoelevadores_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    toast.success('Base de datos exportada en formato CSV');
  };

  const renderPrimaryAction = () => {
    if (activeTab === 'drivers') {
      return (
        <button
          type="button"
          onClick={handleOpenNewDriver}
          style={{ boxShadow: 'none' }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus size={16} /> Alta Conductor
        </button>
      );
    }
    if (activeTab === 'checks') {
      return (
        <button
          type="button"
          onClick={() => handleOpenNewCheck()}
          style={{ boxShadow: 'none' }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus size={16} /> Nuevo Check Pre-op
        </button>
      );
    }
    if (activeTab === 'maintenance') {
      return (
        <button
          type="button"
          onClick={() => handleOpenMaintenance()}
          style={{ boxShadow: 'none' }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
        >
          <Plus size={16} /> Registrar Service
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={handleOpenNewVehicle}
        style={{ boxShadow: 'none' }}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
      >
        <Plus size={16} /> Alta Autoelevador
      </button>
    );
  };

  return (
    <AnimatedPage>
      <div className="container max-w-[1200px] pb-24 min-h-screen flex flex-col">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Autoelevadores (SRT 960/15)' }
          ]}
          title="Autoelevadores & Maquinaria"
          subtitle="Gestión de vehículos autopropulsados de carga, carnets habilitantes y checklist diario · Res. SRT 960/15"
          action={renderPrimaryAction()}
        />

        <div className="space-y-5">
          {/* 4 KPIs uniformes */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                  Flota de Equipos
                </span>
                <Truck size={15} className="text-[var(--color-text-muted)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-[var(--color-text)]">
                {metrics.totalVehicles}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                <span className="text-[#16A34A] font-semibold">{metrics.operativeVehicles} operativos</span>
                <span>·</span>
                <span className={metrics.outOfServiceVehicles > 0 ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                  {metrics.outOfServiceVehicles} fuera de serv.
                </span>
              </div>
            </div>

            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  Conductores
                </span>
                <Award size={15} className="text-[var(--color-text-muted)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-[var(--color-text)]">
                {metrics.activeDrivers}{' '}
                <span className="text-sm font-semibold text-[var(--color-text-muted)]">/ {metrics.totalDrivers}</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs">
                {metrics.expiringSoonDrivers > 0 ? (
                  <span className="text-[#D97706] dark:text-[#F59E0B] font-semibold">{metrics.expiringSoonDrivers} por vencer (&lt;30d)</span>
                ) : (
                  <span className="text-[#16A34A] font-semibold">Carnets al día</span>
                )}
                {metrics.expiredDrivers > 0 && (
                  <span className="text-red-600 dark:text-red-400 font-semibold">({metrics.expiredDrivers} venc.)</span>
                )}
              </div>
            </div>

            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  Conformidad Pre-op
                </span>
                <ShieldCheck size={15} className="text-[var(--color-text-muted)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-[#16A34A]">
                {metrics.complianceRate}%
              </div>
              <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                {metrics.totalChecks} inspecciones registradas
              </div>
            </div>

            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4">
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <span className="w-2 h-2 rounded-full bg-red-500" />
                  Paradas Críticas
                </span>
                <AlertOctagon size={15} className="text-[var(--color-text-muted)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-red-600 dark:text-red-400">
                {metrics.checksWithFailure}
              </div>
              <div className="mt-1 text-xs text-[var(--color-text-muted)]">
                Inmovilizaciones Art. 6 SRT 960
              </div>
            </div>
          </div>

          {/* Nota normativa sobria */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] rounded-lg p-3.5 flex items-start gap-3">
            <Info size={16} className="text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              <span className="font-mono font-bold text-[var(--color-text)] uppercase tracking-wider mr-1.5">
                Res. S.R.T. 960/15:
              </span>
              Capacitación teórico-práctica mínima de <strong className="text-[var(--color-text)]">10 hs</strong>, apto médico vigente y credencial anual. El checklist diario previo al turno es obligatorio; cualquier desvío crítico inmoviliza el equipo.
            </div>
          </div>

          {/* Tabs + Buscador + Acciones secundarias */}
          <div className="space-y-3">
            <div className="flex items-center gap-1 border-b border-[var(--color-border)] overflow-x-auto hide-scrollbar">
              {[
                { id: 'vehicles', label: 'Equipos', count: vehicles.length, icon: <Truck size={15} /> },
                { id: 'drivers', label: 'Conductores', count: drivers.length, icon: <Award size={15} /> },
                { id: 'checks', label: 'Checklists Diarios', count: checks.length, icon: <CheckCircle2 size={15} /> },
                { id: 'maintenance', label: 'Mantenimiento', count: maintenances.length, icon: <Wrench size={15} /> }
              ].map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    style={{ boxShadow: 'none' }}
                    className={`flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-0 border-b-2 bg-transparent cursor-pointer whitespace-nowrap transition-colors ${
                      active
                        ? 'text-[var(--color-text)] border-b-[#F59E0B]'
                        : 'text-[var(--color-text-muted)] border-b-transparent hover:text-[var(--color-text)]'
                    }`}
                  >
                    <span className={active ? 'text-[#F59E0B]' : 'text-[var(--color-text-muted)]'}>{t.icon}</span>
                    <span>{t.label}</span>
                    <span
                      className={`font-mono px-1.5 py-0.5 rounded text-[11px] font-bold ${
                        active
                          ? 'bg-[#F59E0B] text-[#0B0D10]'
                          : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]'
                      }`}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2.5 flex-wrap">
              <div className="relative flex-1 min-w-[220px] max-w-md h-[40px]">
                <Search
                  size={15}
                  className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  placeholder="Buscar por código, marca, conductor o fecha..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0 }}
                  className="w-full h-[40px] rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-sm text-[var(--color-text)] outline-none focus:border-[#F59E0B] transition-colors"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {activeTab === 'vehicles' && (
                  <button
                    type="button"
                    onClick={() => handleOpenNewCheck()}
                    style={{ boxShadow: 'none' }}
                    className="h-[40px] px-3.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 size={14} className="text-[#16A34A]" />
                    Nuevo Check Pre-op
                  </button>
                )}
                <button
                  type="button"
                  onClick={exportAllToCsv}
                  style={{ boxShadow: 'none' }}
                  className="h-[40px] px-3.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-xs font-semibold text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet size={14} />
                  Exportar CSV
                </button>
              </div>
            </div>
          </div>

          {/* TAB 1: VEHÍCULOS Y EQUIPOS */}
          {activeTab === 'vehicles' && (
            <div className="space-y-4">
              {vehicles.length === 0 ? (
                <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
                  <EmptyStateIllustrated
                    title="No hay autoelevadores registrados"
                    description="Agregá los vehículos autopropulsados para gestionar sus inspecciones diarias y hojas de vida."
                    actionLabel="Registrar Autoelevador"
                    onAction={handleOpenNewVehicle}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {vehicles
                    .filter(v =>
                      v.internalCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      v.brand.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      v.model.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      v.sectorLocation.toLowerCase().includes(searchTerm.toLowerCase())
                    )
                    .map((veh) => {
                      const isOutOfService = veh.status === 'fuera_de_servicio';
                      const isMaintenance = veh.status === 'mantenimiento';
                      const readiness = validateForkliftVehicleReadiness(veh);

                      return (
                        <div
                          key={veh.id}
                          className={`bg-[var(--color-surface)] border rounded-lg p-4 flex flex-col justify-between ${
                            isOutOfService
                              ? 'border-red-500/50'
                              : isMaintenance || readiness.extinguisherExpired || readiness.serviceOverdue
                              ? 'border-[#F59E0B]/60'
                              : 'border-[var(--color-border)]'
                          }`}
                        >
                          <div>
                            {(readiness.extinguisherExpired || readiness.serviceOverdue) && (
                              <div className="mb-2.5 flex flex-wrap gap-1.5">
                                {readiness.extinguisherExpired && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30">
                                    <AlertTriangle size={11} /> MATAFUEGO VENCIDO
                                  </span>
                                )}
                                {readiness.serviceOverdue && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border border-[#F59E0B]/40">
                                    <Wrench size={11} /> SERVICE (+{readiness.hoursOverdue} hs)
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-base font-extrabold font-mono text-[var(--color-text)]">
                                    {veh.internalCode}
                                  </span>
                                  <span className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                    isOutOfService
                                      ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                                      : isMaintenance
                                      ? 'bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/40'
                                      : 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                                  }`}>
                                    {isOutOfService ? 'INMOVILIZADO' : isMaintenance ? 'EN SERVICE' : 'OPERATIVO'}
                                  </span>
                                </div>
                                <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5 truncate">
                                  {veh.brand} {veh.model} ({veh.year})
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs py-3 border-b border-[var(--color-border)]">
                              <div>
                                <span className="font-mono text-[10px] text-[var(--color-text-muted)] block uppercase">Capacidad</span>
                                <span className="font-mono font-bold text-[var(--color-text)]">{veh.capacityKg} kg</span>
                              </div>
                              <div>
                                <span className="font-mono text-[10px] text-[var(--color-text-muted)] block uppercase">Horómetro</span>
                                <span className="font-mono font-bold text-[var(--color-text)]">{veh.currentHours} hs</span>
                              </div>
                              <div>
                                <span className="font-mono text-[10px] text-[var(--color-text-muted)] block uppercase">Ubicación</span>
                                <span className="text-[var(--color-text)] truncate block">{veh.sectorLocation}</span>
                              </div>
                              <div>
                                <span className="font-mono text-[10px] text-[var(--color-text-muted)] block uppercase">Extintor</span>
                                <span className="font-mono text-[var(--color-text)]">{veh.fireExtinguisherNumber}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 flex-wrap mt-2.5">
                              {veh.hasSeatbelt && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[10px] font-mono text-[var(--color-text-muted)]">
                                  Cinturón 3P
                                </span>
                              )}
                              {veh.hasBackupAlarm && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[10px] font-mono text-[var(--color-text-muted)]">
                                  Alarma Rev
                                </span>
                              )}
                              {veh.hasStrobeLight && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[10px] font-mono text-[var(--color-text-muted)]">
                                  Baliza 360°
                                </span>
                              )}
                              {veh.hasBlueSpotlight && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[10px] font-mono text-[var(--color-text-muted)]">
                                  Blue Spot
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[var(--color-border)]">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleOpenNewCheck(veh.id)}
                                style={{ boxShadow: 'none' }}
                                className="px-2.5 py-1.5 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 size={13} /> Check Hoy
                              </button>
                              {(isOutOfService || isMaintenance) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleOpenMaintenance(veh.id);
                                    setMaintenanceForm(prev => ({
                                      ...prev,
                                      vehicleId: veh.id,
                                      type: isOutOfService ? 'correctivo_urgente' : 'preventivo_programado',
                                      description: isOutOfService
                                        ? 'Reparación de falla crítica detectada en checklist pre-operacional y liberación operativa (Art. 6 Res. 960/15).'
                                        : prev.description
                                    }));
                                  }}
                                  title="Registrar reparación y liberar equipo"
                                  style={{ boxShadow: 'none' }}
                                  className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Wrench size={12} /> Liberar
                                </button>
                              )}
                            </div>

                            <TableActions
                              actions={[
                                {
                                  id: 'qr',
                                  icon: <QrCode size={15} />,
                                  label: 'Código QR del equipo',
                                  onClick: () => setQrModalVehicle(veh)
                                },
                                {
                                  id: 'tag',
                                  icon: <Printer size={15} />,
                                  label: 'Descargar Rótulo A4',
                                  onClick: () => handleDownloadEquipmentTag(veh)
                                },
                                {
                                  id: 'edit',
                                  icon: <Wrench size={15} />,
                                  label: 'Editar ficha',
                                  onClick: () => handleEditVehicle(veh)
                                },
                                {
                                  id: 'delete',
                                  icon: <Trash2 size={15} />,
                                  label: 'Eliminar equipo',
                                  onClick: () => setDeleteTarget({ type: 'vehicle', id: veh.id }),
                                  danger: true
                                }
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

          {/* TAB 2: CONDUCTORES Y CARNETS HABILITANTES */}
          {activeTab === 'drivers' && (
            <div className="space-y-4">
              {drivers.length === 0 ? (
                <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
                  <EmptyStateIllustrated
                    title="No hay conductores habilitados cargados"
                    description="Registrá a los maquinistas capacitados conforme al curso teórico-práctico de 10 hs (Res. SRT 960/15)."
                    actionLabel="Habilitar Conductor"
                    onAction={handleOpenNewDriver}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {drivers
                    .filter(d =>
                      d.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      d.cuil.includes(searchTerm) ||
                      d.dni.includes(searchTerm) ||
                      d.licenseNumber.toLowerCase().includes(searchTerm.toLowerCase())
                    )
                    .map((drv) => {
                      const isExpired = new Date(drv.expiryDate) < new Date();
                      const daysLeft = Math.round((new Date(drv.expiryDate).getTime() - Date.now()) / (1000 * 3600 * 24));

                      return (
                        <div
                          key={drv.id}
                          className={`bg-[var(--color-surface)] border rounded-lg p-4 flex flex-col justify-between ${
                            isExpired
                              ? 'border-red-500/50'
                              : daysLeft <= 30
                              ? 'border-[#F59E0B]/60'
                              : 'border-[var(--color-border)]'
                          }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
                              <div className="min-w-0">
                                <h4 className="font-bold text-sm text-[var(--color-text)] m-0 truncate">
                                  {drv.fullName}
                                </h4>
                                <p className="font-mono text-[11px] text-[var(--color-text-muted)] m-0 mt-0.5">
                                  DNI {drv.dni} · CUIL {drv.cuil}
                                </p>
                              </div>

                              <span className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase border shrink-0 ${
                                isExpired
                                  ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30'
                                  : daysLeft <= 30
                                  ? 'bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/40'
                                  : 'bg-emerald-500/10 text-[#16A34A] border-emerald-500/30'
                              }`}>
                                {isExpired ? 'VENCIDO' : daysLeft <= 30 ? `${daysLeft}D` : 'HABILITADO'}
                              </span>
                            </div>

                            <div className="bg-[var(--color-background)] rounded-md p-3 my-3 text-xs space-y-1.5 border border-[var(--color-border)]">
                              <div className="flex justify-between gap-2">
                                <span className="text-[var(--color-text-muted)]">N° Habilitación:</span>
                                <span className="font-mono font-bold text-[var(--color-text)]">{drv.licenseNumber}</span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-[var(--color-text-muted)]">Capacitación:</span>
                                <span className="font-mono text-[var(--color-text)]">{drv.courseHours} hs</span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-[var(--color-text-muted)]">Apto Médico:</span>
                                <span className={`font-semibold ${drv.medicalFitStatus === 'apto' ? 'text-[#16A34A]' : 'text-[#D97706] dark:text-[#F59E0B]'}`}>
                                  {drv.medicalFitStatus === 'apto' ? 'Apto' : 'Con restricción'}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-[var(--color-text-muted)]">Vigencia:</span>
                                <span className="font-mono font-bold text-[var(--color-text)]">{drv.expiryDate}</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {drv.authorizedVehicleTypes.map((t, idx) => (
                                <span key={idx} className="px-2 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[10px] text-[var(--color-text-muted)]">
                                  {t}
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="mt-4 pt-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => generateForkliftCredentialPdf(drv, activeCompany?.name, activeCompany?.cuit)}
                              style={{ boxShadow: 'none' }}
                              className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Printer size={13} /> Credencial PDF
                            </button>

                            <TableActions
                              actions={[
                                {
                                  id: 'edit',
                                  icon: <Wrench size={15} />,
                                  label: 'Editar conductor',
                                  onClick: () => handleEditDriver(drv)
                                },
                                {
                                  id: 'delete',
                                  icon: <Trash2 size={15} />,
                                  label: 'Eliminar conductor',
                                  onClick: () => setDeleteTarget({ type: 'driver', id: drv.id }),
                                  danger: true
                                }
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

          {/* TAB 3: CHECKLIST PRE-OPERACIONAL DIARIO */}
          {activeTab === 'checks' && (
            <div className="space-y-4">
              {checks.length === 0 ? (
                <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
                  <EmptyStateIllustrated
                    title="No hay inspecciones pre-operacionales"
                    description="Realizá la primera verificación previa al turno para cumplir con el Art. 6 de Res. SRT 960/15."
                    actionLabel="Realizar Check Pre-operacional"
                    onAction={() => handleOpenNewCheck()}
                  />
                </div>
              ) : (
                <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--color-background)] text-[var(--color-text-muted)] font-mono uppercase text-[10px] tracking-wider border-b border-[var(--color-border)]">
                        <tr>
                          <th className="py-2.5 px-3.5">Fecha / Turno</th>
                          <th className="py-2.5 px-3.5">Autoelevador</th>
                          <th className="py-2.5 px-3.5">Conductor Habilitado</th>
                          <th className="py-2.5 px-3.5">Horómetro</th>
                          <th className="py-2.5 px-3.5">Resultado</th>
                          <th className="py-2.5 px-3.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {checks
                          .filter(c =>
                            c.vehicleCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            c.driverName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            c.date.includes(searchTerm)
                          )
                          .map((check) => {
                            const isBlocked = check.hasCriticalFailure;
                            const veh = vehicles.find(v => v.id === check.vehicleId);

                            return (
                              <tr key={check.id} className="hover:bg-[var(--color-surface-hover)] transition-colors">
                                <td className="py-2.5 px-3.5">
                                  <span className="font-mono font-bold text-[var(--color-text)] block">{check.date}</span>
                                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] uppercase">{check.shift}</span>
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <span className="font-mono font-bold text-[var(--color-text)]">{check.vehicleCode}</span>
                                  <span className="text-[11px] text-[var(--color-text-muted)] block">{veh ? `${veh.brand} ${veh.model}` : ''}</span>
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <span className="font-semibold text-[var(--color-text)] block">{check.driverName}</span>
                                  <span className="font-mono text-[10px] text-[var(--color-text-muted)]">{check.driverCuil}</span>
                                </td>
                                <td className="py-2.5 px-3.5 font-mono font-semibold text-[var(--color-text)]">
                                  {check.startHours} hs
                                </td>
                                <td className="py-2.5 px-3.5">
                                  {isBlocked ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30">
                                      <AlertOctagon size={11} /> BLOQUEADO
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30">
                                      <CheckCircle2 size={11} /> APROBADO
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3.5 text-right">
                                  <TableActions
                                    actions={[
                                      {
                                        id: 'pdf',
                                        icon: <Printer size={15} />,
                                        label: 'Descargar Planilla PDF',
                                        onClick: () => generateForkliftInspectionPdf(check, veh, activeCompany?.name, activeCompany?.cuit)
                                      },
                                      {
                                        id: 'delete',
                                        icon: <Trash2 size={15} />,
                                        label: 'Eliminar registro',
                                        onClick: () => setDeleteTarget({ type: 'check', id: check.id }),
                                        danger: true
                                      }
                                    ]}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: MANTENIMIENTO Y HORÓMETRO */}
          {activeTab === 'maintenance' && (
            <div className="space-y-4">
              {maintenances.length === 0 ? (
                <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
                  <EmptyStateIllustrated
                    title="No hay mantenimientos registrados"
                    description="Llevá el libro de vida y mantenimiento preventivo por horómetro para asegurar la trazabilidad de la flota."
                    actionLabel="Registrar Service"
                    onAction={() => handleOpenMaintenance()}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {maintenances
                    .filter(m =>
                      m.vehicleCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      m.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      m.provider.toLowerCase().includes(searchTerm.toLowerCase())
                    )
                    .map((maint) => (
                      <div
                        key={maint.id}
                        className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[var(--color-text)]">
                                {maint.vehicleCode}
                              </span>
                              <span className="font-mono text-xs text-[var(--color-text-muted)]">
                                {maint.date}
                              </span>
                            </div>
                            <h4 className="font-semibold text-xs text-[var(--color-text-muted)] m-0 mt-0.5 capitalize">
                              {maint.type.replace('_', ' ')}
                            </h4>
                          </div>

                          <span className="font-mono px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30">
                            {maint.operatingHours} hs
                          </span>
                        </div>

                        <p className="text-xs text-[var(--color-text)] m-0 leading-relaxed">
                          {maint.description}
                        </p>

                        <div className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-3 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="text-[var(--color-text-muted)]">Repuestos:</span>
                            <span className="text-[var(--color-text)] text-right">{maint.replacedItems || 'Ninguno'}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-[var(--color-text-muted)]">Proveedor / Taller:</span>
                            <span className="text-[var(--color-text)] text-right">{maint.provider}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-[var(--color-text-muted)]">Próximo Service:</span>
                            <span className="font-mono font-bold text-[#D97706] dark:text-[#F59E0B]">{maint.nextDueHours} hs</span>
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          <TableActions
                            actions={[
                              {
                                id: 'delete',
                                icon: <Trash2 size={15} />,
                                label: 'Eliminar service',
                                onClick: () => setDeleteTarget({ type: 'maintenance', id: maint.id }),
                                danger: true
                              }
                            ]}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* MODAL: ALTA / EDICIÓN DE AUTOELEVADOR */}
        {showVehicleModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#0B0D10]/85">
            <div className="relative w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden my-auto animate-scale-up">
              {/* Header fijo */}
              <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
                      {editingVehicle ? 'Editar Ficha de Autoelevador' : 'Alta de Autoelevador (Res. SRT 960/15)'}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Padrón y especificaciones técnicas oficiales de seguridad operativa
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Cerrar ventana"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form body scrollable */}
              <form onSubmit={handleSaveVehicle} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                  {/* Bloque 1: Identificación Principal */}
                  <div className="space-y-3">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Key size={13} className="text-blue-500" /> Identificación del Vehículo
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Código Interno (*)</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej: AE-01, CLARK-02"
                          value={vehicleForm.internalCode || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, internalCode: e.target.value.toUpperCase() })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-black"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">N° de Serie / Chasis</label>
                        <input
                          type="text"
                          placeholder="Ej: TY8-9482103"
                          value={vehicleForm.serialNumber || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, serialNumber: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Estado Operativo</label>
                        <select
                          value={vehicleForm.status || 'operativo'}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, status: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        >
                          <option value="operativo">Operativo / Habilitado</option>
                          <option value="mantenimiento">En Service / Taller</option>
                          <option value="fuera_de_servicio">Inmovilizado / Bloqueado</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Marca (*)</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej: Toyota, Linde, Crown"
                          value={vehicleForm.brand || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, brand: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Modelo</label>
                        <input
                          type="text"
                          placeholder="Ej: 8FGU25, H50FT"
                          value={vehicleForm.model || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Año de Fabricación</label>
                        <input
                          type="number"
                          placeholder="Ej: 2024"
                          value={vehicleForm.year || new Date().getFullYear()}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, year: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bloque 2: Capacidad y Especificaciones Técnicas */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Activity size={13} className="text-emerald-500" /> Especificaciones Mecánicas y Operativas
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tipo de Propulsión</label>
                        <select
                          value={vehicleForm.type || 'combustion_glp'}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, type: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        >
                          <option value="combustion_glp">Combustión GLP (Gas)</option>
                          <option value="combustion_diesel">Combustión Diésel</option>
                          <option value="combustion_nafta">Combustión Nafta</option>
                          <option value="electric">Eléctrico a Batería</option>
                          <option value="reach_truck">Retráctil Reach Truck</option>
                          <option value="order_picker">Apilador Eléctrico</option>
                          <option value="stacker">Transpaleta Eléctrica</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Capacidad Máx de Carga (kg)</label>
                        <input
                          type="number"
                          value={vehicleForm.capacityKg || 2500}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, capacityKg: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Horómetro Actual (hs)</label>
                        <input
                          type="number"
                          value={vehicleForm.currentHours || 0}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, currentHours: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Altura Máx de Elevación (m)</label>
                        <input
                          type="number"
                          step="0.1"
                          placeholder="Ej: 4.5"
                          value={vehicleForm.maxLiftHeightMeters || 4.5}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, maxLiftHeightMeters: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tipo de Mástil</label>
                        <select
                          value={vehicleForm.mastType || 'triplex'}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, mastType: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        >
                          <option value="simplex">Simplex (1 etapa)</option>
                          <option value="duplex">Duplex (2 etapas)</option>
                          <option value="triplex">Triplex (3 etapas)</option>
                          <option value="cuadruplex">Cuádruplex (4 etapas)</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tipo de Neumáticos</label>
                        <select
                          value={vehicleForm.tireType || 'solidas_macizas'}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, tireType: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        >
                          <option value="solidas_macizas">Sólidas Macizas / Superelásticas</option>
                          <option value="neumaticas">Neumáticas con Cámara</option>
                          <option value="poliuretano">Poliuretano (Cushion / Interior)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Bloque 3: Ubicación y Protección Contra Incendios */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <MapPin size={13} className="text-rose-500" /> Ubicación y Seguridad contra Incendio
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Sector de Operación / Planta</label>
                        <input
                          type="text"
                          placeholder="Ej: Depósito Central - Bahía 3"
                          value={vehicleForm.sectorLocation || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, sectorLocation: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Extintor N° Obligatorio</label>
                        <input
                          type="text"
                          placeholder="Ej: EXT-AE-01"
                          value={vehicleForm.fireExtinguisherNumber || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, fireExtinguisherNumber: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Vencimiento del Extintor</label>
                        <input
                          type="date"
                          value={vehicleForm.fireExtinguisherExpiry || ''}
                          onChange={(e) => setVehicleForm({ ...vehicleForm, fireExtinguisherExpiry: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bloque 4: Dispositivos Reglamentarios de Seguridad (Interactive Cards) */}
                  <div className="bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                          <ShieldCheck size={18} />
                        </div>
                        <div>
                          <h4 className="font-black text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                            Dispositivos Reglamentarios de Seguridad (Res. SRT 960/15 Art. 3)
                          </h4>
                          <p className="text-[11px] text-slate-500 font-medium">
                            Marque los elementos obligatorios instalados y verificados en la unidad
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {SAFETY_DEVICES.map((dev) => {
                        const isInstalled = Boolean(vehicleForm[dev.key as keyof typeof vehicleForm]);
                        return (
                          <div
                            key={dev.key}
                            onClick={() => setVehicleForm({ ...vehicleForm, [dev.key]: !isInstalled })}
                            className={`p-3 rounded-2xl border transition-all cursor-pointer select-none flex items-start gap-2.5 ${
                              isInstalled
                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/80 shadow-xs'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <div className={`p-1.5 rounded-xl shrink-0 mt-0.5 ${
                              isInstalled
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-700 text-slate-400'
                            }`}>
                              {dev.icon}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`font-black text-xs leading-tight ${
                                  isInstalled
                                    ? 'text-emerald-900 dark:text-emerald-200'
                                    : 'text-slate-700 dark:text-slate-300'
                                }`}>
                                  {dev.label}
                                </span>
                                {isInstalled ? (
                                  <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                ) : (
                                  <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                                )}
                              </div>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5 font-medium leading-tight">
                                {dev.subtitle}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bloque 5: Observaciones / Notas */}
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Observaciones Técnicas / Limitaciones Operativas
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Indique notas de servicio, ensayos de horquillas, restricciones de rampa o sector..."
                      value={vehicleForm.notes || ''}
                      onChange={(e) => setVehicleForm({ ...vehicleForm, notes: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                {/* Footer fijo con botones */}
                <div className="flex items-center justify-end gap-2 p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowVehicleModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md shadow-emerald-600/20 transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    {editingVehicle ? 'Actualizar Autoelevador' : 'Guardar y Habilitar Equipo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: ALTA / EDICIÓN DE CONDUCTOR (RES. SRT 960/15 ART. 4 Y 5) */}
        {showDriverModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#0B0D10]/85">
            <div className="relative w-full max-w-3xl max-h-[92dvh] sm:max-h-[88dvh] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden my-auto animate-scale-up">
              {/* Header fijo */}
              <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
                      {editingDriver ? 'Editar Conductor Habilitado' : 'Alta de Conductor (Res. SRT 960/15)'}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Padrón oficial, acreditación de capacitación teórica/práctica y apto médico anual
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDriverModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Cerrar ventana"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form body scrollable */}
              <form onSubmit={handleSaveDriver} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                  {/* Bloque 1: Identificación del Conductor */}
                  <div className="space-y-3">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <User size={13} className="text-blue-500" /> Identificación del Conductor
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Nombre Completo (*)</label>
                        <input
                          type="text"
                          required
                          placeholder="Apellido y Nombre del Operador"
                          value={driverForm.fullName || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, fullName: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-black"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">N° Habilitación / Carnet</label>
                        <input
                          type="text"
                          placeholder="Ej: HAB-960-2026-001"
                          value={driverForm.licenseNumber || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, licenseNumber: e.target.value.toUpperCase() })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">CUIL (*)</label>
                        <input
                          type="text"
                          required
                          placeholder="20-XXXXXXXX-X"
                          value={driverForm.cuil || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, cuil: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">DNI</label>
                        <input
                          type="text"
                          placeholder="Ej: 35.123.456"
                          value={driverForm.dni || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, dni: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Estado de Habilitación</label>
                        <select
                          value={driverForm.status || 'habilitado'}
                          onChange={(e) => setDriverForm({ ...driverForm, status: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        >
                          <option value="habilitado">🟢 Habilitado Oficial</option>
                          <option value="vencido">🔴 Carnet Vencido</option>
                          <option value="suspendido">🟡 Suspendido Temporalmente</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Bloque 2: Capacitación Teórica-Práctica (Art. 4 Res. SRT 960/15) */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Award size={13} className="text-amber-500" /> Capacitación Teórico-Práctica (Mínimo 10 hs)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Carga Horaria (*)</label>
                        <input
                          type="number"
                          min="1"
                          placeholder="Mínimo 10 hs"
                          value={driverForm.courseHours ?? 10}
                          onChange={(e) => setDriverForm({ ...driverForm, courseHours: Number(e.target.value) })}
                          className={`w-full p-2.5 rounded-xl border bg-white dark:bg-slate-800 font-bold ${
                            (driverForm.courseHours ?? 0) < 10 
                              ? 'border-amber-500 text-amber-600 focus:ring-amber-500' 
                              : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white'
                          }`}
                        />
                        {(driverForm.courseHours ?? 0) < 10 && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block mt-0.5">
                            ⚠️ Art. 4 exige mín. 10 horas de curso
                          </span>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Entidad Capacitadora</label>
                        <input
                          type="text"
                          placeholder="Ej: Servicio de Higiene y Seguridad / Instituto Homologado"
                          value={driverForm.courseEntity || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, courseEntity: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">N° de Certificado / Acta de Aprobación</label>
                      <input
                        type="text"
                        placeholder="Ej: CERT-960-2026-084"
                        value={driverForm.courseCertificateNumber || ''}
                        onChange={(e) => setDriverForm({ ...driverForm, courseCertificateNumber: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Bloque 3: Apto Psicofísico Médico (Art. 4 Res. SRT 960/15) */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Activity size={13} className="text-emerald-500" /> Apto Psicofísico Médico Obligatorio (Periodicidad Anual)
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Dictamen Médico</label>
                        <select
                          value={driverForm.medicalFitStatus || 'apto'}
                          onChange={(e) => setDriverForm({ ...driverForm, medicalFitStatus: e.target.value as any })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        >
                          <option value="apto">🟢 Apto Completo (Sin Restricciones)</option>
                          <option value="apto_con_restriccion">🟡 Apto con Restricción (Lentes / Audífonos)</option>
                          <option value="no_apto">🔴 No Apto para Operar</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Fecha Examen Médico</label>
                        <input
                          type="date"
                          value={driverForm.medicalFitDate || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const d = new Date(val);
                            let exp = driverForm.medicalFitExpiry || '';
                            if (!isNaN(d.getTime())) {
                              d.setFullYear(d.getFullYear() + 1);
                              exp = d.toISOString().split('T')[0];
                            }
                            setDriverForm({ ...driverForm, medicalFitDate: val, medicalFitExpiry: exp });
                          }}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Vencimiento Apto (1 Año)</label>
                        <input
                          type="date"
                          value={driverForm.medicalFitExpiry || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, medicalFitExpiry: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bloque 4: Maquinaria y Equipos Autorizados (Art. 5) */}
                  <div className="bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Truck size={18} />
                      </div>
                      <div>
                        <h4 className="font-black text-xs text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                          Equipos Autorizados a Operar (Art. 5 Res. SRT 960/15)
                        </h4>
                        <p className="text-[11px] text-slate-500 font-medium">
                          Seleccione los tipos de autoelevadores evaluados en la práctica
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {[
                        'Autoelevador Frontal (GLP/Diésel)',
                        'Autoelevador Frontal Eléctrico',
                        'Retráctil / Reach Truck',
                        'Apilador Eléctrico',
                        'Transpaleta Eléctrica con Plataforma',
                        'Plataforma Elevadora Móvil de Personal (PEMP)'
                      ].map((tipo) => {
                        const currentTypes = driverForm.authorizedVehicleTypes || [];
                        const isSelected = currentTypes.includes(tipo);
                        return (
                          <div
                            key={tipo}
                            onClick={() => {
                              const updatedTypes = isSelected
                                ? currentTypes.filter(t => t !== tipo)
                                : [...currentTypes, tipo];
                              setDriverForm({ ...driverForm, authorizedVehicleTypes: updatedTypes });
                            }}
                            className={`p-2.5 rounded-xl border transition-all cursor-pointer select-none flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-500 text-amber-950 dark:text-amber-200 font-bold shadow-xs'
                                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400 font-medium'
                            }`}
                          >
                            <span className="text-xs leading-snug">{tipo}</span>
                            {isSelected ? (
                              <CheckCircle2 size={16} className="text-amber-600 shrink-0" />
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bloque 5: Vigencia del Carnet y Contacto de Emergencia */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                      <Clock size={13} className="text-blue-500" /> Vigencia de Credencial y Datos de Emergencia
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Fecha Emisión Credencial (*)</label>
                        <input
                          type="date"
                          required
                          value={driverForm.issueDate || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            const d = new Date(val);
                            let exp = driverForm.expiryDate || '';
                            if (!isNaN(d.getTime())) {
                              d.setFullYear(d.getFullYear() + 1);
                              exp = d.toISOString().split('T')[0];
                            }
                            setDriverForm({ ...driverForm, issueDate: val, expiryDate: exp });
                          }}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Fecha Vencimiento (1 Año)</label>
                        <input
                          type="date"
                          required
                          value={driverForm.expiryDate || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, expiryDate: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold text-amber-600"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Grupo y Factor Sanguíneo</label>
                        <select
                          value={driverForm.bloodType || '0 Rh+'}
                          onChange={(e) => setDriverForm({ ...driverForm, bloodType: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white font-bold"
                        >
                          <option value="0 Rh+">0 Rh+ (Positivo)</option>
                          <option value="0 Rh-">0 Rh- (Negativo)</option>
                          <option value="A Rh+">A Rh+ (Positivo)</option>
                          <option value="A Rh-">A Rh- (Negativo)</option>
                          <option value="B Rh+">B Rh+ (Positivo)</option>
                          <option value="B Rh-">B Rh- (Negativo)</option>
                          <option value="AB Rh+">AB Rh+ (Positivo)</option>
                          <option value="AB Rh-">AB Rh- (Negativo)</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Contacto de Emergencia / Teléfono</label>
                        <input
                          type="text"
                          placeholder="Ej: Laura Pérez (Esposa) - 11 5544-3322"
                          value={driverForm.emergencyContact || ''}
                          onChange={(e) => setDriverForm({ ...driverForm, emergencyContact: e.target.value })}
                          className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Observaciones / Restricciones Operativas</label>
                      <input
                        type="text"
                        placeholder="Ej: Uso permanente de lentes correctivos recetados. Prohibición de operar en vía pública."
                        value={driverForm.notes || ''}
                        onChange={(e) => setDriverForm({ ...driverForm, notes: e.target.value })}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Footer fijo con botones */}
                <div className="flex items-center justify-end gap-2 p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowDriverModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-md shadow-amber-600/20 transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    {editingDriver ? 'Actualizar Conductor' : 'Guardar y Habilitar Conductor'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: MANTENIMIENTO PREVENTIVO */}
        {showMaintenanceModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#0B0D10]/85">
            <div className="relative w-full max-w-lg max-h-[92dvh] sm:max-h-[88dvh] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden my-auto animate-scale-up">
              <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-600" />
                  Registrar Servicio Técnico / Mantenimiento
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMaintenanceModal(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Cerrar ventana"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveMaintenance} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Autoelevador</label>
                    <select
                      value={maintenanceForm.vehicleId}
                      onChange={(e) => {
                        const v = vehicles.find(x => x.id === e.target.value);
                        setMaintenanceForm({
                          ...maintenanceForm,
                          vehicleId: e.target.value,
                          operatingHours: v ? v.currentHours : 100,
                          nextDueHours: v ? v.currentHours + 250 : 250
                        });
                      }}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                    >
                      {vehicles.map(v => (
                        <option key={v.id} value={v.id}>{v.internalCode} - {v.brand}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Fecha</label>
                    <input
                      type="date"
                      value={maintenanceForm.date}
                      onChange={(e) => setMaintenanceForm({ ...maintenanceForm, date: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Horómetro (hs)</label>
                    <input
                      type="number"
                      value={maintenanceForm.operatingHours}
                      onChange={(e) => setMaintenanceForm({ ...maintenanceForm, operatingHours: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Próx. Service (hs)</label>
                    <input
                      type="number"
                      value={maintenanceForm.nextDueHours}
                      onChange={(e) => setMaintenanceForm({ ...maintenanceForm, nextDueHours: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Proveedor / Taller</label>
                  <input
                    type="text"
                    value={maintenanceForm.provider}
                    onChange={(e) => setMaintenanceForm({ ...maintenanceForm, provider: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Trabajos Realizados</label>
                  <textarea
                    rows={2}
                    value={maintenanceForm.description}
                    onChange={(e) => setMaintenanceForm({ ...maintenanceForm, description: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Repuestos Utilizados</label>
                  <input
                    type="text"
                    value={maintenanceForm.replacedItems}
                    onChange={(e) => setMaintenanceForm({ ...maintenanceForm, replacedItems: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>

                </div>

                <div className="flex items-center justify-end gap-2 p-3.5 sm:p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowMaintenanceModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-md shadow-amber-600/20 transition-all cursor-pointer active:scale-95 flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    Guardar Service
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: VER CÓDIGO QR DEL EQUIPO */}
        {qrModalVehicle && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-[#0B0D10]/85">
            <div className="relative bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xl max-w-sm w-full p-6 text-center space-y-4 my-auto animate-scale-up">
              <div className="flex justify-between items-center">
                <span className="font-bold text-xs uppercase tracking-wider text-slate-400">Rótulo Digital QR</span>
                <button onClick={() => setQrModalVehicle(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 bg-white rounded-2xl inline-block border-2 border-slate-200 shadow-inner">
                <QRCodeSVG
                  value={`hys-forklift://${qrModalVehicle.id}/${qrModalVehicle.internalCode}`}
                  size={180}
                  level="H"
                />
              </div>

              <div>
                <h4 className="font-black text-2xl text-slate-900 dark:text-white">
                  {qrModalVehicle.internalCode}
                </h4>
                <p className="text-xs text-slate-500">
                  {qrModalVehicle.brand} {qrModalVehicle.model} ({qrModalVehicle.capacityKg} kg)
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Escanear con la cámara para iniciar el checklist pre-operacional
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  onClick={() => handleDownloadEquipmentTag(qrModalVehicle)}
                  className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
                >
                  <Printer className="w-4 h-4" />
                  Descargar Rótulo Oficial A4 (Imprimir)
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de advertencia previa a exportar Rótulo A4 */}
        <ConfirmModal
          isOpen={!!tagWarningTarget}
          type="warning"
          title="Advertencias antes de emitir el Rótulo A4"
          message={
            tagWarningTarget
              ? `Se detectaron las siguientes observaciones en ${tagWarningTarget.vehicle.internalCode}:\n\n${tagWarningTarget.warnings.join('\n')}\n\n¿Deseás generar el rótulo PDF de todas formas?`
              : ''
          }
          confirmText="Generar Rótulo igualmente"
          cancelText="Revisar antes"
          onConfirm={() => {
            if (tagWarningTarget) {
              generateForkliftEquipmentTagPdf(tagWarningTarget.vehicle, activeCompany?.name || '');
            }
            setTagWarningTarget(null);
          }}
          onClose={() => setTagWarningTarget(null)}
        />

        {/* Modal de confirmación para eliminar */}
        <ConfirmModal
          isOpen={!!deleteTarget}
          title="¿Confirmar eliminación?"
          message="Esta acción borrará el registro de la base de datos local y no se podrá deshacer."
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      </div>
    </AnimatedPage>
  );
}
