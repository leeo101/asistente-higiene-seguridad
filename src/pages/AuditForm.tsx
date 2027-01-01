import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save,
  ClipboardCheck,
  Shield,
  AlertTriangle,
  Clock,
  CheckCircle2,
  User,
  MapPin,
  Calendar,
  FileText,
  Eye,
  Printer,
  Share2,
  Pencil,
  Award,
  X,
  Plus,
  Trash2,
  Sparkles,
  Building2,
  Layers,
  CheckSquare,
  Filter
} from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { summarizeAuditDeviations } from '../utils/auditHelpers';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import AuditPdf from '../components/AuditPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormDocument,
  ModuleFormSection,
  ModuleActionBar
} from '../components/module';
import { usePaywall } from '../hooks/usePaywall';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import { DEFAULT_PROFESSION } from '../data/professionOptions';

import {
  AUDIT_TYPES,
  AUDIT_STANDARDS,
  AUDIT_STATUS_OPTIONS,
  SEVERITY_OPTIONS,
  CHECKLIST_TEMPLATES,
  ISO_CHECKLIST_BASE,
  type AuditChecklistItem
} from '../data/auditTemplates';
export type { AuditChecklistItem };

const getStatusButtonStyles = (status: 'si' | 'no' | 'na', isSelected: boolean): React.CSSProperties => {
  if (!isSelected) {
    if (status === 'si') {
      return {
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        color: '#059669',
        border: '1.5px solid rgba(16, 185, 129, 0.35)',
        fontWeight: 800
      };
    }
    if (status === 'no') {
      return {
        backgroundColor: 'rgba(239, 68, 68, 0.08)',
        color: '#dc2626',
        border: '1.5px solid rgba(239, 68, 68, 0.35)',
        fontWeight: 800
      };
    }
    return {
      backgroundColor: 'rgba(100, 116, 139, 0.1)',
      color: 'var(--color-text)',
      border: '1.5px solid var(--color-border)',
      fontWeight: 800
    };
  }

  switch (status) {
    case 'si':
      return {
        backgroundColor: '#059669',
        color: '#ffffff',
        border: '1.5px solid #047857',
        boxShadow: '0 3px 10px rgba(5, 150, 105, 0.35)',
        fontWeight: 900
      };
    case 'no':
      return {
        backgroundColor: '#dc2626',
        color: '#ffffff',
        border: '1.5px solid #b91c1c',
        boxShadow: '0 3px 10px rgba(220, 38, 38, 0.35)',
        fontWeight: 900
      };
    case 'na':
    default:
      return {
        backgroundColor: '#475569',
        color: '#ffffff',
        border: '1.5px solid #334155',
        boxShadow: '0 2px 6px rgba(71, 85, 105, 0.3)',
        fontWeight: 900
      };
  }
};

export default function AuditForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [, setIsPrinting] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<string>('srt_integral');
  const [statusFilter, setStatusFilter] = useState<'all' | 'si' | 'no' | 'na'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showAddCustomItem, setShowAddCustomItem] = useState(false);
  const [customItem, setCustomItem] = useState({
    category: 'Verificación Específica de Planta',
    legal: 'Ley 19.587 / ISO 45001',
    question: '',
    correctiveAction: ''
  });

  const handleDirectPrint = async () => {
    setIsPrinting(true);
    const toastId = toast.loading('Preparando informe oficial de auditoría...');
    try {
      await new Promise((r) => setTimeout(r, 400));
      const element = document.getElementById('pdf-content');
      if (!element) throw new Error('Elemento de impresión no encontrado');
      await printElementAsDocument('pdf-content', `Auditoria - ${audit.title || 'EHS'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[AuditForm] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });

  const [professional, setProfessional] = useState(() => {
    const pro = getSavedProfessionalData();
    return {
      name: pro.name,
      license: pro.license,
      profession: pro.profession || DEFAULT_PROFESSION,
      signature: pro.signature,
      stamp: pro.stamp
    };
  });

  useDocumentTitle(isEdit ? 'Editar Auditoría EHS' : 'Nueva Auditoría EHS');

  const [audit, setAudit] = useState(() => {
    const pro = getSavedProfessionalData();
    return {
      id: `AUD-${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: '',
      facilityName: activeCompany?.name || '',
      cuit: activeCompany?.cuit || '',
      auditType: 'internal',
      standard: 'Ley 19.587 / Dec. 351/79 y Resoluciones SRT',
      status: 'in_progress',
      auditor: pro.name || '',
      leadAuditor: pro.name || '',
      license: pro.license || '',
      auditorRole: pro.profession || DEFAULT_PROFESSION,
      auditedPerson: activeCompany?.contactPerson || '',
      auditTeam: '',
      date: new Date().toISOString().split('T')[0],
      scheduledDate: new Date().toISOString().split('T')[0],
      duration: '1 jornada (8 hs)',
      location: activeCompany?.address || activeCompany?.establishment || '',
      department: '',
      objective: CHECKLIST_TEMPLATES.srt_integral.defaultObjective,
      scope: CHECKLIST_TEMPLATES.srt_integral.defaultScope,
      checklist: [] as AuditChecklistItem[],
      closingMeeting: {
        date: new Date().toISOString().split('T')[0],
        participants: '',
        strengths: '',
        conclusions: ''
      },
      signature: pro.signature || '',
      operatorSignature: '',
      supervisorSignature: '',
      showSignatures: {
        operator: true,
        supervisor: true,
        professional: true
      }
    };
  });

  const checklistKpis = useMemo(() => {
    const list = audit.checklist || [];
    const si = list.filter((i) => i.status === 'si').length;
    const no = list.filter((i) => i.status === 'no').length;
    const na = list.filter((i) => i.status === 'na').length;
    const critical = list.filter((i) => i.status === 'no' && i.severity === 'critical').length;
    const major = list.filter((i) => i.status === 'no' && (i.severity === 'major' || !i.severity)).length;
    const evalCount = si + no;
    const percent = evalCount > 0 ? Math.round((si / evalCount) * 100) : 100;
    return { si, no, na, critical, major, evalCount, percent, total: list.length };
  }, [audit.checklist]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    (audit.checklist || []).forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set);
  }, [audit.checklist]);

  useEffect(() => {
    const syncProfileData = () => {
      const pro = getSavedProfessionalData();
      setProfessional({
        name: pro.name,
        license: pro.license,
        profession: pro.profession || DEFAULT_PROFESSION,
        signature: pro.signature,
        stamp: pro.stamp
      });
      setAudit((prev) => ({
        ...prev,
        auditor: prev.auditor || pro.name || '',
        leadAuditor: prev.leadAuditor || pro.name || '',
        license: prev.license || pro.license || '',
        auditorRole: pro.profession || DEFAULT_PROFESSION,
        signature: prev.signature || pro.signature || ''
      }));
    };

    syncProfileData();
    window.addEventListener('storage', syncProfileData);
    window.addEventListener('signatureStampUpdated', syncProfileData);
    return () => {
      window.removeEventListener('storage', syncProfileData);
      window.removeEventListener('signatureStampUpdated', syncProfileData);
    };
  }, []);

  const applyTemplate = (templateKey: string, mode: 'replace' | 'append' = 'replace') => {
    const tpl = CHECKLIST_TEMPLATES[templateKey];
    if (!tpl) return;

    const mappedItems: AuditChecklistItem[] = tpl.items.map((item) => ({
      ...item,
      status: 'na',
      observation: '',
      severity: 'major',
      correctiveAction: item.correctiveAction || '',
      responsible: '',
      dueDate: ''
    }));

    setSelectedTemplateKey(templateKey);
    setCategoryFilter('all');

    if (mode === 'append') {
      const existingIds = new Set(audit.checklist.map((i) => String(i.id)));
      const newOnes = mappedItems.filter((i) => !existingIds.has(String(i.id)));
      setAudit((prev) => ({
        ...prev,
        checklist: [...prev.checklist, ...newOnes]
      }));
      toast.success(`Se sumaron ${newOnes.length} puntos adicionales al checklist.`);
    } else {
      setAudit((prev) => ({
        ...prev,
        standard: tpl.standard,
        objective: tpl.defaultObjective,
        scope: tpl.defaultScope,
        checklist: mappedItems
      }));
      toast.success(`Plantilla "${tpl.shortName}" cargada (${mappedItems.length} puntos).`);
    }
  };

  useEffect(() => {
    if (location.state?.cloneData) {
      const cloneData = location.state.cloneData;
      setAudit((prev) => ({
        ...prev,
        ...cloneData,
        id: `AUD-${Date.now()}`,
        createdAt: new Date().toISOString()
      }));
      setIsEdit(false);
      toast.success('Auditoría de seguimiento clonada con checklist reiniciado');
      return;
    }
    if (location.state?.editData) {
      const editData = location.state.editData;
      setAudit((prev) => ({
        ...prev,
        ...editData,
        auditor: editData.auditor || editData.leadAuditor || prev.auditor,
        leadAuditor: editData.leadAuditor || editData.auditor || prev.leadAuditor,
        date: editData.date || editData.scheduledDate || prev.date,
        scheduledDate: editData.scheduledDate || editData.date || prev.scheduledDate,
        standard: editData.standard || prev.standard,
        status: editData.status || 'in_progress',
        closingMeeting: {
          date: editData.closingMeeting?.date || editData.date || new Date().toISOString().split('T')[0],
          participants: editData.closingMeeting?.participants || '',
          strengths: editData.closingMeeting?.strengths || '',
          conclusions: editData.closingMeeting?.conclusions || editData.conclusion || ''
        },
        operatorSignature: editData.operatorSignature || '',
        supervisorSignature: editData.supervisorSignature || '',
        signature: editData.signature || prev.signature || '',
        showSignatures: editData.showSignatures || { operator: true, supervisor: true, professional: true }
      }));
      if (editData.showSignatures) {
        setShowSignatures(editData.showSignatures);
      }
      setIsEdit(true);
    } else if (location.state?.selectedAreas) {
      const newChecklist: AuditChecklistItem[] = [];
      location.state.selectedAreas.forEach((areaId: string) => {
        const items = ISO_CHECKLIST_BASE[areaId] || [];
        items.forEach((item) => {
          newChecklist.push({
            ...item,
            status: 'na',
            observation: '',
            severity: 'major',
            correctiveAction: item.correctiveAction || '',
            responsible: '',
            dueDate: ''
          });
        });
      });
      setAudit((prev) => ({ ...prev, checklist: newChecklist }));
    } else if (!isEdit && audit.checklist.length === 0) {
      const tpl = CHECKLIST_TEMPLATES.srt_integral;
      setAudit((prev) => ({
        ...prev,
        standard: tpl.standard,
        objective: tpl.defaultObjective,
        scope: tpl.defaultScope,
        checklist: tpl.items.map((item) => ({
          ...item,
          status: 'na',
          observation: '',
          severity: 'major',
          correctiveAction: item.correctiveAction || '',
          responsible: '',
          dueDate: ''
        }))
      }));
    }
  }, [location.state]);

  useEffect(() => {
    window.scrollTo(0, 0);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleAddCustomChecklistItem = () => {
    if (!customItem.question.trim()) {
      toast.error('Escribí la pregunta o requisito a auditar.');
      return;
    }
    const newItem: AuditChecklistItem = {
      id: `CUST-${Date.now().toString().slice(-4)}`,
      category: customItem.category.trim() || 'Verificación Específica de Planta',
      legal: customItem.legal.trim() || 'Ley 19.587 / ISO 45001',
      question: customItem.question.trim(),
      status: 'na',
      observation: '',
      severity: 'major',
      correctiveAction: customItem.correctiveAction.trim(),
      responsible: '',
      dueDate: ''
    };
    setAudit((prev) => ({
      ...prev,
      checklist: [...prev.checklist, newItem]
    }));
    setCustomItem({
      category: customItem.category,
      legal: customItem.legal,
      question: '',
      correctiveAction: ''
    });
    setShowAddCustomItem(false);
    toast.success('Punto de auditoría agregado al checklist.');
  };

  const handleMarkPendingAsConform = () => {
    const updated = audit.checklist.map((item) =>
      item.status === 'na' ? { ...item, status: 'si' as const } : item
    );
    setAudit((prev) => ({ ...prev, checklist: updated }));
    toast.success('Los ítems pendientes (N/A) fueron marcados como CONFORME.');
  };

  const handleAutoGenerateConclusion = () => {
    const { si, no, na, percent, critical, major, total } = checklistKpis;
    const conformItems = audit.checklist.filter((i) => i.status === 'si');
    const nonConformItems = audit.checklist.filter((i) => i.status === 'no');

    let strengthsText = '';
    if (conformItems.length > 0) {
      const topLegalRefs = Array.from(new Set(conformItems.slice(0, 6).map((i) => i.legal))).join(', ');
      strengthsText = `Se constató el cumplimiento satisfactorio de ${si} requisitos verificados (${percent}% de efectividad sobre los puntos aplicables), destacándose la conformidad en relación con ${topLegalRefs}. Se evidencia predisposición del personal y supervisión del sector "${audit.department || audit.location || 'auditado'}" durante el relevamiento en campo.`;
    } else {
      strengthsText =
        'Se destaca la colaboración del personal responsable del sector durante el recorrido técnico y la apertura para la revisión documental.';
    }

    let conclusionText = '';
    const placeName = audit.facilityName
      ? `del establecimiento "${audit.facilityName}" (${audit.location || 'Sede Operativa'})`
      : `del sector "${audit.location || 'auditado'}"`;

    if (no === 0 && si > 0) {
      conclusionText = `DICTAMEN TÉCNICO FAVORABLE (${percent}% DE CUMPLIMIENTO): Habiéndose evaluado un total de ${total} puntos bajo el marco de referencia "${audit.standard}" (${si} conformidades, 0 desvíos y ${na} no aplicables), se dictamina que las condiciones operativas y documentales ${placeName} resultan CONFORMES a las exigencias legales y técnicas vigentes. Se recomienda mantener la frecuencia de controles preventivos y capacitaciones periódicas para asegurar la mejora continua del Sistema de Gestión EHS.`;
    } else if (no > 0) {
      const ncDetails = nonConformItems
        .map(
          (nc, idx) =>
            `${idx + 1}) [${nc.legal}] ${nc.question}${nc.observation ? ` (Evidencia: ${nc.observation})` : ''}${
              nc.correctiveAction ? ` -> Acción requerida: ${nc.correctiveAction}` : ''
            }`
        )
        .join('\n');

      const dictamenLevel =
        critical > 0 || percent < 65
          ? 'DICTAMEN CONDICIONADO CON ACCIÓN INMEDIATA REQUERIDA'
          : 'DICTAMEN CON OBSERVACIONES Y PLAN DE ADECUACIÓN';

      conclusionText = `${dictamenLevel} (${percent}% DE CUMPLIMIENTO GLOBAL): Sobre un total de ${
        si + no
      } requisitos aplicables evaluados bajo "${audit.standard}", se registraron ${si} conformidades y ${no} desvíos / no conformidades (${critical} críticos y ${major} mayores).\n\nDetalle de hallazgos que requieren tratamiento correctivo:\n${ncDetails}\n\nEl responsable del establecimiento/sector deberá ejecutar las acciones correctivas indicadas dentro de los plazos establecidos y remitir evidencia de cierre al Servicio de Higiene y Seguridad para su verificación.`;
    } else {
      conclusionText = `En el marco de la auditoría realizada ${placeName} bajo "${audit.standard}", se deja constancia del relevamiento efectuado en planta. Se recomienda completar la calificación de cada punto aplicable del checklist para emitir el porcentaje definitivo de cumplimiento.`;
    }

    setAudit((prev) => ({
      ...prev,
      status: si + no > 0 && prev.status === 'in_progress' ? 'completed' : prev.status,
      closingMeeting: {
        ...prev.closingMeeting,
        date: prev.closingMeeting.date || prev.date,
        participants:
          prev.closingMeeting.participants ||
          [prev.auditor, prev.auditedPerson].filter(Boolean).join(', '),
        strengths: strengthsText,
        conclusions: conclusionText
      }
    }));

    toast.success('Dictamen técnico y fortalezas redactados automáticamente.');
  };

  const handleSave = () => {
    const newErrors: string[] = [];
    if (!audit.title.trim()) newErrors.push('title');
    if (!audit.date) newErrors.push('date');
    if (!audit.auditor.trim()) newErrors.push('auditor');
    setErrors(newErrors);
    if (newErrors.length > 0) {
      toast.error('Por favor completá los campos obligatorios (*): Título, Fecha y Auditor.');
      return;
    }

    const saved = safeGetLocalStorage<any[]>('ehs_audits_db', []);
    const auditId = isEdit ? audit.id : `AUD-${Date.now()}`;

    const allEvaluated = checklistKpis.total > 0 && checklistKpis.evalCount === checklistKpis.total;
    const hasFinalConclusion = Boolean(audit.closingMeeting?.conclusions?.trim());
    const computedStatus =
      audit.status === 'draft'
        ? 'draft'
        : audit.status === 'completed' || (checklistKpis.evalCount > 0 && (allEvaluated || hasFinalConclusion))
        ? 'completed'
        : checklistKpis.evalCount > 0
        ? 'in_progress'
        : audit.status || 'planned';

    const normalizedAudit = {
      ...audit,
      id: auditId,
      auditor: audit.auditor.trim(),
      leadAuditor: audit.auditor.trim(),
      date: audit.date,
      scheduledDate: audit.date,
      status: computedStatus,
      complianceRate: checklistKpis.percent,
      conformities: checklistKpis.si,
      nonConformities: checklistKpis.no,
      showSignatures,
      updatedAt: new Date().toISOString()
    };

    let updated;
    if (isEdit) {
      updated = saved.map((a: any) => (a.id === audit.id ? normalizedAudit : a));
      toast.success('Auditoría actualizada correctamente');
    } else {
      updated = [{ ...normalizedAudit, createdAt: new Date().toISOString() }, ...saved];
      toast.success('Auditoría guardada con éxito');
    }

    localStorage.setItem('ehs_audits_db', JSON.stringify(updated));
    syncCollection('ehs_audits_db', updated);

    const devSummary = summarizeAuditDeviations(normalizedAudit.checklist || []);
    if (devSummary.missingActionOwner > 0) {
      toast(
        `Atención: ${devSummary.missingActionOwner} desvío(s) marcados como NO sin responsable o fecha límite asignada.`,
        { icon: '⚠️', duration: 4500 }
      );
    }

    try {
      const existingFindings = safeGetLocalStorage<any[]>('ehs_audit_findings_db', []);
      const otherFindings = existingFindings.filter(
        (f: any) => f.auditId !== auditId || !f.checklistItemId
      );
      const deviationFindings = (normalizedAudit.checklist || [])
        .filter((item) => item.status === 'no')
        .map((item) => {
          const prevMatch = existingFindings.find(
            (f: any) => f.auditId === auditId && f.checklistItemId === item.id
          );
          return {
            id: prevMatch?.id || `FIND-${auditId}-${item.id}`,
            auditId,
            checklistItemId: item.id,
            title: `[${item.legal}] ${item.question}`,
            description:
              item.observation ||
              item.correctiveAction ||
              'Desvío detectado durante auditoría técnica en planta.',
            correctiveAction: item.correctiveAction || '',
            severity: item.severity || 'major',
            responsible: item.responsible || normalizedAudit.auditedPerson || '',
            dueDate: item.dueDate || '',
            status: prevMatch?.status || 'open',
            capaId: prevMatch?.capaId,
            createdAt: prevMatch?.createdAt || new Date().toISOString()
          };
        });

      const syncedFindings = [...deviationFindings, ...otherFindings];
      localStorage.setItem('ehs_audit_findings_db', JSON.stringify(syncedFindings));
      syncCollection('ehs_audit_findings_db', syncedFindings);
    } catch (e) {
      console.warn('No se pudieron sincronizar hallazgos automáticos:', e);
    }

    navigate('/audit');
  };

  // Estilo común para etiquetas técnicas monocromáticas (estilo Industrial Técnico)
  const fieldLabelStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    marginBottom: '6px',
    fontSize: '0.72rem',
    fontWeight: 700,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--color-text-muted)'
  };

  return (
    <>
      <ModuleFormLayout>
        <ModuleFormToolbar
          title={isEdit ? 'Editar Auditoría EHS' : 'Nueva Auditoría EHS'}
          subtitle={
            isEdit
              ? 'Actualice el relevamiento técnico, desvíos, plan de acción y dictamen de la auditoría.'
              : 'Relevamiento técnico-legal integral según Ley 19.587, Dec. 351/79, Dec. 911/96, ISO 45001:2018 e ISO 14001.'
          }
          icon={<Shield />}
          onBack={() => navigate('/audit')}
        />

        <ModuleFormDocument>
          {/* 1. DATOS GENERALES Y ALCANCE DE LA AUDITORÍA */}
          <ModuleFormSection title="1. Datos Generales y Alcance de la Auditoría" icon={<FileText />}>
            <div className="flex flex-col gap-4 w-full">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                  gap: isMobile ? '0.9rem' : '1.1rem',
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '1rem',
                  padding: isMobile ? '1rem' : '1.35rem'
                }}
              >
                {/* Título */}
                <div style={isMobile ? {} : { gridColumn: 'span 2' }}>
                  <label style={fieldLabelStyle}>
                    <FileText size={13} style={{ opacity: 0.75 }} /> Título de la Auditoría *
                  </label>
                  <input
                    type="text"
                    className={`module-form-input ${
                      errors.includes('title') ? 'border-red-500' : ''
                    }`}
                    style={{
                      padding: '10px 14px',
                      margin: 0,
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                    value={audit.title}
                    onChange={(e) => {
                      setAudit({ ...audit, title: e.target.value });
                      if (errors.includes('title')) setErrors(errors.filter((err) => err !== 'title'));
                    }}
                    placeholder="Ej: Auditoría Integral Trimestral de Higiene y Seguridad - Planta Principal"
                  />
                </div>

                {/* Estado */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Clock size={13} style={{ opacity: 0.75 }} /> Estado de la Auditoría
                  </label>
                  <select
                    value={audit.status}
                    onChange={(e) => setAudit({ ...audit, status: e.target.value })}
                    className="module-form-input"
                    style={{
                      padding: '10px 14px',
                      margin: 0,
                      height: '42px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    {AUDIT_STATUS_OPTIONS.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Empresa / Establecimiento */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Building2 size={13} style={{ opacity: 0.75 }} /> Empresa / Establecimiento
                  </label>
                  <input
                    type="text"
                    value={audit.facilityName}
                    onChange={(e) => setAudit({ ...audit, facilityName: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Industrias Metalúrgicas S.A."
                  />
                </div>

                {/* CUIT */}
                <div>
                  <label style={fieldLabelStyle}>
                    <FileText size={13} style={{ opacity: 0.75 }} /> CUIT / Identificación
                  </label>
                  <input
                    type="text"
                    value={audit.cuit}
                    onChange={(e) => setAudit({ ...audit, cuit: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: 30-71234567-9"
                  />
                </div>

                {/* Ubicación / Planta */}
                <div>
                  <label style={fieldLabelStyle}>
                    <MapPin size={13} style={{ opacity: 0.75 }} /> Ubicación / Planta / Obra
                  </label>
                  <input
                    type="text"
                    value={audit.location}
                    onChange={(e) => setAudit({ ...audit, location: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Parque Industrial Norte - Nave 2"
                  />
                </div>

                {/* Sector / Proceso */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Layers size={13} style={{ opacity: 0.75 }} /> Sector / Área / Proceso
                  </label>
                  <input
                    type="text"
                    value={audit.department}
                    onChange={(e) => setAudit({ ...audit, department: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Producción, Mantenimiento y Depósito"
                  />
                </div>

                {/* Tipo de Auditoría */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Shield size={13} style={{ opacity: 0.75 }} /> Tipo de Auditoría
                  </label>
                  <select
                    value={audit.auditType}
                    onChange={(e) => setAudit({ ...audit, auditType: e.target.value })}
                    className="module-form-input"
                    style={{
                      padding: '10px 14px',
                      margin: 0,
                      height: '42px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    {AUDIT_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Norma / Marco de Referencia */}
                <div>
                  <label style={fieldLabelStyle}>
                    <ClipboardCheck size={13} style={{ opacity: 0.75 }} /> Norma / Marco Legal
                  </label>
                  <select
                    value={audit.standard}
                    onChange={(e) => setAudit({ ...audit, standard: e.target.value })}
                    className="module-form-input"
                    style={{
                      padding: '10px 14px',
                      margin: 0,
                      height: '42px',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    {AUDIT_STANDARDS.map((std) => (
                      <option key={std} value={std}>
                        {std}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Fecha */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Calendar size={13} style={{ opacity: 0.75 }} /> Fecha de Auditoría *
                  </label>
                  <input
                    type="date"
                    value={audit.date}
                    onChange={(e) => {
                      setAudit({ ...audit, date: e.target.value, scheduledDate: e.target.value });
                      if (errors.includes('date')) setErrors(errors.filter((err) => err !== 'date'));
                    }}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                  />
                </div>

                {/* Duración */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Clock size={13} style={{ opacity: 0.75 }} /> Duración / Jornada
                  </label>
                  <input
                    type="text"
                    value={audit.duration}
                    onChange={(e) => setAudit({ ...audit, duration: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: 1 jornada (8 hs)"
                  />
                </div>

                {/* Auditor Líder */}
                <div>
                  <label style={fieldLabelStyle}>
                    <User size={13} style={{ opacity: 0.75 }} /> Auditor Líder Actuante *
                  </label>
                  <input
                    type="text"
                    value={audit.auditor}
                    onChange={(e) => {
                      setAudit({ ...audit, auditor: e.target.value, leadAuditor: e.target.value });
                      if (errors.includes('auditor')) setErrors(errors.filter((err) => err !== 'auditor'));
                    }}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Nombre y Apellido del Auditor"
                  />
                </div>

                {/* Matrícula */}
                <div>
                  <label style={fieldLabelStyle}>
                    <Award size={13} style={{ opacity: 0.75 }} /> Matrícula Profesional
                  </label>
                  <input
                    type="text"
                    value={audit.license}
                    onChange={(e) => setAudit({ ...audit, license: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Mat. COPIME / CPIC N°..."
                  />
                </div>

                {/* Persona Auditada / Responsable del Sector */}
                <div>
                  <label style={fieldLabelStyle}>
                    <User size={13} style={{ opacity: 0.75 }} /> Responsable Auditado
                  </label>
                  <input
                    type="text"
                    value={audit.auditedPerson}
                    onChange={(e) => setAudit({ ...audit, auditedPerson: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Ing. Juan Pérez (Jefe de Planta)"
                  />
                </div>

                {/* Equipo Auditor / Acompañantes */}
                <div>
                  <label style={fieldLabelStyle}>
                    <User size={13} style={{ opacity: 0.75 }} /> Equipo / Participantes
                  </label>
                  <input
                    type="text"
                    value={audit.auditTeam}
                    onChange={(e) => setAudit({ ...audit, auditTeam: e.target.value })}
                    className="module-form-input"
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    placeholder="Ej: Comité Mixto HyS / Mantenimiento"
                  />
                </div>
              </div>

              {/* Objetivo y Alcance */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                  gap: '1rem'
                }}
              >
                <div>
                  <label style={fieldLabelStyle}>Objetivo de la Auditoría</label>
                  <textarea
                    className="module-form-input"
                    style={{ width: '100%', boxSizing: 'border-box', margin: 0 }}
                    rows={3}
                    value={audit.objective}
                    onChange={(e) => setAudit({ ...audit, objective: e.target.value })}
                    placeholder="Describa el propósito técnico y legal de esta auditoría..."
                  />
                </div>

                <div>
                  <label style={fieldLabelStyle}>Alcance, Criterios y Metodología</label>
                  <textarea
                    className="module-form-input"
                    style={{ width: '100%', boxSizing: 'border-box', margin: 0 }}
                    rows={3}
                    value={audit.scope}
                    onChange={(e) => setAudit({ ...audit, scope: e.target.value })}
                    placeholder="Sectores alcanzados, entrevistas realizadas, verificación documental e inspección en campo..."
                  />
                </div>
              </div>
            </div>
          </ModuleFormSection>

          {/* 2. CHECKLIST DE RELEVAMIENTO TÉCNICO-LEGAL E ISO (ALTO CONTRASTE + RESPONSIVO) */}
          <ModuleFormSection title="2. Checklist de Relevamiento Técnico-Legal e ISO" icon={<ClipboardCheck />}>
            {/* Panel de Plantillas Oficiales con alto contraste */}
            <div
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1.5px solid var(--color-border)',
                borderRadius: '1rem',
                padding: isMobile ? '0.95rem' : '1.25rem',
                marginBottom: '1.1rem'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginBottom: '1rem'
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: 'var(--color-text)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: '#F59E0B', display: 'inline-block' }} />
                    Plantillas Oficiales de Auditoría (Carga Rápida)
                  </div>
                  <p
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--color-text)',
                      opacity: 0.85,
                      margin: '3px 0 0 0',
                      fontWeight: 500
                    }}
                  >
                    Elegí una plantilla normativa para cargar su banco de preguntas o sumarla al checklist actual.
                  </p>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr 1fr' : 'auto auto',
                    gap: '0.5rem'
                  }}
                >
                  <button
                    type="button"
                    onClick={handleMarkPendingAsConform}
                    style={{
                      margin: 0,
                      padding: '0.5rem 0.85rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: 'var(--color-surface)',
                      color: '#16A34A',
                      border: '1px solid rgba(22, 163, 74, 0.45)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      boxShadow: 'none'
                    }}
                  >
                    ✓ Todo Conforme
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddCustomItem(!showAddCustomItem)}
                    style={{
                      margin: 0,
                      padding: '0.5rem 0.85rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      backgroundColor: '#F59E0B',
                      color: '#0B0D10',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      boxShadow: 'none'
                    }}
                  >
                    <Plus size={14} /> Agregar Punto
                  </button>
                </div>
              </div>

              {/* Grilla de Plantillas */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile
                    ? '1fr'
                    : 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '0.65rem'
                }}
              >
                {Object.entries(CHECKLIST_TEMPLATES).map(([key, tpl]) => {
                  const isSelected = selectedTemplateKey === key;
                  return (
                    <div
                      key={key}
                      style={{
                        backgroundColor: isSelected
                          ? 'rgba(245, 158, 11, 0.08)'
                          : 'var(--color-surface)',
                        border: isSelected
                          ? '1.5px solid #F59E0B'
                          : '1px solid var(--color-border)',
                        borderRadius: '0.6rem',
                        padding: '0.85rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.65rem'
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 800,
                            color: 'var(--color-text)',
                            lineHeight: 1.35
                          }}
                        >
                          {tpl.name}
                        </div>
                        <span
                          style={{
                            display: 'inline-block',
                            marginTop: '6px',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                            backgroundColor: isSelected ? '#F59E0B' : 'var(--color-background)',
                            color: isSelected ? '#0B0D10' : 'var(--color-text-muted)',
                            border: isSelected ? '1px solid #F59E0B' : '1px solid var(--color-border)'
                          }}
                        >
                          {tpl.badge}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <button
                          type="button"
                          onClick={() => applyTemplate(key, 'replace')}
                          style={{
                            margin: 0,
                            flex: 1,
                            padding: '0.45rem 0.6rem',
                            borderRadius: '0.45rem',
                            fontSize: '0.73rem',
                            fontWeight: 800,
                            backgroundColor: isSelected ? '#F59E0B' : 'var(--color-background)',
                            color: isSelected ? '#0B0D10' : 'var(--color-text)',
                            border: isSelected ? 'none' : '1px solid var(--color-border)',
                            cursor: 'pointer',
                            boxShadow: 'none'
                          }}
                        >
                          Cargar Plantilla
                        </button>
                        <button
                          type="button"
                          onClick={() => applyTemplate(key, 'append')}
                          title="Sumar estos puntos al checklist actual"
                          style={{
                            margin: 0,
                            padding: '0.45rem 0.65rem',
                            borderRadius: '0.45rem',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            backgroundColor: 'var(--color-background)',
                            color: 'var(--color-text-muted)',
                            border: '1px solid var(--color-border)',
                            cursor: 'pointer',
                            boxShadow: 'none'
                          }}
                        >
                          + Sumar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Formulario para agregar ítem personalizado */}
              {showAddCustomItem && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: isMobile ? '0.9rem' : '1.15rem',
                    borderRadius: '0.65rem',
                    backgroundColor: 'var(--color-surface)',
                    border: '1.5px solid #F59E0B'
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: '#F59E0B',
                      marginBottom: '0.75rem'
                    }}
                  >
                    + Nuevo Punto de Auditoría Personalizado
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                      gap: '0.75rem',
                      marginBottom: '0.75rem'
                    }}
                  >
                    <div>
                      <label style={fieldLabelStyle}>Categoría / Bloque</label>
                      <input
                        type="text"
                        value={customItem.category}
                        onChange={(e) => setCustomItem({ ...customItem, category: e.target.value })}
                        className="module-form-input"
                        style={{ padding: '8px 12px', margin: 0, fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                        placeholder="Ej: 8. Verificación Específica de Planta"
                      />
                    </div>
                    <div>
                      <label style={fieldLabelStyle}>Norma / Artículo Legal</label>
                      <input
                        type="text"
                        value={customItem.legal}
                        onChange={(e) => setCustomItem({ ...customItem, legal: e.target.value })}
                        className="module-form-input"
                        style={{ padding: '8px 12px', margin: 0, fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                        placeholder="Ej: Dec. 351/79 Art. 105 / ISO 45001 8.1"
                      />
                    </div>
                  </div>
                  <div style={{ marginBottom: '0.75rem' }}>
                    <label style={fieldLabelStyle}>Pregunta / Requisito a Auditar *</label>
                    <input
                      type="text"
                      value={customItem.question}
                      onChange={(e) => setCustomItem({ ...customItem, question: e.target.value })}
                      className="module-form-input"
                      style={{ padding: '8px 12px', margin: 0, fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                      placeholder="Ej: ¿Se verifica el funcionamiento del sistema de extracción localizada?"
                    />
                  </div>
                  <div style={{ marginBottom: '0.85rem' }}>
                    <label style={fieldLabelStyle}>Acción Correctiva Sugerida</label>
                    <input
                      type="text"
                      value={customItem.correctiveAction}
                      onChange={(e) => setCustomItem({ ...customItem, correctiveAction: e.target.value })}
                      className="module-form-input"
                      style={{ padding: '8px 12px', margin: 0, fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                      placeholder="Ej: Realizar limpieza de conductos y medición de velocidad de captura."
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowAddCustomItem(false)}
                      style={{
                        margin: 0,
                        padding: '0.5rem 0.9rem',
                        borderRadius: '0.55rem',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        backgroundColor: 'var(--color-background)',
                        color: 'var(--color-text)',
                        border: '1px solid var(--color-border)',
                        cursor: 'pointer'
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleAddCustomChecklistItem}
                      style={{
                        margin: 0,
                        padding: '0.5rem 1rem',
                        borderRadius: '0.45rem',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        backgroundColor: '#F59E0B',
                        color: '#0B0D10',
                        border: 'none',
                        cursor: 'pointer',
                        boxShadow: 'none'
                      }}
                    >
                      Guardar Punto
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Barra de KPIs y Filtros con Contraste Garantizado */}
            <div
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1.5px solid var(--color-border)',
                borderRadius: '1rem',
                padding: isMobile ? '0.85rem' : '1rem 1.2rem',
                marginBottom: '1rem'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckSquare size={15} color="#F59E0B" />
                    <span
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        textTransform: 'uppercase',
                        color: 'var(--color-text)'
                      }}
                    >
                      Progreso: {checklistKpis.evalCount}/{checklistKpis.total} evaluados
                    </span>
                  </div>
                  <span
                    style={{
                      padding: '4px 12px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 900,
                      backgroundColor:
                        checklistKpis.percent >= 80
                          ? '#059669'
                          : checklistKpis.percent >= 60
                          ? '#d97706'
                          : '#dc2626',
                      color: '#ffffff'
                    }}
                  >
                    {checklistKpis.percent}% Cumplimiento
                  </span>
                </div>

                {/* Botones de Filtro por Estado */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, auto)',
                    gap: '0.45rem'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    style={{
                      margin: 0,
                      padding: '0.42rem 0.75rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: 'none',
                      backgroundColor: statusFilter === 'all' ? '#F59E0B' : 'var(--color-surface)',
                      color: statusFilter === 'all' ? '#0B0D10' : 'var(--color-text)',
                      border: statusFilter === 'all' ? '1px solid #F59E0B' : '1px solid var(--color-border)'
                    }}
                  >
                    Todos ({checklistKpis.total})
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('si')}
                    style={{
                      margin: 0,
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.6rem',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      backgroundColor: statusFilter === 'si' ? '#059669' : 'rgba(16, 185, 129, 0.12)',
                      color: statusFilter === 'si' ? '#ffffff' : '#059669',
                      border: '1.5px solid #059669'
                    }}
                  >
                    ✓ {checklistKpis.si} Conformes
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('no')}
                    style={{
                      margin: 0,
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.6rem',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      backgroundColor: statusFilter === 'no' ? '#dc2626' : 'rgba(239, 68, 68, 0.12)',
                      color: statusFilter === 'no' ? '#ffffff' : '#dc2626',
                      border: '1.5px solid #dc2626'
                    }}
                  >
                    ✗ {checklistKpis.no} Desvíos
                  </button>

                  <button
                    type="button"
                    onClick={() => setStatusFilter('na')}
                    style={{
                      margin: 0,
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.6rem',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      backgroundColor: statusFilter === 'na' ? '#475569' : 'var(--color-surface)',
                      color: statusFilter === 'na' ? '#ffffff' : 'var(--color-text)',
                      border: '1.5px solid var(--color-border)'
                    }}
                  >
                    • {checklistKpis.na} N/A
                  </button>
                </div>
              </div>

              {/* Filtro por Categoría / Bloque */}
              {categories.length > 1 && (
                <div
                  className="scrollbar-none"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    overflowX: 'auto',
                    paddingTop: '0.75rem',
                    marginTop: '0.75rem',
                    borderTop: '1px solid var(--color-border)'
                  }}
                >
                  <Filter size={13} style={{ flexShrink: 0, color: 'var(--color-text-muted)' }} />
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('all')}
                    style={{
                      margin: 0,
                      padding: '0.35rem 0.7rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      boxShadow: 'none',
                      backgroundColor: categoryFilter === 'all' ? '#F59E0B' : 'var(--color-surface)',
                      color: categoryFilter === 'all' ? '#0B0D10' : 'var(--color-text)',
                      border: categoryFilter === 'all' ? '1px solid #F59E0B' : '1px solid var(--color-border)'
                    }}
                  >
                    Todos los Bloques ({categories.length})
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      style={{
                        margin: 0,
                        padding: '0.35rem 0.7rem',
                        borderRadius: '0.45rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: 'pointer',
                        boxShadow: 'none',
                        backgroundColor: categoryFilter === cat ? '#F59E0B' : 'var(--color-surface)',
                        color: categoryFilter === cat ? '#0B0D10' : 'var(--color-text)',
                        border: categoryFilter === cat ? '1px solid #F59E0B' : '1px solid var(--color-border)'
                      }}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Lista de Puntos del Checklist */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {audit.checklist.map((item, idx) => {
                if (statusFilter !== 'all' && item.status !== statusFilter) return null;
                if (categoryFilter !== 'all' && item.category !== categoryFilter) return null;

                const prevItem = idx > 0 ? audit.checklist[idx - 1] : null;
                const showCategoryHeader =
                  item.category &&
                  (categoryFilter !== 'all' || !prevItem || prevItem.category !== item.category);

                const accentColor =
                  item.status === 'si'
                    ? '#059669'
                    : item.status === 'no'
                    ? '#dc2626'
                    : '#64748b';

                return (
                  <React.Fragment key={item.id}>
                    {showCategoryHeader && (
                      <div
                        style={{
                          marginTop: '0.4rem',
                          padding: '0.55rem 0.9rem',
                          borderRadius: '0.5rem',
                          backgroundColor: '#0F172A',
                          borderLeft: '3px solid #F59E0B',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <span
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 900,
                            textTransform: 'uppercase',
                            letterSpacing: '0.4px',
                            color: '#ffffff'
                          }}
                        >
                          {item.category}
                        </span>
                      </div>
                    )}

                    <div
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        border: `1px solid ${
                          item.status === 'no'
                            ? 'rgba(220, 38, 38, 0.5)'
                            : item.status === 'si'
                            ? 'rgba(22, 163, 74, 0.35)'
                            : 'var(--color-border)'
                        }`,
                        borderLeft: `3px solid ${accentColor}`,
                        borderRadius: '0.6rem',
                        padding: isMobile ? '0.9rem' : '1rem 1.15rem'
                      }}
                    >
                      {/* Cabecera del Ítem: Norma Legal + Estado + Botón Eliminar */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          flexWrap: 'wrap',
                          marginBottom: '0.55rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                              backgroundColor: 'var(--color-background)',
                              color: 'var(--color-text-muted)',
                              border: '1px solid var(--color-border)',
                              textTransform: 'uppercase'
                            }}
                          >
                            {item.legal}
                          </span>

                          {item.status === 'si' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 10px',
                                borderRadius: '999px',
                                fontSize: '0.7rem',
                                fontWeight: 900,
                                backgroundColor: '#d1fae5',
                                color: '#065f46',
                                border: '1px solid #6ee7b7',
                                textTransform: 'uppercase'
                              }}
                            >
                              <CheckCircle2 size={12} color="#059669" /> Conforme
                            </span>
                          )}

                          {item.status === 'no' && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 10px',
                                borderRadius: '999px',
                                fontSize: '0.7rem',
                                fontWeight: 900,
                                backgroundColor: '#fee2e2',
                                color: '#991b1b',
                                border: '1px solid #fca5a5',
                                textTransform: 'uppercase'
                              }}
                            >
                              <AlertTriangle size={12} color="#dc2626" /> Desvío Detectado
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          title="Quitar este punto del checklist"
                          onClick={() => {
                            setAudit((prev) => ({
                              ...prev,
                              checklist: prev.checklist.filter((_, i) => i !== idx)
                            }));
                          }}
                          style={{
                            margin: 0,
                            padding: '4px 8px',
                            borderRadius: '0.45rem',
                            backgroundColor: 'transparent',
                            color: '#ef4444',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {/* Pregunta + Botonera Conforme / Desvío / N/A */}
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: isMobile ? 'column' : 'row',
                          alignItems: isMobile ? 'stretch' : 'center',
                          justifyContent: 'space-between',
                          gap: '0.85rem',
                          marginBottom: '0.75rem'
                        }}
                      >
                        <div
                          style={{
                            flex: 1,
                            fontSize: isMobile ? '0.92rem' : '0.96rem',
                            fontWeight: 800,
                            color: 'var(--color-text)',
                            lineHeight: 1.45
                          }}
                        >
                          {item.question}
                        </div>

                        {/* Botones de Calificación con Alto Contraste y 100% Responsivos */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: '0.4rem',
                            minWidth: isMobile ? '100%' : '295px',
                            flexShrink: 0
                          }}
                        >
                          {(['si', 'no', 'na'] as const).map((status) => {
                            const isSelected = item.status === status;
                            const btnStyle = getStatusButtonStyles(status, isSelected);
                            return (
                              <button
                                key={status}
                                type="button"
                                onClick={() => {
                                  const newChecklist = [...audit.checklist];
                                  newChecklist[idx] = {
                                    ...newChecklist[idx],
                                    status,
                                    severity: newChecklist[idx].severity || 'major'
                                  };
                                  setAudit({ ...audit, checklist: newChecklist });
                                }}
                                style={{
                                  margin: 0,
                                  padding: isMobile ? '0.55rem 0.35rem' : '0.48rem 0.65rem',
                                  borderRadius: '0.6rem',
                                  fontSize: isMobile ? '0.73rem' : '0.75rem',
                                  cursor: 'pointer',
                                  textTransform: 'uppercase',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  whiteSpace: 'nowrap',
                                  transition: 'all 0.15s ease',
                                  ...btnStyle
                                }}
                              >
                                {status === 'si' && '✓ Conforme'}
                                {status === 'no' && '✗ Desvío'}
                                {status === 'na' && '• N/A'}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Campo de Observación / Evidencia */}
                      <div style={{ width: '100%' }}>
                        <input
                          type="text"
                          style={{
                            padding: '9px 13px',
                            margin: 0,
                            width: '100%',
                            boxSizing: 'border-box',
                            fontSize: '0.83rem',
                            fontWeight: 600,
                            borderRadius: '0.65rem',
                            backgroundColor:
                              item.status === 'no'
                                ? 'rgba(254, 226, 226, 0.35)'
                                : 'var(--color-background)',
                            color: 'var(--color-text)',
                            border:
                              item.status === 'no'
                                ? '1.5px solid #ef4444'
                                : '1px solid var(--color-border)'
                          }}
                          value={item.observation}
                          onChange={(e) => {
                            const newChecklist = [...audit.checklist];
                            newChecklist[idx] = {
                              ...newChecklist[idx],
                              observation: e.target.value
                            };
                            setAudit({ ...audit, checklist: newChecklist });
                          }}
                          placeholder={
                            item.status === 'no'
                              ? 'Describa la evidencia del desvío detectado (sector, equipo, condición observada)...'
                              : 'Observación o evidencia verificada en campo (opcional)...'
                          }
                        />
                      </div>

                      {/* Panel de Plan de Acción Correctiva (CAPA) cuando es DESVÍO */}
                      {item.status === 'no' && (
                        <div
                          style={{
                            marginTop: '0.75rem',
                            padding: isMobile ? '0.85rem' : '1rem',
                            borderRadius: '0.75rem',
                            backgroundColor: 'rgba(239, 68, 68, 0.07)',
                            border: '1.5px solid rgba(239, 68, 68, 0.4)',
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                            gap: '0.75rem'
                          }}
                        >
                          <div>
                            <label
                              style={{
                                ...fieldLabelStyle,
                                color: '#dc2626',
                                fontSize: '0.7rem',
                                marginBottom: '4px'
                              }}
                            >
                              Severidad del Hallazgo
                            </label>
                            <select
                              value={item.severity || 'major'}
                              onChange={(e) => {
                                const newChecklist = [...audit.checklist];
                                newChecklist[idx] = {
                                  ...newChecklist[idx],
                                  severity: e.target.value as any
                                };
                                setAudit({ ...audit, checklist: newChecklist });
                              }}
                              className="module-form-input"
                              style={{
                                padding: '7px 10px',
                                margin: 0,
                                fontSize: '0.8rem',
                                height: '38px',
                                width: '100%',
                                boxSizing: 'border-box'
                              }}
                            >
                              {SEVERITY_OPTIONS.map((sev) => (
                                <option key={sev.id} value={sev.id}>
                                  {sev.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label
                              style={{
                                ...fieldLabelStyle,
                                color: '#dc2626',
                                fontSize: '0.7rem',
                                marginBottom: '4px'
                              }}
                            >
                              Responsable de Acción
                            </label>
                            <input
                              type="text"
                              value={item.responsible || ''}
                              onChange={(e) => {
                                const newChecklist = [...audit.checklist];
                                newChecklist[idx] = {
                                  ...newChecklist[idx],
                                  responsible: e.target.value
                                };
                                setAudit({ ...audit, checklist: newChecklist });
                              }}
                              className="module-form-input"
                              style={{
                                padding: '7px 10px',
                                margin: 0,
                                fontSize: '0.8rem',
                                height: '38px',
                                width: '100%',
                                boxSizing: 'border-box'
                              }}
                              placeholder="Ej: Jefe de Mantenimiento / RRHH"
                            />
                          </div>

                          <div>
                            <label
                              style={{
                                ...fieldLabelStyle,
                                color: '#dc2626',
                                fontSize: '0.7rem',
                                marginBottom: '4px'
                              }}
                            >
                              Plazo / Fecha Compromiso
                            </label>
                            <input
                              type="date"
                              value={item.dueDate || ''}
                              onChange={(e) => {
                                const newChecklist = [...audit.checklist];
                                newChecklist[idx] = {
                                  ...newChecklist[idx],
                                  dueDate: e.target.value
                                };
                                setAudit({ ...audit, checklist: newChecklist });
                              }}
                              className="module-form-input"
                              style={{
                                padding: '7px 10px',
                                margin: 0,
                                fontSize: '0.8rem',
                                height: '38px',
                                width: '100%',
                                boxSizing: 'border-box'
                              }}
                            />
                          </div>

                          <div style={isMobile ? {} : { gridColumn: 'span 3' }}>
                            <label
                              style={{
                                ...fieldLabelStyle,
                                color: '#dc2626',
                                fontSize: '0.7rem',
                                marginBottom: '4px'
                              }}
                            >
                              Acción Correctiva / Medida Técnica Requerida
                            </label>
                            <input
                              type="text"
                              value={item.correctiveAction || ''}
                              onChange={(e) => {
                                const newChecklist = [...audit.checklist];
                                newChecklist[idx] = {
                                  ...newChecklist[idx],
                                  correctiveAction: e.target.value
                                };
                                setAudit({ ...audit, checklist: newChecklist });
                              }}
                              className="module-form-input"
                              style={{
                                padding: '8px 12px',
                                margin: 0,
                                fontSize: '0.82rem',
                                width: '100%',
                                boxSizing: 'border-box'
                              }}
                              placeholder="Indique la medida correctiva técnica o documental a implementar..."
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </ModuleFormSection>

          {/* 3. MINUTA DE CIERRE Y DICTAMEN TÉCNICO */}
          <ModuleFormSection title="3. Minuta de Reunión de Cierre y Dictamen Técnico" icon={<Clock />}>
            <div
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1.5px solid var(--color-border)',
                borderRadius: '1rem',
                padding: isMobile ? '1rem' : '1.35rem'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                  paddingBottom: '0.85rem',
                  borderBottom: '1px solid var(--color-border)'
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--color-text)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: '#F59E0B', display: 'inline-block' }} />
                    Síntesis Ejecutiva y Conclusión del Auditor
                  </div>
                  <p
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--color-text-muted)',
                      margin: '3px 0 0 0'
                    }}
                  >
                    Redactá manualmente o generá el dictamen técnico formal automáticamente según los resultados del checklist.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAutoGenerateConclusion}
                  style={{
                    margin: 0,
                    padding: '0.55rem 1rem',
                    borderRadius: '0.45rem',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    boxShadow: 'none'
                  }}
                >
                  Generar Dictamen Automático
                </button>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                  gap: '1rem'
                }}
              >
                <div>
                  <label style={fieldLabelStyle}>
                    <User size={13} style={{ opacity: 0.75 }} /> Participantes en la Reunión de Cierre
                  </label>
                  <input
                    type="text"
                    value={audit.closingMeeting.participants}
                    onChange={(e) =>
                      setAudit({
                        ...audit,
                        closingMeeting: { ...audit.closingMeeting, participants: e.target.value }
                      })
                    }
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    className="module-form-input"
                    placeholder="Nombres y cargos de los presentes en el cierre"
                  />
                </div>
                <div>
                  <label style={fieldLabelStyle}>
                    <Calendar size={13} style={{ opacity: 0.75 }} /> Fecha de Reunión de Cierre
                  </label>
                  <input
                    type="date"
                    value={audit.closingMeeting.date}
                    onChange={(e) =>
                      setAudit({
                        ...audit,
                        closingMeeting: { ...audit.closingMeeting, date: e.target.value }
                      })
                    }
                    style={{ padding: '10px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    className="module-form-input"
                  />
                </div>
                <div style={{ gridColumn: isMobile ? 'span 1' : 'span 2' }}>
                  <label style={fieldLabelStyle}>
                    <CheckCircle2 size={13} style={{ opacity: 0.75 }} /> Fortalezas y Aspectos Positivos Destacados
                  </label>
                  <textarea
                    value={audit.closingMeeting.strengths || ''}
                    onChange={(e) =>
                      setAudit({
                        ...audit,
                        closingMeeting: { ...audit.closingMeeting, strengths: e.target.value }
                      })
                    }
                    style={{ padding: '12px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    className="module-form-input"
                    rows={2}
                    placeholder="Buenas prácticas observadas, compromiso operativo, mejoras respecto a auditorías previas..."
                  />
                </div>
                <div style={{ gridColumn: isMobile ? 'span 1' : 'span 2' }}>
                  <label style={fieldLabelStyle}>
                    <Award size={13} style={{ opacity: 0.75 }} /> Conclusiones Generales y Dictamen Técnico del Auditor
                  </label>
                  <textarea
                    value={audit.closingMeeting.conclusions}
                    onChange={(e) =>
                      setAudit({
                        ...audit,
                        closingMeeting: { ...audit.closingMeeting, conclusions: e.target.value }
                      })
                    }
                    style={{ padding: '12px 14px', margin: 0, width: '100%', boxSizing: 'border-box' }}
                    className="module-form-input"
                    rows={5}
                    placeholder="Dictamen técnico de cumplimiento, síntesis de hallazgos críticos y plazos de adecuación..."
                  />
                </div>
              </div>
            </div>
          </ModuleFormSection>

          {/* 4. FIRMAS Y AUTORIZACIONES */}
          <ModuleFormSection title="4. Firmas y Autorizaciones EHS" icon={<Pencil />}>
            <div
              style={{
                backgroundColor: 'var(--color-background)',
                border: '1.5px solid var(--color-border)',
                borderRadius: '1rem',
                padding: isMobile ? '1rem' : '1.5rem'
              }}
            >
              {/* Custom visual switches */}
              <div
                className="no-print"
                style={{
                  marginBottom: '1.5rem',
                  padding: isMobile ? '0.9rem' : '1.2rem',
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.85rem'
                }}
              >
                <div
                  style={{
                    color: 'var(--color-text)',
                    fontWeight: 900,
                    fontSize: '0.8rem',
                    textTransform: 'uppercase'
                  }}
                >
                  INCLUIR FIRMAS EN EL DOCUMENTO:
                </div>
                <div
                  style={{
                    display: 'flex',
                    gap: '0.6rem',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    width: '100%'
                  }}
                >
                  {[
                    { id: 'operator', label: 'Persona Auditada / Responsable' },
                    {
                      id: 'professional',
                      label: audit.auditorRole || 'Profesional de Higiene y Seguridad'
                    },
                    { id: 'supervisor', label: 'Supervisión / Dirección' }
                  ].map((sig) => {
                    const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                    return (
                      <label
                        key={sig.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          cursor: 'pointer',
                          userSelect: 'none',
                          padding: '0.45rem 0.9rem',
                          borderRadius: '0.45rem',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          border: isChecked ? '1.5px solid #F59E0B' : '1px solid var(--color-border)',
                          backgroundColor: isChecked ? 'rgba(245, 158, 11, 0.1)' : 'var(--color-background)',
                          color: 'var(--color-text)'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setShowSignatures((s) => ({ ...s, [sig.id]: e.target.checked }))
                          }
                          className="hidden"
                        />
                        <div
                          style={{
                            width: '16px',
                            height: '16px',
                            borderRadius: '4px',
                            border: isChecked ? '1.5px solid #F59E0B' : '1.5px solid var(--color-border)',
                            backgroundColor: isChecked ? '#F59E0B' : 'transparent',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}
                        >
                          {isChecked && <CheckCircle2 size={11} color="#0B0D10" />}
                        </div>
                        <span>{sig.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* On-Sheet Visual Preview of PDF signature blocks */}
              <div style={{ marginBottom: '1.5rem' }}>
                <PdfSignatures
                  data={{
                    ...audit,
                    professionalSignature: professional.signature,
                    professionalName: professional.name,
                    professionalLicense: audit.license || professional.license,
                    professionalStamp: professional.stamp
                  }}
                  box1={
                    showSignatures.operator
                      ? {
                          title: 'PERSONA AUDITADA / RESPONSABLE',
                          subtitle: (audit.auditedPerson || 'Firma de Conformidad').toUpperCase(),
                          signatureUrl: audit.operatorSignature || null,
                          isProfessional: false
                        }
                      : null
                  }
                  box2={
                    showSignatures.professional
                      ? {
                          title: (
                            audit.auditorRole || 'PROFESIONAL DE HIGIENE Y SEGURIDAD'
                          ).toUpperCase(),
                          subtitle: (
                            audit.auditor ||
                            professional.name ||
                            'Profesional'
                          ).toUpperCase(),
                          signatureUrl: audit.signature || professional.signature || null,
                          stampUrl: professional.stamp || null,
                          isProfessional: true,
                          license: audit.license || professional.license
                        }
                      : null
                  }
                  box3={
                    showSignatures.supervisor
                      ? {
                          title: 'SUPERVISIÓN / DIRECCIÓN',
                          subtitle: 'Aprobación de Informe',
                          signatureUrl: audit.supervisorSignature || null,
                          isProfessional: false
                        }
                      : null
                  }
                />

                <PdfBrandingFooter />
              </div>

              {/* Interactive Signature Drawing Pads */}
              <div
                className="no-print"
                style={{
                  marginTop: '1.5rem',
                  paddingTop: '1.5rem',
                  borderTop: '1px solid var(--color-border)',
                  display: 'grid',
                  gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '1rem'
                }}
              >
                {showSignatures.operator && (
                  <div
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '0.85rem',
                      padding: '1rem'
                    }}
                  >
                    <SignatureCanvas
                      onSave={(sig) =>
                        setAudit((prev) => ({ ...prev, operatorSignature: sig || '' }))
                      }
                      initialImage={audit.operatorSignature}
                      label={`Firma de ${audit.auditedPerson || 'Persona Auditada / Responsable'}`}
                    />
                  </div>
                )}

                {showSignatures.professional && (
                  <div
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '0.85rem',
                      padding: '1rem'
                    }}
                  >
                    <SignatureCanvas
                      onSave={(sig) => setAudit((prev) => ({ ...prev, signature: sig || '' }))}
                      initialImage={audit.signature}
                      label={`Firma de ${audit.auditorRole || 'Profesional de Higiene y Seguridad'}`}
                    />
                  </div>
                )}

                {showSignatures.supervisor && (
                  <div
                    style={{
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '0.85rem',
                      padding: '1rem'
                    }}
                  >
                    <SignatureCanvas
                      onSave={(sig) =>
                        setAudit((prev) => ({ ...prev, supervisorSignature: sig || '' }))
                      }
                      initialImage={audit.supervisorSignature}
                      label="Firma de Supervisión / Dirección"
                    />
                  </div>
                )}
              </div>
            </div>
          </ModuleFormSection>
        </ModuleFormDocument>

        <ModuleActionBar
          actions={[
            {
              id: 'save',
              label: isMobile ? 'GUARDAR' : 'GUARDAR AUDITORÍA',
              icon: <Save size={18} />,
              variant: 'primary',
              onClick: () => requirePro(handleSave)
            },
            {
              id: 'preview',
              label: isMobile ? 'PREVIA' : 'PREVISUALIZAR A4',
              icon: <Eye size={18} />,
              variant: 'info',
              onClick: () => setShowPreviewModal(true)
            },
            {
              id: 'print',
              label: isMobile ? 'IMPRIMIR' : 'IMPRIMIR PDF',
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

      {/* Modal de Previsualización A4 en Vivo (Responsivo para Celular y Desktop) */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#0B0D10]/85">
          <div className="relative w-full max-w-[960px] h-[94dvh] flex flex-col bg-[#13161B] border border-[#232830] rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#13161B] select-none gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardCheck size={17} className="text-[#F59E0B] shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[#F8FAFC] leading-tight truncate m-0">
                    Vista Previa del Informe Oficial de Auditoría
                  </h2>
                  <p className="font-mono text-[11px] text-[#94A3B8] m-0 truncate">
                    Formato A4 Oficial · Ley 19.587 / ISO 45001:2018
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    setShowPreviewModal(false);
                    handleDirectPrint();
                  }}
                  style={{ margin: 0, boxShadow: 'none' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-md cursor-pointer border-none transition-colors"
                >
                  <Printer size={14} /> <span>Imprimir / PDF</span>
                </button>
                <button
                  onClick={() => setShowPreviewModal(false)}
                  style={{ margin: 0, padding: 0, width: '32px', height: '32px', boxShadow: 'none' }}
                  className="inline-flex items-center justify-center bg-[#1E242D] text-[#F8FAFC] border border-[#2D3542] rounded-md cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center">
              <div className="w-full max-w-[210mm] bg-white rounded-md border border-[#232830] h-fit">
                <AuditPdf
                  data={{
                    ...audit,
                    showSignatures,
                    createdAt: audit.createdAt || new Date().toISOString()
                  }}
                  customId="pdf-preview-audit"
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
        elementIdToPrint="pdf-content"
        title="Reporte de Auditoría"
        rawMessage={`Reporte de Auditoría: ${audit.title}`}
        text={`Reporte de Auditoría: ${audit.title}`}
        fileName={`Auditoria_${audit.title || 'Sin_Nombre'}.pdf`}
      />

      <div className="ats-pdf-offscreen" id="pdf-content">
        <AuditPdf
          data={{
            ...audit,
            showSignatures,
            createdAt: audit.createdAt || new Date().toISOString()
          }}
        />
      </div>
    </>
  );
}
