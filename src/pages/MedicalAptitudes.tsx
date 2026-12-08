import React, { useState, useEffect, useMemo } from 'react';
import { 
  Shield, Plus, Search, Calendar, HeartPulse, UserCheck, AlertTriangle, 
  FileText, CheckCircle2, XCircle, QrCode, ExternalLink, Trash2, Filter, 
  Building2, User, HardHat, FileSpreadsheet, Sparkles, Zap, Truck, ArrowUpRight, ArrowLeft, X,
  Download, Clock, AlertOctagon, Info, Pencil, Printer, Eye, EyeOff, RefreshCw, Camera, Moon, Paperclip
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import PremiumHeader from '../components/PremiumHeader';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import toast from 'react-hot-toast';
import { QRCodeSVG } from 'qrcode.react';
import ShareModal from '../components/ShareModal';
import MedicalPdfGenerator from '../components/MedicalPdfGenerator';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import { printElementAsDocument } from '../utils/pdfHelper';
import type { MedicalRecord, MedicalExamType, MedicalFitnessVerdict } from '../types/medical';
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
    allowHeight: boolean;
    allowConfined: boolean;
    allowMachinery: boolean;
    allowElectrical: boolean;
    allowNightShift: boolean;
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
    allowHeight: false,
    allowConfined: false,
    allowMachinery: false,
    allowElectrical: false,
    allowNightShift: false,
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
      allowHeight: Boolean(item.allowHeight),
      allowConfined: Boolean(item.allowConfined),
      allowMachinery: Boolean(item.allowMachinery),
      allowElectrical: Boolean(item.allowElectrical),
      allowNightShift: Boolean(item.allowNightShift),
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
    if ((formData.result === 'no_apto' || formData.result === 'no_apto_temporario') && 
        (formData.allowHeight || formData.allowConfined || formData.allowMachinery || formData.allowElectrical)) {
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
      allowHeight: false,
      allowConfined: false,
      allowMachinery: false,
      allowElectrical: false,
      allowNightShift: false,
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
    if (!exams.length) {
      toast.error('No hay exámenes registrados para exportar.');
      return;
    }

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
      'Dictamen Clínico',
      'Vigencia',
      'Habilitado Altura (>2m)',
      'Habilitado Espacio Confinado',
      'Habilitado Autoelevador/Clark',
      'Habilitado Riesgo Eléctrico',
      'Preexistencias',
      'Restricciones Operativas',
      'Clínica / Centro Evaluador',
      'Médico Evaluador',
      'Matrícula Médico',
      'Observaciones'
    ];

    const rows = exams.map(e => {
      const isExp = e.expirationDate && new Date(e.expirationDate) < new Date();
      const tipoLabel = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.examTypesMap[e.examType as MedicalExamType] || e.examType || '';
      const verdictLabel = OFFICIAL_MEDICAL_APTITUDE_REGULATORY_CRITERIA.verdictsMap[e.result as MedicalFitnessVerdict] || e.result || '';
      const vigenciaLabel = isExp ? 'VENCIDO' : 'VIGENTE';

      return [
        `"${e.id || ''}"`,
        `"${e.dni || ''}"`,
        `"${(e.workerName || '').replace(/"/g, '""')}"`,
        `"${(e.jobTitle || '').replace(/"/g, '""')}"`,
        `"${(e.company || '').replace(/"/g, '""')}"`,
        `"${e.cuitEmpresa || ''}"`,
        `"${(e.artNombre || '').replace(/"/g, '""')}"`,
        `"${tipoLabel.replace(/"/g, '""')}"`,
        `"${e.examDate || ''}"`,
        `"${e.expirationDate || ''}"`,
        `"${verdictLabel.replace(/"/g, '""')}"`,
        `"${vigenciaLabel}"`,
        `"${e.allowHeight ? 'SÍ' : 'NO'}"`,
        `"${e.allowConfined ? 'SÍ' : 'NO'}"`,
        `"${e.allowMachinery ? 'SÍ' : 'NO'}"`,
        `"${e.allowElectrical ? 'SÍ' : 'NO'}"`,
        `"${(e.preexistencias || '').replace(/"/g, '""')}"`,
        `"${(e.restricciones || '').replace(/"/g, '""')}"`,
        `"${(e.clinic || '').replace(/"/g, '""')}"`,
        `"${(e.doctor || '').replace(/"/g, '""')}"`,
        `"${e.doctorLicense || ''}"`,
        `"${(e.notes || '').replace(/"/g, '""')}"`
      ].join(';');
    });

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Aptitudes_Medicas_Res_SRT_37_10_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Padrón de aptitudes médicas exportado en CSV.');
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'examDate',
      render: (item: any) => (
        <span className="text-slate-900 dark:text-slate-100 font-black text-xs block whitespace-nowrap">
          {new Date(item.examDate).toLocaleDateString('es-AR')}
        </span>
      )
    },
    {
      header: 'Trabajador',
      accessor: 'workerName',
      render: (item: any) => (
        <div>
          <div className="text-slate-900 dark:text-white font-black text-sm leading-tight">{item.workerName}</div>
          <div className="text-slate-700 dark:text-slate-300 font-bold text-xs mt-0.5">
            DNI: {item.dni} {item.jobTitle ? `• ${item.jobTitle}` : ''}
          </div>
          {item.company && (
            <div className="text-slate-500 dark:text-slate-400 text-[11px] font-semibold mt-0.5">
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
            <span className="text-slate-800 dark:text-slate-200 font-extrabold text-xs block">
              {label}
            </span>
            {item.estudiosRealizados && item.estudiosRealizados.length > 0 && (
              <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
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
            <div className="text-[11px] text-orange-700 dark:text-orange-300 mt-1 max-w-[200px] truncate font-semibold" title={item.restricciones}>
              Restric: {item.restricciones}
            </div>
          )}
          {item.preexistencias && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[200px] truncate" title={confidentialMode ? 'Oculto por Modo Confidencial (Ley 26.529)' : item.preexistencias}>
              {confidentialMode ? '🔒 Preexistencia (Confidencial)' : `Preex: ${item.preexistencias}`}
            </div>
          )}
        </div>
      )
    },
    {
      header: 'Habilitaciones Especiales',
      accessor: 'clearances',
      render: (item: any) => {
        const hasAny = item.allowHeight || item.allowConfined || item.allowMachinery || item.allowElectrical || item.allowNightShift;
        if (!hasAny) {
          return <span className="text-slate-400 text-[11px] italic">Sin habilitaciones críticas</span>;
        }
        return (
          <div className="flex gap-1 flex-wrap max-w-[220px]">
            {item.allowHeight && (
              <span className="bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                🏗️ Altura
              </span>
            )}
            {item.allowConfined && (
              <span className="bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                🛡️ Confinados
              </span>
            )}
            {item.allowMachinery && (
              <span className="bg-orange-50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30 px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                🚜 Clark
              </span>
            )}
            {item.allowElectrical && (
              <span className="bg-purple-50 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30 px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                ⚡ Eléctrico
              </span>
            )}
            {item.allowNightShift && (
              <span className="bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 px-1.5 py-0.5 rounded text-[10px] font-extrabold">
                🌙 Nocturno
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
        if (!item.expirationDate) return <span className="text-slate-400 text-xs">-</span>;
        const days = getMedicalDaysRemaining(item.expirationDate);
        const isExpired = days !== null && days < 0;
        const isExpiring = days !== null && days >= 0 && days <= 30;
        return (
          <span className={`font-black text-xs whitespace-nowrap ${isExpired ? 'text-red-600 dark:text-red-400' : isExpiring ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'}`}>
            {new Date(item.expirationDate).toLocaleDateString('es-AR')}
            {isExpired ? ' (Vencido)' : isExpiring ? ` (${days}d)` : ''}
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
          <div className="flex items-center gap-1.5 flex-wrap">
            {(cat === 'expired' || cat === 'expiring') && (
              <button
                onClick={() => handleRenew(item)}
                title="Renovar examen conservando historial previo"
                className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <RefreshCw size={12} /> Renovar
              </button>
            )}
            {item.certificateAttachment && (
              <button
                onClick={() => setAttachmentPreview(item.certificateAttachment)}
                title="Ver certificado médico escaneado"
                className="px-2 py-1 rounded-md bg-slate-700 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
              >
                <Paperclip size={12} /> Adj.
              </button>
            )}
            <button
              onClick={() => setPreviewItem(item)}
              title="Vista Previa e Impresión A4"
              className="px-2 py-1 rounded-md bg-sky-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Eye size={12} /> Previa
            </button>
            <button
              onClick={() => setShareItem(item)}
              title="Ver / Compartir PDF"
              className="px-2 py-1 rounded-md bg-teal-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <FileText size={12} /> PDF
            </button>
            <button
              onClick={() => {
                setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
                setFormData({
                  ...item,
                  allowNightShift: Boolean(item.allowNightShift),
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
              }}
              className="px-2 py-1 rounded-md bg-amber-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Pencil size={12} /> Editar
            </button>
            <button
              onClick={() => setQrModal(item)}
              className="px-2 py-1 rounded-md bg-blue-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <QrCode size={12} /> QR
            </button>
            <button
              onClick={() => handleDelete(item.id)}
              title="Eliminar registro"
              className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-extrabold border-none cursor-pointer inline-flex items-center gap-1"
            >
              <Trash2 size={12} />
            </button>
          </div>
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
        <PremiumHeader
          title="Aptitudes Médicas"
          subtitle="Gestión de exámenes preocupacionales, periódicos y vencimientos clínicos"
          icon={<HeartPulse size={36} color="#ffffff" />} 
        />

        {/* Top Summary Cards (KPIs) */}
        {!showForm && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
            <div 
              onClick={() => setStatusFilter('all')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'all' 
                  ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-blue-400'
              }`}>
              <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">Total</span>
                <HeartPulse size={18} />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.total}</div>
              <span className="text-[11px] text-slate-500">Exámenes cargados</span>
            </div>

            <div 
              onClick={() => setStatusFilter('valid')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'valid' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
              }`}>
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">Aptos Vigentes</span>
                <CheckCircle2 size={18} />
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{metrics.valid}</div>
              <span className="text-[11px] text-slate-500">Personal habilitado</span>
            </div>

            <div 
              onClick={() => setStatusFilter('expiring')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'expiring' 
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
              }`}>
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">Por Vencer (≤30d)</span>
                <Clock size={18} />
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{metrics.expiring}</div>
              <span className="text-[11px] text-slate-500">Programar turno</span>
            </div>

            <div 
              onClick={() => setStatusFilter('preexistencia')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'preexistencia' 
                  ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-orange-400'
              }`}>
              <div className="flex items-center justify-between text-orange-600 dark:text-orange-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">Con Observación</span>
                <AlertTriangle size={18} />
              </div>
              <div className="text-2xl font-black text-orange-600 dark:text-orange-400">{metrics.preexistencia}</div>
              <span className="text-[11px] text-slate-500">Preex. / Restricciones</span>
            </div>

            <div 
              onClick={() => setStatusFilter('expired')}
              className={`col-span-2 md:col-span-1 p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'expired' || statusFilter === 'no_apto'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
              }`}>
              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider">Vencidos / No Aptos</span>
                <XCircle size={18} />
              </div>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{metrics.expired + metrics.noApto}</div>
              <span className="text-[11px] text-slate-500">Requiere acción</span>
            </div>
          </div>
        )}

        {/* Form View */}
        {showForm ? (
          <div className="glass-card p-6 sm:p-8 mt-6 rounded-3xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-700 flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setShowForm(false)} 
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer mr-1"
                  title="Volver al Historial">
                  <ArrowLeft size={20} />
                </button>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                  <FileText size={22} />
                </div>
                <div>
                  <h2 className="m-0 text-xl font-extrabold text-slate-900 dark:text-white">
                    {formData.id ? 'Editar Examen Médico' : 'Nuevo Registro de Examen Médico'}
                  </h2>
                  <p className="m-0 text-xs text-slate-500 dark:text-slate-400 font-medium">Complete los datos clínicos del trabajador</p>
                </div>
              </div>

              {/* Autocomplete Selector from Legajos / Alcoholemia */}
              {legajos.length > 0 && !formData.id && (
                <div className="w-full sm:w-auto">
                  <select 
                    onChange={(e) => handleSelectWorkerFromLegajo(e.target.value)}
                    className="w-full sm:w-auto p-2 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none cursor-pointer">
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
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 space-y-2">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-xs uppercase tracking-wider">
                      <AlertOctagon size={16} /> Auditoría Regulatoria Res. S.R.T. N° 37/2010
                    </div>
                    <ul className="m-0 pl-4 space-y-1 text-xs text-amber-900 dark:text-amber-200 font-semibold list-disc">
                      {comp.alerts.map((alert, idx) => (
                        <li key={idx}>{alert}</li>
                      ))}
                    </ul>
                  </div>
                );
              }
              return (
                <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
                  <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  <span>Aptitud clínica y vigencia conforme a los requerimientos de la Res. S.R.T. N° 37/2010 y Ley N° 19.587.</span>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Nombre del Trabajador *</label>
                <input 
                  type="text" 
                  value={formData.workerName} 
                  onChange={(e) => setFormData({ ...formData, workerName: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. Juan Pérez" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">DNI / CUIL *</label>
                <input 
                  type="text" 
                  value={formData.dni} 
                  onChange={(e) => setFormData({ ...formData, dni: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Sin puntos ni guiones (o XX-XXXXXXXX-X)" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Puesto / Tarea *</label>
                <input 
                  type="text" 
                  value={formData.jobTitle} 
                  onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. Operador de Montacargas, Soldador..." 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Razón Social Empleador</label>
                <input 
                  type="text" 
                  value={formData.company} 
                  onChange={(e) => setFormData({ ...formData, company: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. Logística Industrial S.A." 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">CUIT Empresa</label>
                <input 
                  type="text" 
                  value={formData.cuitEmpresa} 
                  onChange={(e) => setFormData({ ...formData, cuitEmpresa: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. 30-71234567-9" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Aseguradora de Riesgos (A.R.T.)</label>
                <input 
                  type="text" 
                  value={formData.artNombre} 
                  onChange={(e) => setFormData({ ...formData, artNombre: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. La Segunda ART, Prevención ART..." 
                />
              </div>

              {/* 🏥 Matriz Res. SRT 37/10 Interactiva - Exámenes Sugeridos + Batería Realizada */}
              <div className="col-span-full p-4 rounded-2xl bg-gradient-to-r from-blue-900/10 to-indigo-900/10 border border-blue-500/20 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-black text-xs text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                    Guía Interactiva Res. SRT 37/10 — Presets por Riesgo (clic para autocompletar estudios)
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'altura', label: '🏗️ Altura (>2m)', studies: ['Electroencefalograma (EEG)', 'Electrocardiograma (ECG)', 'Audiometría Tonal', 'Agudeza y Campo Visual', 'Laboratorio Completo'], flag: 'allowHeight' },
                    { id: 'chofer', label: '🚚 Chofer / Flota', studies: ['Psicotécnico', 'Electroencefalograma (EEG)', 'Agudeza y Campo Visual', 'Audiometría Tonal', 'Electrocardiograma (ECG)'], flag: 'allowMachinery' },
                    { id: 'electricista', label: '⚡ Riesgo Eléctrico', studies: ['Electrocardiograma (ECG)', 'Electroencefalograma (EEG)', 'Laboratorio Completo', 'Psicotécnico'], flag: 'allowElectrical' },
                    { id: 'clarkista', label: '🚜 Autoelevador', studies: ['Psicotécnico', 'Agudeza y Campo Visual', 'Audiometría Tonal'], flag: 'allowMachinery' },
                    { id: 'ruido', label: '🎧 Ruido > 85 dBA', studies: ['Audiometría Tonal'], flag: null }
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
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-200 shadow-xs cursor-pointer transition-colors"
                      title={puesto.studies.join(', ')}>
                      + {puesto.label}
                    </button>
                  ))}
                </div>

                {/* Sugerencia automática desde RAR (Res. SRT 37/10) */}
                {rarSuggestion.agents.length > 0 && (
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong className="text-indigo-700 dark:text-indigo-300">🔗 Detectado en RAR para este DNI:</strong>{' '}
                      <span className="text-slate-700 dark:text-slate-300">{rarSuggestion.agents.slice(0, 3).join(', ')}</span>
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
                        className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-extrabold border-none cursor-pointer"
                      >
                        + Aplicar estudios ESOP ({rarSuggestion.studies.length})
                      </button>
                    )}
                  </div>
                )}

                {/* Batería de Estudios Realizados (multi-selección) */}
                <div className="pt-2 border-t border-blue-500/15">
                  <div className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300 uppercase mb-2">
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
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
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
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Tipo de Examen (Res. SRT 37/10)</label>
                <select 
                  value={formData.examType} 
                  onChange={(e) => setFormData({ ...formData, examType: e.target.value as MedicalExamType })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white cursor-pointer">
                  <option value="preocupacional">Preocupacional o de Ingreso (Art. 2°)</option>
                  <option value="periodico">Periódico de Salud Ocupacional (Art. 3°)</option>
                  <option value="transferencia">Previo a Transferencia de Tareas (Art. 4°)</option>
                  <option value="ausencia_prolongada">Posterior a Ausencia Prolongada (Art. 5°)</option>
                  <option value="egreso">De Egreso o Cese Laboral (Art. 6°)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Dictamen Clínico (Res. SRT 37/10)</label>
                <select 
                  value={formData.result} 
                  onChange={(e) => {
                    const nextResult = e.target.value as MedicalFitnessVerdict;
                    setFormData(prev => {
                      // Si pasa a no apto, deshabilitamos tareas críticas automáticamente
                      const isNoApto = nextResult === 'no_apto' || nextResult === 'no_apto_temporario';
                      return {
                        ...prev,
                        result: nextResult,
                        allowHeight: isNoApto ? false : prev.allowHeight,
                        allowConfined: isNoApto ? false : prev.allowConfined,
                        allowMachinery: isNoApto ? false : prev.allowMachinery,
                        allowElectrical: isNoApto ? false : prev.allowElectrical
                      };
                    });
                  }} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-extrabold text-sm cursor-pointer"
                  style={{
                    color: formData.result === 'apto' ? '#10b981' : 
                           formData.result === 'no_apto' ? '#ef4444' : 
                           formData.result === 'no_apto_temporario' ? '#a21caf' : '#f59e0b'
                  }}>
                  <option value="apto">🟢 APTO SIN RESTRICCIONES</option>
                  <option value="apto_con_preexistencias">🟡 APTO CON PREEXISTENCIAS (Art. 2° y 3°)</option>
                  <option value="apto_con_restricciones">🟠 APTO CON RESTRICCIONES (Tareas acotadas)</option>
                  <option value="no_apto_temporario">⏳ NO APTO TEMPORARIO (Tratamiento agudo)</option>
                  <option value="no_apto">🔴 NO APTO (Incompatibilidad laboral)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Fecha del Examen</label>
                <input 
                  type="date" 
                  value={formData.examDate} 
                  onChange={(e) => handleExamDateChange(e.target.value)} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Fecha Vencimiento (1 Año auto)</label>
                <input 
                  type="date" 
                  value={formData.expirationDate} 
                  onChange={(e) => setFormData({ ...formData, expirationDate: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Clínica / Centro Evaluador</label>
                <input 
                  type="text" 
                  value={formData.clinic} 
                  onChange={(e) => setFormData({ ...formData, clinic: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Lugar de realización" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Médico Evaluador Laboral</label>
                <input 
                  type="text" 
                  value={formData.doctor} 
                  onChange={(e) => setFormData({ ...formData, doctor: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Dr. Nombre Apellido" 
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Matrícula Profesional (MN / MP)</label>
                <input 
                  type="text" 
                  value={formData.doctorLicense} 
                  onChange={(e) => setFormData({ ...formData, doctorLicense: e.target.value })} 
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. MN 123456 / MP 9876" 
                />
              </div>
            </div>

            {/* Asiento de Preexistencias (Condicional) */}
            {(formData.result === 'apto_con_preexistencias' || (formData.result as any) === 'preexistencias') && (
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2">
                <label className="block text-xs font-black text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                  ⚠️ Declaración de Preexistencias Clínicas (Obligatorio Res. SRT 37/10 Art. 2° y 3°)
                </label>
                <textarea 
                  value={formData.preexistencias} 
                  onChange={(e) => setFormData({ ...formData, preexistencias: e.target.value })} 
                  rows={2} 
                  className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 focus:border-amber-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Detallar patologías preexistentes, secuelas quirúrgicas, cicatrices, prótesis o alteraciones congénitas asentadas para deslinde legal..." 
                />
                <span className="text-[11px] text-amber-700 dark:text-amber-400 font-medium block">
                  Nota legal: Las preexistencias no impiden la contratación pero eximen a la ART y al empleador de contingencias incapacitantes preconstituidas.
                </span>
              </div>
            )}

            {/* Asiento de Restricciones Operativas (Condicional) */}
            {formData.result === 'apto_con_restricciones' && (
              <div className="p-4 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-300 dark:border-orange-700 space-y-2">
                <label className="block text-xs font-black text-orange-800 dark:text-orange-300 uppercase tracking-wider">
                  ⚠️ Detalle de Restricciones Operativas en Puesto de Trabajo
                </label>
                <textarea 
                  value={formData.restricciones} 
                  onChange={(e) => setFormData({ ...formData, restricciones: e.target.value })} 
                  rows={2} 
                  className="w-full p-3 rounded-xl bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-700 focus:border-orange-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                  placeholder="Ej. Prohibido levantar cargas superiores a 10 kg; uso obligatorio de protección auditiva doble; pausas activas cada 2 horas..." 
                />
                <span className="text-[11px] text-orange-700 dark:text-orange-400 font-medium block">
                  El Servicio de Higiene y Seguridad debe verificar el estricto cumplimiento de estas limitaciones operativas en la línea de trabajo.
                </span>
              </div>
            )}

            {/* Rediseño de Habilitaciones Clínicas Especiales con tarjetas activas redondeadas e iconos */}
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Habilitaciones Clínicas Especiales para Tareas de Alto Riesgo
                </span>
                {(formData.result === 'no_apto' || formData.result === 'no_apto_temporario') && (
                  <span className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded-md">
                    ⛔ Inhabilitadas por Dictamen NO APTO
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                
                {/* Altura */}
                <div 
                  onClick={() => {
                    if (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') {
                      toast.error('Contradicción clínica: Operario calificado como NO APTO no puede realizar trabajos en altura.');
                      return;
                    }
                    setFormData(prev => ({ ...prev, allowHeight: !prev.allowHeight }));
                  }}
                  style={{
                    backgroundColor: formData.allowHeight ? '#dcfce7' : '#fff5f5',
                    border: formData.allowHeight ? '2px solid #16a34a' : '1px solid #fca5a5',
                    color: formData.allowHeight ? '#15803d' : '#991b1b',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                    opacity: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 0.6 : 1
                  }}>
                  <div className="flex items-center gap-2.5">
                    <ArrowUpRight size={18} style={{ color: formData.allowHeight ? '#16a34a' : '#dc2626' }} />
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>Trabajo en Altura (&gt;2m)</span>
                  </div>
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: formData.allowHeight ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900'
                  }}>
                    {formData.allowHeight ? '✓' : '✕'}
                  </div>
                </div>

                {/* Confinados */}
                <div 
                  onClick={() => {
                    if (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') {
                      toast.error('Contradicción clínica: Operario calificado como NO APTO no puede ingresar a espacios confinados.');
                      return;
                    }
                    setFormData(prev => ({ ...prev, allowConfined: !prev.allowConfined }));
                  }}
                  style={{
                    backgroundColor: formData.allowConfined ? '#dcfce7' : '#fff5f5',
                    border: formData.allowConfined ? '2px solid #16a34a' : '1px solid #fca5a5',
                    color: formData.allowConfined ? '#15803d' : '#991b1b',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                    opacity: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 0.6 : 1
                  }}>
                  <div className="flex items-center gap-2.5">
                    <Shield size={18} style={{ color: formData.allowConfined ? '#16a34a' : '#dc2626' }} />
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>Espacios Confinados</span>
                  </div>
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: formData.allowConfined ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900'
                  }}>
                    {formData.allowConfined ? '✓' : '✕'}
                  </div>
                </div>

                {/* Maquinaria */}
                <div 
                  onClick={() => {
                    if (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') {
                      toast.error('Contradicción clínica: Operario calificado como NO APTO no puede operar autoelevadores ni maquinaria.');
                      return;
                    }
                    setFormData(prev => ({ ...prev, allowMachinery: !prev.allowMachinery }));
                  }}
                  style={{
                    backgroundColor: formData.allowMachinery ? '#dcfce7' : '#fff5f5',
                    border: formData.allowMachinery ? '2px solid #16a34a' : '1px solid #fca5a5',
                    color: formData.allowMachinery ? '#15803d' : '#991b1b',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                    opacity: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 0.6 : 1
                  }}>
                  <div className="flex items-center gap-2.5">
                    <Truck size={18} style={{ color: formData.allowMachinery ? '#16a34a' : '#dc2626' }} />
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>Maquinaria / Clark</span>
                  </div>
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: formData.allowMachinery ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900'
                  }}>
                    {formData.allowMachinery ? '✓' : '✕'}
                  </div>
                </div>

                {/* Eléctrico */}
                <div 
                  onClick={() => {
                    if (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') {
                      toast.error('Contradicción clínica: Operario calificado como NO APTO no puede intervenir instalaciones con tensión.');
                      return;
                    }
                    setFormData(prev => ({ ...prev, allowElectrical: !prev.allowElectrical }));
                  }}
                  style={{
                    backgroundColor: formData.allowElectrical ? '#dcfce7' : '#fff5f5',
                    border: formData.allowElectrical ? '2px solid #16a34a' : '1px solid #fca5a5',
                    color: formData.allowElectrical ? '#15803d' : '#991b1b',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                    opacity: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 0.6 : 1
                  }}>
                  <div className="flex items-center gap-2.5">
                    <Zap size={18} style={{ color: formData.allowElectrical ? '#16a34a' : '#dc2626' }} />
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>Riesgo Eléctrico</span>
                  </div>
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: formData.allowElectrical ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900'
                  }}>
                    {formData.allowElectrical ? '✓' : '✕'}
                  </div>
                </div>

                {/* Turno Nocturno / Trabajo Solitario */}
                <div 
                  onClick={() => {
                    if (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') {
                      toast.error('Contradicción clínica: Operario NO APTO no puede habilitarse para turno nocturno.');
                      return;
                    }
                    setFormData(prev => ({ ...prev, allowNightShift: !prev.allowNightShift }));
                  }}
                  style={{
                    backgroundColor: formData.allowNightShift ? '#dcfce7' : '#fff5f5',
                    border: formData.allowNightShift ? '2px solid #16a34a' : '1px solid #fca5a5',
                    color: formData.allowNightShift ? '#15803d' : '#991b1b',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                    opacity: (formData.result === 'no_apto' || formData.result === 'no_apto_temporario') ? 0.6 : 1
                  }}>
                  <div className="flex items-center gap-2.5">
                    <Moon size={18} style={{ color: formData.allowNightShift ? '#16a34a' : '#dc2626' }} />
                    <span style={{ fontSize: '12px', fontWeight: '800' }}>Turno Nocturno / Solitario</span>
                  </div>
                  <div style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '6px',
                    backgroundColor: formData.allowNightShift ? '#16a34a' : '#ef4444',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '900'
                  }}>
                    {formData.allowNightShift ? '✓' : '✕'}
                  </div>
                </div>

              </div>
            </div>

            {/* Adjuntar Certificado Médico Escaneado (Foto / Cámara) */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase">
                  Certificado Médico Original (Clínica / ART)
                </div>
                <p className="m-0 text-[11px] text-slate-500 dark:text-slate-400">
                  Adjuntá una foto del certificado sellado por el médico laboral como respaldo documental.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                  <Camera size={14} /> {formData.certificateAttachment ? 'Cambiar Foto' : 'Adjuntar Foto / Escaneo'}
                  <input type="file" accept="image/*" capture="environment" onChange={handleAttachmentUpload} className="hidden" />
                </label>
                {formData.certificateAttachment && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAttachmentPreview(formData.certificateAttachment)}
                      className="px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold border-none cursor-pointer"
                    >
                      Ver
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormData(prev => ({ ...prev, certificateAttachment: '' }))}
                      className="p-2 rounded-xl bg-red-100 dark:bg-red-500/20 text-red-600 border-none cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Observaciones Generales */}
            <div>
              <label className="block text-xs font-extrabold mb-1.5 text-slate-700 dark:text-slate-300 uppercase tracking-wider">Observaciones Generales y Recomendaciones Clínicas</label>
              <textarea 
                value={formData.notes} 
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })} 
                rows={3} 
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-emerald-500 outline-none font-semibold text-sm text-slate-900 dark:text-white" 
                placeholder="Ej. Se sugiere control oftalmológico anual. Uso de lentes recetados obligatorio durante la jornada laboral..." 
              />
            </div>

            {/* ─── SECCIÓN 4: FIRMAS DIGITALIZADAS Y AUTORIZACIONES (ESTILO ATS) ─── */}
            <div className="pt-6 border-t border-slate-200 dark:border-slate-700 space-y-6">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    <Pencil size={20} />
                  </div>
                  <div>
                    <h4 className="m-0 font-black text-sm uppercase text-slate-900 dark:text-white tracking-tight">
                      4. Firmas Digitalizadas y Validación Documental
                    </h4>
                    <p className="m-0 text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                      Si el obrero no está presente ahora, su recuadro queda en blanco para que firme luego en el lugar. El Profesional H&amp;S queda firmado digitalmente.
                    </p>
                  </div>
                </div>
              </div>

              {/* Selector de Firmas a Incluir en el Certificado */}
              <div className="p-5 bg-slate-100/80 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-2xl flex flex-col gap-3 items-center justify-center">
                <div className="text-slate-800 dark:text-slate-200 font-extrabold text-xs uppercase tracking-wider">
                  INCLUIR FIRMAS EN EL CERTIFICADO IMPRESO / PDF:
                </div>
                <div className="flex gap-3 flex-wrap justify-center">
                  {[
                    { id: 'operator', label: 'Trabajador / Obrero (Opcional en obra)' },
                    { id: 'supervisor', label: 'Médico Evaluador Laboral' },
                    { id: 'professional', label: 'Profesional H&S (Digitalizada)' }
                  ].map((sig) => {
                    const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                    return (
                      <label
                        key={sig.id}
                        className="flex items-center gap-2 cursor-pointer select-none px-4 py-2 rounded-full font-extrabold text-xs transition-all whitespace-nowrap"
                        style={{
                          border: isChecked ? '1.5px solid #059669' : '1px solid #cbd5e1',
                          background: isChecked ? 'rgba(5, 150, 105, 0.12)' : 'transparent',
                          color: isChecked ? '#059669' : '#64748b'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => setShowSignatures((s) => ({ ...s, [sig.id]: e.target.checked }))}
                          className="hidden"
                        />
                        <div
                          style={{
                            border: isChecked ? '2px solid #059669' : '2px solid #94a3b8',
                            background: isChecked ? '#059669' : 'transparent'
                          }}
                          className="w-4 h-4 rounded flex items-center justify-center transition-all"
                        >
                          {isChecked && <CheckCircle2 size={12} color="white" />}
                        </div>
                        {sig.label}
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Vista Previa Visual en Vivo de los Recuadros de Firma en el Contenido */}
              <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 text-center mb-1">
                  VISTA PREVIA DE FIRMAS EN EL DOCUMENTO
                </div>
                <PdfSignatures
                  data={{
                    ...formData,
                    showSignatures,
                    professionalSignature: formData.professionalSignature || professional.signature,
                    professionalStamp: formData.professionalStamp || professional.stamp,
                    professionalName: formData.professionalName || professional.name,
                    professionalLicense: formData.professionalLicense || professional.license,
                    professionalTitle: formData.professionalTitle || professional.title
                  }}
                  box1={showSignatures.operator ? {
                    title: 'NOTIFICACIÓN DEL TRABAJADOR',
                    subtitle: (formData.workerName || 'FIRMA EN LUGAR / ACLARACIÓN').toUpperCase(),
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
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
                {showSignatures.operator && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                      initialImage={formData.operatorSignature}
                      label="Firma del Trabajador (Opcional — en blanco si firma en obra)"
                    />
                  </div>
                )}

                {showSignatures.supervisor && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xs">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, supervisorSignature: sig || '' }))}
                      initialImage={formData.supervisorSignature}
                      label="Firma del Médico Laboral (Opcional)"
                    />
                  </div>
                )}

                {showSignatures.professional && (
                  <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl shadow-xs">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev) => ({ ...prev, professionalSignature: sig || '' }))}
                      initialImage={formData.professionalSignature || professional.signature || ''}
                      label={`Firma Profesional H&S (${formData.professionalName || professional.name || 'Actuante'})`}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Form Actions - Botones Cancelar, Vista Previa/Imprimir y Guardar destacados */}
            <div className="flex flex-wrap items-center justify-end gap-3 pt-6 border-t border-slate-200 dark:border-slate-700">
              <button 
                type="button"
                onClick={() => { setShowForm(false); resetForm(); }} 
                style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '12px 24px', fontSize: '13px', fontWeight: '900', borderRadius: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)' }}>
                <ArrowLeft size={18} /> Cancelar / Volver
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
                style={{ backgroundColor: '#0284c7', color: '#ffffff', border: 'none', padding: '12px 24px', fontSize: '13px', fontWeight: '900', borderRadius: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)' }}
              >
                <Printer size={18} /> Vista Previa / Imprimir A4
              </button>
              <button 
                type="button"
                onClick={handleSave} 
                style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', padding: '12px 28px', fontSize: '13px', fontWeight: '900', borderRadius: '12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.4)' }}>
                <CheckCircle2 size={18} />
                <span>{formData.id ? 'Actualizar Examen' : 'Guardar Examen'}</span>
              </button>
            </div>
          </div>
        ) : (

          /* Table & Search History Section */
          <div className="mt-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Input de Busqueda */}
              <div className="relative flex-1 max-w-md">
                <Search 
                  size={16} 
                  className="text-slate-400 pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2" 
                />
                <input 
                  type="text" 
                  placeholder="Buscar trabajador, DNI o empresa..." 
                  value={searchTerm} 
                  onChange={(e) => setSearchTerm(e.target.value)} 
                  style={{ paddingLeft: '2.25rem', marginBottom: 0 }}
                  className="w-full py-2 pr-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white shadow-xs focus:border-blue-500 outline-none transition-all" 
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfidentialMode(v => !v)}
                  title="Ocultar preexistencias y diagnósticos sensibles (Ley 26.529)"
                  className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 ${
                    confidentialMode
                      ? 'bg-slate-900 text-amber-300 border-amber-400'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {confidentialMode ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{confidentialMode ? 'Confidencial ON' : 'Confidencial'}</span>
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
                  className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Download size={14} /> Excel
                </button>

                <button 
                  type="button"
                  onClick={exportToCsv}
                  className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5">
                  <FileSpreadsheet size={14} /> CSV
                </button>

                <button 
                  type="button"
                  onClick={() => { resetForm(); setShowForm(true); }} 
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1.5 shadow-sm">
                  <Plus size={14} /> Nuevo Examen
                </button>
              </div>
            </div>

            {/* Filter Tabs (Dark Mode Safe) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              {[
                { id: 'all', label: `Todos (${metrics.total})`, activeCls: 'bg-blue-600 text-white border-blue-600' },
                { id: 'valid', label: `Aptos (${metrics.valid})`, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                { id: 'expiring', label: `Por Vencer (${metrics.expiring})`, activeCls: 'bg-amber-500 text-white border-amber-500' },
                { id: 'preexistencia', label: `Observación (${metrics.preexistencia})`, activeCls: 'bg-orange-600 text-white border-orange-600' },
                { id: 'expired', label: `Vencidos (${metrics.expired})`, activeCls: 'bg-red-600 text-white border-red-600' },
                { id: 'no_apto', label: `No Aptos (${metrics.noApto})`, activeCls: 'bg-rose-800 text-white border-rose-800' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg border font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                    statusFilter === tab.id
                      ? tab.activeCls
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Vista Móvil en Tarjetas vs DataTable Desktop */}
            {isMobile ? (
              <div className="space-y-3">
                {filtered.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center text-xs font-bold text-slate-500">
                    No hay registros médicos cargados para este filtro.
                  </div>
                ) : (
                  filtered.map((item) => {
                    const cat = getMedicalStatusCategory(item);
                    const days = getMedicalDaysRemaining(item.expirationDate);
                    return (
                      <div key={item.id} className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xs space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="m-0 text-sm font-black text-slate-900 dark:text-white truncate">{item.workerName}</h3>
                            <p className="m-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                              DNI: <strong className="text-slate-800 dark:text-slate-200">{item.dni}</strong>{item.jobTitle ? ` · ${item.jobTitle}` : ''}
                            </p>
                          </div>
                          <div className="shrink-0">{getResultBadge(item.result, item.expirationDate)}</div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                          <span>Examen: <strong>{item.examDate}</strong></span>
                          <span className={days !== null && days < 0 ? 'text-red-600 dark:text-red-400 font-black' : days !== null && days <= 30 ? 'text-amber-600 dark:text-amber-400 font-black' : 'font-bold'}>
                            Vence: {item.expirationDate || '-'}
                          </span>
                        </div>

                        {(item.restricciones || item.preexistencias) && (
                          <div className="text-[11px] space-y-0.5">
                            {item.restricciones && <div className="text-orange-700 dark:text-orange-300 font-semibold">Restricciones: {item.restricciones}</div>}
                            {item.preexistencias && (
                              <div className="text-slate-500 dark:text-slate-400">
                                {confidentialMode ? '🔒 Preexistencia registrada (oculta por Ley 26.529)' : `Preexistencias: ${item.preexistencias}`}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                          {(cat === 'expired' || cat === 'expiring') && (
                            <button type="button" onClick={() => handleRenew(item)} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1">
                              <RefreshCw size={13} /> Renovar
                            </button>
                          )}
                          <button type="button" onClick={() => setPreviewItem(item)} className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1">
                            <Eye size={13} /> Previa
                          </button>
                          <button type="button" onClick={() => setShareItem(item)} className="px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-extrabold border-none cursor-pointer inline-flex items-center gap-1">
                            <FileText size={13} /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowSignatures(item.showSignatures || { operator: true, supervisor: true, professional: true });
                              setFormData({
                                ...item,
                                cuitEmpresa: item.cuitEmpresa || '',
                                artNombre: item.artNombre || '',
                                doctorLicense: item.doctorLicense || '',
                                preexistencias: item.preexistencias || '',
                                restricciones: item.restricciones || '',
                                notes: item.notes || '',
                                allowNightShift: Boolean(item.allowNightShift),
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
                            }}
                            className="p-1.5 rounded-lg bg-amber-600 text-white border-none cursor-pointer"
                            aria-label="Editar"
                          >
                            <Pencil size={13} />
                          </button>
                          <button type="button" onClick={() => setQrModal(item)} className="p-1.5 rounded-lg bg-blue-600 text-white border-none cursor-pointer" aria-label="QR">
                            <QrCode size={13} />
                          </button>
                          <button type="button" onClick={() => handleDelete(item.id)} className="p-1.5 rounded-lg bg-red-600 text-white border-none cursor-pointer ml-auto" aria-label="Eliminar">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="glass-card p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm">
                <DataTable
                  data={filtered}
                  columns={columns}
                  hideHeader={true}
                  emptyMessage="No hay registros médicos cargados."
                  emptyIcon={<HeartPulse size={48} />} 
                />
              </div>
            )}
          </div>
        )}

        {/* QR Modal */}
        {qrModal && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl relative border border-slate-200 dark:border-slate-800 space-y-4">
              <button 
                onClick={() => setQrModal(null)} 
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-transparent border-none cursor-pointer">
                <XCircle size={24} />
              </button>

              <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                <QrCode size={28} />
              </div>

              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white m-0">Credencial del Trabajador</h3>
                <p className="text-slate-500 dark:text-slate-400 text-xs font-medium mt-1">{qrModal.workerName} (DNI: {qrModal.dni})</p>
              </div>
              
              <div className="bg-white p-4 rounded-2xl inline-block border border-slate-200 shadow-sm">
                <QRCodeSVG value={`${window.location.origin}/worker-portal/${qrModal.dni}`} size={180} />
              </div>

              <p className="text-xs text-slate-400">
                Escaneá este código QR para verificar la habilitación clínica y capacitaciones de este trabajador en tiempo real.
              </p>

              <div className="flex gap-2">
                <button 
                  onClick={() => { setQrModal(null); navigate(`/worker-portal/${qrModal.dni}`); }} 
                  style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '10px', borderRadius: '10px', fontWeight: '800', fontSize: '12px', cursor: 'pointer', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <ExternalLink size={14} /> Portal
                </button>
                <button 
                  onClick={() => setQrModal(null)} 
                  style={{ backgroundColor: '#475569', color: '#ffffff', border: 'none', padding: '10px 16px', borderRadius: '10px', fontWeight: '800', fontSize: '12px', cursor: 'pointer' }}>
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Vista Previa A4 e Impresión Directa */}
        {previewItem && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in no-print">
            <div className="relative w-full max-w-[920px] h-[92vh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/80 bg-slate-800/90 select-none">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
                    <FileText size={20} />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-white leading-tight m-0">
                      Vista Previa de Impresión A4 (1 Hoja)
                    </h2>
                    <p className="text-xs text-slate-400 m-0">
                      Certificado de Aptitud Médica • {previewItem.workerName || 'Trabajador'} (DNI: {previewItem.dni || '-'})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => printElementAsDocument('pdf-modal-preview-medical', `Aptitud_Medica_${previewItem.workerName || 'Trabajador'}`)}
                    style={{ backgroundColor: '#f59e0b', color: '#0f172a', border: 'none', padding: '8px 16px', fontSize: '12px', fontWeight: '900', borderRadius: '10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Printer size={16} /> Imprimir / PDF
                  </button>
                  <button
                    onClick={() => setPreviewItem(null)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/60 rounded-xl transition-colors cursor-pointer bg-transparent border-none"
                    title="Cerrar vista previa"
                  >
                    <XCircle size={20} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-950/70 flex justify-center">
                <div className="w-full max-w-[210mm] bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300">
                  <MedicalPdfGenerator
                    medicalData={previewItem}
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
          <MedicalPdfGenerator medicalData={shareItem} pdfElementId="pdf-content" />
        </div>

        {/* Modal de Vista Previa de Certificado Escaneado */}
        {attachmentPreview && (
          <div
            onClick={() => setAttachmentPreview(null)}
            className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div onClick={(e) => e.stopPropagation()} className="relative max-w-2xl w-full bg-white dark:bg-slate-900 rounded-2xl p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="m-0 text-sm font-black text-slate-900 dark:text-white">Certificado Médico Adjunto</h3>
                <button type="button" onClick={() => setAttachmentPreview(null)} aria-label="Cerrar" className="p-1.5 rounded-lg bg-transparent border-none text-slate-500 cursor-pointer">
                  <X size={18} />
                </button>
              </div>
              <img src={attachmentPreview} alt="Certificado médico" className="w-full max-h-[75vh] object-contain rounded-xl border border-slate-200 dark:border-slate-700" />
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