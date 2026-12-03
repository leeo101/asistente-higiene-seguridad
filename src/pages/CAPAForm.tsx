import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Save, RefreshCw, Shield, AlertTriangle, Clock, CheckCircle2, User, Calendar, FileText, Target, Info, Eye, Printer, Share2, Pencil } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { toast } from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ShareModal from '../components/ShareModal';
import CAPAPdf from '../components/CAPAPdf';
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
{ id: 'corrective', name: 'Correctiva', icon: '🔧' },
{ id: 'preventive', name: 'Preventiva', icon: '🛡️' },
{ id: 'improvement', name: 'Mejora', icon: '📈' },
{ id: 'containment', name: 'Contención', icon: '🚨' }];


const PRIORITY = {
  critical: { label: 'CRÍTICA', color: '#dc2626', days: 3, icon: '🚨' },
  high: { label: 'ALTA', color: '#f59e0b', days: 7, icon: '⚠️' },
  medium: { label: 'MEDIA', color: '#3b82f6', days: 15, icon: 'ℹ️' },
  low: { label: 'BAJA', color: '#16a34a', days: 30, icon: '✅' }
};

const labelStyle = {
  display: 'block',
  fontSize: '0.85rem',
  fontWeight: 800,
  color: 'var(--color-text)',
  marginBottom: '0.5rem',
  textTransform: 'uppercase',
  letterSpacing: '0.5px'
};
export default function CAPAForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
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
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                        <div className="min-w-0 flex-1">
                            <p className="m-0 text-xs font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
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
                                <div className="bg-[#eff6ff] p-[4px] rounded-[4px]"><FileText size={16} color="#3b82f6" /></div>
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
                                <div className="bg-[#f0fdf4] p-[4px] rounded-[4px]"><Shield size={16} color="#16a34a" /></div>
                                <label style={{ ...labelStyle }} className="m-[0]">Tipo de Acción</label>
                            </div>
                            <select
                value={capa.capaType}
                onChange={(e) => setCapa({ ...capa, capaType: e.target.value })}
                className="module-form-input">
                
                                {CAPA_TYPES.map((t) =>
                <option key={t.id} value={t.id} className="bg-[var(--color-surface)] text-[var(--color-text)]">
                                        {t.icon} {t.name}
                                    </option>
                )}
                            </select>
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <div className="bg-[#fef3c7] p-[4px] rounded-[4px]"><AlertTriangle size={16} color="#d97706" /></div>
                                <label style={{ ...labelStyle }} className="m-[0]">Prioridad</label>
                            </div>
                            <select
                value={capa.priority}
                onChange={(e) => setCapa({ ...capa, priority: e.target.value })}
                className="module-form-input">
                
                                {Object.entries(PRIORITY).map(([k, v]) =>
                <option key={k} value={k} className="bg-[var(--color-surface)] text-[var(--color-text)]">
                                        {v.icon} {v.label}
                                    </option>
                )}
                            </select>
                        </div>
                        <div>
                            <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                                <User size={16} className="text-[var(--color-primary-light)]" />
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
                                <Calendar size={16} className="text-[var(--color-primary-light)]" />
                                <label style={{ ...labelStyle }} className="m-[0]">Fecha Límite</label>
                            </div>
                            <input
                type="date"
                value={capa.dueDate}
                onChange={(e) => setCapa({ ...capa, dueDate: e.target.value })}
                className="module-form-input" />
              
                        </div>
                    </div>

                    <div className="mt-8">
                        <div className="flex items-center gap-[0.5rem] mb-[0.5rem]">
                            <Info size={16} className="text-[var(--color-primary-light)]" />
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
                        
                        <div className="capa-why-node capa-why-final-container mt-[1.5rem] p-[1.25rem]">
                            <div className="flex items-center gap-[0.5rem] mb-[0.75rem]">
                                <Target size={18} className="text-[#10b981]" />
                                <label style={{ ...labelStyle }} className="m-[0] text-[#10b981]">Causa Raíz Final Identificada</label>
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
                            <FileText size={16} className="text-[var(--color-primary-light)]" />
                            <label style={{ ...labelStyle }} className="m-[0]">Acciones Correctivas / Preventivas Detalladas</label>
                        </div>
                        <textarea
              value={capa.actionPlan || ''}
              onChange={(e) => setCapa({ ...capa, actionPlan: e.target.value })}
              className="module-form-input"
              rows={4}
              placeholder="1. Reparar... 2. Capacitar... 3. Modificar procedimiento..." />
            
                    </div>
                    
                    <div style={{ gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '1rem' : '1.5rem', padding: isMobile ? '1rem' : '1.5rem', borderRadius: isMobile ? '1rem' : 'var(--radius-xl)' }} className="grid bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border)]">
                        <div className="capa-verify-pill-group">
                            <button
              type="button"
              onClick={() => setCapa({ ...capa, verification: { effective: false, comments: '', ...(capa.verification || {}), implemented: !capa.verification?.implemented } })}
              className={`capa-verify-pill  border-[1px_solid_var(--glass-border)] ${capa.verification?.implemented ? 'capa-verify-pill-active-imp' : ''}`}>

              
                                <CheckCircle2 size={18} style={{ color: capa.verification?.implemented ? '#10b981' : 'var(--color-text-muted)' }} />
                                <span>Implementación Verificada</span>
                            </button>
                            <button
              type="button"
              onClick={() => setCapa({ ...capa, verification: { implemented: false, comments: '', ...(capa.verification || {}), effective: !capa.verification?.effective } })}
              className={`capa-verify-pill  border-[1px_solid_var(--glass-border)] ${capa.verification?.effective ? 'capa-verify-pill-active-eff' : ''}`}>

              
                                <CheckCircle2 size={18} style={{ color: capa.verification?.effective ? '#3b82f6' : 'var(--color-text-muted)' }} />
                                <span>Eficacia Comprobada</span>
                            </button>
                        </div>
                        <div>
                            <label className="block mb-2 text-sm font-semibold text-slate-400">Comentarios de Verificación</label>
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
                    <div className="capa-card rounded-[var(--radius-2xl)] p-[2rem]">
                        <div className="no-print mb-[2.5rem] bg-[rgba(255,_255,_255,_0.02)] border-[1px_solid_var(--glass-border-subtle)] rounded-[var(--radius-xl)] flex gap-[1.5rem] items-center justify-center" style={{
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
                    borderColor: item.active ? 'var(--color-primary)' : 'var(--color-border)',
                    background: item.active ? 'rgba(var(--color-primary-rgb), 0.1)' : 'transparent',
                    color: item.active ? 'var(--color-primary-light)' : 'var(--color-text-muted)'
                  }} className="rounded-[20px] border-[1px_solid] cursor-pointer font-[700] text-[0.85rem] flex items-center gap-[0.5rem] transition-[all_0.2s]">
                  
                                        <div style={{
                    background: item.active ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)'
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
              <div className="glass-card p-[1.25rem] rounded-[var(--radius-xl)] border-[1px_solid_var(--glass-border)]">
                                    <SignatureCanvas
                  onSave={(sig) => setCapa((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                  initialImage={capa.operatorSignature}
                  label="Firma de Responsable / Operador" />
                
                                </div>
              }
                            
                            {showSignatures.professional &&
              <div className="glass-card p-[1.25rem] rounded-[var(--radius-xl)] border-[1px_solid_var(--glass-border)]">
                                    <SignatureCanvas
                  onSave={(sig) => setCapa((prev) => ({ ...prev, signature: sig || '' }))}
                  initialImage={capa.signature}
                  label="Firma de Profesional Actuante" />
                
                                </div>
              }

                            {showSignatures.supervisor &&
              <div className="glass-card p-[1.25rem] rounded-[var(--radius-xl)] border-[1px_solid_var(--glass-border)]">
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
                { id: 'print', label: 'Imprimir', icon: <Printer size={18} />, variant: 'warning', onClick: () => requirePro(() => window.print()) },
                { id: 'share', label: 'Compartir', icon: <Share2 size={18} />, variant: 'info', onClick: () => requirePro(() => setShowShareModal(true)) },
                { id: 'save', label: 'Guardar CAPA', icon: <Save size={18} />, variant: 'primary', onClick: (e) => { e?.preventDefault(); requirePro(handleSave); } }
              ]}
            />

            <ShareModal
        isOpen={showShareModal}
        open={showShareModal}
        onClose={() => setShowShareModal(false)}
        elementIdToPrint="pdf-content"
        title="Acción CAPA"
        rawMessage={`Acción CAPA: ${capa.title}`}
        text={`Acción CAPA: ${capa.title}`}
        fileName={`CAPA_${capa.title || 'Sin_Nombre'}.pdf`} />
      

            <div className="ats-pdf-offscreen" id="pdf-content" aria-hidden="true">
                <CAPAPdf data={{ ...capa, showSignatures, createdAt: capa.createdAt || new Date().toISOString() }} />
            </div>
        </ModuleFormLayout>);

}
