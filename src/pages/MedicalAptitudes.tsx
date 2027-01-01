import React, { useState, useEffect, useMemo } from 'react';
import { 
  Shield, Plus, Search, Calendar, HeartPulse, UserCheck, AlertTriangle, 
  FileText, CheckCircle2, XCircle, QrCode, ExternalLink, Trash2, Filter, 
  Building2, User, HardHat, FileSpreadsheet, Sparkles, Zap, Truck, ArrowUpRight, ArrowLeft, X,
  Download, Clock, AlertOctagon, Info, Pencil, Printer, Eye, EyeOff, RefreshCw, Camera, Moon, Paperclip, Lock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import ShareModal from '../components/ShareModal';
import MedicalPdfGenerator from '../components/MedicalPdfGenerator';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import { normalizeClearanceState, type HighRiskClearanceState, type MedicalRecord, type MedicalExamType, type MedicalFitnessVerdict } from '../types/medical';
import { 
  evaluateMedicalFitnessCompliance, 
  OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA 
} from '../utils/srtProtocols';
import {
  detectRarSuggestedStudiesForDni,
  exportMedicalAptitudesExcel,
  getMedicalDaysRemaining,
  getMedicalStatusCategory
} from '../utils/medicalExcelExporter';

const STANDARD_MEDICAL_STUDIES = [
  'Audiometría Tonal',
  'Electrocardiograma (ECG)',
  'Electroencefalograma (EEG)',
  'Espirometría',
  'Rx Tórax',
  'Rx Columna Lumbosacra',
  'Laboratorio Completo',
  'Agudeza y Campo Visual',
  'Psicotécnico',
  'Ergometría'
];

export default function MedicalAptitudes() {
  const { currentUser } = useAuth();
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();
  const navigate = useNavigate();
  
  const [exams, setExams] = useState<MedicalRecord[]>([]);
  const [legajos, setLegajos] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'valid' | 'expiring' | 'preexistencia' | 'expired' | 'no_apto'>('all');
  const [confidentialMode, setConfidentialMode] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; id?: string }>({ open: false });
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [qrModal, setQrModal] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });
  const [professional, setProfessional] = useState<{
    name: string;
    license: string;
    title: string;
    signature: string | null;
    stamp: string | null;
  }>({
    name: '',
    license: '',
    title: '',
    signature: null,
    stamp: null
  });

  const defaultExamDate = new Date().toISOString().split('T')[0];
  const defaultExpDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const [formData, setFormData] = useState<{
    id: string;
    workerName: string;
    dni: string;
    jobTitle: string;
    company: string;
    cuitEmpresa: string;
    artNombre: string;
    examType: MedicalExamType;
    examDate: string;
    expirationDate: string;
    result: MedicalFitnessVerdict;
    clinic: string;
    doctor: string;
    doctorLicense: string;
    preexistencias: string;
    restricciones: string;
    notes: string;
    allowHeight: HighRiskClearanceState;
    allowConfined: HighRiskClearanceState;
    allowMachinery: HighRiskClearanceState;
    allowElectrical: HighRiskClearanceState;
    allowNightShift: HighRiskClearanceState;
    estudiosRealizados: string[];
    certificateAttachment: string;
    operatorSignature: string;
    supervisorSignature: string;
    professionalSignature: string;
    professionalStamp: string;
    professionalName: string;
    professionalLicense: string;
    professionalTitle: string;
  }>({
    id: '',
    workerName: '',
    dni: '',
    jobTitle: '',
    company: '',
    cuitEmpresa: '',
    artNombre: '',
    examType: 'periodico',
    examDate: defaultExamDate,
    expirationDate: defaultExpDate,
    result: 'apto',
    clinic: '',
    doctor: '',
    doctorLicense: '',
    preexistencias: '',
    restricciones: '',
    notes: '',
    allowHeight: 'na',
    allowConfined: 'na',
    allowMachinery: 'na',
    allowElectrical: 'na',
    allowNightShift: 'na',
    estudiosRealizados: [],
    certificateAttachment: '',
    operatorSignature: '',
    supervisorSignature: '',
    professionalSignature: '',
    professionalStamp: '',
    professionalName: '',
    professionalLicense: '',
    professionalTitle: ''
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    // Load Medical DB
    const data = localStorage.getItem('ehs_medical_db');
    if (data) {
      try {
        setExams(JSON.parse(data));
      } catch (e) {
        console.error("Error parsing medical DB", e);
      }
    }

    // Load Legajos + Alcoholemia payroll for autocomplete (deduplicated by DNI)
    try {
      const merged: any[] = [];
      const seen = new Set<string>();
      const pushCandidate = (name: string, dni: string, jobTitle?: string, company?: string) => {
        const clean = String(dni || '').replace(/\D/g, '');
        if (!name || !clean || seen.has(clean)) return;
        seen.add(clean);
        merged.push({ name, dni, jobTitle: jobTitle || '', company: company || '' });
      };
      const legajosCache = JSON.parse(localStorage.getItem('legajos_cache') || '[]');
      if (Array.isArray(legajosCache)) {
        legajosCache.forEach((l: any) => pushCandidate(l.name || l.fullName, l.dni, l.jobTitle || l.puesto, l.company || l.empresa));
      }
      const psaDb = JSON.parse(localStorage.getItem('ehs_alcohol_drug_db') || '[]');
      if (Array.isArray(psaDb)) {
        psaDb.forEach((w: any) => pushCandidate(w.fullName, w.dni, w.sector, activeCompany?.name));
      }
      setLegajos(merged);
    } catch {}

    // Load Professional Profile & Digitized Signature/Stamp
    try {
      const lsPersonal = localStorage.getItem('personalData');
      const lsStamp = localStorage.getItem('signatureStampData');
      const legacySig = localStorage.getItem('capturedSignature');
      let name = '';
      let license = '';
      let title = '';
      let signature: string | null = null;
      let stamp: string | null = null;

      if (lsPersonal) {
        const pd = JSON.parse(lsPersonal);
        name = pd.name || pd.fullName || '';
        license = pd.license || pd.matricula || '';
        title = pd.profession || pd.profesion || pd.title || '';
      }
      if (lsStamp) {
        const sd = JSON.parse(lsStamp);
        signature = sd.signature || null;
        stamp = sd.stamp || null;
      } else if (legacySig) {
        signature = legacySig;
      }

      setProfessional({ name, license, title, signature, stamp });
      setFormData(prev => ({
        ...prev,
        professionalName: prev.professionalName || name,
        professionalLicense: prev.professionalLicense || license,
        professionalTitle: prev.professionalTitle || title,
        professionalSignature: prev.professionalSignature || signature || '',
        professionalStamp: prev.professionalStamp || stamp || ''
      }));
    } catch (e) {}
  }, []);

  // Auto-calculate 1 year expiration whenever examDate changes
  const handleExamDateChange = (newDate: string) => {
    if (!newDate) {
      setFormData(prev => ({ ...prev, examDate: newDate }));
      return;
    }
    const base = new Date(newDate + 'T12:00:00Z');
    if (isNaN(base.getTime())) {
      setFormData(prev => ({ ...prev, examDate: newDate }));
      return;
    }
    const exp = new Date(base.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    setFormData(prev => ({
      ...prev,
      examDate: newDate,
      expirationDate: exp
    }));
  };

  // Adjuntar certificado escaneado (foto comprimida)
  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setFormData(prev => ({ ...prev, certificateAttachment: canvas.toDataURL('image/jpeg', 0.72) }));
          toast.success('Certificado médico adjuntado');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // Renovar examen en 1 clic conservando el anterior como historial
  const handleRenew = (item: MedicalRecord) => {
    const today = new Date().toISOString().split('T')[0];
    const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
    setFormData({
      id: '', // Nuevo ID para conservar el examen previo en historial
      workerName: item.workerName,
      dni: item.dni,
      jobTitle: item.jobTitle || '',
      company: item.company || activeCompany?.name || '',
      cuitEmpresa: item.cuitEmpresa || activeCompany?.cuit || '',
      artNombre: item.artNombre || activeCompany?.art || '',
      examType: 'periodico',
      examDate: today,
      expirationDate: nextYear,
      result: item.result === 'no_apto' ? 'apto' : item.result,
      clinic: item.clinic || '',
      doctor: item.doctor || '',
      doctorLicense: item.doctorLicense || '',
      preexistencias: item.preexistencias || '',
      restricciones: item.restricciones || '',
      notes: `Renovación del examen realizado el ${item.examDate}.`,
      allowHeight: normalizeClearanceState(item.allowHeight, item.result),
      allowConfined: normalizeClearanceState(item.allowConfined, item.result),
      allowMachinery: normalizeClearanceState(item.allowMachinery, item.result),
      allowElectrical: normalizeClearanceState(item.allowElectrical, item.result),
      allowNightShift: normalizeClearanceState(item.allowNightShift, item.result),
      estudiosRealizados: item.estudiosRealizados || [],
      certificateAttachment: '',
      operatorSignature: '',
      supervisorSignature: '',
      professionalSignature: professional.signature || '',
      professionalStamp: professional.stamp || '',
      professionalName: professional.name || '',
      professionalLicense: professional.license || '',
      professionalTitle: professional.title || ''
    });
    setShowForm(true);
    toast.success(`Renovando aptitud de ${item.workerName} (el examen previo se conserva en historial)`);
  };

  // Autocomplete worker details when selecting from legajos
  const handleSelectWorkerFromLegajo = (workerDni: string) => {
    const found = legajos.find(l => String(l.dni) === String(workerDni));
    if (found) {
      setFormData(prev => ({
        ...prev,
        workerName: found.name || prev.workerName,
        dni: found.dni || prev.dni,
        jobTitle: found.jobTitle || found.puesto || prev.jobTitle,
        company: found.company || found.empresa || prev.company
      }));
      toast.success(`Datos cargados para ${found.name}`);
    }
  };

  const handleSave = () => {
    if (!formData.workerName.trim() || !formData.dni.trim()) {
      toast.error('Complete el nombre y DNI del trabajador.');
      return;
    }

    // Validación normativa Res. SRT 37/10
    const compliance = evaluateMedicalFitnessCompliance(formData);
    const hasAnyEnabled =
      normalizeClearanceState(formData.allowHeight, formData.result) === 'si' ||
      normalizeClearanceState(formData.allowConfined, formData.result) === 'si' ||
      normalizeClearanceState(formData.allowMachinery, formData.result) === 'si' ||
      normalizeClearanceState(formData.allowElectrical, formData.result) === 'si' ||
      normalizeClearanceState(formData.allowNightShift, formData.result) === 'si';
    if ((formData.result === 'no_apto' || formData.result === 'no_apto_temporario') && hasAnyEnabled) {
      toast.error('Contradicción clínica: No se pueden habilitar tareas de alto riesgo para un operario NO APTO.');
      return;
    }

    const newRecord: MedicalRecord = {
      ...formData,
      id: formData.id || `MED-${Date.now()}`,
      companyId: activeCompany?.id,
      professionalSignature: formData.professionalSignature || professional.signature || '',
      professionalStamp: formData.professionalStamp || professional.stamp || '',
      professionalName: formData.professionalName || professional.name || '',
      professionalLicense: formData.professionalLicense || professional.license || '',
      professionalTitle: formData.professionalTitle || professional.title || '',
      showSignatures
    };

    let updated: MedicalRecord[];
    if (formData.id) {
      updated = exams.map((e) => e.id === formData.id ? newRecord : e);
      toast.success('Examen actualizado correctamente.');
    } else {
      updated = [newRecord, ...exams];
      toast.success('Examen registrado exitosamente.');
    }

    setExams(updated);
    localStorage.setItem('ehs_medical_db', JSON.stringify(updated));
    syncCollection('ehs_medical_db', updated);
    setShowForm(false);
    resetForm();
  };

  const handleDelete = (id: string) => {
    setConfirmDelete({ open: true, id });
  };

  const executeDelete = () => {
    if (!confirmDelete.id) return;
    const updated = exams.filter(e => e.id !== confirmDelete.id);
    setExams(updated);
    localStorage.setItem('ehs_medical_db', JSON.stringify(updated));
    syncCollection('ehs_medical_db', updated);
    setConfirmDelete({ open: false });
    toast.success('Registro eliminado.');
  };

  const resetForm = () => {
    setShowSignatures({ operator: true, supervisor: true, professional: true });
    setFormData({
      id: '',
      workerName: '',
      dni: '',
      jobTitle: '',
      company: activeCompany?.name || '',
      cuitEmpresa: activeCompany?.cuit || '',
      artNombre: activeCompany?.art || '',
      examType: 'periodico',
      examDate: new Date().toISOString().split('T')[0],
      expirationDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      result: 'apto',
      clinic: '',
      doctor: '',
      doctorLicense: '',
      preexistencias: '',
      restricciones: '',
      notes: '',
      allowHeight: 'na',
      allowConfined: 'na',
      allowMachinery: 'na',
      allowElectrical: 'na',
      allowNightShift: 'na',
      estudiosRealizados: [],
      certificateAttachment: '',
      operatorSignature: '',
      supervisorSignature: '',
      professionalSignature: professional.signature || '',
      professionalStamp: professional.stamp || '',
      professionalName: professional.name || '',
      professionalLicense: professional.license || '',
      professionalTitle: professional.title || ''
    });
  };

  // Filtrado por empresa activa
  const companyExams = useMemo(() => {
    if (!activeCompany?.id) return exams;
    return exams.filter((e) => !e.companyId || e.companyId === activeCompany.id);
  }, [exams, activeCompany?.id]);

  // Metrics (Res. SRT 37/10 incluyendo Por Vencer <= 30 días)
  const metrics = useMemo(() => {
    const total = companyExams.length;
    let valid = 0;
    let expiring = 0;
    let preexistencia = 0;
    let expired = 0;
    let noApto = 0;

    companyExams.forEach(e => {
      const cat = getMedicalStatusCategory(e);
      if (cat === 'no_apto') noApto++;
      else if (cat === 'expired') expired++;
      else if (cat === 'expiring') expiring++;
      else if (cat === 'preexistencia') preexistencia++;
      else valid++;
    });

    return { total, valid, expiring, preexistencia, expired, noApto };
  }, [companyExams]);

  const rarSuggestion = useMemo(
    () => detectRarSuggestedStudiesForDni(formData.dni),
    [formData.dni]
  );

  const getResultBadge = (result: string, expirationDate?: string) => {
    const days = getMedicalDaysRemaining(expirationDate);
    const isExpired = days !== null && days < 0;
    const isExpiring = days !== null && days >= 0 && days <= 30;
    if (isExpired && result !== 'no_apto' && result !== 'no_apto_temporario') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-black bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border border-red-300 dark:border-red-500/40">
          <XCircle size={13} /> Vencido ({Math.abs(days || 0)}d)
        </span>
      );
    }
    if (isExpiring && result !== 'no_apto' && result !== 'no_apto_temporario') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-black bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
          <Clock size={13} /> Por vencer ({days}d)
        </span>
      );
    }

    switch (result) {
      case 'apto':
        return (
          <span style={{ backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={14} /> Apto
          </span>
        );
      case 'apto_con_preexistencias':
      case 'preexistencias':
        return (
          <span style={{ backgroundColor: '#fffbeb', color: '#d97706', border: '1px solid #fde68a', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={14} /> Apto c/ Preexistencias
          </span>
        );
      case 'apto_con_restricciones':
        return (
          <span style={{ backgroundColor: '#fff7ed', color: '#ea580c', border: '1px solid #fed7aa', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <AlertTriangle size={14} /> Apto c/ Restricciones
          </span>
        );
      case 'no_apto_temporario':
        return (
          <span style={{ backgroundColor: '#fdf4ff', color: '#a21caf', border: '1px solid #f0abfc', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Clock size={14} /> No Apto Temporario
          </span>
        );
      case 'no_apto':
        return (
          <span style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecdd3', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <XCircle size={14} /> No Apto
          </span>
        );
      default:
        return (
          <span style={{ backgroundColor: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px' }}>
            {result}
          </span>
        );
    }
  };

  const buildMedicalShareMessage = (item: any) => {
    if (!item) return '';
    const isExpired = item.expirationDate && new Date(item.expirationDate) < new Date();
    const verdictMap: Record<string, string> = {
      apto: '🟢 APTO SIN RESTRICCIONES',
      apto_con_preexistencias: '🟡 APTO CON PREEXISTENCIAS (Art. 2° y 3°)',
      preexistencias: '🟡 APTO CON PREEXISTENCIAS',
      apto_con_restricciones: '🟠 APTO CON RESTRICCIONES',
      no_apto: '🔴 NO APTO',
      no_apto_temporario: '⏳ NO APTO TEMPORARIO'
    };
    const resultLabel = isExpired && item.result !== 'no_apto' && item.result !== 'no_apto_temporario'
      ? `🔴 VENCIDO (${verdictMap[item.result] || item.result})`
      : (verdictMap[item.result] || item.result || 'APTO');

    const heightText = item.allowHeight ? '✓ Altura (>2m)' : '✕ Altura';
    const confinedText = item.allowConfined ? '✓ Confinados' : '✕ Confinados';
    const machineryText = item.allowMachinery ? '✓ Maquinaria/Clark' : '✕ Maquinaria';
    const electricalText = item.allowElectrical ? '✓ Tensión/Eléctrico' : '✕ Eléctrico';

    const examTypeLabel = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[item.examType as MedicalExamType] || item.examType;

    return `🏥 *DECLARACIÓN DE APTITUD MÉDICA LABORAL (Res. S.R.T. N° 37/2010)*
👤 *Trabajador:* ${item.workerName || '-'} (DNI: ${item.dni || '-'})
👷 *Puesto:* ${item.jobTitle || '-'}
🏢 *Empresa:* ${item.company || '-'} ${item.cuitEmpresa ? `(CUIT: ${item.cuitEmpresa})` : ''}
🛡️ *A.R.T.:* ${item.artNombre || '-'}
📋 *Tipo de Examen:* ${examTypeLabel}

📊 *Dictamen Clínico:* ${resultLabel}
📅 *Fecha Examen:* ${item.examDate || '-'}
⏳ *Vencimiento:* ${item.expirationDate || '-'}
🩺 *Médico/Clínica:* ${item.doctor || '-'} ${item.doctorLicense ? `(MN/MP: ${item.doctorLicense})` : ''} - ${item.clinic || '-'}

🛡️ *Habilitaciones de Alto Riesgo:*
• ${heightText} | ${confinedText}
• ${machineryText} | ${electricalText}

${!confidentialMode && item.preexistencias ? `⚠️ *Preexistencias Registradas:* ${item.preexistencias}\n` : ''}${item.restricciones ? `⚠️ *Restricciones Operativas:* ${item.restricciones}\n` : ''}${!confidentialMode && item.notes ? `📝 *Observaciones:* ${item.notes}\n` : ''}
_Generado con Asistente HYS - Conforme Res. SRT 37/2010 y Confidencialidad Ley 26.529_`;
  };

  const exportToCsv = () => {
    const sourceList = filtered.length > 0 ? filtered : exams;
    if (!sourceList.length) {
      toast.error('No hay exámenes registrados para exportar.');
      return;
    }

    const fmtDate = (iso?: string) => {
      if (!iso) return '';
      const p = String(iso).slice(0, 10).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    };

    const escapeCsv = (val: unknown) => {
      let s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
      // Proteger contra CSV Formula Injection en Excel
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };

    const headers = [
      'ID Registro',
      'DNI / CUIL',
      'Trabajador',
      'Puesto / Tarea',
      'Empresa',
      'CUIT Empresa',
      'A.R.T.',
      'Tipo de Examen (Res. 37/10)',
      'Fecha Examen',
      'Fecha Vencimiento',
      'Días Restantes',
      'Estado Vigencia',
      'Dictamen Clínico',
      'Habilitado Altura (>2m)',
      'Habilitado Espacio Confinado',
      'Habilitado Autoelevador/Clark',
      'Habilitado Riesgo Eléctrico',
      'Habilitado Turno Nocturno',
      'Estudios Realizados',
      confidentialMode ? 'Preexistencias (Confidencial Ley 26.529)' : 'Preexistencias',
      'Restricciones Operativas',
      'Clínica / Centro Evaluador',
      'Médico Evaluador',
      'Matrícula Médico',
      'Observaciones'
    ];

    const rows = sourceList.map((e) => {
      const cat = getMedicalStatusCategory(e);
      const days = getMedicalDaysRemaining(e.expirationDate);
      const tipoLabel = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[e.examType as MedicalExamType] || e.examType || '';
      const verdictLabel = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.verdictsMap[e.result as MedicalFitnessVerdict] || e.result || '';
      const vigenciaLabel =
        cat === 'no_apto'
          ? 'NO APTO'
          : cat === 'expired'
          ? `VENCIDO (${Math.abs(days || 0)} d)`
          : cat === 'expiring'
          ? `POR VENCER (${days} d)`
          : cat === 'preexistencia'
          ? 'VIGENTE C/ OBS.'
          : 'VIGENTE';

      return [
        escapeCsv(e.id),
        escapeCsv(e.dni),
        escapeCsv(e.workerName),
        escapeCsv(e.jobTitle),
        escapeCsv(e.company || activeCompany?.name || ''),
        escapeCsv(e.cuitEmpresa),
        escapeCsv(e.artNombre),
        escapeCsv(tipoLabel),
        escapeCsv(fmtDate(e.examDate)),
        escapeCsv(fmtDate(e.expirationDate)),
        escapeCsv(days !== null ? days : ''),
        escapeCsv(vigenciaLabel),
        escapeCsv(verdictLabel),
        escapeCsv(normalizeClearanceState(e.allowHeight, e.result) === 'si' ? 'SÍ' : normalizeClearanceState(e.allowHeight, e.result) === 'no' ? 'NO' : 'N/A'),
        escapeCsv(normalizeClearanceState(e.allowConfined, e.result) === 'si' ? 'SÍ' : normalizeClearanceState(e.allowConfined, e.result) === 'no' ? 'NO' : 'N/A'),
        escapeCsv(normalizeClearanceState(e.allowMachinery, e.result) === 'si' ? 'SÍ' : normalizeClearanceState(e.allowMachinery, e.result) === 'no' ? 'NO' : 'N/A'),
        escapeCsv(normalizeClearanceState(e.allowElectrical, e.result) === 'si' ? 'SÍ' : normalizeClearanceState(e.allowElectrical, e.result) === 'no' ? 'NO' : 'N/A'),
        escapeCsv(normalizeClearanceState(e.allowNightShift, e.result) === 'si' ? 'SÍ' : normalizeClearanceState(e.allowNightShift, e.result) === 'no' ? 'NO' : 'N/A'),
        escapeCsv((e.estudiosRealizados || []).join(', ')),
        escapeCsv(confidentialMode ? '[CONFIDENCIAL LEY 26.529]' : e.preexistencias || ''),
        escapeCsv(e.restricciones),
        escapeCsv(e.clinic),
        escapeCsv(e.doctor),
        escapeCsv(e.doctorLicense),
        escapeCsv(e.notes)
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Aptitudes_Medicas_Res_SRT_37_10_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success(`Padrón CSV exportado (${sourceList.length} registros)${confidentialMode ? ' · Modo Confidencial' : ''}`);
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'examDate',
      render: (item: any) => (
        <span className="font-mono text-[var(--color-text)] font-semibold text-xs block whitespace-nowrap">
          {new Date(item.examDate).toLocaleDateString('es-AR')}
        </span>
      )
    },
    {
      header: 'Trabajador',
      accessor: 'workerName',
      render: (item: any) => (
        <div className="min-w-[160px]">
          <div className="text-[var(--color-text)] font-bold text-[13px] leading-snug">{item.workerName}</div>
          <div className="text-[var(--color-text-muted)] text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap">
            <span className="font-mono">DNI {item.dni}</span>
            {item.jobTitle && <span>· {item.jobTitle}</span>}
          </div>
          {item.company && (
            <div className="text-[var(--color-text-muted)] text-[11px] opacity-80 mt-0.5">
              {item.company}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Tipo Examen',
      accessor: 'examType',
      render: (item: any) => {
        const label = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[item.examType as MedicalExamType] || item.examType.replace('_', ' ');
        return (
          <div>
            <span className="text-[var(--color-text)] font-semibold text-xs block">
              {label}
            </span>
            {item.estudiosRealizados && item.estudiosRealizados.length > 0 && (
              <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                {item.estudiosRealizados.length} estudio(s)
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Dictamen Clínico',
      accessor: 'result',
      render: (item: any) => (
        <div>
          {getResultBadge(item.result, item.expirationDate)}
          {item.restricciones && (
            <div className="text-[11px] text-[#D97706] dark:text-[#F59E0B] mt-1 max-w-[200px] truncate font-medium" title={item.restricciones}>
              Restric: {item.restricciones}
            </div>
          )}
          {item.preexistencias && (
            <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 max-w-[200px] truncate inline-flex items-center gap-1" title={confidentialMode ? 'Oculto por Modo Confidencial (Ley 26.529)' : item.preexistencias}>
              {confidentialMode ? (
                <>
                  <Lock size={11} className="shrink-0" />
                  <span>Preexistencia (Confidencial)</span>
                </>
              ) : (
                <span>Preex: {item.preexistencias}</span>
              )}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Habilitaciones',
      accessor: 'clearances',
      render: (item: any) => {
        const isYes = (val: any) => normalizeClearanceState(val, item.result) === 'si';
        const hasAny = isYes(item.allowHeight) || isYes(item.allowConfined) || isYes(item.allowMachinery) || isYes(item.allowElectrical) || isYes(item.allowNightShift);
        if (!hasAny) {
          return <span className="text-[var(--color-text-muted)] text-[11px] opacity-70">Estándar / N/A</span>;
        }
        const chipCls = 'inline-flex items-center gap-1 bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)] px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap';
        return (
          <div className="flex gap-1 flex-wrap max-w-[220px]">
            {isYes(item.allowHeight) && (
              <span className={chipCls}>
                <HardHat size={11} /> Altura
              </span>
            )}
            {isYes(item.allowConfined) && (
              <span className={chipCls}>
                <Shield size={11} /> Confinados
              </span>
            )}
            {isYes(item.allowMachinery) && (
              <span className={chipCls}>
                <Truck size={11} /> Clark
              </span>
            )}
            {isYes(item.allowElectrical) && (
              <span className={chipCls}>
                <Zap size={11} /> Eléctrico
              </span>
            )}
            {isYes(item.allowNightShift) && (
              <span className={chipCls}>
                <Clock size={11} /> Nocturno
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Vencimiento',
      accessor: 'expirationDate',
      render: (item: any) => {
        if (!item.expirationDate) return <span className="text-[var(--color-text-muted)] text-xs">—</span>;
        const days = getMedicalDaysRemaining(item.expirationDate);
        const isExpired = days !== null && days < 0;
        const isExpiring = days !== null && days >= 0 && days <= 30;
        return (
          <span className={`font-mono font-bold text-xs whitespace-nowrap ${isExpired ? 'text-[#DC2626]' : isExpiring ? 'text-[#D97706] dark:text-[#F59E0B]' : 'text-[var(--color-text)]'}`}>
            {new Date(item.expirationDate).toLocaleDateString('es-AR')}
            {isExpired ? ' (Venc.)' : isExpiring ? ` (${days}d)` : ''}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const cat = getMedicalStatusCategory(item);
        return (
          <TableActions
            actions={[
              {
                id: 'renew',
                label: 'Renovar examen (conserva historial)',
                icon: <RefreshCw size={15} />,
                highlight: true,
                hidden: !(cat === 'expired' || cat === 'expiring'),
                onClick: () => handleRenew(item),
              },
              {
                id: 'attachment',
                label: 'Ver certificado adjunto',
                icon: <Paperclip size={15} />,
                hidden: !item.certificateAttachment,
                onClick: () => setAttachmentPreview(item.certificateAttachment),
              },
              {
                id: 'preview',
                label: 'Vista previa e impresión A4',
                icon: <Eye size={15} />,
                onClick: () => setPreviewItem(item),
              },
              {
                id: 'pdf',
                label: 'Descargar / Compartir PDF',
                icon: <FileText size={15} />,
                onClick: () => setShareItem(item),
              },
              {
                id: 'qr',
                label: 'Código QR de verificación',
                icon: <QrCode size={15} />,
                onClick: () => setQrModal(item),
              },
              {
                id: 'edit',
                label: 'Editar examen',
                icon: <Pencil size={15} />,
                onClick: () => {
                  setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
                  setFormData({
                    ...item,
                    allowHeight: normalizeClearanceState(item.allowHeight, item.result),
                    allowConfined: normalizeClearanceState(item.allowConfined, item.result),
                    allowMachinery: normalizeClearanceState(item.allowMachinery, item.result),
                    allowElectrical: normalizeClearanceState(item.allowElectrical, item.result),
                    allowNightShift: normalizeClearanceState(item.allowNightShift, item.result),
                    estudiosRealizados: item.estudiosRealizados || [],
                    certificateAttachment: item.certificateAttachment || '',
                    operatorSignature: item.operatorSignature || '',
                    supervisorSignature: item.supervisorSignature || '',
                    professionalSignature: item.professionalSignature || professional.signature || '',
                    professionalStamp: item.professionalStamp || professional.stamp || '',
                    professionalName: item.professionalName || professional.name || '',
                    professionalLicense: item.professionalLicense || professional.license || '',
                    professionalTitle: item.professionalTitle || professional.title || ''
                  });
                  setShowForm(true);
                },
              },
              {
                id: 'delete',
                label: 'Eliminar registro',
                icon: <Trash2 size={15} />,
                danger: true,
                onClick: () => handleDelete(item.id),
              },
            ]}
          />
        );
      }
    }
  ];

  const filtered = companyExams.filter((e) => {
    const name = String(e?.workerName || '').toLowerCase();
    const term = String(searchTerm || '').toLowerCase();
    const dniStr = String(e?.dni || '');
    const companyStr = String(e?.company || '').toLowerCase();
    const matchesSearch = name.includes(term) || dniStr.includes(term) || companyStr.includes(term);

    if (!matchesSearch) return false;
    if (statusFilter === 'all') return true;
    return getMedicalStatusCategory(e) === statusFilter;
  });

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <ModuleHeader
          title="Aptitudes Médicas"
          subtitle="Gestión de exámenes preocupacionales, periódicos y vencimientos clínicos"
          onBack={showForm ? () => { setShowForm(false); resetForm(); } : undefined}
          backLabel={showForm ? 'Volver al Historial' : 'Volver'}
          breadcrumbs={
            showForm
              ? [
                  { label: 'Inicio', to: '/' },
                  { label: 'Aptitudes Médicas', onClick: () => { setShowForm(false); resetForm(); } },
                  { label: formData.id ? 'Editar Examen' : 'Nuevo Examen' },
                ]
              : undefined
          }
          action={
            !showForm ? (
              <button
                type="button"
                onClick={() => { resetForm(); setShowForm(true); }}
                style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
                className="px-4 py-2 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-95 transition-all"
              >
                <Plus size={15} />
                <span>Nuevo Examen</span>
              </button>
            ) : undefined
          }
        />

        {/* Top Summary Cards (KPIs) — Uniforme, limpio y neutro */}
        {!showForm && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-5">
            {[
              {
                key: 'all' as const,
                active: statusFilter === 'all',
                label: 'Total',
                value: metrics.total,
                sub: 'Exámenes cargados',
                dotColor: '#64748B',
                numClass: 'text-[var(--color-text)]',
              },
              {
                key: 'valid' as const,
                active: statusFilter === 'valid',
                label: 'Aptos Vigentes',
                value: metrics.valid,
                sub: 'Personal habilitado',
                dotColor: '#16A34A',
                numClass: 'text-[#16A34A]',
              },
              {
                key: 'expiring' as const,
                active: statusFilter === 'expiring',
                label: 'Por Vencer (≤30d)',
                value: metrics.expiring,
                sub: 'Programar turno',
                dotColor: '#D97706',
                numClass: 'text-[#D97706] dark:text-[#F59E0B]',
              },
              {
                key: 'preexistencia' as const,
                active: statusFilter === 'preexistencia',
                label: 'Con Observación',
                value: metrics.preexistencia,
                sub: 'Preex. / Restricciones',
                dotColor: '#EA580C',
                numClass: 'text-[#EA580C] dark:text-[#FB923C]',
              },
              {
                key: 'expired' as const,
                active: statusFilter === 'expired' || statusFilter === 'no_apto',
                label: 'Vencidos / No Aptos',
                value: metrics.expired + metrics.noApto,
                sub: 'Requiere acción',
                dotColor: '#DC2626',
                numClass: 'text-[#DC2626] dark:text-[#F87171]',
                spanFullMobile: true,
              },
            ].map((kpi) => (
              <div
                key={kpi.key}
                onClick={() => setStatusFilter(kpi.key)}
                className={`${kpi.spanFullMobile ? 'col-span-2 md:col-span-1' : ''} p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
                  kpi.active
                    ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                    : 'border-[var(--color-border)] hover:border-[var(--color-border-hover)]'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    style={{ backgroundColor: kpi.dotColor }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                    {kpi.label}
                  </span>
                </div>
                <div className={`font-mono text-2xl font-extrabold leading-none ${kpi.numClass}`}>
                  {kpi.value}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                  {kpi.sub}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Form View */}
        {showForm ? (
          <div className="p-5 sm:p-6 mt-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)] flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <button 
                  type="button"
                  onClick={() => setShowForm(false)} 
                  className="p-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] transition-colors cursor-pointer"
                  title="Volver al Historial">
                  <ArrowLeft size={18} />
                </button>
                <div>
                  <h2 className="m-0 text-base sm:text-lg font-extrabold text-[var(--color-text)]">
                    {formData.id ? 'Editar Examen Médico' : 'Nuevo Registro de Examen Médico'}
                  </h2>
                  <p className="m-0 text-xs text-[var(--color-text-muted)]">Complete los datos clínicos del trabajador (Res. SRT 37/10)</p>
                </div>
              </div>

              {/* Autocomplete Selector from Legajos / Alcoholemia */}
              {legajos.length > 0 && !formData.id && (
                <div className="w-full sm:w-auto">
                  <select 
                    onChange={(e) => handleSelectWorkerFromLegajo(e.target.value)}
                    className="w-full sm:w-auto px-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] outline-none focus:border-[#F59E0B] cursor-pointer">
                    <option value="">-- Cargar desde Legajo / Nómina --</option>
                    {legajos.map((l: any, i: number) => (
                      <option key={i} value={l.dni}>{l.name} (DNI: {l.dni})</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Live Regulatory Assessment Banner */}
            {(() => {
              const comp = evaluateMedicalFitnessCompliance(formData);
              if (comp.alerts.length > 0) {
                return (
                  <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[#F59E0B]/50 space-y-1.5">
                    <div className="flex items-center gap-2 text-[#D97706] dark:text-[#F59E0B] font-mono font-bold text-[11px] uppercase tracking-wider">
                      <AlertOctagon size={15} /> Auditoría Regulatoria · Res. SRT 37/10
                    </div>
                    <ul className="m-0 pl-4 space-y-1 text-xs text-[var(--color-text)] font-medium list-disc">
                      {comp.alerts.map((alert, idx) => (
                        <li key={idx}>{alert}</li>
                      ))}
                    </ul>
                  </div>
                );
              }
              return (
                <div className="p-3 rounded-md bg-[var(--color-background)] border border-[#16A34A]/40 flex items-center gap-2.5 text-xs text-[var(--color-text)] font-medium">
                  <CheckCircle2 size={15} className="text-[#16A34A] flex-shrink-0" />
                  <span>Aptitud clínica y vigencia conforme a Res. SRT 37/10 y Ley 19.587.</span>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Nombre del Trabajador *</label>
                <input 
                  type="text" 
                  value={formData.workerName} 
                  onChange={(e) => setFormData({ ...formData, workerName: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. Juan Pérez" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">DNI / CUIL *</label>
                <input 
                  type="text" 
                  value={formData.dni} 
                  onChange={(e) => setFormData({ ...formData, dni: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Sin puntos ni guiones" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Puesto / Tarea *</label>
                <input 
                  type="text" 
                  value={formData.jobTitle} 
                  onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. Operador de Montacargas, Soldador..." 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Razón Social Empleador</label>
                <input 
                  type="text" 
                  value={formData.company} 
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. Tu Empresa / Cliente S.A." 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">CUIT Empresa</label>
                <input 
                  type="text" 
                  value={formData.cuitEmpresa} 
                  onChange={(e) => setFormData({ ...formData, cuitEmpresa: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. 30-71234567-9" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Aseguradora de Riesgos (A.R.T.)</label>
                <input 
                  type="text" 
                  value={formData.artNombre} 
                  onChange={(e) => setFormData({ ...formData, artNombre: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. La Segunda ART, Prevención ART..." 
                />
              </div>

              {/* Matriz Res. SRT 37/10 Interactiva - Exámenes Sugeridos + Batería Realizada */}
              <div className="col-span-full p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-mono font-bold text-[11px] text-[var(--color-text)] uppercase tracking-wider">
                    Guía Res. SRT 37/10 — Presets por Riesgo (clic para autocompletar estudios)
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'altura', label: 'Altura (>2m)', studies: ['Electroencefalograma (EEG)', 'Electrocardiograma (ECG)', 'Audiometría Tonal', 'Agudeza y Campo Visual', 'Laboratorio Completo'], flag: 'allowHeight' },
                    { id: 'chofer', label: 'Chofer / Flota', studies: ['Psicotécnico', 'Electroencefalograma (EEG)', 'Agudeza y Campo Visual', 'Audiometría Tonal', 'Electrocardiograma (ECG)'], flag: 'allowMachinery' },
                    { id: 'electricista', label: 'Riesgo Eléctrico', studies: ['Electrocardiograma (ECG)', 'Electroencefalograma (EEG)', 'Laboratorio Completo', 'Psicotécnico'], flag: 'allowElectrical' },
                    { id: 'clarkista', label: 'Autoelevador', studies: ['Psicotécnico', 'Agudeza y Campo Visual', 'Audiometría Tonal'], flag: 'allowMachinery' },
                    { id: 'ruido', label: 'Ruido > 85 dBA', studies: ['Audiometría Tonal'], flag: null }
                  ].map(puesto => (
                    <button
                      type="button"
                      key={puesto.id}
                      onClick={() => {
                        setFormData(prev => {
                          const mergedStudies = Array.from(new Set([...(prev.estudiosRealizados || []), ...puesto.studies]));
                          const isNoApto = prev.result === 'no_apto' || prev.result === 'no_apto_temporario';
                          return {
                            ...prev,
                            estudiosRealizados: mergedStudies,
                            ...(puesto.flag && !isNoApto ? { [puesto.flag]: true } : {})
                          };
                        });
                        toast.success(`Estudios de ${puesto.label} agregados`);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] cursor-pointer transition-colors"
                      title={puesto.studies.join(', ')}>
                      + {puesto.label}
                    </button>
                  ))}
                </div>

                {/* Sugerencia automática desde RAR (Res. SRT 37/10) */}
                {rarSuggestion.agents.length > 0 && (
                  <div className="p-3 rounded-md bg-[var(--color-surface)] border border-[#F59E0B]/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong className="font-mono text-[#D97706] dark:text-[#F59E0B] uppercase text-[11px]">Detectado en RAR:</strong>{' '}
                      <span className="text-[var(--color-text)]">{rarSuggestion.agents.slice(0, 3).join(', ')}</span>
                    </div>
                    {rarSuggestion.studies.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({
                            ...prev,
                            estudiosRealizados: Array.from(new Set([...(prev.estudiosRealizados || []), ...rarSuggestion.studies]))
                          }));
                          toast.success('Estudios periódicos sugeridos por RAR agregados');
                        }}
                        style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
                        className="px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer"
                      >
                        + Aplicar estudios ESOP ({rarSuggestion.studies.length})
                      </button>
                    )}
                  </div>
                )}

                {/* Batería de Estudios Realizados (multi-selección) */}
                <div className="pt-2.5 border-t border-[var(--color-border)]">
                  <div className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-2">
                    Batería de Estudios Realizados ({formData.estudiosRealizados.length} seleccionados):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STANDARD_MEDICAL_STUDIES.map((study) => {
                      const active = formData.estudiosRealizados.includes(study);
                      return (
                        <button
                          key={study}
                          type="button"
                          onClick={() =>
                            setFormData(prev => ({
                              ...prev,
                              estudiosRealizados: active
                                ? prev.estudiosRealizados.filter(s => s !== study)
                                : [...prev.estudiosRealizados, study]
                            }))
                          }
                          style={active ? { background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : undefined}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${
                            active
                              ? ''
                              : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)] hover:border-[var(--color-border-hover)]'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}{study}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Tipo de Examen (Res. SRT 37/10)</label>
                <select 
                  value={formData.examType} 
                  onChange={(e) => setFormData({ ...formData, examType: e.target.value as MedicalExamType })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)] cursor-pointer">
                  <option value="preocupacional">Preocupacional o de Ingreso (Art. 2°)</option>
                  <option value="periodico">Periódico de Salud Ocupacional (Art. 3°)</option>
                  <option value="transferencia">Previo a Transferencia de Tareas (Art. 4°)</option>
                  <option value="ausencia_prolongada">Posterior a Ausencia Prolongada (Art. 5°)</option>
                  <option value="egreso">De Egreso o Cese Laboral (Art. 6°)</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Dictamen Clínico (Res. SRT 37/10)</label>
                <select 
                  value={formData.result} 
                  onChange={(e) => {
                    const nextResult = e.target.value as MedicalFitnessVerdict;
                    setFormData(prev => {
                      const isNoApto = nextResult === 'no_apto' || nextResult === 'no_apto_temporario';
                      return {
                        ...prev,
                        result: nextResult,
                        allowHeight: isNoApto ? 'no' : prev.allowHeight,
                        allowConfined: isNoApto ? 'no' : prev.allowConfined,
                        allowMachinery: isNoApto ? 'no' : prev.allowMachinery,
                        allowElectrical: isNoApto ? 'no' : prev.allowElectrical,
                        allowNightShift: isNoApto ? 'no' : prev.allowNightShift
                      };
                    });
                  }} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-bold text-sm cursor-pointer"
                  style={{
                    color: formData.result === 'apto' ? '#16A34A' : 
                           formData.result === 'no_apto' ? '#DC2626' : 
                           formData.result === 'no_apto_temporario' ? '#9333EA' : '#D97706'
                  }}>
                  <option value="apto">APTO SIN RESTRICCIONES</option>
                  <option value="apto_con_preexistencias">APTO CON PREEXISTENCIAS (Art. 2° y 3°)</option>
                  <option value="apto_con_restricciones">APTO CON RESTRICCIONES (Tareas acotadas)</option>
                  <option value="no_apto_temporario">NO APTO TEMPORARIO (Tratamiento agudo)</option>
                  <option value="no_apto">NO APTO (Incompatibilidad laboral)</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Fecha del Examen</label>
                <input 
                  type="date" 
                  value={formData.examDate} 
                  onChange={(e) => handleExamDateChange(e.target.value)} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono font-medium text-sm text-[var(--color-text)]" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Fecha Vencimiento (1 Año auto)</label>
                <input 
                  type="date" 
                  value={formData.expirationDate} 
                  onChange={(e) => setFormData({ ...formData, expirationDate: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono font-medium text-sm text-[var(--color-text)]" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Clínica / Centro Evaluador</label>
                <input 
                  type="text" 
                  value={formData.clinic} 
                  onChange={(e) => setFormData({ ...formData, clinic: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Lugar de realización" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Médico Evaluador Laboral</label>
                <input 
                  type="text" 
                  value={formData.doctor} 
                  onChange={(e) => setFormData({ ...formData, doctor: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Dr. Nombre Apellido" 
                />
              </div>

              <div>
                <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Matrícula Profesional (MN / MP)</label>
                <input 
                  type="text" 
                  value={formData.doctorLicense} 
                  onChange={(e) => setFormData({ ...formData, doctorLicense: e.target.value })} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. MN 123456 / MP 9876" 
                />
              </div>
            </div>

            {/* Asiento de Preexistencias (Condicional) */}
            {(formData.result === 'apto_con_preexistencias' || (formData.result as any) === 'preexistencias') && (
              <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[#F59E0B]/50 space-y-2">
                <label className="block font-mono text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B] uppercase tracking-wider">
                  Declaración de Preexistencias Clínicas (Obligatorio Res. SRT 37/10 Art. 2° y 3°)
                </label>
                <textarea 
                  value={formData.preexistencias} 
                  onChange={(e) => setFormData({ ...formData, preexistencias: e.target.value })} 
                  rows={2} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Detallar patologías preexistentes, secuelas quirúrgicas, cicatrices, prótesis o alteraciones congénitas asentadas para deslinde legal..." 
                />
                <span className="text-[11px] text-[var(--color-text-muted)] block">
                  Nota legal: Las preexistencias no impiden la contratación pero eximen a la ART y al empleador de contingencias incapacitantes preconstituidas.
                </span>
              </div>
            )}

            {/* Asiento de Restricciones Operativas (Condicional) */}
            {formData.result === 'apto_con_restricciones' && (
              <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[#EA580C]/50 space-y-2">
                <label className="block font-mono text-[11px] font-bold text-[#EA580C] dark:text-[#FB923C] uppercase tracking-wider">
                  Detalle de Restricciones Operativas en Puesto de Trabajo
                </label>
                <textarea 
                  value={formData.restricciones} 
                  onChange={(e) => setFormData({ ...formData, restricciones: e.target.value })} 
                  rows={2} 
                  className="w-full p-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                  placeholder="Ej. Prohibido levantar cargas superiores a 10 kg; uso obligatorio de protección auditiva doble; pausas activas cada 2 horas..." 
                />
                <span className="text-[11px] text-[var(--color-text-muted)] block">
                  El Servicio de Higiene y Seguridad debe verificar el estricto cumplimiento de estas limitaciones operativas en la línea de trabajo.
                </span>
              </div>
            )}

            {/* Habilitaciones Clínicas Especiales — Tarjetas neutras técnicas */}
            <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="block font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                  Habilitaciones Clínicas Especiales para Tareas de Alto Riesgo
                </span>
                {(formData.result === 'no_apto' || formData.result === 'no_apto_temporario') && (
                  <span className="font-mono text-[10px] font-bold text-[#DC2626] bg-[#DC2626]/10 border border-[#DC2626]/30 px-2 py-0.5 rounded uppercase">
                    Inhabilitadas por Dictamen NO APTO
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {[
                  { key: 'allowHeight' as const, label: 'Trabajo en Altura (>2m)', icon: <HardHat size={15} />, err: 'Contradicción clínica: Operario NO APTO no puede realizar trabajos en altura.' },
                  { key: 'allowConfined' as const, label: 'Espacios Confinados', icon: <Shield size={15} />, err: 'Contradicción clínica: Operario NO APTO no puede ingresar a espacios confinados.' },
                  { key: 'allowMachinery' as const, label: 'Maquinaria / Clark', icon: <Truck size={15} />, err: 'Contradicción clínica: Operario NO APTO no puede operar autoelevadores ni maquinaria.' },
                  { key: 'allowElectrical' as const, label: 'Riesgo Eléctrico', icon: <Zap size={15} />, err: 'Contradicción clínica: Operario NO APTO no puede intervenir instalaciones con tensión.' },
                  { key: 'allowNightShift' as const, label: 'Turno Nocturno', icon: <Clock size={15} />, err: 'Contradicción clínica: Operario NO APTO no puede habilitarse para turno nocturno.' },
                ].map((h) => {
                  const isNoApto = formData.result === 'no_apto' || formData.result === 'no_apto_temporario';
                  const currentState = normalizeClearanceState(formData[h.key], formData.result);
                  return (
                    <div
                      key={h.key}
                      className={`p-2.5 rounded-md border flex flex-col gap-2 bg-[var(--color-surface)] ${
                        currentState === 'si'
                          ? 'border-[#16A34A]'
                          : currentState === 'no'
                          ? 'border-[#DC2626]'
                          : 'border-[var(--color-border)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={
                            currentState === 'si'
                              ? 'text-[#16A34A]'
                              : currentState === 'no'
                              ? 'text-[#DC2626]'
                              : 'text-[var(--color-text-muted)]'
                          }
                        >
                          {h.icon}
                        </span>
                        <span className="text-xs font-bold text-[var(--color-text)] truncate">{h.label}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'si', label: 'Sí' },
                            { id: 'no', label: 'No' },
                            { id: 'na', label: 'N/A' }
                          ] as const
                        ).map((opt) => {
                          const selected = currentState === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                if (isNoApto && opt.id === 'si') {
                                  toast.error(h.err);
                                  return;
                                }
                                setFormData((prev) => ({ ...prev, [h.key]: opt.id }));
                              }}
                              style={{ margin: 0, boxShadow: 'none' }}
                              className={`py-1 rounded text-[10px] font-mono font-bold uppercase border cursor-pointer transition-colors ${
                                selected
                                  ? opt.id === 'si'
                                    ? 'bg-[#16A34A] text-white border-[#16A34A]'
                                    : opt.id === 'no'
                                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                                    : 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                                  : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Adjuntar Certificado Médico Escaneado (Foto / Cámara) */}
            <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                  Certificado Médico Original (Clínica / ART)
                </div>
                <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                  Adjuntá una foto del certificado sellado por el médico laboral como respaldo documental.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                  <Camera size={14} className="text-[var(--color-text-muted)]" /> {formData.certificateAttachment ? 'Cambiar Foto' : 'Adjuntar Foto / Escaneo'}
                  <input type="file" accept="image/*" capture="environment" onChange={handleAttachmentUpload} className="hidden" />
                </label>
                {formData.certificateAttachment && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAttachmentPreview(formData.certificateAttachment)}
                      className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Ver
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, certificateAttachment: '' }))}
                      title="Quitar adjunto"
                      className="p-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[#DC2626] hover:border-red-500/40 cursor-pointer transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Observaciones Generales */}
            <div>
              <label className="block font-mono text-[11px] font-bold mb-1.5 text-[var(--color-text-muted)] uppercase tracking-wider">Observaciones Generales y Recomendaciones Clínicas</label>
              <textarea 
                value={formData.notes} 
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })} 
                rows={3} 
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-medium text-sm text-[var(--color-text)]" 
                placeholder="Ej. Se sugiere control oftalmológico anual. Uso de lentes recetados obligatorio durante la jornada laboral..." 
              />
            </div>

            {/* ─── SECCIÓN 4: FIRMAS DIGITALIZADAS Y AUTORIZACIONES ─── */}
            <div className="pt-5 border-t border-[var(--color-border)] space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h4 className="m-0 font-mono font-bold text-xs uppercase text-[var(--color-text)] tracking-wider">
                    Firmas Digitalizadas y Validación Documental
                  </h4>
                  <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                    Si el trabajador no está presente ahora, su recuadro queda en blanco para que firme luego en obra. El Profesional H&amp;S queda firmado digitalmente.
                  </p>
                </div>
              </div>

              {/* Selector de Firmas a Incluir en el Certificado */}
              <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg flex flex-col gap-2.5 items-center justify-center">
                <div className="font-mono text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                  Incluir firmas en el certificado impreso / PDF
                </div>
                <div className="flex gap-2 flex-wrap justify-center">
                  {[
                    { id: 'operator', label: 'Trabajador (Opcional en obra)' },
                    { id: 'supervisor', label: 'Médico Evaluador Laboral' },
                    { id: 'professional', label: 'Profesional H&S (Digitalizada)' }
                  ].map((sig) => {
                    const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                    return (
                      <label
                        key={sig.id}
                        className={`flex items-center gap-2 cursor-pointer select-none px-3 py-1.5 rounded-md font-semibold text-xs transition-colors whitespace-nowrap border ${
                          isChecked
                            ? 'bg-[var(--color-surface)] border-[#16A34A] text-[var(--color-text)]'
                            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => setShowSignatures((s) => ({ ...s, [sig.id]: e.target.checked }))}
                          className="hidden"
                        />
                        <div
                          className={`w-4 h-4 rounded-sm flex items-center justify-center border transition-colors ${
                            isChecked ? 'border-[#16A34A] bg-[#16A34A]' : 'border-[var(--color-border)] bg-transparent'
                          }`}
                        >
                          {isChecked && <CheckCircle2 size={11} color="white" />}
                        </div>
                        {sig.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Vista Previa Visual en Vivo de los Recuadros de Firma en el Contenido */}
              <div className="bg-white rounded-lg p-4 border border-[var(--color-border)]">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center mb-1">
                  Vista previa de firmas en el documento
                </div>
                <PdfSignatures
                  data={{
                    ...formData,
                    showSignatures,
                    operatorSignature: formData.operatorSignature || null,
                    supervisorSignature: formData.supervisorSignature || null,
                    professionalSignature: formData.professionalSignature || professional.signature || null,
                    professionalStamp: formData.professionalStamp || professional.stamp || null
                  }}
                  box1={showSignatures.operator ? {
                    title: 'TRABAJADOR / OPERARIO EVALUADO',
                    subtitle: (formData.workerName || 'FIRMA DEL TRABAJADOR').toUpperCase(),
                    signatureUrl: formData.operatorSignature || null,
                    isProfessional: false
                  } : null}
                  box2={showSignatures.supervisor ? {
                    title: 'MÉDICO EVALUADOR LABORAL',
                    subtitle: (formData.doctor || 'FIRMA Y SELLO MÉDICO').toUpperCase(),
                    signatureUrl: formData.supervisorSignature || null,
                    license: formData.doctorLicense || null,
                    isProfessional: false
                  } : null}
                  box3={showSignatures.professional ? {
                    title: (formData.professionalTitle || professional.title || 'PROFESIONAL HIGIENE Y SEGURIDAD').toUpperCase(),
                    subtitle: (formData.professionalName || professional.name || 'PROFESIONAL').toUpperCase(),
                    signatureUrl: formData.professionalSignature || professional.signature || null,
                    stampUrl: formData.professionalStamp || professional.stamp || null,
                    isProfessional: true,
                    license: formData.professionalLicense || professional.license || null,
                    profession: formData.professionalTitle || professional.title || null
                  } : null}
                />
              </div>

              {/* Paneles Interactivos de Firma Digital en Pantalla */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                {showSignatures.operator && (
                  <div className="p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                      initialImage={formData.operatorSignature}
                      label="Firma del Trabajador (Opcional — en blanco si firma en obra)"
                    />
                  </div>
                )}

                {showSignatures.supervisor && (
                  <div className="p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, supervisorSignature: sig || '' }))}
                      initialImage={formData.supervisorSignature}
                      label="Firma del Médico Laboral (Opcional)"
                    />
                  </div>
                )}

                {showSignatures.professional && (
                  <div className="p-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, professionalSignature: sig || '' }))}
                      initialImage={formData.professionalSignature || professional.signature || ''}
                      label={`Firma Profesional H&S (${formData.professionalName || professional.name || 'Actuante'})`}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Form Actions — 1 solo CTA sólido principal + secundarios sobrios */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-5 border-t border-[var(--color-border)]">
              <button 
                type="button"
                onClick={() => { setShowForm(false); resetForm(); }} 
                className="px-4 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
                <ArrowLeft size={15} /> Cancelar
              </button>
              <button
                type="button"
                onClick={() => setPreviewItem({
                  ...formData,
                  id: formData.id || `MED-${Date.now()}`,
                  professionalSignature: formData.professionalSignature || professional.signature || '',
                  professionalStamp: formData.professionalStamp || professional.stamp || '',
                  professionalName: formData.professionalName || professional.name || '',
                  professionalLicense: formData.professionalLicense || professional.license || '',
                  professionalTitle: formData.professionalTitle || professional.title || '',
                  showSignatures
                })}
                className="px-4 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Printer size={15} className="text-[var(--color-text-muted)]" /> Vista Previa / Imprimir A4
              </button>
              <button 
                type="button"
                onClick={handleSave} 
                style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
                className="px-5 py-2 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-95 transition-all">
                <CheckCircle2 size={15} />
                <span>{formData.id ? 'Actualizar Examen' : 'Guardar Examen'}</span>
              </button>
            </div>
          </div>
        ) : (

          /* Table & Search History Section */
          <div className="mt-5 space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Input de Búsqueda */}
              <div className="relative flex-1 max-w-md">
                <Search 
                  size={15} 
                  className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2" 
                />
                <input 
                  type="text" 
                  placeholder="Buscar trabajador, DNI o empresa..." 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                  style={{ paddingLeft: '2.2rem', marginBottom: 0 }}
                  className="w-full py-2 pr-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[#F59E0B] outline-none transition-colors" 
                />
              </div>

              {/* Acciones secundarias sobrias */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfidentialMode(v => !v)}
                  title="Ocultar preexistencias y diagnósticos sensibles (Ley 26.529)"
                  className={`px-3 py-2 rounded-md border text-xs font-semibold cursor-pointer inline-flex items-center gap-2 transition-colors bg-[var(--color-surface)] text-[var(--color-text)] ${
                    confidentialMode
                      ? 'border-[#F59E0B]'
                      : 'border-[var(--color-border)] hover:border-[var(--color-border-hover)]'
                  }`}
                >
                  {confidentialMode ? <EyeOff size={14} className="text-[#D97706] dark:text-[#F59E0B]" /> : <Eye size={14} className="text-[var(--color-text-muted)]" />}
                  <span>Confidencial</span>
                  <span
                    className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                      confidentialMode ? 'bg-[#F59E0B]' : 'bg-[var(--color-border)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                        confidentialMode ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!filtered.length) {
                      toast.error('No hay exámenes para exportar.');
                      return;
                    }
                    exportMedicalAptitudesExcel(filtered, activeCompany?.name || 'Empresa', confidentialMode)
                      .then(() => toast.success('Excel de aptitudes médicas descargado'))
                      .catch(() => toast.error('Error al exportar Excel'));
                  }}
                  className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download size={14} className="text-[var(--color-text-muted)]" />
                  <span>Excel</span>
                </button>

                <button 
                  type="button"
                  onClick={exportToCsv}
                  className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <FileSpreadsheet size={14} className="text-[var(--color-text-muted)]" />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
              {[
                { id: 'all', label: `Todos (${metrics.total})` },
                { id: 'valid', label: `Aptos (${metrics.valid})` },
                { id: 'expiring', label: `Por Vencer (${metrics.expiring})` },
                { id: 'preexistencia', label: `Observación (${metrics.preexistencia})` },
                { id: 'expired', label: `Vencidos (${metrics.expired})` },
                { id: 'no_apto', label: `No Aptos (${metrics.noApto})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as any)}
                  style={statusFilter === tab.id ? { background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' } : undefined}
                  className={`px-3 py-1.5 rounded-md border font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    statusFilter === tab.id
                      ? ''
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)] hover:border-[var(--color-border-hover)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Vista Móvil en Tarjetas vs DataTable Desktop */}
            {isMobile ? (
              <div className="space-y-2.5">
                {filtered.length === 0 ? (
                  <div className="p-8 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-center text-xs font-semibold text-[var(--color-text-muted)]">
                    No hay registros médicos cargados para este filtro.
                  </div>
                ) : (
                  filtered.map((item) => {
                    const cat = getMedicalStatusCategory(item);
                    const days = getMedicalDaysRemaining(item.expirationDate);
                    return (
                      <div key={item.id} className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="m-0 text-sm font-bold text-[var(--color-text)] truncate">{item.workerName}</h3>
                            <p className="m-0 text-xs text-[var(--color-text-muted)]">
                              <span className="font-mono font-semibold">DNI {item.dni}</span>{item.jobTitle ? ` · ${item.jobTitle}` : ''}
                            </p>
                          </div>
                          <div className="shrink-0">{getResultBadge(item.result, item.expirationDate)}</div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--color-text-muted)] bg-[var(--color-background)] p-2 rounded-md border border-[var(--color-border)]">
                          <span>Examen: <strong className="text-[var(--color-text)]">{item.examDate}</strong></span>
                          <span className={days !== null && days < 0 ? 'text-[#DC2626] font-bold' : days !== null && days <= 30 ? 'text-[#D97706] dark:text-[#F59E0B] font-bold' : 'font-semibold text-[var(--color-text)]'}>
                            Vence: {item.expirationDate || '—'}
                          </span>
                        </div>

                        {(item.restricciones || item.preexistencias) && (
                          <div className="text-[11px] space-y-0.5">
                            {item.restricciones && <div className="text-[#D97706] dark:text-[#F59E0B] font-medium">Restricciones: {item.restricciones}</div>}
                            {item.preexistencias && (
                              <div className="text-[var(--color-text-muted)] inline-flex items-center gap-1">
                                {confidentialMode ? (
                                  <>
                                    <Lock size={11} className="shrink-0" />
                                    <span>Preexistencia registrada (oculta por Ley 26.529)</span>
                                  </>
                                ) : (
                                  <span>Preexistencias: {item.preexistencias}</span>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-end pt-2 border-t border-[var(--color-border)]">
                          <TableActions
                            actions={[
                              {
                                id: 'renew',
                                label: 'Renovar examen',
                                icon: <RefreshCw size={15} />,
                                highlight: true,
                                hidden: !(cat === 'expired' || cat === 'expiring'),
                                onClick: () => handleRenew(item),
                              },
                              {
                                id: 'preview',
                                label: 'Vista previa e impresión A4',
                                icon: <Eye size={15} />,
                                onClick: () => setPreviewItem(item),
                              },
                              {
                                id: 'pdf',
                                label: 'Descargar / Compartir PDF',
                                icon: <FileText size={15} />,
                                onClick: () => setShareItem(item),
                              },
                              {
                                id: 'qr',
                                label: 'Código QR',
                                icon: <QrCode size={15} />,
                                onClick: () => setQrModal(item),
                              },
                              {
                                id: 'edit',
                                label: 'Editar examen',
                                icon: <Pencil size={15} />,
                                onClick: () => {
                                  setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
                                  setFormData({
                                    ...item,
                                    cuitEmpresa: item.cuitEmpresa || '',
                                    artNombre: item.artNombre || '',
                                    doctorLicense: item.doctorLicense || '',
                                    preexistencias: item.preexistencias || '',
                                    restricciones: item.restricciones || '',
                                    notes: item.notes || '',
                                    allowHeight: normalizeClearanceState(item.allowHeight, item.result),
                    allowConfined: normalizeClearanceState(item.allowConfined, item.result),
                    allowMachinery: normalizeClearanceState(item.allowMachinery, item.result),
                    allowElectrical: normalizeClearanceState(item.allowElectrical, item.result),
                    allowNightShift: normalizeClearanceState(item.allowNightShift, item.result),
                                    estudiosRealizados: item.estudiosRealizados || [],
                                    certificateAttachment: item.certificateAttachment || '',
                                    operatorSignature: item.operatorSignature || '',
                                    supervisorSignature: item.supervisorSignature || '',
                                    professionalSignature: item.professionalSignature || professional.signature || '',
                                    professionalStamp: item.professionalStamp || professional.stamp || '',
                                    professionalName: item.professionalName || professional.name || '',
                                    professionalLicense: item.professionalLicense || professional.license || '',
                                    professionalTitle: item.professionalTitle || professional.title || ''
                                  });
                                  setShowForm(true);
                                },
                              },
                              {
                                id: 'delete',
                                label: 'Eliminar registro',
                                icon: <Trash2 size={15} />,
                                danger: true,
                                onClick: () => handleDelete(item.id),
                              },
                            ]}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <DataTable
                data={filtered}
                columns={columns}
                hideHeader={true}
                emptyMessage="No hay registros médicos cargados."
                emptyIcon={<HeartPulse size={44} />} 
              />
            )}
          </div>
        )}

        {/* QR Modal */}
        {qrModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4">
            <div className="bg-[var(--color-surface)] rounded-lg p-6 max-w-sm w-full text-center relative border border-[var(--color-border)] space-y-4">
              <button 
                type="button"
                onClick={() => setQrModal(null)} 
                aria-label="Cerrar"
                className="absolute top-3.5 right-3.5 p-1 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                <X size={18} />
              </button>

              <div className="w-11 h-11 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] flex items-center justify-center mx-auto">
                <QrCode size={22} />
              </div>

              <div>
                <h3 className="text-base font-extrabold text-[var(--color-text)] m-0">Credencial del Trabajador</h3>
                <p className="text-[var(--color-text-muted)] text-xs mt-1 m-0">
                  {qrModal.workerName} · <span className="font-mono">DNI {qrModal.dni}</span>
                </p>
              </div>
              
              <div className="bg-white p-4 rounded-md inline-block border border-[var(--color-border)]">
                <QRCodeSVG value={`${window.location.origin}/worker-portal/${qrModal.dni}`} size={180} />
              </div>

              <p className="text-xs text-[var(--color-text-muted)] m-0">
                Escaneá este código QR para verificar la habilitación clínica y capacitaciones en tiempo real.
              </p>

              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={() => { setQrModal(null); navigate(`/worker-portal/${qrModal.dni}`); }} 
                  style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
                  className="flex-1 py-2 px-3 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5 hover:brightness-95 transition-all">
                  <ExternalLink size={14} /> Abrir Portal
                </button>
                <button 
                  type="button"
                  onClick={() => setQrModal(null)} 
                  className="py-2 px-4 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer hover:border-[var(--color-border-hover)] transition-colors">
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Vista Previa A4 e Impresión Directa */}
        {previewItem && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-black/75 no-print">
            <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] select-none">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-[var(--color-background)] border border-[var(--color-border)] text-[#F59E0B] rounded-md shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-[var(--color-text)] leading-tight m-0 truncate">
                      Vista Previa de Impresión A4
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 truncate">
                      Certificado de Aptitud Médica · {previewItem.workerName || 'Trabajador'} (DNI: {previewItem.dni || '-'})
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfidentialMode((v) => !v)}
                    className={`px-2.5 py-2 rounded-md border text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                      confidentialMode
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
                        : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                    }`}
                    title="Ocultar o mostrar diagnósticos y preexistencias (Ley 26.529)"
                  >
                    <Lock size={13} />
                    <span className="hidden sm:inline">{confidentialMode ? 'Confidencial' : 'Completo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const toastId = toast.loading('Generando PDF A4...');
                      try {
                        const safeName = (previewItem.workerName || 'Trabajador').replace(/[^\w\-]+/g, '_');
                        const fileName = `Aptitud_Medica_${safeName}.pdf`;
                        const blob = await generatePdfBlob('pdf-modal-preview-medical', false);
                        await deliverPdfBlob(blob, fileName, {
                          title: `Certificado de Aptitud Médica – ${previewItem.workerName || ''}`,
                        });
                        toast.success('PDF listo', { id: toastId });
                      } catch (err) {
                        console.error('[MedicalAptitudes] Error generando PDF:', err);
                        toast.error('No se pudo generar el PDF. Probá con Imprimir.', { id: toastId });
                      }
                    }}
                    className="px-3 py-2 rounded-md border border-indigo-500 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 transition-all"
                  >
                    <Download size={14} /> Descargar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => printElementAsDocument('pdf-modal-preview-medical', `Aptitud_Medica_${previewItem.workerName || 'Trabajador'}`)}
                    style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
                    className="px-3.5 py-2 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-95 transition-all"
                  >
                    <Printer size={14} /> Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="p-2 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md transition-colors cursor-pointer bg-transparent border border-transparent hover:border-[var(--color-border)]"
                    title="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2.5 sm:p-6 bg-[var(--color-background)]">
                <div className="mx-auto w-full max-w-[210mm] h-fit bg-white rounded-md border border-[var(--color-border)] shadow-md">
                  <MedicalPdfGenerator
                    medicalData={previewItem}
                    confidentialMode={confidentialMode}
                    pdfElementId="pdf-modal-preview-medical"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Share & PDF Modal */}
        {shareItem && (
          <ShareModal
            isOpen={!!shareItem}
            open={!!shareItem}
            onClose={() => setShareItem(null)}
            title={`Aptitud Médica – ${shareItem.workerName}`}
            rawMessage={buildMedicalShareMessage(shareItem)}
            text={buildMedicalShareMessage(shareItem)}
            elementIdToPrint="pdf-content"
            fileName={`Aptitud_Medica_${(shareItem.workerName || 'Trabajador').replace(/\s+/g, '_')}_DNI_${shareItem.dni}.pdf`}
          />
        )}

        <div className="ats-pdf-offscreen" style={{ position: 'absolute', left: '-9999px', top: '-9999px' }} aria-hidden="true">
          <MedicalPdfGenerator medicalData={shareItem} confidentialMode={confidentialMode} pdfElementId="pdf-content" />
        </div>

        {/* Modal de Vista Previa de Certificado Escaneado */}
        {attachmentPreview && (
          <div
            onClick={() => setAttachmentPreview(null)}
            className="fixed inset-0 z-[10000] bg-black/75 flex items-center justify-center p-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="relative max-w-2xl w-full bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--color-border)]">
                <h3 className="m-0 text-sm font-extrabold text-[var(--color-text)]">Certificado Médico Adjunto</h3>
                <button type="button" onClick={() => setAttachmentPreview(null)} aria-label="Cerrar" className="p-1.5 rounded-md bg-transparent border-none text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer">
                  <X size={18} />
                </button>
              </div>
              <img src={attachmentPreview} alt="Certificado médico" className="w-full max-h-[75dvh] object-contain rounded-md border border-[var(--color-border)]" />
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={confirmDelete.open}
          title="Eliminar examen médico"
          message="¿Está seguro de eliminar este registro de aptitud médica? Esta acción no se puede deshacer."
          onConfirm={executeDelete}
          onClose={() => setConfirmDelete({ open: false })}
        />

      </div>
    </AnimatedPage>
  );
}