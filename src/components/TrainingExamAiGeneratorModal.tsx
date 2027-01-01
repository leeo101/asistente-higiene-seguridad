import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles, X, Printer, Plus, Trash2, Save, GraduationCap,
  Eye, Edit3, Loader2, CheckCircle2, FileText, ClipboardCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch } from '../services/apiClient';
import { printElementAsDocument } from '../utils/pdfHelper';
import TrainingExamPdfGenerator from './TrainingExamPdfGenerator';

export interface ExamQuestion {
  id: number;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  justification: string;
}

export interface GeneratedExamData {
  topic: string;
  difficulty: 'basico' | 'intermedio' | 'avanzado';
  questions: ExamQuestion[];
}

export interface ExamTrainingContext {
  empresa?: string;
  fecha?: string;
  expositor?: string;
  signature?: string;
  professionalStamp?: string;
  preguntas?: any[];
}

interface TrainingExamAiGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTopic?: string;
  initialObjective?: string;
  trainingContext?: ExamTrainingContext | null;
  onSaveExam?: (exam: GeneratedExamData) => void;
}

const QUICK_TOPICS = [
  'Uso Seguro de EPP (Res. SRT 299/11)',
  'Prevención de Incendios y Uso de Extintores',
  'Trabajo en Altura (Res. SRT 61/23)',
  'Bloqueo y Etiquetado (LOTO)',
  'Riesgo Eléctrico y 5 Reglas de Oro',
  'Primeros Auxilios y RCP'
];

// Plantillas de exámenes normativos para trabajo offline / respaldo rápido
const PREBUILT_EXAM_TEMPLATES: Record<string, ExamQuestion[]> = {
  epp: [
    {
      id: 1,
      question: '¿Cuál es el objetivo principal del uso del Casco de Seguridad según Res. SRT 299/11?',
      options: [
        'Evitar molestias por el sol en exteriores',
        'Proteger contra impactos de objetos en caída y contactos eléctricos',
        'Cumplir únicamente una exigencia estética',
        'Reemplazar los lentes de seguridad'
      ],
      correctAnswerIndex: 1,
      justification: 'El casco absorbe la energía del impacto de objetos que caen sobre la cabeza y protege contra riesgos eléctricos según norma IRAM 3620.'
    },
    {
      id: 2,
      question: '¿Cuándo debe inspeccionarse un Arnés de Seguridad para Trabajos en Altura?',
      options: [
        'Una vez al año',
        'Antes de cada uso por parte del trabajador y periódicamente por un especialista',
        'Solo si sufrió una caída',
        'Únicamente al momento de comprarlo'
      ],
      correctAnswerIndex: 1,
      justification: 'Res. SRT 61/23 exige la inspección pre-uso obligatoria verificando cintas, costuras y hebillas metálicas.'
    },
    {
      id: 3,
      question: '¿A partir de qué nivel continuo equivalente de ruido se requiere protección auditiva obligatoria?',
      options: ['60 dB(A)', '70 dB(A)', '85 dB(A)', '100 dB(A)'],
      correctAnswerIndex: 2,
      justification: 'Res. MTEySS 295/03 y Res. SRT 85/12 establecen 85 dB(A) para 8 horas de exposición diaria como Nivel de Acción Obligatorio.'
    },
    {
      id: 4,
      question: '¿Qué documento respalda legalmente la entrega de EPP al trabajador en Argentina?',
      options: [
        'Un correo electrónico informal',
        'Constancia de Entrega de Ropa de Trabajo y EPP — Res. SRT 299/11',
        'Solo la factura de compra del proveedor',
        'No requiere registro escrito'
      ],
      correctAnswerIndex: 1,
      justification: 'La Res. SRT 299/11 exige registrar cada entrega con producto certificado (Sello S / IRAM), fecha y firma del trabajador.'
    },
    {
      id: 5,
      question: '¿Qué debe hacer el trabajador si detecta un EPP deteriorado o vencido?',
      options: [
        'Continuar usándolo hasta fin de mes',
        'Repararlo con cinta adhesiva',
        'Informar de inmediato al supervisor y solicitar su recambio sin cargo',
        'Trabajar sin el EPP'
      ],
      correctAnswerIndex: 2,
      justification: 'Ley 19.587 Art. 10: el trabajador debe cuidar los elementos provistos y avisar inmediatamente ante cualquier daño para su reposición.'
    }
  ],
  extintores: [
    {
      id: 1,
      question: '¿Qué tipo de extintor es el recomendado para fuegos Clase A (sólidos combustibles como madera y papel)?',
      options: [
        'Extintor CO2 únicamente',
        'Extintor de Agua Pulverizada o Polvo Químico Triclase ABC',
        'Extintor Acetato de Potasio (Clase K)',
        'Arena seca exclusivamente'
      ],
      correctAnswerIndex: 1,
      justification: 'Fuegos de sólidos combustibles requieren enfriamiento por agua o sofocación por polvo triclase ABC (Dec. 351/79 Anexo VII).'
    },
    {
      id: 2,
      question: '¿Dónde debe apuntarse la boquilla al operar un matafuegos?',
      options: [
        'A la parte superior de las llamas',
        'A la base del fuego con movimiento de abanico',
        'En dirección opuesta al viento',
        'Al techo del sector'
      ],
      correctAnswerIndex: 1,
      justification: 'Atacar la base de las llamas corta el suministro de vapores combustibles e interrumpe la reacción en cadena.'
    },
    {
      id: 3,
      question: '¿Qué indica la aguja del manómetro en la zona verde en un extintor presurizado?',
      options: [
        'Que está descargado',
        'Que posee presión operativa adecuada para su uso',
        'Que requiere prueba hidráulica inmediata',
        'Que es apto solo para fuegos eléctricos'
      ],
      correctAnswerIndex: 1,
      justification: 'Según Norma IRAM 3517-II, la aguja dentro del sector verde indica presión de servicio conforme.'
    },
    {
      id: 4,
      question: '¿Qué agente extintor es seguro para incendios en tableros eléctricos energizados (Clase C)?',
      options: [
        'Agua a chorro pleno',
        'Espuma AFFF',
        'Dióxido de Carbono (CO2) o Polvo Químico ABC/BC (no conductores)',
        'Agua pulverizada sin corte eléctrico'
      ],
      correctAnswerIndex: 2,
      justification: 'El CO2 y el polvo químico seco no conducen la electricidad, evitando el riesgo de electrocución del operador.'
    },
    {
      id: 5,
      question: '¿Qué se debe hacer inmediatamente después de utilizar un matafuegos, aunque haya sido solo parcialmente?',
      options: [
        'Volver a colgarlo en el soporte si quedó presión',
        'Retirarlo de servicio y enviarlo a recarga reglamentaria',
        'Guardarlo en el depósito sin avisar',
        'Agitarlo para recuperar presión'
      ],
      correctAnswerIndex: 1,
      justification: 'Todo extintor accionado pierde hermeticidad en su válvula y debe recargarse de inmediato (IRAM 3517-II).'
    }
  ],
  loto: [
    {
      id: 1,
      question: '¿Qué significa la sigla LOTO en Seguridad Industrial?',
      options: [
        'Lockout / Tagout (Bloqueo y Etiquetado de Energías)',
        'Local Operativo Técnico Organizacional',
        'Limpieza y Orden Total Operativo',
        'Límite Oficial de Trabajo Ocupacional'
      ],
      correctAnswerIndex: 0,
      justification: 'LOTO es el procedimiento estándar (OSHA 1910.147 / Dec. 351/79) para aislar fuentes de energía peligrosas durante mantenimientos.'
    },
    {
      id: 2,
      question: '¿Quién es la única persona autorizada a retirar un candado personal de bloqueo LOTO?',
      options: [
        'Cualquier compañero del turno',
        'Únicamente el trabajador autorizado que colocó el candado',
        'El jefe de compras',
        'Cualquier visitante'
      ],
      correctAnswerIndex: 1,
      justification: 'Regla de Oro LOTO: una persona, un candado, una llave. Solo quien colocó el bloqueo puede retirarlo.'
    },
    {
      id: 3,
      question: '¿Cuál es el paso obligatorio inmediatamente posterior al bloqueo antes de intervenir un equipo?',
      options: [
        'Comenzar la reparación directamente',
        'Verificar ausencia de energía (prueba de energía cero / intento de arranque)',
        'Retirar la tarjeta de peligro',
        'Avisar al cliente'
      ],
      correctAnswerIndex: 1,
      justification: 'Las 5 Reglas de Oro y OSHA 1910.147 exigen verificar ausencia de tensión y disipar energías residuales antes de intervenir.'
    }
  ]
};

export const TrainingExamAiGeneratorModal: React.FC<TrainingExamAiGeneratorModalProps> = ({
  isOpen,
  onClose,
  initialTopic = '',
  initialObjective = '',
  trainingContext = null,
  onSaveExam
}) => {
  const [topic, setTopic] = useState(initialTopic || 'Uso Seguro de EPP y Prevención de Riesgos');
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<'basico' | 'intermedio' | 'avanzado'>('intermedio');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [activeView, setActiveView] = useState<'edit' | 'preview'>('edit');
  const [showAnswerKey, setShowAnswerKey] = useState<boolean>(false);

  // Sincronizar tema y preguntas existentes cada vez que se abre el modal
  useEffect(() => {
    if (!isOpen) return;
    setTopic(initialTopic || 'Uso Seguro de EPP y Prevención de Riesgos');
    setActiveView('edit');
    setShowAnswerKey(false);

    if (Array.isArray(trainingContext?.preguntas) && trainingContext.preguntas.length > 0) {
      const existing: ExamQuestion[] = trainingContext.preguntas.map((q: any, idx: number) => ({
        id: idx + 1,
        question: q.question || q.texto || `Pregunta ${idx + 1}`,
        options:
          Array.isArray(q.options) && q.options.length > 0
            ? q.options
            : Array.isArray(q.opciones) && q.opciones.length > 0
            ? q.opciones
            : ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
        correctAnswerIndex:
          typeof q.correctAnswerIndex === 'number'
            ? q.correctAnswerIndex
            : typeof q.respuestaCorrecta === 'number'
            ? q.respuestaCorrecta
            : 0,
        justification: q.justification || q.justificacion || ''
      }));
      setQuestions(existing);
    } else {
      setQuestions([]);
    }
  }, [isOpen, initialTopic, trainingContext]);

  // Cerrar con Escape (sin cerrar accidentalmente al hacer clic afuera o soltar el mouse)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const generateExamWithAi = async (overrideTopic?: string) => {
    const activeTopic = (overrideTopic ?? topic).trim();
    if (!activeTopic) {
      toast.error('Ingresá el tema de la capacitación');
      return;
    }
    if (overrideTopic) setTopic(overrideTopic);

    setIsGenerating(true);
    const toastId = toast.loading('Generando examen técnico con IA...');
    try {
      const prompt = `Actúa como especialista senior en Higiene y Seguridad Laboral en Argentina (Ley 19.587, Dec. 351/79, Res. SRT). Genera un examen Multiple Choice de exactamente ${questionCount} preguntas distintas y prácticas sobre el tema: "${activeTopic}".${initialObjective ? ` Objetivo: "${initialObjective}".` : ''} Dificultad: ${difficulty}.
Devuelve ÚNICAMENTE un array JSON válido con la siguiente estructura (sin texto adicional fuera del JSON):
[
  {
    "id": 1,
    "question": "Texto de la pregunta...",
    "options": ["Opción 1", "Opción 2", "Opción 3", "Opción 4"],
    "correctAnswerIndex": 0,
    "justification": "Explicación técnica o normativa"
  }
]`;

      const res = await apiFetch('/api/ai-chat', {
        method: 'POST',
        body: { message: prompt }
      });

      if (res.ok) {
        const data = await res.json();
        let candidateList: any[] | null = null;
        if (Array.isArray(data)) {
          candidateList = data;
        } else if (Array.isArray(data?.questions)) {
          candidateList = data.questions;
        } else {
          const rawText = data?.response || data?.text || data?.content || '';
          const match = rawText.match(/\[\s*\{[\s\S]*\}\s*\]/);
          if (match) {
            try {
              candidateList = JSON.parse(match[0]);
            } catch {
              // fallback local
            }
          }
        }

        if (Array.isArray(candidateList) && candidateList.length > 0) {
          const formatted: ExamQuestion[] = candidateList.map((q, idx) => ({
            id: idx + 1,
            question: q.question || `Pregunta ${idx + 1}`,
            options: Array.isArray(q.options) && q.options.length >= 2 ? q.options : ['Verdadero', 'Falso'],
            correctAnswerIndex: typeof q.correctAnswerIndex === 'number' ? q.correctAnswerIndex : 0,
            justification: q.justification || 'Normativa y criterios técnicos de Higiene y Seguridad.'
          }));
          setQuestions(formatted);
          setIsGenerating(false);
          toast.success(`Examen de ${formatted.length} preguntas generado`, { id: toastId });
          return;
        }
      }
    } catch (e) {
      console.warn('Usando generador inteligente local de respaldo:', e);
    }

    const lower = activeTopic.toLowerCase();
    let baseQuestions: ExamQuestion[] = [];

    if (lower.includes('epp') || lower.includes('protección') || lower.includes('altura')) {
      baseQuestions = PREBUILT_EXAM_TEMPLATES.epp;
    } else if (lower.includes('incendio') || lower.includes('matafuego') || lower.includes('extintor')) {
      baseQuestions = PREBUILT_EXAM_TEMPLATES.extintores;
    } else if (lower.includes('loto') || lower.includes('eléctrico') || lower.includes('bloqueo')) {
      baseQuestions = PREBUILT_EXAM_TEMPLATES.loto;
    } else {
      baseQuestions = [
        {
          id: 1,
          question: `¿Cuál es el objetivo preventivo principal de la capacitación sobre "${activeTopic}"?`,
          options: [
            'Prevenir accidentes de trabajo y enfermedades profesionales',
            'Aumentar únicamente el papeleo administrativo',
            'Reemplazar las inspecciones periódicas de seguridad',
            'Evitar el uso de elementos de protección personal'
          ],
          correctAnswerIndex: 0,
          justification: 'Ley 19.587 Art. 9: capacitar al personal es la medida primaria para prevenir accidentes e incidentes.'
        },
        {
          id: 2,
          question: '¿Qué debe hacer un trabajador al detectar una condición insegura en su puesto?',
          options: [
            'Ignorarla y continuar trabajando',
            'Detener la tarea riesgosa y reportarla de inmediato al supervisor o responsable H&S',
            'Esperar al cierre de la semana para comentarlo',
            'Intervenir sin autorización ni procedimiento'
          ],
          correctAnswerIndex: 1,
          justification: 'El reporte oportuno de condiciones inseguras evita incidentes graves (ISO 45001 / Ley 19.587).'
        },
        {
          id: 3,
          question: '¿Quién es responsable de utilizar correctamente los EPP entregados y conservarlos en buen estado?',
          options: [
            'Exclusivamente el fabricante del EPP',
            'El trabajador capacitado que los recibe',
            'El proveedor de logística',
            'Personal externo no vinculado a la tarea'
          ],
          correctAnswerIndex: 1,
          justification: 'Ley 19.587 Art. 10 establece el deber del trabajador de cumplir normas de seguridad y utilizar los EPP provistos.'
        },
        {
          id: 4,
          question: '¿Cuándo corresponde realizar un Análisis de Trabajo Seguro (ATS) o verificación previa?',
          options: [
            'Solo después de ocurrido un accidente',
            'Antes de iniciar tareas no rutinarias o de alto riesgo',
            'Únicamente una vez al año',
            'No es necesario si el trabajador tiene experiencia'
          ],
          correctAnswerIndex: 1,
          justification: 'La identificación previa de peligros y controles antes de ejecutar la tarea es obligatoria en gestión preventiva.'
        },
        {
          id: 5,
          question: 'En caso de emergencia o evacuación durante la jornada, ¿cuál es el procedimiento correcto?',
          options: [
            'Buscar pertenencias personales antes de salir',
            'Utilizar ascensores para evacuar más rápido',
            'Seguir las vías de escape señalizadas hasta el Punto de Reunión y acatar al brigadista',
            'Permanecer en el puesto esperando instrucciones por teléfono'
          ],
          correctAnswerIndex: 2,
          justification: 'Dec. 351/79 Cap. 18 y Ley 5920: evacuar de forma ordenada por rutas señalizadas hacia el punto de encuentro.'
        }
      ];
    }

    const generated: ExamQuestion[] = [];
    for (let i = 0; i < questionCount; i++) {
      const src = baseQuestions[i % baseQuestions.length];
      generated.push({
        id: i + 1,
        question: src.question,
        options: [...src.options],
        correctAnswerIndex: src.correctAnswerIndex,
        justification: src.justification
      });
    }

    setQuestions(generated);
    setIsGenerating(false);
    toast.success(`Examen de ${generated.length} preguntas generado`, { id: toastId });
  };

  const handleUpdateQuestion = (id: number, field: string, value: any) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, [field]: value } : q)));
  };

  const handleUpdateOption = (qId: number, optIdx: number, text: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.id === qId) {
          const newOpts = [...q.options];
          newOpts[optIdx] = text;
          return { ...q, options: newOpts };
        }
        return q;
      })
    );
  };

  const handleAddQuestion = () => {
    const newId = questions.length + 1;
    setQuestions((prev) => [
      ...prev,
      {
        id: newId,
        question: `Pregunta ${newId}: Escriba el enunciado aquí...`,
        options: ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
        correctAnswerIndex: 0,
        justification: ''
      }
    ]);
  };

  const handleRemoveQuestion = (id: number) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id).map((q, idx) => ({ ...q, id: idx + 1 })));
  };

  const handleSaveAndApply = () => {
    if (questions.length === 0) {
      toast.error('Generá o agregá al menos una pregunta antes de guardar');
      return;
    }

    if (onSaveExam) {
      onSaveExam({
        topic,
        difficulty,
        questions
      });
    }
    onClose();
  };

  const examPdfData = {
    tema: topic,
    difficulty,
    empresa: trainingContext?.empresa || '',
    fecha: trainingContext?.fecha || '',
    expositor: trainingContext?.expositor || '',
    signature: trainingContext?.signature || null,
    professionalStamp: trainingContext?.professionalStamp || null,
    questions
  };

  const handlePrintExamPdf = async () => {
    if (questions.length === 0) {
      toast.error('Generá al menos una pregunta antes de imprimir');
      return;
    }
    const label = showAnswerKey ? `Clave_Examen_${topic}` : `Examen_${topic}`;
    await printElementAsDocument('training-exam-ai-pdf', label, false);
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60 backdrop-blur-xs overflow-y-auto no-print"
    >
      <div
        className="bg-[var(--color-surface)] border border-[var(--color-border)] w-full max-w-4xl rounded-xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Franja superior de acento */}
        <div className="h-1 bg-[#F59E0B] w-full shrink-0" />

        {/* Header adaptativo (Light + Dark) con emblema limpio */}
        <div className="px-5 py-4 bg-[var(--color-surface)] border-b border-[var(--color-border)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-[#F59E0B] text-[#0B0D10] flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap size={22} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-black text-[var(--color-text)] m-0 tracking-tight">
                  Generador de Exámenes con IA
                </h3>
                <span className="text-[10px] font-mono uppercase font-bold bg-[#F59E0B]/15 text-[#B45309] dark:text-[#F59E0B] border border-[#F59E0B]/35 px-2 py-0.5 rounded">
                  Evaluaciones SySO
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)] m-0 mt-0.5 truncate">
                Cuestionarios Multiple Choice listos para completar a mano en papel y clave de corrección.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            style={{ margin: 0, width: '34px', height: '34px', padding: 0 }}
            className="flex items-center justify-center text-[var(--color-text)] hover:text-[#DC2626] hover:border-[#DC2626]/40 bg-[var(--color-background)] rounded-md transition-colors cursor-pointer border border-[var(--color-border)] shrink-0"
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1 bg-[var(--color-background)]">
          {/* Tarjeta de configuración con alineación perfecta */}
          <div className="bg-[var(--color-surface)] p-4 sm:p-5 rounded-lg border border-[var(--color-border)] space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                Tema / Asunto de la Capacitación *
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                style={{ margin: 0 }}
                placeholder="Ej: Uso de EPP, Prevención de Incendios, Trabajo en Altura, LOTO..."
                className="w-full h-10 px-3.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-sm font-medium focus:border-[#F59E0B] focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  Cantidad de Preguntas
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(parseInt(e.target.value, 10))}
                  style={{ margin: 0 }}
                  className="w-full h-10 px-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-xs font-bold focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value={3}>3 Preguntas (Express)</option>
                  <option value={5}>5 Preguntas (Estándar)</option>
                  <option value={8}>8 Preguntas (Completo)</option>
                  <option value={10}>10 Preguntas (Evaluación Final)</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  Nivel de Dificultad
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as any)}
                  style={{ margin: 0 }}
                  className="w-full h-10 px-3 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-xs font-bold focus:border-[#F59E0B] focus:outline-none"
                >
                  <option value="basico">Básico (Operarios)</option>
                  <option value="intermedio">Intermedio (Técnicos / Supervisores)</option>
                  <option value="avanzado">Avanzado (Especialistas SySO)</option>
                </select>
              </div>

              <div className="sm:col-span-4">
                <button
                  type="button"
                  onClick={() => generateExamWithAi()}
                  disabled={isGenerating}
                  style={{ margin: 0 }}
                  className="w-full h-10 px-4 bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-60 text-[#0B0D10] font-black text-xs uppercase tracking-wider rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer border-none shadow-xs"
                >
                  {isGenerating ? <Loader2 className="animate-spin" size={15} /> : <Sparkles size={15} />}
                  <span>{isGenerating ? 'Generando...' : 'Generar con IA'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Barra de Tabs (Editor vs Vista Previa A4) */}
          {questions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 bg-[var(--color-surface)] p-1 rounded-lg border border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setActiveView('edit')}
                  style={{ margin: 0 }}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none transition-colors ${
                    activeView === 'edit'
                      ? 'bg-[#F59E0B] text-[#0B0D10]'
                      : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Edit3 size={13} /> Editar Preguntas ({questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('preview')}
                  style={{ margin: 0 }}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer border-none transition-colors ${
                    activeView === 'preview'
                      ? 'bg-[#F59E0B] text-[#0B0D10]'
                      : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <Eye size={13} /> Vista Previa PDF (A4)
                </button>
              </div>

              {activeView === 'edit' ? (
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  style={{ margin: 0 }}
                  className="text-xs text-[var(--color-text)] hover:border-[#F59E0B] font-bold flex items-center gap-1.5 bg-[var(--color-surface)] px-3 py-1.5 rounded-md border border-[var(--color-border)] cursor-pointer transition-colors"
                >
                  <Plus size={14} className="text-[#F59E0B]" /> Agregar Pregunta
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 bg-[var(--color-surface)] p-1 rounded-lg border border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setShowAnswerKey(false)}
                    style={{ margin: 0 }}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer border-none transition-colors ${
                      !showAnswerKey
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <FileText size={12} /> Hoja Alumno (a mano)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAnswerKey(true)}
                    style={{ margin: 0 }}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 cursor-pointer border-none transition-colors ${
                      showAnswerKey
                        ? 'bg-[#F59E0B] text-[#0B0D10]'
                        : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <CheckCircle2 size={12} /> Clave Instructor
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Estado vacío inicial limpio y útil */}
          {questions.length === 0 && (
            <div className="p-6 sm:p-8 rounded-lg border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] text-center space-y-4">
              <div className="w-12 h-12 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[#D97706] flex items-center justify-center mx-auto">
                <ClipboardCheck size={24} />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-black text-[var(--color-text)]">
                  Generá un examen en segundos o cargá preguntas a mano
                </div>
                <p className="text-xs text-[var(--color-text-muted)] max-w-md mx-auto m-0 leading-relaxed">
                  Se imprime en A4 con casillas en blanco para que los trabajadores lo respondan con lápiz o lapicera, más una clave opcional para corregir.
                </p>
              </div>

              {/* Sugerencias rápidas de temas */}
              <div className="pt-1">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
                  Temas frecuentes (1 clic para generar)
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {QUICK_TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => generateExamWithAi(t)}
                      style={{ margin: 0 }}
                      className="px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] cursor-pointer transition-colors"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  style={{ margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-bold border border-[var(--color-border)] cursor-pointer transition-colors"
                >
                  <Plus size={14} className="text-[#F59E0B]" /> Crear Pregunta Manual
                </button>
              </div>
            </div>
          )}

          {/* Vista 1: Editor de Preguntas */}
          {questions.length > 0 && activeView === 'edit' && (
            <div className="space-y-4">
              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg space-y-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <span className="w-7 h-7 rounded-md bg-[#F59E0B] text-[#0B0D10] font-mono font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {qIdx + 1}
                    </span>
                    <textarea
                      rows={2}
                      value={q.question}
                      onChange={(e) => handleUpdateQuestion(q.id, 'question', e.target.value)}
                      style={{ margin: 0, width: '100%', minHeight: '52px', resize: 'vertical' }}
                      className="flex-1 px-3 py-2 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] font-bold text-xs sm:text-sm leading-snug focus:border-[#F59E0B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      title="Eliminar pregunta"
                      style={{ margin: 0, width: '32px', height: '32px', padding: 0 }}
                      className="flex items-center justify-center text-[var(--color-text-muted)] hover:text-[#DC2626] hover:bg-[#DC2626]/10 rounded-md transition-colors cursor-pointer border border-transparent bg-transparent shrink-0"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  {/* Opciones Multiple Choice — 1 columna completa para leer todo el texto */}
                  <div className="flex flex-col gap-2 pl-0 sm:pl-9">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correctAnswerIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-md border transition-colors ${
                            isCorrect
                              ? 'bg-[#16A34A]/10 border-[#16A34A]/60'
                              : 'bg-[var(--color-background)] border-[var(--color-border)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleUpdateQuestion(q.id, 'correctAnswerIndex', optIdx)}
                            title="Marcar como respuesta correcta (solo visible en la Clave del Instructor)"
                            style={{ margin: 0, width: '20px', height: '20px', minWidth: '20px', padding: 0 }}
                            className={`rounded-full flex items-center justify-center cursor-pointer transition-colors shrink-0 border-2 ${
                              isCorrect
                                ? 'bg-[#16A34A] border-[#16A34A] text-white'
                                : 'bg-[var(--color-surface)] border-slate-400 text-transparent hover:border-[#16A34A]'
                            }`}
                          >
                            <CheckCircle2 size={13} />
                          </button>
                          <span
                            className={`font-mono font-black text-xs uppercase shrink-0 ${
                              isCorrect ? 'text-[#15803D]' : 'text-[var(--color-text-muted)]'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)})
                          </span>
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => handleUpdateOption(q.id, optIdx, e.target.value)}
                            style={{ margin: 0, padding: '2px 4px', width: '100%', background: 'transparent', border: 'none', boxShadow: 'none' }}
                            className="flex-1 text-xs sm:text-[13px] text-[var(--color-text)] focus:outline-none font-medium"
                          />
                          {isCorrect && (
                            <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#16A34A]/15 text-[#15803D] font-mono text-[10px] font-bold uppercase shrink-0">
                              Correcta
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Justificación Normativa */}
                  <div className="pl-0 sm:pl-9 pt-1">
                    <label className="block font-mono font-bold text-[10px] uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                      Fundamento Técnico / Normativo (solo Clave Instructor)
                    </label>
                    <textarea
                      rows={2}
                      value={q.justification}
                      onChange={(e) => handleUpdateQuestion(q.id, 'justification', e.target.value)}
                      style={{ margin: 0, width: '100%', minHeight: '44px', resize: 'vertical' }}
                      placeholder="Base normativa o explicación para la clave del instructor..."
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md px-3 py-1.5 text-[var(--color-text)] text-xs leading-snug focus:border-[#F59E0B] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Vista 2: Previsualización A4 real */}
          {questions.length > 0 && activeView === 'preview' && (
            <div className="bg-[#0B0D10] p-3 sm:p-5 rounded-lg border border-[var(--color-border)] overflow-x-auto flex justify-center">
              <div className="shadow-2xl rounded overflow-hidden border border-slate-300">
                <TrainingExamPdfGenerator
                  id="training-exam-ai-pdf-visible"
                  data={examPdfData}
                  showAnswerKey={showAnswerKey}
                />
              </div>
            </div>
          )}
        </div>

        {/* Nodo offscreen siempre listo para imprimir el PDF A4 desde cualquier pestaña */}
        <div className="ats-pdf-offscreen" aria-hidden="true">
          <TrainingExamPdfGenerator
            id="training-exam-ai-pdf"
            data={examPdfData}
            showAnswerKey={showAnswerKey}
          />
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[var(--color-surface)] border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            style={{ margin: 0 }}
            className="px-4 py-2 bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] font-bold text-xs rounded-md transition-colors cursor-pointer border border-[var(--color-border)]"
          >
            Cerrar
          </button>

          <div className="flex items-center gap-2.5 flex-wrap">
            {questions.length > 0 && (
              <button
                type="button"
                onClick={handlePrintExamPdf}
                style={{ margin: 0 }}
                className="px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-black text-xs uppercase tracking-wider rounded-md transition-colors flex items-center gap-1.5 cursor-pointer border-none"
              >
                <Printer size={15} /> {showAnswerKey ? 'Imprimir Clave PDF' : 'Imprimir Examen PDF'}
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveAndApply}
              disabled={questions.length === 0}
              style={{ margin: 0 }}
              className="px-5 py-2 bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-45 text-white font-black text-xs uppercase tracking-wider rounded-md transition-colors flex items-center gap-1.5 cursor-pointer border-none"
            >
              <Save size={15} /> Guardar en Capacitación
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default TrainingExamAiGeneratorModal;
