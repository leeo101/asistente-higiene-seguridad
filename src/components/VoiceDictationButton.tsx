import React, { useState, useEffect, useRef } from 'react';
import { MicOff, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { usePaywall } from '../hooks/usePaywall';
import { API_BASE_URL } from '../config';

interface VoiceDictationButtonProps {
  onTranscript: (text: string) => void;
  onSmartExtract?: (fields: Record<string, string>) => void;
  /** Esquema personalizado de campos a extraer con IA: { clave: "descripción breve" } */
  aiSchema?: Record<string, string>;
  /** Texto opcional junto al ícono (ej. "Dictar con IA") */
  label?: string;
  placeholder?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  enableAI?: boolean;
}

const DEFAULT_AI_SCHEMA: Record<string, string> = {
  empresa: 'Nombre de la empresa o cliente',
  obra: 'Nombre de la obra o establecimiento',
  sector: 'Sector o ubicación exacta',
  tarea: 'Tarea o actividad realizada',
  riesgo: 'Peligro o riesgo identificado',
  medida: 'Medida preventiva o acción correctiva',
};

export default function VoiceDictationButton({
  onTranscript,
  onSmartExtract,
  aiSchema,
  label,
  className = '',
  size = 'md',
  enableAI = false,
}: VoiceDictationButtonProps) {
  const { currentUser } = useAuth();
  const { isPro, requirePro } = usePaywall();
  const [isListening, setIsListening] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Refs para evitar recrear SpeechRecognition y abortar el dictado en cada re-render
  const onTranscriptRef = useRef(onTranscript);
  const onSmartExtractRef = useRef(onSmartExtract);
  const enableAIRef = useRef(enableAI);
  const aiSchemaRef = useRef(aiSchema);
  const currentUserRef = useRef(currentUser);
  const isProRef = useRef(isPro);
  const requireProRef = useRef(requirePro);

  onTranscriptRef.current = onTranscript;
  onSmartExtractRef.current = onSmartExtract;
  enableAIRef.current = enableAI;
  aiSchemaRef.current = aiSchema;
  currentUserRef.current = currentUser;
  isProRef.current = isPro;
  requireProRef.current = requirePro;

  const processSmartAI = async (spokenText: string) => {
    const user = currentUserRef.current;
    const extractCb = onSmartExtractRef.current;
    if (!user || !extractCb) return;

    if (!navigator.onLine) {
      toast('Sin conexión: texto dictado guardado localmente.', { icon: '📡' });
      return;
    }

    if (!isProRef.current) {
      requireProRef.current(() => {});
      return;
    }

    setIsProcessingAI(true);
    const toastId = toast.loading('IA estructurando datos dictados...');

    try {
      const schema = aiSchemaRef.current || DEFAULT_AI_SCHEMA;
      const schemaLines = Object.entries(schema)
        .map(([k, desc]) => `"${k}": "${desc}"`)
        .join(',\n  ');

      const prompt = [
        'Actúa como estructurador técnico de formularios de Higiene y Seguridad Laboral (Argentina).',
        'A partir del siguiente dictado de voz de campo, devolvé ÚNICAMENTE un objeto JSON válido (sin texto adicional ni markdown) con las claves que correspondan (dejá vacío "" si no se menciona):',
        `{\n  ${schemaLines}\n}`,
        `Dictado de campo: "${spokenText}"`,
      ].join('\n\n');

      const token = await user.getIdToken(true);
      const res = await fetch(`${API_BASE_URL}/api/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: prompt }),
      });

      if (res.ok) {
        const data = await res.json();
        let parsed: Record<string, string> | null = null;

        if (data && typeof data === 'object' && !data.response && !data.content && !data.text) {
          parsed = data as Record<string, string>;
        } else {
          const content = String(data.response || data.content || data.text || '');
          const match = content.match(/\{[\s\S]*\}/);
          if (match) {
            parsed = JSON.parse(match[0]);
          }
        }

        if (parsed && typeof parsed === 'object') {
          extractCb(parsed);
          toast.success('¡Campos completados con IA!', { id: toastId });
        } else {
          toast.dismiss(toastId);
        }
      } else {
        toast.error('No se pudo estructurar con IA. El texto dictado se conservó.', { id: toastId });
      }
    } catch (err) {
      console.error('[VoiceDictation] AI process error:', err);
      toast.error('Error al conectar con IA. El texto dictado se conservó.', { id: toastId });
    } finally {
      setIsProcessingAI(false);
    }
  };

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'es-AR';

    recognition.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const text = finalTranscript || interimTranscript;
      if (text.trim()) {
        onTranscriptRef.current(text.trim());

        if (finalTranscript.trim() && enableAIRef.current && onSmartExtractRef.current) {
          processSmartAI(finalTranscript.trim());
        }
      }
    };

    recognition.onerror = (event: any) => {
      console.warn('[VoiceDictation] Error:', event.error);
      setIsListening(false);
      if (event.error === 'not-allowed') {
        toast.error('Permiso de micrófono denegado en el navegador');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        toast.error('No se pudo procesar el audio');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Tu navegador no soporta reconocimiento de voz');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
        toast('Escuchando dictado en campo...', { icon: '🎙️', duration: 3000 });
      } catch (err) {
        console.error('[VoiceDictation] Start error:', err);
      }
    }
  };

  const iconSizes = { sm: 16, md: 18, lg: 20 }[size];

  const getButtonStyle = (): React.CSSProperties => {
    const dim = size === 'sm' ? '34px' : size === 'lg' ? '44px' : '40px';
    const rad = size === 'sm' ? '8px' : '12px';

    const base: React.CSSProperties = {
      color: '#ffffff',
      height: dim,
      minHeight: dim,
      width: label ? 'auto' : dim,
      minWidth: dim,
      padding: label ? '0 14px' : '0',
      borderRadius: rad,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: label ? '8px' : '0',
      fontWeight: 700,
      fontSize: size === 'sm' ? '0.78rem' : '0.85rem',
      outline: 'none',
      whiteSpace: 'nowrap',
    };

    if (isListening) {
      return {
        ...base,
        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
        border: '1px solid #fca5a5',
        boxShadow: '0 4px 15px rgba(239, 68, 68, 0.45)',
        cursor: 'pointer',
      };
    }
    if (isProcessingAI) {
      return {
        ...base,
        background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
        border: '1px solid #c4b5fd',
        boxShadow: '0 4px 15px rgba(139, 92, 246, 0.4)',
        cursor: 'wait',
      };
    }
    return {
      ...base,
      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      border: '1px solid #6ee7b7',
      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
      cursor: 'pointer',
    };
  };

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={toggleListening}
        disabled={isProcessingAI}
        title={isListening ? 'Detener dictado' : label || 'Dictar por voz'}
        style={getButtonStyle()}
        className="hover:scale-[1.03] active:scale-95 transition-transform"
      >
        {isProcessingAI ? (
          <Loader2 size={iconSizes} color="#ffffff" className="animate-spin shrink-0" />
        ) : isListening ? (
          <MicOff size={iconSizes} color="#ffffff" className="animate-pulse shrink-0" />
        ) : (
          <svg
            width={iconSizes}
            height={iconSizes}
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0 block"
          >
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
        )}
        {label && (
          <span>
            {isProcessingAI ? 'Estructurando...' : isListening ? 'Detener dictado' : label}
          </span>
        )}
      </button>
    </div>
  );
}
