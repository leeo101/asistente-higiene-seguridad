import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Save, RefreshCw, Shield, AlertTriangle, Clock, CheckCircle2, User, Calendar, FileText, Target, Info, Eye, Printer, Share2, Pencil, X } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useSync } from '../contexts/SyncContext';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import CAPAPdf, { formatCapaShortCode } from '../components/CAPAPdf';
import { printElementAsDocument } from '../utils/pdfHelper';
import { usePaywall } from '../hooks/usePaywall';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormDocument,
  ModuleFormSection,
  ModuleWizardFooter,
} from '../components/module';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import RootCauseAnalyzer from '../components/RootCauseAnalyzer';
import VoiceDictationButton from '../components/VoiceDictationButton';

const CAPA_TYPES = [
{ id: 'corrective', name: 'Correctiva' },
{ id: 'preventive', name: 'Preventiva' },
{ id: 'improvement', name: 'Mejora' },
{ id: 'containment', name: 'Contención' }];


const PRIORITY = {
  critical: { label: 'CRÍTICA', color: '#dc2626', days: 3 },
  high: { label: 'ALTA', color: '#d97706', days: 7 },
  medium: { label: 'MEDIA', color: '#475569', days: 15 },
  low: { label: 'BAJA', color: '#16a34a', days: 30 }
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 700,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  color: 'var(--color-text-muted)',
  marginBottom: '0.45rem',
  textTransform: 'uppercase',
  letterSpacing: '0.05em'
};
export default function CAPAForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const { isPro } = usePaywall();

  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });

  const [professional, setProfessional] = useState({
    name: '',
    license: '',
    signature: null as string | null,
    stamp: null as string | null
  });

  useDocumentTitle(isEdit ? 'Editar Acción CAPA' : 'Nueva Acción CAPA');
  const [capa, setCapa] = useState({
    id: `CAPA-${Date.now()}`,
    createdAt: new Date().toISOString(),
    title: '',
    capaType: 'corrective',
    priority: 'medium',
    responsible: '',
    dueDate: '',
    description: '',
    rootCauseMethod: '5why',
    rootCause: {
      why1: '',
      why2: '',
      why3: '',
      why4: '',
      why5: '',
      ishikawa: {
        manpower: '',
        method: '',
        machine: '',
        material: '',
        measurement: '',
        environment: ''
      },
      finalCause: ''
    },
    actionPlan: '',
    verification: {
      implemented: false,
      effective: false,
      comments: ''
    },
    tags: [],
    signature: '',
    operatorSignature: '',
    supervisorSignature: '',
    showSignatures: {
      operator: true,
      supervisor: true,
      professional: true
    }
  });

  // Cargar datos del profesional
  useEffect(() => {
    const savedData = localStorage.getItem('personalData');
    const savedSigData = localStorage.getItem('signatureStampData');
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData) {
      try {
        const parsed = JSON.parse(savedSigData);
        signature = parsed.signature || signature;
        stamp = parsed.stamp || null;
      } catch (e) {
        console.error("Error parsing signature data", e);
      }
    }

    if (savedData) {
      try {
        const data = JSON.parse(savedData);
        setProfessional({
          name: data.name || '',
          license: data.license || '',
          signature: signature,
          stamp: stamp
        });
      } catch (e) {
        console.error("Error parsing professional data", e);
        setProfessional((prev) => ({ ...prev, signature, stamp }));
      }
    } else {
      setProfessional((prev) => ({ ...prev, signature, stamp }));
    }
  }, []);

  useEffect(() => {
    if (location.state?.editData) {
      const editData = location.state.editData;
      setCapa((prev) => ({
        ...prev,
        ...editData,
        rootCause: {
          ...prev.rootCause,
          ...(editData.rootCause || {}),
          ishikawa: {
            ...prev.rootCause.ishikawa,
            ...(editData.rootCause?.ishikawa || {})
          }
        },
        verification: {
          ...prev.verification,
          ...(editData.verification || {})
        },
        operatorSignature: editData.operatorSignature || '',
        supervisorSignature: editData.supervisorSignature || '',
        signature: editData.signature || '',
        showSignatures: editData.showSignatures || { operator: true, supervisor: true, professional: true }
      }));
      if (editData.showSignatures) {
        setShowSignatures(editData.showSignatures);
      }
      setIsEdit(true);
    }
  }, [location.state]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleSave = () => {
    if (!capa.title || !capa.description) {
      toast.error('Por favor complete los campos obligatorios (*)');
      return;
    }

    const saved = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    let updated;

    if (isEdit) {
      updated = saved.map((c: any) => c.id === capa.id ? { ...capa, showSignatures } : c);
      toast.success('Acción CAPA actualizada');
    } else {
      const newCapa = {
        ...capa,
        id: `CAPA-${Date.now()}`,
        createdAt: new Date().toISOString(),
        status: 'open',
        showSignatures
      };
      updated = [newCapa, ...saved];
      toast.success('Acción CAPA guardada');
    }

    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    navigate('/capa');
  };

  return (
        <ModuleFormLayout className="pt-24 pb-32">
            <ModuleFormToolbar
          title={isEdit ? 'Editar Acción CAPA' : 'Nueva Acción CAPA'}
          subtitle={isEdit ? 'Actualice la información de la acción correctiva o preventiva en curso.' : 'Registre una nueva acción para el proceso de mejora continua.'}
          icon={<Shield />} />
        
        <ModuleFormDocument className="ats-editor-panel">
            <ModuleFormSection title="Metadatos Principales" icon={<Target />}>
                <div className="flex flex-col gap-6 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                        <div className="min-w-0 flex-1">
                            <p className="m-0 font-mono text-xs font-bold uppercase tracking-wide text-[var(--color-text)]">
                                Dictado Manos Libres en Campo (IA)
                            </p>
                            <p className="m-0 mt-0.5 text-xs text-[var(--color-text-muted)]">
                                Contá el hallazgo, la causa y la acción requerida; la IA completa el formulario automáticamente.
                            </p>
                        </div>
                        <VoiceDictationButton
                            enableAI
                            size="md"
                            label="Dictar CAPA"
                            aiSchema={{
                              title: 'Título breve y técnico del hallazgo o no conformidad',
                              capaType: 'Solo uno de: corrective, preventive, improvement, containment',
                              priority: 'Solo uno de: critical, high, medium, low',
                              responsible: 'Nombre o rol del responsable si se menciona',
                              description: 'Descripción técnica detallada del problema o no conformidad',
                              finalCause: 'Causa raíz probable del problema',
                              actionPlan: 'Plan de acción correctiva o preventiva concreta a implementar',
                            }}
                            onTranscript={(text) => {
                              setCapa((prev) => ({ ...prev, description: text }));
                            }}
                            onSmartExtract={(fields) => {
                              const validTypes = ['corrective', 'preventive', 'improvement', 'containment'];
                              const validPriorities = ['critical', 'high', 'medium', 'low'];
                              setCapa((prev) => ({
                                ...prev,
                                title: fields.title || prev.title,
                                capaType: validTypes.includes(fields.capaType) ? fields.capaType : prev.capaType,
                                priority: validPriorities.includes(fields.priority) ? fields.priority : prev.priority,
                                responsible: fields.responsible || prev.responsible,
                                description: fields.description || prev.description,
                                actionPlan: fields.actionPlan || prev.actionPlan,
                                rootCause: {
                                  ...prev.rootCause,
                                  finalCause: fields.finalCause || prev.rootCause.finalCause,
                                },
                              }));
                            }}
                        />
                    </div>
                    <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '1rem' : '1.5rem' }} className="grid">
                        <div style={isMobile ? {} : { gridColumn: 'span 2' }}>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <FileText size={15} className="text-[var(--color-text-muted)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Título de la Acción *</label>
                            </div>
                            <input
                type="text"
                value={capa.title}
                onChange={(e) => setCapa({ ...capa, title: e.target.value })}
                className="module-form-input"
                placeholder="Ej: Fugas detectadas en sector de químicos" />
              
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <Shield size={15} className="text-[var(--color-text-muted)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Tipo de Acción</label>
                            </div>
                            <select
                value={capa.capaType}
                onChange={(e) => setCapa({ ...capa, capaType: e.target.value })}
                className="module-form-input">
                
                                {CAPA_TYPES.map((t) =>
                <option key={t.id} value={t.id} className="bg-[var(--color-surface)] text-[var(--color-text)]">
                                        {t.name}
                                    </option>
                )}
                            </select>
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <AlertTriangle size={15} className="text-[var(--color-text-muted)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Prioridad</label>
                            </div>
                            <select
                value={capa.priority}
                onChange={(e) => setCapa({ ...capa, priority: e.target.value })}
                className="module-form-input">
                
                                {Object.entries(PRIORITY).map(([k, v]) =>
                <option key={k} value={k} className="bg-[var(--color-surface)] text-[var(--color-text)]">
                                        {v.label}
                                    </option>
                )}
                            </select>
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <User size={14} className="text-[var(--color-text-muted)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Responsable</label>
                            </div>
                            <input
                type="text"
                value={capa.responsible}
                onChange={(e) => setCapa({ ...capa, responsible: e.target.value })}
                className="module-form-input"
                placeholder="Nombre del responsable" />
              
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <Calendar size={14} className="text-[var(--color-text-muted)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Fecha Límite</label>
                            </div>
                            <input
                type="date"
                value={capa.dueDate}
                onChange={(e) => setCapa({ ...capa, dueDate: e.target.value })}
                className="module-form-input" />
              
                        </div>
                    </div>

                    <div className="mt-6">
                        <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                            <Info size={14} className="text-[var(--color-text-muted)]" />
                            <label style={{ ...labelStyle }} className="m-[0]">Descripción del Problema / No Conformidad *</label>
                        </div>
                        <textarea
              value={capa.description}
              onChange={(e) => setCapa({ ...capa, description: e.target.value })}
              className="module-form-input"
              rows={4}
              placeholder="Describa de manera clara y precisa la no conformidad o problema detectado..." />
            
                    </div>

                    <div className="mt-8">
                        <RootCauseAnalyzer
                          problemStatement={capa.description}
                          initialData={{
                            method: (capa.rootCauseMethod as any) || '5why',
                            whys: [
                              (capa.rootCause as any)?.why1 || '',
                              (capa.rootCause as any)?.why2 || '',
                              (capa.rootCause as any)?.why3 || '',
                              (capa.rootCause as any)?.why4 || '',
                              (capa.rootCause as any)?.why5 || ''
                            ],
                            ishikawa: {
                              manpower: typeof (capa.rootCause?.ishikawa as any)?.manpower === 'string' 
                                ? [(capa.rootCause?.ishikawa as any)?.manpower].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.manpower || [],
                              methodology: typeof (capa.rootCause?.ishikawa as any)?.method === 'string'
                                ? [(capa.rootCause?.ishikawa as any)?.method].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.methodology || [],
                              machinery: typeof (capa.rootCause?.ishikawa as any)?.machine === 'string'
                                ? [(capa.rootCause?.ishikawa as any)?.machine].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.machinery || [],
                              materials: typeof (capa.rootCause?.ishikawa as any)?.material === 'string'
                                ? [(capa.rootCause?.ishikawa as any)?.material].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.materials || [],
                              measurement: typeof (capa.rootCause?.ishikawa as any)?.measurement === 'string'
                                ? [(capa.rootCause?.ishikawa as any)?.measurement].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.measurement || [],
                              environment: typeof (capa.rootCause?.ishikawa as any)?.environment === 'string'
                                ? [(capa.rootCause?.ishikawa as any)?.environment].filter(Boolean)
                                : (capa.rootCause?.ishikawa as any)?.environment || []
                            },
                            rootCauseSummary: (capa.rootCause as any)?.finalCause || ''
                          }}
                          onChange={(rcaData) => {
                            setCapa((prev: any) => ({
                              ...prev,
                              rootCauseMethod: rcaData.method,
                              rootCause: {
                                ...prev.rootCause,
                                why1: rcaData.whys[0] || '',
                                why2: rcaData.whys[1] || '',
                                why3: rcaData.whys[2] || '',
                                why4: rcaData.whys[3] || '',
                                why5: rcaData.whys[4] || '',
                                ishikawa: rcaData.ishikawa,
                                finalCause: rcaData.rootCauseSummary
                              }
                            }));
                          }}
                        />
                    </div>
                        
                        <div className="mt-5 p-4 rounded-lg border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] bg-[var(--color-background)]">
                            <div className="flex items-center gap-2 mb-2">
                                <Target size={15} className="text-[#F59E0B]" />
                                <label style={{ ...labelStyle }} className="m-0">Causa Raíz Final Identificada</label>
                            </div>
                            <input
                type="text"
                value={capa.rootCause?.finalCause || ''}
                onChange={(e) => setCapa({ ...capa, rootCause: { ...(capa.rootCause || {}), finalCause: e.target.value } as any })}
                className="module-form-input"
                placeholder="La causa fundamental identificada es..." />
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Plan de Acción y Verificación" icon={<Target />}>
                    <div className="mb-6">
                        <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                            <FileText size={14} className="text-[var(--color-text-muted)]" />
                            <label style={{ ...labelStyle }} className="m-[0]">Acciones Correctivas / Preventivas Detalladas</label>
                        </div>
                        <textarea
              value={capa.actionPlan || ''}
              onChange={(e) => setCapa({ ...capa, actionPlan: e.target.value })}
              className="module-form-input"
              rows={4}
              placeholder="1. Reparar... 2. Capacitar... 3. Modificar procedimiento..." />
            
                    </div>
                    
                    <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '1rem' : '1.25rem' }} className="grid p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
                        <div className="flex flex-col gap-2.5 justify-center">
                            <button
              type="button"
              onClick={() => setCapa({ ...capa, verification: { effective: false, comments: '', ...(capa.verification || {}), implemented: !capa.verification?.implemented } })}
              style={{ boxShadow: 'none', margin: 0 }}
              className={`w-full px-3.5 py-2.5 rounded-md border text-xs font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                capa.verification?.implemented
                  ? 'bg-emerald-500/10 border-[#16A34A] text-[#16A34A]'
                  : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B]'
              }`}>
                                <CheckCircle2 size={16} />
                                <span>Implementación Verificada</span>
                            </button>
                            <button
              type="button"
              onClick={() => setCapa({ ...capa, verification: { implemented: false, comments: '', ...(capa.verification || {}), effective: !capa.verification?.effective } })}
              style={{ boxShadow: 'none', margin: 0 }}
              className={`w-full px-3.5 py-2.5 rounded-md border text-xs font-bold flex items-center gap-2.5 cursor-pointer transition-colors ${
                capa.verification?.effective
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[var(--color-text)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B]'
              }`}>
                                <CheckCircle2 size={16} className={capa.verification?.effective ? 'text-[#F59E0B]' : ''} />
                                <span>Eficacia Comprobada (ISO 45001 10.2)</span>
                            </button>
                        </div>
                        <div>
                            <label style={{ ...labelStyle }}>Comentarios de Verificación</label>
                            <textarea
              value={capa.verification?.comments || ''}
              onChange={(e) => setCapa({ ...capa, verification: { implemented: false, effective: false, ...(capa.verification || {}), comments: e.target.value } })}
              className="module-form-input"
              rows={3}
              placeholder="Resultados de la verificación de eficacia..." />
            
                        </div>
                    </div>
            </ModuleFormSection>

            <ModuleFormSection title="Firmas y Autorizaciones" icon={<Pencil />}>
                    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                        <div className="no-print mb-6 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg flex gap-4 items-center justify-center" style={{
              padding: isMobile ? '1rem' : '1.5rem',
              flexDirection: isMobile ? 'column' : 'row'
            }}>
                            <div className="text-[0.85rem] font-[800] text-[var(--color-text-muted)] uppercase tracking-wider">
                                INCLUIR FIRMAS EN EL DOCUMENTO:
                            </div>
                            <div className="flex gap-[0.75rem] flex-wrap justify-center">
                                {[
                { id: 'operator', label: 'Responsable / Operador', active: showSignatures.operator },
                { id: 'professional', label: 'Profesional Actuante', active: showSignatures.professional },
                { id: 'supervisor', label: 'Supervisión / Cierre', active: showSignatures.supervisor }].
                map((item) =>
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setShowSignatures((s) => ({ ...s, [item.id]: !s[item.id as keyof typeof showSignatures] }))}
                  style={{
                    padding: isMobile ? '0.4rem 0.75rem' : '0.5rem 1rem',
                    borderColor: item.active ? '#F59E0B' : 'var(--color-border)',
                    background: item.active ? 'rgba(245, 158, 11, 0.12)' : 'transparent',
                    color: item.active ? 'var(--color-text)' : 'var(--color-text-muted)',
                    boxShadow: 'none'
                  }} className="rounded-[20px] border-[1px_solid] cursor-pointer font-[700] text-[0.85rem] flex items-center gap-[0.5rem] transition-[all_0.2s]">
                  
                                        <div style={{
                    background: item.active ? '#F59E0B' : 'var(--color-border)'
                  }} className="w-[12px] h-[12px] rounded-[50%] flex items-center justify-center transition-[all_0.2s]">
                                            {item.active && <CheckCircle2 size={8} color="#fff" />}
                                        </div>
                                        {item.label}
                                    </button>
                )}
                            </div>
                        </div>

                        <div className="mb-[2.5rem]">
                            <PdfSignatures
                data={{
                  ...capa,
                  professionalSignature: professional.signature,
                  professionalName: professional.name,
                  professionalLicense: professional.license,
                  professionalStamp: professional.stamp
                }}
                box1={showSignatures.operator ? {
                  title: 'RESPONSABLE / OPERADOR',
                  subtitle: 'Firma de Conformidad',
                  signatureUrl: capa.operatorSignature || null,
                  isProfessional: false
                } : null}
                box2={showSignatures.professional ? {
                  title: 'PROFESIONAL ACTUANTE',
                  subtitle: (professional.name || 'Profesional').toUpperCase(),
                  signatureUrl: capa.signature || professional.signature || null,
                  stampUrl: professional.stamp || null,
                  isProfessional: true,
                  license: professional.license
                } : null}
                box3={showSignatures.supervisor ? {
                  title: 'SUPERVISIÓN / CIERRE',
                  subtitle: 'Aprobación y Cierre CAPA',
                  signatureUrl: capa.supervisorSignature || null,
                  isProfessional: false
                } : null} />
              
            <PdfBrandingFooter />
                        </div>

                        <div className="no-print mt-[2rem] pt-[2rem] border-t border-[var(--color-border)] grid gap-[1.5rem]" style={{
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))'
            }}>
                            {showSignatures.operator &&
              <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                                    <SignatureCanvas
                  onSave={(sig) => setCapa((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                  initialImage={capa.operatorSignature}
                  label="Firma de Responsable / Operador" />
                
                                </div>
              }
                            
                            {showSignatures.professional &&
              <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                                    <SignatureCanvas
                  onSave={(sig) => setCapa((prev) => ({ ...prev, signature: sig || '' }))}
                  initialImage={capa.signature}
                  label="Firma de Profesional Actuante" />
                
                                </div>
              }

                            {showSignatures.supervisor &&
              <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)]">
                                    <SignatureCanvas
                  onSave={(sig) => setCapa((prev) => ({ ...prev, supervisorSignature: sig || '' }))}
                  initialImage={capa.supervisorSignature}
                  label="Firma de Supervisión / Cierre" />
                
                                </div>
              }
                        </div>
                    </div>
            </ModuleFormSection>
        </ModuleFormDocument>

            <ModuleWizardFooter
              currentStep={1}
              totalSteps={1}
              onPrev={() => navigate('/capa')}
              onNext={() => {}}
              finalActions={[
                { id: 'clear', label: 'Cancelar', icon: <ArrowLeft size={18} />, variant: 'danger', onClick: () => navigate('/capa') },
                { id: 'preview', label: 'Previsualizar A4', icon: <Eye size={18} />, variant: 'secondary', onClick: () => setPreviewModalOpen(true) },
                { id: 'print', label: 'Imprimir', icon: <Printer size={18} />, variant: 'warning', onClick: () => requirePro(() => printElementAsDocument('pdf-content', formatCapaShortCode(capa.id), false)) },
                { id: 'share', label: 'Compartir', icon: <Share2 size={18} />, variant: 'info', onClick: () => requirePro(() => setShowShareModal(true)) },
                { id: 'save', label: 'Guardar CAPA', icon: <Save size={18} />, variant: 'primary', onClick: (e) => { e?.preventDefault(); requirePro(handleSave); } }
              ]}
            />

            {previewModalOpen && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-[#0B0D10]/85">
                <div className="relative w-full max-w-[960px] h-[92dvh] flex flex-col bg-[#13161B] border border-[#232830] rounded-lg overflow-hidden">
                  <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#13161B] select-none shrink-0 gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Shield size={17} className="text-[#F59E0B] shrink-0" />
                      <div className="min-w-0">
                        <h2 className="text-sm font-bold text-[#F8FAFC] leading-tight truncate m-0">
                          Vista Previa A4 — Plan de Acción CAPA
                        </h2>
                        <p className="font-mono text-[11px] text-[#94A3B8] m-0 truncate">
                          ISO 45001 (Cláusula 10.2) · {capa.title || 'Nueva Acción CAPA'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewModalOpen(false);
                          requirePro(() => printElementAsDocument('pdf-content', formatCapaShortCode(capa.id), false));
                        }}
                        style={{ margin: 0, boxShadow: 'none' }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md cursor-pointer transition-colors"
                      >
                        <Printer size={14} /> Imprimir / PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewModalOpen(false)}
                        style={{ margin: 0, padding: 0, width: '32px', height: '32px', boxShadow: 'none' }}
                        className="inline-flex items-center justify-center bg-[#1E242D] text-[#F8FAFC] border border-[#2D3542] rounded-md cursor-pointer"
                        title="Cerrar vista previa"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10]">
                    <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md border border-[#232830] h-fit">
                      <CAPAPdf
                        data={{ ...capa, showSignatures, createdAt: capa.createdAt || new Date().toISOString() }}
                        customId="pdf-preview-capa"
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
        title="Acción CAPA"
        rawMessage={`Acción CAPA: ${capa.title}`}
        text={`Acción CAPA: ${capa.title}`}
        fileName={`${formatCapaShortCode(capa.id)}.pdf`} />
      

            <div className="ats-pdf-offscreen" id="pdf-content" aria-hidden="true">
                <CAPAPdf data={{ ...capa, showSignatures, createdAt: capa.createdAt || new Date().toISOString() }} />
            </div>
        </ModuleFormLayout>);

}
