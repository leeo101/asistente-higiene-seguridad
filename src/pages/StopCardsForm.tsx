import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Save, AlertTriangle, MapPin, Camera, User, Mic, MicOff, Sparkles, X } from 'lucide-react';
import ModuleHeader from '../components/ModuleHeader';
import toast from 'react-hot-toast';
import { apiFetch } from '../services/apiClient';
import { usePaywall } from '../hooks/usePaywall';
import { auth } from '../firebase';
import AnimatedPage from '../components/AnimatedPage';
import { analyzeStopCardWithAi } from '../services/aiFormAssistant';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { getStopCardLocalTodayIso } from '../utils/stopCardHelpers';

export default function StopCardsForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const editData = location.state?.editData;

  useDocumentTitle(editData ? 'Editar Tarjeta STOP' : 'Nueva Tarjeta STOP');

  const { currentUser } = useAuth();
  const { syncCollection } = useSync();
  const { activeCompany } = useCompany();

  const [formData, setFormData] = useState(editData || {
    id: Date.now().toString(),
    companyId: activeCompany?.id,
    companyName: activeCompany?.name || '',
    date: getStopCardLocalTodayIso(),
    time: new Date().toTimeString().split(' ')[0].substring(0, 5),
    type: 'Condición Insegura',
    location: '',
    description: '',
    actionTaken: '',
    observer: currentUser?.displayName || currentUser?.email || 'Usuario',
    photoBase64: null
  });

  const [isListening, setIsListening] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleChange = (e: any) => {
    const { name, value } = e.target;
    setFormData((prev: any) => ({ ...prev, [name]: value }));
  };

  const handlePhotoUpload = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData((prev: any) => ({ ...prev, photoBase64: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVoiceDictation = () => {
    requirePro(() => {
      // @ts-ignore
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        toast.error('Tu navegador no soporta reconocimiento de voz.');
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.lang = 'es-AR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
        toast('Escuchando dictado... (Hablá ahora)', { icon: '🎙️' });
      };

      recognition.onresult = async (event: any) => {
        const transcript = event.results[0][0].transcript;
        setIsListening(false);

        // Guardar siempre el texto dictado de inmediato (resiliencia offline en campo)
        setFormData((prev: any) => ({
          ...prev,
          description: prev.description ? `${prev.description} ${transcript}` : transcript,
        }));

        if (!navigator.onLine) {
          toast('Sin conexión: texto dictado guardado en Descripción.', { icon: '📡' });
          return;
        }

        setIsProcessingAI(true);
        toast.loading('Procesando dictado con IA...', { id: 'ai-voice' });

        try {
          const response = await apiFetch('/api/ai-stopcard', {
            method: 'POST',
            body: { transcript }
          });
          if (!response.ok) throw new Error('Error al conectar con IA');
          const parsed = await response.json();

          setFormData((prev: any) => ({
            ...prev,
            type: parsed.type || prev.type,
            location: parsed.location || prev.location,
            description: parsed.description || prev.description,
            actionTaken: parsed.actionTaken || prev.actionTaken
          }));

          toast.success('Formulario autocompletado con IA', { id: 'ai-voice' });
        } catch (error) {
          console.error("Error from AI:", error);
          toast.error('Sin IA disponible: el texto dictado quedó guardado en Descripción.', { id: 'ai-voice' });
        } finally {
          setIsProcessingAI(false);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        toast.error('Error al escuchar. Intentá de nuevo.');
      };

      recognition.start();
    });
  };

  const handleAiAnalysis = async () => {
    if (!formData.description.trim()) {
      toast.error('Escribí primero una breve descripción del hallazgo.');
      return;
    }

    setIsProcessingAI(true);
    const toastId = toast.loading('Analizando hallazgo con IA...');

    try {
      const result = await analyzeStopCardWithAi(formData.description);
      setFormData((prev: any) => ({
        ...prev,
        type: result.type || prev.type,
        location: prev.location || result.location || '',
        actionTaken: prev.actionTaken || result.suggestedAction
      }));
      toast.success('¡Hallazgo clasificado y acción recomendada con IA!', { id: toastId });
    } catch (err: any) {
      toast.error('No se pudo analizar con IA.', { id: toastId });
    } finally {
      setIsProcessingAI(false);
    }
  };

  const handleSave = () => {
    if (!formData.location || !formData.description) {
      toast.error("Por favor completá ubicación y descripción.");
      return;
    }

    const history = safeGetLocalStorage<any[]>('stop_cards_history', []);
    const recordToSave = {
      ...formData,
      companyId: formData.companyId || activeCompany?.id,
      companyName: formData.companyName || activeCompany?.name || '',
    };

    const updated = editData
      ? history.map((item: any) => item.id === editData.id ? recordToSave : item)
      : [recordToSave, ...history];

    localStorage.setItem('stop_cards_history', JSON.stringify(updated));
    syncCollection('stop_cards_history', updated);

    toast.success(editData ? 'Tarjeta STOP actualizada' : 'Tarjeta STOP guardada');
    navigate('/stop-cards');
  };

  return (
    <AnimatedPage>
      <div className="container max-w-4xl mx-auto px-4 sm:px-6 pb-20 space-y-5">
        <ModuleHeader
          title={editData ? 'Editar Tarjeta STOP' : 'Nueva Tarjeta STOP'}
          subtitle="Observación preventiva de condiciones inseguras, actos subestándar o actos seguros"
          onBack={() => navigate('/stop-cards')}
          action={
            !editData ? (
              <button
                type="button"
                onClick={handleVoiceDictation}
                disabled={isListening || isProcessingAI}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                  isListening
                    ? 'bg-[#DC2626] text-white border-[#DC2626]'
                    : 'bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)]'
                }`}
              >
                {isListening ? <MicOff size={15} className="animate-pulse" /> : <Mic size={15} className="text-[#F59E0B]" />}
                <span>{isListening ? 'Escuchando...' : 'Completar con Voz'}</span>
              </button>
            ) : undefined
          }
        />

        <div className={`p-5 sm:p-6 bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-[#F59E0B] rounded-lg space-y-5 ${isProcessingAI ? 'opacity-60 pointer-events-none' : ''}`}>
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            <AlertTriangle size={16} className="text-[#F59E0B]" />
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
              Datos del Hallazgo
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 block">Fecha</label>
              <input
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 block">Hora</label>
              <input
                type="time"
                name="time"
                value={formData.time}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 block">Tipo de Observación</label>
              <select
                name="type"
                value={formData.type}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold outline-none focus:border-[#F59E0B] transition-colors"
              >
                <option value="Condición Insegura">Condición Insegura</option>
                <option value="Acto Inseguro">Acto Inseguro</option>
                <option value="Casi Accidente">Casi Accidente</option>
                <option value="Acto Seguro">Acto Seguro (Positivo)</option>
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                <MapPin size={13} className="text-[#F59E0B]" /> Ubicación / Sector *
              </label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="Ej. Taller principal, Línea 2..."
                className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                <AlertTriangle size={13} className="text-[#F59E0B]" /> Descripción del Hallazgo *
              </label>
              <button
                type="button"
                onClick={handleAiAnalysis}
                disabled={isProcessingAI}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1.5 bg-[var(--color-background)] hover:bg-[#F59E0B]/10 text-[#D97706] border border-[#F59E0B]/40 transition-colors cursor-pointer"
              >
                <Sparkles size={12} />
                <span>{isProcessingAI ? 'Analizando...' : 'Clasificar con IA'}</span>
              </button>
            </div>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={3}
              placeholder="Describí exactamente qué viste..."
              className="w-full px-3 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors resize-y"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5 block">
              Acción Inmediata Tomada (opcional)
            </label>
            <textarea
              name="actionTaken"
              value={formData.actionTaken}
              onChange={handleChange}
              rows={2}
              placeholder="Ej. Se detuvo la tarea, se limpió el área..."
              className="w-full px-3 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors resize-y"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
              <User size={13} className="text-[#F59E0B]" /> Reportado por
            </label>
            <input
              type="text"
              name="observer"
              value={formData.observer}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
              <Camera size={13} className="text-[#F59E0B]" /> Evidencia Fotográfica (opcional)
            </label>
            <div className="flex items-center gap-4 bg-[var(--color-background)] p-4 rounded-md border border-[var(--color-border)]">
              <label className="px-4 py-2 bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] rounded-md cursor-pointer inline-flex items-center gap-2 font-semibold text-xs transition-colors">
                <Camera size={15} className="text-[#F59E0B]" /> Capturar o Subir Foto
                <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} className="hidden" />
              </label>
              {formData.photoBase64 && (
                <div className="relative">
                  <img
                    src={formData.photoBase64}
                    alt="Evidencia"
                    className="w-20 h-20 object-cover rounded-md border border-[var(--color-border)]"
                  />
                  <button
                    type="button"
                    onClick={() => setFormData((prev: any) => ({ ...prev, photoBase64: null }))}
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#DC2626] text-white flex items-center justify-center border-none cursor-pointer"
                    title="Quitar foto"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => navigate('/stop-cards')}
              className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => requirePro(handleSave)}
              className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Save size={15} /> {editData ? 'Actualizar Tarjeta' : 'Guardar Tarjeta'}
            </button>
          </div>
        </div>
      </div>
    </AnimatedPage>
  );
}