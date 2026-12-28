import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  X, BarChart3, ClipboardCheck, ChevronRight,
  ShieldCheck, KeySquare, Send,
  Camera, AlertCircle, Activity, Mic, QrCode, Layers, ArrowRight
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePaywall } from '../hooks/usePaywall';
import { useLanguage } from '../contexts/LanguageContext';
import { apiFetch } from '../services/apiClient';
import toast from 'react-hot-toast';
import GlobalQRScanner from './GlobalQRScanner';
import { auth } from '../firebase';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import { enrichAdvisorResponse } from '../utils/aiAdvisorEnricher';

export default function FloatingAssistant() {
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { isPro } = usePaywall();
  const { selectedFramework } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [activeTab, setActiveTab] = useState<'actions' | 'chat' | 'id'>('actions');
  const [safetyScore, setSafetyScore] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  interface Message {
    role: 'ai' | 'user';
    text: string;
    timestamp: number;
    modules?: Array<{ nombre: string; ruta: string; motivo: string; comoUsarlo?: string }>;
  }

  const renderFormattedMessageText = (text: string) => {
    return text.split('\n').map((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('## ')) {
        return (
          <div key={idx} className="font-bold text-xs uppercase tracking-wider text-[var(--color-text)] mt-2 mb-1">
            {trimmed.replace('## ', '')}
          </div>
        );
      }
      if (trimmed.startsWith('### ')) {
        return (
          <div key={idx} className="font-semibold text-xs text-[var(--color-text)] mt-1.5 mb-0.5">
            {trimmed.replace('### ', '')}
          </div>
        );
      }
      const parts = line.split(/(\*\*.*?\*\*)/g);
      return (
        <span key={idx} className="block min-h-[1.1em]">
          {parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={pIdx} className="font-bold text-[var(--color-text)]">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            return part;
          })}
        </span>
      );
    });
  };

  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('ai_assistant_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const dayInMs = 24 * 60 * 60 * 1000;
        const now = Date.now();
        const valid = parsed.filter((m: Message) => now - m.timestamp < dayInMs);
        if (valid.length > 0) return valid;
      } catch {}
    }
    return [{ role: 'ai', text: 'Hola. ¿En qué consulta técnica de Higiene y Seguridad te ayudo hoy?', timestamp: Date.now() }];
  });

  useEffect(() => {
    const dayInMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const filtered = messages.filter((m) => now - m.timestamp < dayInMs);
    if (filtered.length !== messages.length) {
      setMessages(filtered);
    }
    try {
      localStorage.setItem('ai_assistant_messages', JSON.stringify(filtered));
    } catch {}
  }, [messages]);

  useEffect(() => {
    const calculateScore = () => {
      const keys = [
        'ats_history',
        'inspections_history',
        'work_permits_history',
        'ehs_audits_db',
        'loto_procedures_db'
      ];
      let totalRecords = 0;
      keys.forEach((k) => {
        const data = localStorage.getItem(k);
        const records = safeJsonParse<any[]>(data, []);
        if (Array.isArray(records)) totalRecords += records.length;
      });
      const score = Math.min(Math.round((totalRecords / 50) * 100), 100);
      setSafetyScore(score || 15);
    };

    calculateScore();
    window.addEventListener('storage', calculateScore);
    return () => window.removeEventListener('storage', calculateScore);
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        (!triggerRef.current || !triggerRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      if (isMobile) {
        document.body.classList.add('no-scroll');
        document.documentElement.classList.add('no-scroll');
      }
    } else {
      document.body.classList.remove('no-scroll');
      document.documentElement.classList.remove('no-scroll');
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.body.classList.remove('no-scroll');
      document.documentElement.classList.remove('no-scroll');
    };
  }, [isOpen, isMobile]);

  const toggleAssistant = () => setIsOpen((prev) => !prev);

  const handleSOS = () => {
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: 'EMERGENCIA DETECTADA — ACTIVAR PROTOCOLO S.O.S', timestamp: Date.now() },
      {
        role: 'ai',
        text: 'PROTOCOLO DE EMERGENCIA ACTIVADO\n\n1. Mantené la calma y asegurá la escena.\n2. Llamá al 911 / Emergencias Médicas (107) / Bomberos (100).\n3. No muevas al herido si sospechás lesión de columna.\n4. Si hay fuego o fuga, evacuá hacia el punto de encuentro.\n\nIndicá el tipo de emergencia (Incendio, Accidente, Derrame).',
        timestamp: Date.now()
      }
    ]);
    setActiveTab('chat');
    toast.error('Protocolo S.O.S activado', { duration: 4000 });
  };

  const handlePhotoAnalysis = () => {
    if (!isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      return;
    }
    setIsOpen(false);
    navigate('/ai-general-camera');
  };

  const handleVoiceDictation = () => {
    if (!isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      return;
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      toast.error('Tu navegador no soporta dictado por voz. Escribí tu consulta en el chat.');
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = 'es-AR';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setIsListening(true);
      toast('Escuchando dictado en español...', { id: 'voice-assistant' });
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        setIsListening(false);
        toast.dismiss('voice-assistant');
        if (transcript) {
          setChatInput(transcript);
          setActiveTab('chat');
          toast.success('Dictado capturado. Revisá y enviá tu consulta.');
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        toast.error('No se pudo captar el audio. Verificá los permisos del micrófono.', { id: 'voice-assistant' });
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
      toast.error('No se pudo iniciar el micrófono.');
    }
  };

  const handleWeeklyReport = () => {
    if (!isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      return;
    }

    toast.loading('Escaneando actividad semanal...', { id: 'report' });

    setTimeout(() => {
      const atsCount = safeGetLocalStorage<any[]>('ats_history', []).length;
      const accidentCount = safeGetLocalStorage<any[]>('accident_history', []).length;
      const inspCount = safeGetLocalStorage<any[]>('inspections_history', []).length;

      const reportText = `## RESUMEN OPERATIVO SEMANAL\n\n• **ATS generados:** ${atsCount}\n• **Inspecciones registradas:** ${inspCount}\n• **Accidentes reportados:** ${accidentCount}\n\n**Recomendación técnica:** Revisar vencimientos de extintores y capacitaciones pendientes antes del cierre mensual.`;

      setMessages((prev) => [...prev, { role: 'ai', text: reportText, timestamp: Date.now() }]);
      setActiveTab('chat');
      toast.success('Resumen generado', { id: 'report' });
    }, 600);
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || isTyping) return;

    if (!isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      return;
    }

    const userMsg = chatInput.trim();
    setMessages((prev) => [...prev, { role: 'user', text: userMsg, timestamp: Date.now() }]);
    setChatInput('');
    setIsTyping(true);

    try {
      let token = '';
      if (auth.currentUser) {
        try {
          token = await auth.currentUser.getIdToken(false);
        } catch {
          try {
            token = await auth.currentUser.getIdToken(true);
          } catch (err) {
            console.warn('[FloatingAssistant] Error obteniendo token:', err);
          }
        }
      }

      const payload = JSON.stringify({
        taskDescription: userMsg,
        country: selectedFramework || 'argentina',
        isChat: true
      });

      let rawData: any = {};
      try {
        const response = await apiFetch('/api/ai-advisor', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: payload
        });
        if (response.ok) {
          rawData = await response.json().catch(() => ({}));
        }
      } catch {
        rawData = {};
      }

      const data = enrichAdvisorResponse(rawData, userMsg, selectedFramework || 'argentina');

      let aiText = data.chatResponse;
      if (!aiText) {
        const parts: string[] = [];
        if (data.task) parts.push(`## ${data.task}`);
        if (data.planDeAccion?.length) {
          parts.push(`**Plan de Acción Sugerido:**\n` + data.planDeAccion.map((p: string, i: number) => `${i + 1}. ${p}`).join('\n'));
        }
        if (data.riesgos?.length) {
          parts.push(`**Riesgos Principales:**\n` + data.riesgos.map((r: string) => `• ${r}`).join('\n'));
        }
        if (data.epp?.length) {
          parts.push(`**EPP y Equipamiento:**\n` + data.epp.map((ep: string) => `• ${ep}`).join('\n'));
        }
        if (data.recomendaciones?.length) {
          parts.push(`**Medidas Preventivas:**\n` + data.recomendaciones.map((rec: string) => `• ${rec}`).join('\n'));
        }
        if (data.normativa?.length) {
          parts.push(`**Marco Legal:**\n` + data.normativa.map((n: string) => `• ${n}`).join('\n'));
        }
        aiText = parts.join('\n\n') || (data.recomendaciones ? data.recomendaciones.join('\n\n') : 'Entendido. Verificá los EPP y controles aplicables antes de iniciar la tarea.');
      }

      const modules = Array.isArray(data.modulosRecomendados) ? data.modulosRecomendados : [];

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            text: aiText,
            timestamp: Date.now(),
            modules: modules.length > 0 ? modules : undefined
          }
        ]);
        setIsTyping(false);
      }, 300);
    } catch (err) {
      console.error('Chat Error:', err);
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: 'Hubo un problema de conexión. Intentá nuevamente en unos segundos.', timestamp: Date.now() }
      ]);
      setIsTyping(false);
    }
  };

  if (!currentUser) return null;

  const quickActions = [
    { label: 'Nuevo ATS', sub: 'Análisis de Trabajo Seguro', icon: <ShieldCheck size={16} />, path: '/ats' },
    { label: 'Auditoría EHS', sub: 'ISO 45001 / Relevamiento', icon: <ClipboardCheck size={16} />, path: '/audit/new' },
    { label: 'Permiso Crítico', sub: 'Altura, caliente, confinados', icon: <KeySquare size={16} />, path: '/work-permit' },
    { label: 'Investigación', sub: 'Árbol de causas y accidentes', icon: <BarChart3 size={16} />, path: '/accident-investigation' }
  ];

  const getContextualTips = () => {
    const path = location.pathname;
    if (path.includes('/ats')) {
      return [
        'Sugerir riesgos para trabajo en altura',
        'Medidas preventivas para excavaciones',
        'EPP obligatorio en zonas operativas'
      ];
    }
    if (path.includes('/loto')) {
      return [
        'Verificación de energía cero',
        'Pasos para colocación de candados',
        'Procedimiento de desbloqueo seguro'
      ];
    }
    if (path.includes('/fire-load')) {
      return [
        'Poder calorífico por tipo de material',
        'Resistencia al fuego requerida (F30/F60)',
        'Distribución de extintores según superficie'
      ];
    }
    if (path.includes('/working-at-height')) {
      return [
        'Puntos de anclaje normados (22 kN)',
        'Inspección previa de arnés de seguridad',
        'Checklist para montaje de andamios'
      ];
    }
    if (path.includes('/confined-space')) {
      return [
        'Medición de atmósfera (Oxígeno y LEL)',
        'Vigía en exterior y comunicación',
        'Plan de rescate para espacio confinado'
      ];
    }
    if (path.includes('/extintores') || path.includes('/extinguisher')) {
      return [
        'Presión del manómetro en rango verde',
        'Control de tarjeta de inspección',
        'Distancia máxima de recorrido'
      ];
    }
    return [
      '¿Cómo armo un plano de evacuación?',
      'Pasos para confeccionar un ATS',
      'Requisitos del Programa de Seguridad en Obra'
    ];
  };

  const aiTips = getContextualTips();

  return (
    <>
      {/* Backdrop móvil */}
      {isOpen && isMobile && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-black/60 z-[9998]"
        />
      )}

      {/* Panel del Asistente */}
      {isOpen && (
        <div
          style={{
            pointerEvents: 'auto',
            ...(isMobile
              ? { bottom: '0', left: '0', width: '100vw' }
              : { bottom: '5.5rem', right: '1.5rem', width: '370px' })
          }}
          className="fixed z-[10000] flex flex-col"
        >
          <div
            ref={menuRef}
            className="w-full flex flex-col p-4 overflow-hidden bg-[var(--color-surface)] border border-[var(--color-border)]"
            style={{
              pointerEvents: 'auto',
              maxHeight: isMobile ? '86dvh' : 'calc(100dvh - 110px)',
              height: isMobile ? '86dvh' : '540px',
              paddingBottom: isMobile ? 'max(1rem, env(safe-area-inset-bottom, 0px))' : undefined,
              borderRadius: isMobile ? '12px 12px 0 0' : '10px',
              borderBottom: isMobile ? 'none' : '1px solid var(--color-border)',
              boxSizing: 'border-box',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.22)'
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--color-border)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] flex items-center justify-center shrink-0 p-1">
                  <img src="/logo-short.png?v=4" alt="HYS" className="w-full h-full object-contain" />
                </div>
                <div className="min-w-0">
                  <h4 className="m-0 text-sm font-bold text-[var(--color-text)] truncate">Asistente Técnico HYS</h4>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: isPro ? '#16a34a' : '#F59E0B' }}
                    />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {isPro ? 'PRO ACTIVO' : 'PLAN BÁSICO'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isPro && (
                  <button
                    type="button"
                    onClick={() => { setIsOpen(false); navigate('/subscribe'); }}
                    style={{ boxShadow: 'none', padding: '0.25rem 0.6rem' }}
                    className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-mono text-[10px] font-bold rounded border-none cursor-pointer"
                  >
                    PRO
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  style={{ boxShadow: 'none', padding: '0.35rem' }}
                  aria-label="Cerrar asistente"
                  className="bg-transparent border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer flex items-center justify-center"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Nivel de Cumplimiento */}
            {activeTab !== 'chat' && (
              <div className="bg-[var(--color-background)] rounded-md p-3 mb-3 border border-[var(--color-border)]">
                <div className="flex justify-between items-center mb-1.5">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    ACTIVIDAD DE GESTIÓN
                  </span>
                  <span className="font-mono text-xs font-bold text-[var(--color-text)]">{safetyScore}%</span>
                </div>
                <div className="h-1.5 bg-[var(--color-border)] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${safetyScore}%`, backgroundColor: '#F59E0B' }}
                    className="h-full rounded-full transition-all duration-500"
                  />
                </div>
              </div>
            )}

            {/* Tabs sobrios */}
            <div className="flex border-b border-[var(--color-border)] mb-3">
              {(['actions', 'chat', 'id'] as const).map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    style={{
                      boxShadow: 'none',
                      padding: '0.5rem 0.5rem',
                      borderBottom: active ? '2px solid #F59E0B' : '2px solid transparent',
                      borderRadius: 0
                    }}
                    className={`flex-1 bg-transparent border-x-0 border-t-0 text-xs font-semibold cursor-pointer transition-colors ${
                      active ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {tab === 'actions' ? 'Acciones' : tab === 'chat' ? 'Consultor IA' : 'Credencial'}
                  </button>
                );
              })}
            </div>

            {/* Contenido */}
            <div className={`hide-scrollbar flex-1 min-h-0 flex flex-col ${activeTab !== 'chat' ? 'overflow-y-auto' : 'overflow-hidden'}`}>
              {activeTab === 'id' ? (
                <div className="space-y-3">
                  <div
                    className="rounded-lg p-4 bg-[#0F172A] text-[#F8FAFC] border border-[#232830]"
                    style={{ borderTop: '3px solid #F59E0B' }}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-widest text-[#94A3B8]">
                          CREDENCIAL DIGITAL H&S
                        </div>
                        <div className="font-mono text-[10px] font-bold text-[#F59E0B] mt-0.5">
                          {isPro ? 'MIEMBRO PRO' : 'PLAN BÁSICO'}
                        </div>
                      </div>
                      <img src="/logo-short.png?v=4" alt="HYS" className="h-5 object-contain" />
                    </div>

                    <div className="flex gap-3 items-center mb-4">
                      <div className="w-12 h-12 rounded-md overflow-hidden border border-[#F59E0B]/60 bg-[#13161B] flex items-center justify-center shrink-0">
                        {currentUser?.photoURL ? (
                          <img src={currentUser.photoURL} alt="Perfil" className="w-full h-full object-cover" />
                        ) : (
                          <span className="font-bold text-lg text-[#F8FAFC]">
                            {currentUser?.displayName?.charAt(0) || 'P'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#F8FAFC] truncate">
                          {currentUser?.displayName || 'Profesional H&S'}
                        </div>
                        <div className="font-mono text-[10px] text-[#94A3B8] uppercase mt-0.5">
                          Especialista en Higiene y Seguridad
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between items-end pt-3 border-t border-[#232830]">
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] text-[#94A3B8]">ID PROFESIONAL</div>
                        <div className="font-mono text-xs text-[#F8FAFC] tracking-wider">
                          {currentUser?.uid?.substring(0, 14).toUpperCase()}
                        </div>
                      </div>
                      <div className="bg-white p-1 rounded flex items-center justify-center">
                        <QrCode size={32} color="#0F172A" />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const text = `Credencial Digital de Higiene y Seguridad de ${currentUser?.displayName || 'Profesional H&S'}.\nID: ${currentUser?.uid}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`);
                    }}
                    style={{ boxShadow: 'none' }}
                    className="w-full py-2.5 px-3 bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer text-[var(--color-text)] transition-colors"
                  >
                    <Send size={14} /> Compartir credencial por WhatsApp
                  </button>
                </div>
              ) : activeTab === 'actions' ? (
                <div className="flex flex-col gap-2">
                  {quickActions.slice(0, isPro ? 4 : 2).map((action, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => { navigate(action.path); setIsOpen(false); }}
                      style={{ boxShadow: 'none' }}
                      className="flex items-center justify-between p-3 bg-[var(--color-background)] hover:border-[#F59E0B] rounded-md border border-[var(--color-border)] text-left cursor-pointer w-full transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] flex items-center justify-center shrink-0">
                          {action.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-[var(--color-text)] truncate">{action.label}</div>
                          <div className="text-[11px] text-[var(--color-text-muted)] truncate">{action.sub}</div>
                        </div>
                      </div>
                      <ChevronRight size={15} className="text-[var(--color-text-muted)] shrink-0" />
                    </button>
                  ))}

                  {!isPro && (
                    <button
                      type="button"
                      onClick={() => { setIsOpen(false); navigate('/subscribe'); }}
                      style={{ boxShadow: 'none' }}
                      className="p-3 bg-[var(--color-background)] rounded-md border border-dashed border-[#F59E0B] text-center cursor-pointer text-xs font-bold text-[var(--color-text)]"
                    >
                      Desbloquear todos los módulos PRO
                    </button>
                  )}

                  <div className="pt-2 mt-1 border-t border-[var(--color-border)] grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleSOS}
                      style={{ boxShadow: 'none', padding: '0.45rem 0.5rem' }}
                      className="rounded-md border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-mono font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <AlertCircle size={13} /> S.O.S
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsScannerOpen(true)}
                      style={{ boxShadow: 'none', padding: '0.45rem 0.5rem' }}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <QrCode size={13} /> QR
                    </button>
                    <button
                      type="button"
                      onClick={handlePhotoAnalysis}
                      style={{ boxShadow: 'none', padding: '0.45rem 0.5rem' }}
                      className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Camera size={13} /> {isPro ? 'Visión' : 'PRO'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col flex-1 min-h-0">
                  <div className="hide-scrollbar flex-1 min-h-[160px] overflow-y-auto mb-2 flex flex-col gap-2.5 pr-1">
                    {messages.map((m, idx) => (
                      <div
                        key={idx}
                        style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start' }}
                        className="flex gap-2 max-w-[92%]"
                      >
                        <div
                          className="px-3 py-2 text-xs leading-relaxed rounded-md"
                          style={
                            m.role === 'user'
                              ? { backgroundColor: '#F59E0B', color: '#0B0D10', fontWeight: 600 }
                              : { backgroundColor: 'var(--color-background)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }
                          }
                        >
                          {m.role === 'user' ? (
                            <div className="whitespace-pre-wrap">{m.text}</div>
                          ) : (
                            <div>
                              {renderFormattedMessageText(m.text)}
                              {m.modules && m.modules.length > 0 && (
                                <div className="mt-2.5 pt-2 border-t border-[var(--color-border)] flex flex-col gap-1.5">
                                  <span className="font-mono text-[10px] font-bold uppercase text-[var(--color-text-muted)] flex items-center gap-1">
                                    <Layers size={12} /> Módulos sugeridos:
                                  </span>
                                  {m.modules.map((mod, modIdx) => (
                                    <button
                                      key={modIdx}
                                      type="button"
                                      onClick={() => { navigate(mod.ruta); setIsOpen(false); }}
                                      style={{ boxShadow: 'none' }}
                                      className="flex items-center justify-between text-left p-2 rounded bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] transition-colors cursor-pointer text-xs"
                                    >
                                      <div className="min-w-0 flex-1 pr-1.5">
                                        <div className="font-bold text-[var(--color-text)] truncate">{mod.nombre}</div>
                                        {mod.motivo && <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">{mod.motivo}</div>}
                                      </div>
                                      <ArrowRight size={13} className="text-[#F59E0B] shrink-0" />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {isTyping && (
                      <div className="self-start px-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] font-mono">
                        Consultando normativa...
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Chips de sugerencias */}
                  <div className="hide-scrollbar flex gap-1.5 overflow-x-auto mb-2 pb-0.5 flex-nowrap">
                    {aiTips.map((tip, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setChatInput(tip)}
                        style={{ boxShadow: 'none', padding: '0.25rem 0.6rem' }}
                        className="shrink-0 whitespace-nowrap bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md text-[11px] font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
                      >
                        {tip}
                      </button>
                    ))}
                  </div>

                  {/* Input de chat */}
                  <form onSubmit={handleSendMessage} className="w-full">
                    <div className="flex items-center gap-1 rounded-md p-1 w-full bg-[var(--color-background)] border border-[var(--color-border)] focus-within:border-[#F59E0B]">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={isTyping ? 'Consultando...' : 'Escribí tu consulta técnica...'}
                        disabled={isTyping}
                        style={{ marginBottom: 0, padding: '0 0.5rem', height: '32px' }}
                        className="flex-1 min-w-0 border-none bg-transparent text-[var(--color-text)] text-xs outline-none placeholder:text-[var(--color-text-muted)]"
                      />
                      <button
                        type="button"
                        onClick={handleWeeklyReport}
                        title="Resumen semanal"
                        style={{ boxShadow: 'none', padding: 0, width: '30px', height: '30px' }}
                        className="rounded bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text-muted)] hover:text-[var(--color-text)] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <BarChart3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={handleVoiceDictation}
                        title="Dictar por voz"
                        style={{
                          boxShadow: 'none',
                          padding: 0,
                          width: '30px',
                          height: '30px',
                          backgroundColor: isListening ? '#dc2626' : 'var(--color-surface)',
                          color: isListening ? '#ffffff' : 'var(--color-text-muted)'
                        }}
                        className="rounded border border-[var(--color-border)] hover:border-[#F59E0B] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        {isListening ? <Activity size={14} className="animate-pulse" /> : <Mic size={14} />}
                      </button>
                      <button
                        type="submit"
                        disabled={!chatInput.trim() || isTyping}
                        title="Enviar"
                        style={{
                          boxShadow: 'none',
                          padding: 0,
                          width: '32px',
                          height: '30px',
                          opacity: !chatInput.trim() || isTyping ? 0.45 : 1
                        }}
                        className="rounded bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Send size={14} />
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isScannerOpen && <GlobalQRScanner onClose={() => setIsScannerOpen(false)} />}

      {/* Botón Flotante Trigger (pointer-events-auto explícito para garantizar el click) */}
      <div
        style={{
          bottom: isMobile
            ? (/\/(new|edit|nuevo)/.test(location.pathname)
                ? 'calc(8.5rem + env(safe-area-inset-bottom, 0px))'
                : 'calc(5.25rem + env(safe-area-inset-bottom, 0px))')
            : '1.5rem',
          right: isMobile ? '0.85rem' : '1.5rem',
          pointerEvents: 'auto'
        }}
        className="fixed z-[9999] transition-[bottom_0.25s_ease]"
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={toggleAssistant}
          aria-label={isOpen ? 'Cerrar Asistente HYS' : 'Abrir Asistente HYS'}
          style={{
            pointerEvents: 'auto',
            padding: isOpen ? '0' : '0.45rem 0.75rem',
            width: isOpen ? '44px' : 'auto',
            height: '44px',
            backgroundColor: isOpen ? '#F59E0B' : 'var(--color-surface)',
            color: isOpen ? '#0B0D10' : 'var(--color-text)',
            border: isOpen ? '1px solid #F59E0B' : '1px solid var(--color-border)',
            boxShadow: '0 6px 20px rgba(0, 0, 0, 0.16)'
          }}
          className="rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-colors hover:border-[#F59E0B]"
        >
          {isOpen ? (
            <X size={20} strokeWidth={2.5} />
          ) : (
            <>
              <img src="/logo-short.png?v=4" alt="HYS" className="w-7 h-5 object-contain shrink-0" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider leading-none">
                Asistente
              </span>
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: '#F59E0B' }}
              />
            </>
          )}
        </button>
      </div>
    </>
  );
}
