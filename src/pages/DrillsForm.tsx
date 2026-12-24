import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Save, Play, Square, Building2, Flame, Users, 
  Clock, Share2, Printer, Siren, RotateCcw
} from 'lucide-react';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';
import ShareModal from '../components/ShareModal';
import VoiceDictationButton from '../components/VoiceDictationButton';
import DrillPdfGenerator from '../components/DrillPdfGenerator';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import { usePaywall } from '../hooks/usePaywall';
import AdBanner from '../components/AdBanner';
import SignatureCanvas from '../components/SignatureCanvas';
import AnimatedPage from '../components/AnimatedPage';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getDrillLocalTodayIso } from '../utils/drillHelpers';

export default function DrillsForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const location = useLocation();
  const editData = location.state?.editData;
  const duplicateData = location.state?.duplicateData;

  useDocumentTitle(editData ? 'Editar Simulacro' : 'Registro de Simulacro');
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();

  // Timer state
  const [isRunning, setIsRunning] = useState(false);
  const [timeInSeconds, setTimeInSeconds] = useState(editData?.tiempoTotalSegundos || 0);
  const timerRef = useRef<any>(null);

  // Form state
  const [formData, setFormData] = useState(() => {
    if (editData) return editData;
    if (duplicateData) {
      return {
        ...duplicateData,
        id: undefined,
        companyId: duplicateData.companyId || activeCompany?.id,
        fecha: getDrillLocalTodayIso(),
        hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        signature: '',
        operatorSignature: '',
        supervisorSignature: '',
        professionalSignature: '',
      };
    }
    return {
    companyId: activeCompany?.id,
    empresa: activeCompany?.name || '',
    fecha: getDrillLocalTodayIso(),
    hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    hipotesis: 'Incendio',
    origen: '',
    manualMinutes: '',
    manualSeconds: '',
    evacuados: '',
    heridosSimulados: '0',
    puntosEncuentro: '',
    viasEscape: '',
    alarmaSonó: 'Sí',
    rolCumplido: 'Sí',
    observaciones: '',
    signature: '',
    operatorSignature: '',
    supervisorSignature: '',
    professionalSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  };
  });

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null
  });

  const setShowSignatures = (updater: any) => {
    setFormData((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = formData.showSignatures || { operator: true, professional: true, supervisor: true };
  const [showShareModal, setShowShareModal] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (editData) {
      setFormData({
        ...editData,
        operatorSignature: editData.operatorSignature || '',
        professionalSignature: editData.professionalSignature || '',
        supervisorSignature: editData.supervisorSignature || editData.signature || '',
        signature: editData.signature || editData.supervisorSignature || '',
        showSignatures: editData.showSignatures || { operator: true, professional: true, supervisor: true }
      });
    }
  }, [editData]);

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
      } catch (e) {}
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
      } catch (e) {}
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }
  }, []);

  // Timer interval effect
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeInSeconds((prev: number) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  // Timer controls
  const toggleTimer = () => setIsRunning(!isRunning);
  const resetTimer = () => {
    setIsRunning(false);
    setTimeInSeconds(0);
    setFormData((p: any) => ({ ...p, manualMinutes: '', manualSeconds: '' }));
  };

  // Auto-update manual fields based on timer
  useEffect(() => {
    if (timeInSeconds > 0) {
      const m = Math.floor(timeInSeconds / 60);
      const s = timeInSeconds % 60;
      setFormData((p: any) => ({
        ...p,
        manualMinutes: m.toString(),
        manualSeconds: s.toString()
      }));
    }
  }, [timeInSeconds]);

  const handleInput = (field: string, value: any) => {
    setFormData((p: any) => ({ ...p, [field]: value }));
  };

  const doSave = () => {
    if (!formData.empresa || !formData.origen) {
      toast.error('Complete la empresa y el origen del siniestro.');
      return;
    }

    const mins = parseInt(formData.manualMinutes || 0);
    const secs = parseInt(formData.manualSeconds || 0);

    if (mins === 0 && secs === 0) {
      toast.error('Debe registrar un tiempo de evacuación válido.');
      return;
    }

    const report = {
      ...formData,
      id: editData?.id || Date.now().toString(),
      companyId: formData.companyId || activeCompany?.id,
      date: editData?.date || new Date().toISOString(),
      evaluador: editData?.evaluador || currentUser?.displayName || 'Profesional HSE',
      tiempoVisual: `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`,
      tiempoTotalSegundos: mins * 60 + secs,
      professionalSignature: formData.professionalSignature || professional.signature,
      professionalName: formData.professionalName || professional.name,
      professionalLicense: formData.professionalLicense || professional.license,
      professionalStamp: formData.professionalStamp || professional.stamp
    };

    let history = safeGetLocalStorage<any[]>('drills_history', []);

    if (editData) {
      history = history.map((item: any) => item.id === editData.id ? report : item);
    } else {
      history.unshift(report);
    }

    localStorage.setItem('drills_history', JSON.stringify(history));
    syncCollection('drills_history', history);

    toast.success(editData ? 'Simulacro actualizado correctamente.' : 'Simulacro registrado con éxito.');
    navigate('/drills');
  };

  const handleSave = () => doSave();
  const handlePrint = () => requirePro(() => {
    const el = document.getElementById('pdf-content');
    if (el) {
      document.body.classList.add('printing-isolated');
      el.classList.add('isolated-print-target');
    }
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-isolated');
      if (el) el.classList.remove('isolated-print-target');
    }, 1000);
  });

  const formatDisplayTime = (totalSecs: number) => {
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <AnimatedPage>
      <ModuleFormLayout>
        <div className="no-print">
          <ShareModal
            isOpen={showShareModal}
            open={showShareModal}
            onClose={() => setShowShareModal(false)}
            title="Compartir Acta de Simulacro"
            text={`🔔 Acta de Simulacro de Evacuación\n🏢 Empresa: ${formData.empresa}\n📅 Fecha: ${formData.fecha}\n⏱️ Tiempo: ${formData.manualMinutes}:${formData.manualSeconds}\n\nEnviado desde Asistente HYS`}
            rawMessage={`🔔 Acta de Simulacro de Evacuación\n🏢 Empresa: ${formData.empresa}\n📅 Fecha: ${formData.fecha}\n⏱️ Tiempo: ${formData.manualMinutes}:${formData.manualSeconds}\n\nEnviado desde Asistente HYS`}
            elementIdToPrint="pdf-content"
            fileName={`Simulacro_${formData.empresa || 'Registro'}.pdf`} 
          />

          <div className="no-print pt-4 mb-6">
            <ModuleFormToolbar
              title={editData ? 'Editar Acta de Simulacro' : 'Registro de Simulacro'}
              subtitle="Gestión y Evaluación de Prácticas de Evacuación"
              icon={<Siren size={32} color="#ffffff" />}
              onBack={() => navigate('/drills')}
            />
            <div className="mt-3 flex justify-end">
              <VoiceDictationButton
                enableAI
                label="Dictar acta de simulacro (IA)"
                aiSchema={{
                  empresa: 'Empresa o establecimiento',
                  origen: 'Sector de origen del siniestro simulado',
                  evacuados: 'Cantidad de personas evacuadas (número)',
                  puntosEncuentro: 'Puntos de encuentro utilizados',
                  viasEscape: 'Vías de escape y salidas',
                  observaciones: 'Observaciones, demoras y oportunidades de mejora',
                }}
                onTranscript={(text) =>
                  setFormData((prev: any) => ({
                    ...prev,
                    observaciones: prev.observaciones ? `${prev.observaciones} ${text}` : text,
                  }))
                }
                onSmartExtract={(fields) =>
                  setFormData((prev: any) => ({
                    ...prev,
                    empresa: fields.empresa || prev.empresa,
                    origen: fields.origen || prev.origen,
                    evacuados: fields.evacuados || prev.evacuados,
                    puntosEncuentro: fields.puntosEncuentro || prev.puntosEncuentro,
                    viasEscape: fields.viasEscape || prev.viasEscape,
                    observaciones: fields.observaciones || prev.observaciones,
                  }))
                }
              />
            </div>
          </div>

          {/* Cronómetro Flotante / Evaluador */}
          <div className={`rounded-lg overflow-hidden mb-6 p-6 flex flex-col items-center border-2 transition-colors ${isRunning ? 'bg-[#DC2626]/5 border-[#DC2626]' : 'bg-[var(--color-surface)] border-[var(--color-border)]'}`}>
            <div className={`text-[11px] font-bold uppercase tracking-widest flex items-center gap-2 mb-1 ${isRunning ? 'text-[#DC2626]' : 'text-[var(--color-text-muted)]'}`}>
              <Clock size={14} /> Cronómetro de Evacuación en Tiempo Real
            </div>
            <div className={`font-mono font-bold text-6xl md:text-7xl leading-none my-4 ${isRunning ? 'text-[#DC2626] animate-pulse' : 'text-[var(--color-text)]'}`}>
              {formatDisplayTime(timeInSeconds)}
            </div>

            <div className="flex gap-3">
              {isRunning ? (
                <button
                  type="button"
                  onClick={toggleTimer}
                  className="px-5 py-2.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white font-bold text-xs flex items-center gap-2 border-none cursor-pointer transition-colors"
                >
                  <Square size={15} fill="currentColor" /> Detener Evacuación
                </button>
              ) : (
                <button
                  type="button"
                  onClick={toggleTimer}
                  className="px-5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs flex items-center gap-2 border-none cursor-pointer transition-colors"
                >
                  <Play size={15} fill="currentColor" /> {timeInSeconds === 0 ? 'Dar Alarma (Iniciar)' : 'Reanudar'}
                </button>
              )}
              <button
                type="button"
                onClick={resetTimer}
                disabled={isRunning || timeInSeconds === 0}
                style={{ opacity: isRunning || timeInSeconds === 0 ? 0.4 : 1 }}
                className="p-2.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] cursor-pointer transition-colors"
                title="Reiniciar cronómetro"
              >
                <RotateCcw size={16} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <ModuleFormSection title="Datos del Establecimiento" icon={<Building2 />}>
              <div className="flex flex-col gap-4">
                <div>
                  <label className="block mb-2 text-sm font-extrabold text-slate-700 dark:text-slate-300">Empresa / Instalación</label>
                  <input 
                    type="text" 
                    value={formData.empresa} 
                    onChange={(e) => handleInput('empresa', e.target.value)} 
                    placeholder="Ej. Planta Logística Sur" 
                    className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:ring-2 focus:ring-amber-500 outline-none font-bold text-slate-900 dark:text-slate-100" 
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block mb-2 text-sm font-extrabold text-slate-700 dark:text-slate-300">Fecha</label>
                    <input 
                      type="date" 
                      value={formData.fecha} 
                      onChange={(e) => handleInput('fecha', e.target.value)} 
                      className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none" 
                    />
                  </div>
                  <div>
                    <label className="block mb-2 text-sm font-extrabold text-slate-700 dark:text-slate-300">Hora Evacuación</label>
                    <input 
                      type="time" 
                      value={formData.hora} 
                      onChange={(e) => handleInput('hora', e.target.value)} 
                      className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none" 
                    />
                  </div>
                </div>
              </div>
            </ModuleFormSection>

            <ModuleFormSection title="Hipótesis de Emergencia" icon={<Flame />}>
              <div className="flex flex-col gap-4">
                <div>
                  <label className="block mb-2 text-sm font-extrabold text-slate-700 dark:text-slate-300">Tipo de Emergencia</label>
                  <select 
                    value={formData.hipotesis} 
                    onChange={(e) => handleInput('hipotesis', e.target.value)} 
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-amber-500 outline-none font-bold">
                    <option value="Incendio">Incendio Estructural</option>
                    <option value="Sismo">Sismo / Terremoto</option>
                    <option value="Derrame Químico">Derrame Químico</option>
                    <option value="Amenaza de Bomba">Amenaza de Bomba</option>
                    <option value="Fuga de Gas">Fuga de Gas</option>
                  </select>
                </div>
                <div>
                  <label className="block mb-2 text-sm font-extrabold text-slate-700 dark:text-slate-300">Sector de Origen (Foco)</label>
                  <input 
                    type="text" 
                    value={formData.origen} 
                    onChange={(e) => handleInput('origen', e.target.value)} 
                    placeholder="Ej. Archivo, Tablero Ppal." 
                    className="w-full py-3 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 outline-none" 
                  />
                </div>
              </div>
            </ModuleFormSection>
          </div>

          <ModuleFormSection title="Evaluación de la Evacuación" icon={<Users />}>
            <div className="bg-[var(--color-background)] p-4 rounded-lg border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] mb-6">
              <label className="text-[var(--color-text)] font-bold mb-2 block text-xs uppercase tracking-wider">Tiempo Final a Registrar (Minutos : Segundos)</label>
              <div className="flex gap-3 items-center">
                <div className="flex-1 relative">
                  <input
                    type="number"
                    min="0"
                    value={formData.manualMinutes}
                    onChange={(e) => handleInput('manualMinutes', e.target.value)}
                    placeholder="Minutos"
                    className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-mono font-bold text-[var(--color-text)]"
                  />
                </div>
                <span className="font-mono text-2xl font-bold text-[var(--color-text-muted)]">:</span>
                <div className="flex-1 relative">
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={formData.manualSeconds}
                    onChange={(e) => handleInput('manualSeconds', e.target.value)}
                    placeholder="Segundos"
                    className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-mono font-bold text-[var(--color-text)]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Población Evacuada</label>
                <input
                  type="number"
                  value={formData.evacuados}
                  onChange={(e) => handleInput('evacuados', e.target.value)}
                  placeholder="Cantidad aprox."
                  className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                />
              </div>
              <div>
                <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Heridos / Rescatados Simulados</label>
                <input
                  type="number"
                  value={formData.heridosSimulados}
                  onChange={(e) => handleInput('heridosSimulados', e.target.value)}
                  className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              <div>
                <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">¿La alarma fue audible en todos los sectores?</label>
                <select
                  value={formData.alarmaSonó || 'Sí'}
                  onChange={(e) => handleInput('alarmaSonó', e.target.value)}
                  className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm font-semibold outline-none focus:border-[#F59E0B]"
                >
                  <option value="Sí">Sí, audible en todo el establecimiento</option>
                  <option value="Parcial">Parcial (zonas con baja audibilidad)</option>
                  <option value="No">No funcionó / Inaudible</option>
                </select>
              </div>
              <div>
                <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">¿Se cumplieron los roles de emergencia?</label>
                <select
                  value={formData.rolCumplido || 'Sí'}
                  onChange={(e) => handleInput('rolCumplido', e.target.value)}
                  className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm font-semibold outline-none focus:border-[#F59E0B]"
                >
                  <option value="Sí">Sí, roles y líderes cumplieron el protocolo</option>
                  <option value="Parcial">Parcial (requiere refuerzo de capacitación)</option>
                  <option value="No">No se cumplieron los roles asignados</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-4 mb-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Punto(s) de Encuentro Utilizados</label>
                  <textarea
                    value={formData.puntosEncuentro}
                    onChange={(e) => handleInput('puntosEncuentro', e.target.value)}
                    rows={2}
                    placeholder="Ej. PE1 - Estacionamiento Frontal"
                    className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Vías de Escape y Salidas Utilizadas</label>
                  <textarea
                    value={formData.viasEscape || ''}
                    onChange={(e) => handleInput('viasEscape', e.target.value)}
                    rows={2}
                    placeholder="Ej. Salida de Emergencia Norte y Escalera Principal"
                    className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Observaciones / Conclusiones del Auditor</label>
                <textarea
                  value={formData.observaciones}
                  onChange={(e) => handleInput('observaciones', e.target.value)}
                  rows={3}
                  placeholder="Ej. Se detectó puerta de emergencia trabada en sector Archivo..."
                  className="w-full py-2.5 px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B]"
                />
              </div>
            </div>

            {/* Panel de Firmas */}
            <div className="no-print mt-6 pt-5 border-t border-[var(--color-border)] space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'operator', label: 'Responsable Evacuación' },
                  { id: 'professional', label: 'Profesional H&S' },
                  { id: 'supervisor', label: 'Supervisor Cierre' }
                ].map((sig) => {
                  const active = !!showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setShowSignatures((s: any) => ({ ...s, [sig.id]: !active }))}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/40'
                          : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                      }`}
                    >
                      {active ? '✓ ' : ''}{sig.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {showSignatures.operator && (
                  <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                      initialImage={formData.operatorSignature}
                      title="Firma del Responsable"
                    />
                  </div>
                )}

                {showSignatures.professional && (
                  <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                      initialImage={formData.professionalSignature || professional.signature}
                      title="Firma del Profesional"
                    />
                  </div>
                )}

                {showSignatures.supervisor && (
                  <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg">
                    <SignatureCanvas
                      onSave={(sig) => setFormData((prev: any) => ({ ...prev, supervisorSignature: sig || '', signature: sig || '' }))}
                      initialImage={formData.supervisorSignature || formData.signature}
                      title="Firma Supervisor Cierre"
                    />
                  </div>
                )}
              </div>
            </div>
          </ModuleFormSection>
        </div>

        <ModuleActionBar
          actions={[
            { id: 'save', label: 'GUARDAR SIMULACRO', icon: <Save size={18} />, variant: 'primary', onClick: () => requirePro(handleSave) },
            { id: 'share', label: 'COMPARTIR', icon: <Share2 size={18} />, variant: 'secondary', onClick: () => requirePro(() => setShowShareModal(true)) },
            { id: 'print', label: 'IMPRIMIR PDF', icon: <Printer size={18} />, variant: 'secondary', onClick: handlePrint }
          ]}
        />

        <AdBanner />

        {/* Informes Ocultos para Impresión */}
        <div className="print-only">
          <DrillPdfGenerator
            report={{
              id: Date.now(),
              date: new Date().toISOString(),
              evaluador: currentUser?.displayName || 'Profesional HSE',
              tiempoVisual: `${parseInt(formData.manualMinutes || 0).toString().padStart(2, '0')}:${parseInt(formData.manualSeconds || 0).toString().padStart(2, '0')}`,
              tiempoTotalSegundos: parseInt(formData.manualMinutes || 0) * 60 + parseInt(formData.manualSeconds || 0),
              ...formData,
              professionalSignature: formData.professionalSignature || professional.signature,
              professionalName: formData.professionalName || professional.name,
              professionalLicense: formData.professionalLicense || professional.license,
              professionalStamp: formData.professionalStamp || professional.stamp
            }}
            onBack={() => {}} 
          />
        </div>
      </ModuleFormLayout>
    </AnimatedPage>
  );
}