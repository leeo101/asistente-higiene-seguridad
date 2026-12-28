import { printOrDownloadJsPdf } from '../utils/pdfHelper';
import React, { useState, useEffect, useRef } from 'react';
import { safeJsonParse } from '../utils/storageHelper';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Send, ShieldAlert, HardHat, Lightbulb, Gavel, Copy, Check, Download, Sparkles, Loader2,
  Mic, MicOff, History, ChevronDown, ChevronUp, RotateCcw, Clock, Database, Zap, Plus,
  Trash2, Calendar, FileText, Share2, Search, Layers, CheckSquare, ArrowRight, Eye,
  Cloud, Cpu, RefreshCw, MessageSquarePlus, ClipboardCheck, ShieldCheck, Building2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiFetch } from '../services/apiClient';
import AdBanner from '../components/AdBanner';
import { toast } from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { auth } from '../firebase';
import { useSync } from '../contexts/SyncContext';
import { DataTable } from '../components/DataTable';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import QRModal from '../components/QRModal';
import ShareModal from '../components/ShareModal';
import AiAdvisorPdfGenerator from '../components/AiAdvisorPdfGenerator';
import { downloadCSV } from '../services/exportCsv';
import { getErrorMessage } from '../utils/errorUtils';
import { usePaywall } from '../hooks/usePaywall';
import { useLanguage } from '../contexts/LanguageContext';
import {
  enrichAdvisorResponse,
  ADVISOR_SECTORS,
  ADVISOR_RESPONSE_MODES,
  type AdvisorSector,
  type AdvisorResponseMode,
  type AdvisorSource
} from '../utils/aiAdvisorEnricher';

function DeleteConfirm({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar registro?"
      message="Esta acción no se puede deshacer."
    />
  );
}

// ── Subcomponent for history panel ─────────────────────────────────────────
function HistoryPanel({ onLoad }: { onLoad: (item: any) => void }) {
  const [open, setOpen] = useState(false);
  let history: any[] = [];
  try {
    const raw = localStorage.getItem('ai_advisor_history');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        history = parsed.filter((item) => item && item.id && item.task).slice(0, 5);
      }
    }
  } catch (err) {
    console.error('Error loading ai_advisor_history:', err);
  }

  if (history.length === 0) return null;

  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        style={{ boxShadow: 'none' }}
        className={`w-full flex items-center justify-between bg-[var(--color-surface)] border border-[var(--color-border)] px-4 py-3 cursor-pointer transition-colors hover:border-[#F59E0B] ${
          open ? 'rounded-t-lg' : 'rounded-lg'
        }`}
      >
        <span className="flex items-center gap-2 font-semibold text-sm text-[var(--color-text)]">
          <History size={15} className="text-[var(--color-text-muted)]" />
          Consultas anteriores
          <span className="font-mono text-xs text-[var(--color-text-muted)]">({history.length})</span>
        </span>
        {open ? (
          <ChevronUp size={15} className="text-[var(--color-text-muted)]" />
        ) : (
          <ChevronDown size={15} className="text-[var(--color-text-muted)]" />
        )}
      </button>
      {open && (
        <div className="border border-t-0 border-[var(--color-border)] rounded-b-lg overflow-hidden divide-y divide-[var(--color-border)]">
          {history.map((item) => (
            <div
              key={item.id}
              className="px-4 py-3 flex items-center gap-4 bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm text-[var(--color-text)] truncate">
                  {item.task}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                    <Clock size={11} />
                    {new Date(item.date).toLocaleString(undefined, {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  {item.sector && item.sector !== 'general' && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)]">
                      {item.sector}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLoad(item)}
                title="Cargar esta consulta"
                style={{ boxShadow: 'none' }}
                className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md px-3 py-1.5 text-[var(--color-text)] cursor-pointer text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:border-[#F59E0B] transition-colors"
              >
                <RotateCcw size={12} /> Cargar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const LOADING_MESSAGES = [
  'Analizando contexto de la tarea...',
  'Cruzando alertas activas del establecimiento...',
  'Identificando riesgos potenciales...',
  'Seleccionando Elementos de Protección Personal...',
  'Redactando medidas preventivas...',
  'Consultando la normativa aplicable...',
  'Preparando módulos y recomendaciones...'
];

const QUICK_PROMPTS = [
  'Necesito hacer un plano de evacuación, ¿qué hago y qué módulo uso?',
  'Me piden hacer un ATS para montaje y soldadura en altura',
  'Tengo que hacer un permiso de trabajo con tensión en un tablero',
  '¿Cómo armo el Programa de Seguridad para una obra?',
  'Me pidieron medir puesta a tierra, iluminación y carga de fuego',
  'Limpieza e ingreso a tanque de combustible (espacio confinado)'
];

const FOLLOWUP_CHIPS = [
  '¿Y si el trabajo supera los 4 metros de altura?',
  'Agregá controles para lluvia, viento o intemperie',
  'Armame un checklist rápido de verificación previa',
  'Redactá un guion de charla de 5 minutos para la cuadrilla'
];

export default function AIChatAdvisor(): React.ReactElement | null {
  const { isPro, loading: loadingPaywall } = usePaywall();
  const { selectedFramework } = useLanguage();
  useDocumentTitle('Asesor IA - H&S');
  const navigate = useNavigate();
  const location = useLocation();
  const [showForm, setShowForm] = useState(location.pathname.includes('/nueva'));
  const [task, setTask] = useState('');
  const [sector, setSector] = useState<AdvisorSector>('general');
  const [mode, setMode] = useState<AdvisorResponseMode>('completo');
  const [loading, setLoading] = useState(false);
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);
  const [followUpInput, setFollowUpInput] = useState('');
  const [loadingTextIndex, setLoadingTextIndex] = useState(0);
  const [result, setResult] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [userCountry, setUserCountry] = useState(selectedFramework || 'argentina');

  const { syncCollection, syncPulse } = useSync();
  const [history, setHistory] = useState<any[]>([]);

  const [searchTerm, setSearchTerm] = useState('');
  const [shareItem, setShareItem] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (!loadingPaywall && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      navigate('/');
    }
  }, [isPro, loadingPaywall, navigate]);

  useEffect(() => {
    if (loadingPaywall || !isPro) return;
    const isNew = location.pathname.includes('/nueva');
    setShowForm(isNew);
    window.scrollTo(0, 0);
  }, [location.pathname, isPro, loadingPaywall]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('ai_advisor_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setHistory(parsed.filter((item: any) => item && item.id && item.task));
        } else {
          setHistory([]);
        }
      } else {
        setHistory([]);
      }
    } catch (err) {
      console.error('Error parsing AI history:', err);
      setHistory([]);
    }
  }, [showForm, syncPulse]);

  useEffect(() => {
    if (selectedFramework) {
      setUserCountry(selectedFramework);
    }
  }, [selectedFramework]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (loading) {
      interval = setInterval(() => {
        setLoadingTextIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
      }, 2500);
    } else {
      setLoadingTextIndex(0);
    }
    return () => clearInterval(interval);
  }, [loading]);

  // Detener micrófono al desmontar
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const toggleListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Tu navegador no soporta reconocimiento de voz. Probá con Chrome o Edge.');
      return;
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    const langMap: Record<string, string> = {
      chile: 'es-CL',
      bolivia: 'es-BO',
      paraguay: 'es-PY',
      uruguay: 'es-UY',
      argentina: 'es-AR'
    };
    recognition.lang = langMap[userCountry] || 'es-AR';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setTask((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const getRecentContext = () => {
    const safeParse = (key: string) => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw || raw === 'undefined') return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    try {
      const atsRaw = safeParse('ats_history');
      const atsLegacy = atsRaw.length > 0 ? atsRaw : safeParse('atsHistory');
      const ats = atsLegacy
        .sort((a: any, b: any) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime())
        .slice(0, 3)
        .map((a: any) => `- Fecha: ${a.fecha}, Tarea: ${a.tarea}, Ubicación: ${a.ubicacion || a.obra || '-'}`);

      const insp = safeParse('inspections_history')
        .sort((a: any, b: any) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
        .slice(0, 3)
        .map((i: any) => `- Fecha: ${i.date}, Sector: ${i.sector}, Resultado: ${i.score}%`);

      const risk = safeParse('risk_assessment_history')
        .sort((a: any, b: any) => new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime())
        .slice(0, 3)
        .map((r: any) => `- Fecha: ${r.date || (r.createdAt && r.createdAt.split('T')[0])}, Tarea: ${r.name}, Nivel: ${r.riskLevel}`);

      const openCapas = safeParse('ehs_capa_db')
        .filter((c: any) => c.status && c.status !== 'closed' && c.status !== 'completed')
        .slice(0, 3)
        .map((c: any) => `- CAPA [${c.priority || 'media'}]: ${c.title || c.description || 'Sin título'}`);

      const now = Date.now();
      const medicalAlerts = safeParse('ehs_medical_db')
        .filter((m: any) => {
          if (m.status === 'no_apto') return true;
          if (m.expiryDate && new Date(m.expiryDate).getTime() < now) return true;
          return false;
        })
        .slice(0, 3)
        .map((m: any) => `- Aptitud vencida/no apta: ${m.workerName || m.name || 'Operario'} (${m.role || 'General'})`);

      const activeArcFlash = safeParse('ehs_arc_flash_permits')
        .filter((p: any) => p.status === 'active')
        .slice(0, 2)
        .map((p: any) => `- Permiso Arco Eléctrico activo: ${p.equipment || 'Tablero'} (${p.voltage || '-'} V)`);

      const ctx: string[] = [];
      if (ats.length) ctx.push('ÚLTIMOS ATS CREADOS:\n' + ats.join('\n'));
      if (insp.length) ctx.push('ÚLTIMAS INSPECCIONES REALIZADAS:\n' + insp.join('\n'));
      if (risk.length) ctx.push('ÚLTIMAS EVALUACIONES DE RIESGO:\n' + risk.join('\n'));
      if (openCapas.length) ctx.push('HALLAZGOS CAPA ABIERTOS:\n' + openCapas.join('\n'));
      if (medicalAlerts.length) ctx.push('ALERTAS DE APTITUD MÉDICA:\n' + medicalAlerts.join('\n'));
      if (activeArcFlash.length) ctx.push('PERMISOS ELÉCTRICOS ACTIVOS:\n' + activeArcFlash.join('\n'));
      return ctx.join('\n\n');
    } catch (err) {
      console.error('[Advisor IA] Error getting context:', err);
      return '';
    }
  };

  const handleNewQuery = () => {
    setResult(null);
    setTask('');
    setFollowUpInput('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoadHistory = (item: any) => {
    const enriched = enrichAdvisorResponse(item, item?.task || '', item?.country || userCountry, {
      sector: item?.sector || 'general',
      mode: item?.mode || 'completo',
      source: item?.source
    });
    setTask(enriched.task);
    setSector(enriched.sector || 'general');
    setMode(enriched.mode || 'completo');
    setResult(enriched);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDownloadPDF = (targetResult: any = result) => {
    if (!targetResult) return;
    const isCurrent = targetResult === result;
    if (isCurrent) setLoading(true);

    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      const colors = {
        graphite: [15, 23, 42] as [number, number, number],
        slate: [51, 65, 85] as [number, number, number],
        amber: [245, 158, 11] as [number, number, number],
        danger: [220, 38, 38] as [number, number, number],
        success: [22, 163, 74] as [number, number, number],
        text: [15, 23, 42] as [number, number, number],
        muted: [100, 116, 139] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        surface: [248, 250, 252] as [number, number, number]
      };

      const personalData = safeJsonParse<any>(localStorage.getItem('personalData'), {});
      const profName = personalData.fullName || 'Profesional de HyS';
      const profMat = personalData.matricula || personalData.license || '---';
      const profTitle = personalData.profesion || personalData.profession || 'Higiene y Seguridad';
      const companyName = personalData.empresa || personalData.company || '';
      const userSignature = localStorage.getItem('userSignature');

      // Industrial Técnico Header
      doc.setFillColor(...colors.graphite);
      doc.rect(0, 0, pageWidth, 34, 'F');
      doc.setFillColor(...colors.amber);
      doc.rect(0, 34, pageWidth, 1.5, 'F');

      doc.setTextColor(248, 250, 252);
      doc.setFontSize(17);
      doc.setFont('helvetica', 'bold');
      doc.text('INFORME TÉCNICO · ASESOR H&S', 15, 15);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      const sourceLabel = targetResult.source === 'local-engine'
        ? 'Motor Experto EHS Local (Offline)'
        : 'Análisis Preventivo y Normativo · Asistente HYS';
      doc.text(sourceLabel, 15, 22);
      if (companyName) {
        doc.setTextColor(226, 232, 240);
        doc.text(`Establecimiento / Empresa: ${companyName}`, 15, 28);
      }

      doc.setFontSize(8.5);
      doc.setTextColor(226, 232, 240);
      const dateVal = targetResult.date ? new Date(targetResult.date) : new Date();
      const countryVal = (targetResult.country || userCountry || 'argentina').toUpperCase();
      doc.text(`FECHA: ${dateVal.toLocaleDateString()}`, pageWidth - 15, 13, { align: 'right' });
      doc.text(`MARCO: ${countryVal}`, pageWidth - 15, 19, { align: 'right' });
      if (targetResult.sector && targetResult.sector !== 'general') {
        doc.text(`RUBRO: ${String(targetResult.sector).toUpperCase()}`, pageWidth - 15, 25, { align: 'right' });
      }

      let currentY = 43;
      const taskLines = doc.splitTextToSize(targetResult.task || 'Consulta H&S', pageWidth - 40);
      const boxHeight = Math.max(20, 14 + taskLines.length * 4.8);

      doc.setFillColor(...colors.surface);
      doc.roundedRect(15, currentY, pageWidth - 30, boxHeight, 2, 2, 'F');
      doc.setDrawColor(...colors.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(15, currentY, pageWidth - 30, boxHeight, 2, 2, 'S');

      doc.setTextColor(...colors.muted);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('TAREA / CONSULTA ANALIZADA', 20, currentY + 6.5);

      doc.setTextColor(...colors.text);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(taskLines, 20, currentY + 12.5);

      currentY += boxHeight + 8;

      const ensurePageSpace = (needed = 25) => {
        if (currentY > pageHeight - needed - 12) {
          doc.addPage();
          currentY = 18;
        }
      };

      const createSection = (
        title: string,
        items: string[],
        accent: [number, number, number],
        numbered = false
      ) => {
        ensurePageSpace(28);
        doc.setFillColor(...colors.surface);
        doc.rect(15, currentY, pageWidth - 30, 7.5, 'F');
        doc.setDrawColor(...colors.border);
        doc.setLineWidth(0.25);
        doc.rect(15, currentY, pageWidth - 30, 7.5, 'S');
        doc.setFillColor(accent[0], accent[1], accent[2]);
        doc.rect(15, currentY, 2.5, 7.5, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...colors.graphite);
        doc.text(title.toUpperCase(), 21, currentY + 5.2);
        currentY += 10.5;

        if (!items || items.length === 0) {
          doc.setTextColor(...colors.muted);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(9);
          doc.text('Sin registros en esta sección.', 20, currentY + 2);
          currentY += 8;
          return;
        }

        autoTable(doc, {
          startY: currentY,
          body: items.map((item, idx) => [
            numbered
              ? `${idx + 1}. ${String(item).replace(/^(Paso\s*\d+\s*[:.-]?\s*|\d+[.)-]\s*)/i, '')}`
              : String(item)
          ]),
          columns: [{ header: '', dataKey: 'item' }],
          theme: 'plain',
          styles: {
            fontSize: 9,
            cellPadding: { top: 1.8, right: 3, bottom: 1.8, left: numbered ? 1 : 3 },
            textColor: colors.slate,
            lineColor: colors.border
          },
          columnStyles: { 0: { cellWidth: pageWidth - 35 } },
          margin: { left: 19, bottom: 18 },
          didDrawCell: (data) => {
            if (!numbered) {
              doc.setFillColor(accent[0], accent[1], accent[2]);
              doc.circle(18.5, data.cell.y + data.cell.height / 2, 0.75, 'F');
            }
          },
          didDrawPage: (data) => {
            currentY = data.cursor ? data.cursor.y : currentY;
          }
        });
        currentY += 6;
      };

      if (targetResult.chatResponse) {
        const cleanNarrative = String(targetResult.chatResponse)
          .replace(/[#*`]/g, '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        if (cleanNarrative.length > 0) {
          createSection('Guía Técnica del Asesor', cleanNarrative, colors.slate);
        }
      }

      if (targetResult.planDeAccion?.length) {
        createSection('Plan de Acción y Procedimientos', targetResult.planDeAccion, colors.amber, true);
      }
      createSection('Riesgos Detectados', targetResult.riesgos, colors.danger);
      createSection('EPP Recomendado', targetResult.epp, colors.amber);
      createSection('Medidas Preventivas', targetResult.recomendaciones, colors.success);

      const countryLabel = countryVal.charAt(0) + countryVal.slice(1).toLowerCase();
      createSection(`Marco Legal (${countryLabel})`, targetResult.normativa, colors.slate);

      if (targetResult.modulosRecomendados?.length) {
        const modItems = targetResult.modulosRecomendados.map((m: any) => `${m.nombre} (${m.ruta}): ${m.motivo}`);
        createSection('Módulos Recomendados de la Plataforma', modItems, colors.slate);
      }

      if (targetResult.followUps?.length) {
        const fuItems = targetResult.followUps.map(
          (f: any) => `Pregunta: ${f.question} — ${String(f.answer || f.summary).replace(/[#*`]/g, '').trim()}`
        );
        createSection('Profundizaciones / Repreguntas', fuItems, colors.slate);
      }

      // Nota técnica de validación profesional + bloque de firma
      currentY += 6;
      ensurePageSpace(56);

      doc.setFillColor(...colors.surface);
      doc.setDrawColor(...colors.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(15, currentY, pageWidth - 30, 12, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.8);
      doc.setTextColor(...colors.muted);
      const disclaimer = doc.splitTextToSize(
        'Nota técnica: Análisis orientativo generado por Asistente HYS. Su aplicación en obra o planta queda sujeta a verificación y validación en campo por el profesional matriculado interviniente.',
        pageWidth - 38
      );
      doc.text(disclaimer, 19, currentY + 4.8);
      currentY += 17;

      const signBoxWidth = 80;
      const signX = pageWidth - signBoxWidth - 15;
      const signBoxHeight = 42;

      doc.setDrawColor(...colors.border);
      doc.setLineWidth(0.3);
      doc.roundedRect(signX, currentY, signBoxWidth, signBoxHeight, 2, 2, 'S');

      try {
        if (userSignature) {
          doc.addImage(userSignature, 'PNG', signX + 15, currentY + 2, 50, 18);
        } else {
          doc.setTextColor(...colors.muted);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(8.5);
          doc.text('Firma Digital Pendiente', signX + signBoxWidth / 2, currentY + 13, { align: 'center' });
        }
      } catch (e) {
        console.warn('Could not insert signature image', e);
      }

      doc.setDrawColor(...colors.muted);
      doc.setLineWidth(0.35);
      doc.line(signX + 10, currentY + 23, signX + signBoxWidth - 10, currentY + 23);

      doc.setTextColor(...colors.text);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.text(profName, signX + signBoxWidth / 2, currentY + 28.5, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...colors.muted);
      doc.text(profTitle, signX + signBoxWidth / 2, currentY + 33.5, { align: 'center' });
      doc.text(`Mat.: ${profMat}`, signX + signBoxWidth / 2, currentY + 38.5, { align: 'center' });

      // Paginación y pie técnico en todas las páginas
      const totalPages = doc.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setDrawColor(...colors.border);
        doc.setLineWidth(0.25);
        doc.line(15, pageHeight - 13, pageWidth - 15, pageHeight - 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...colors.muted);
        doc.text('Asistente HYS · Informe Técnico de Seguridad e Higiene', 15, pageHeight - 8.5);
        doc.text(`Página ${p} de ${totalPages}`, pageWidth - 15, pageHeight - 8.5, { align: 'right' });
      }

      const slug = (targetResult.task || 'consulta')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 32);
      const isoDate = dateVal.toISOString().split('T')[0];
      void printOrDownloadJsPdf(doc, `Analisis_HYS_${slug}_${isoDate}.pdf`, true);
      toast.success('PDF descargado correctamente');
    } catch (error) {
      console.error('[PDF ERROR]', error);
      toast.error('Error al generar el PDF. Revisá que el navegador no esté bloqueando descargas.');
    } finally {
      if (isCurrent) setLoading(false);
    }
  };

  const fetchFromBackend = async (queryText: string, extraContext = ''): Promise<{ rawData: any; source: AdvisorSource }> => {
    if (!auth.currentUser) {
      return { rawData: {}, source: 'local-engine' };
    }

    let token = '';
    try {
      token = await auth.currentUser.getIdToken(false);
    } catch {
      try {
        token = await auth.currentUser.getIdToken(true);
      } catch (tokErr) {
        console.warn('[Advisor IA] Error obteniendo token:', tokErr);
      }
    }

    if (!token) {
      return { rawData: {}, source: 'local-engine' };
    }

    const sectorInfo = ADVISOR_SECTORS.find((s) => s.id === sector);
    const modeInfo = ADVISOR_RESPONSE_MODES.find((m) => m.id === mode);
    const contextHeader = [
      sectorInfo && sector !== 'general' ? `RUBRO SELECCIONADO: ${sectorInfo.label} (${sectorInfo.norm})` : '',
      modeInfo ? `FORMATO SOLICITADO: ${modeInfo.label} (${modeInfo.desc})` : '',
      extraContext,
      getRecentContext()
    ]
      .filter(Boolean)
      .join('\n\n');

    const payload = JSON.stringify({
      taskDescription: queryText,
      contextData: contextHeader,
      country: userCountry,
      sector,
      responseMode: mode
    });

    const executeRequest = async (_authToken: string) => {
      return await apiFetch('/api/ai-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
    };

    try {
      let response = await executeRequest(token);

      if (response.status === 503 || response.status === 504) {
        await new Promise((r) => setTimeout(r, 1500));
        try {
          const freshToken = await auth.currentUser?.getIdToken(true);
          if (freshToken) response = await executeRequest(freshToken);
        } catch {
          // ignore
        }
      }

      if (response.ok) {
        const json = await response.json().catch(() => ({}));
        const hasContent = Boolean(
          json &&
          ((typeof json.chatResponse === 'string' && json.chatResponse.trim().length > 20) ||
            (Array.isArray(json.riesgos) && json.riesgos.length > 0))
        );
        return { rawData: json, source: hasContent ? 'cloud-ai' : 'local-engine' };
      }
      return { rawData: {}, source: 'local-engine' };
    } catch {
      return { rawData: {}, source: 'local-engine' };
    }
  };

  const executeMainQuery = async (queryText: string) => {
    if (!queryText.trim()) return;

    setLoading(true);
    setResult(null);
    setLoadingTextIndex(0);

    try {
      if (!auth.currentUser) {
        toast.error('Debes iniciar sesión para consultar al Asesor IA.');
        setLoading(false);
        return;
      }

      const { rawData, source } = await fetchFromBackend(queryText);
      const data = enrichAdvisorResponse(rawData, queryText, userCountry, { sector, mode, source });
      const newRecord = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        followUps: [],
        ...data
      };

      setResult(newRecord);

      if (source === 'local-engine') {
        toast('Respondido con Motor Experto EHS Local (sin conexión con IA en la nube)', { icon: '⚡' });
      }

      let existing: any[] = [];
      try {
        const raw = localStorage.getItem('ai_advisor_history');
        if (raw && raw !== 'undefined' && raw !== '') {
          const parsed = JSON.parse(raw);
          existing = Array.isArray(parsed) ? parsed : [];
        }
      } catch {
        existing = [];
      }

      try {
        const updatedHistory = [newRecord, ...existing].slice(0, 50);
        localStorage.setItem('ai_advisor_history', JSON.stringify(updatedHistory));
        setHistory(updatedHistory);
        syncCollection('ai_advisor_history', updatedHistory);
      } catch (err) {
        console.error('[Advisor IA] Error saving to history:', err);
      }
    } catch (error) {
      console.error('Error:', error);
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeMainQuery(task);
  };

  const handleFollowUp = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || !result || loadingFollowUp) return;

    setLoadingFollowUp(true);
    try {
      const priorCtx = `CONSULTA PREVIA: ${result.task}\nRIESGOS YA IDENTIFICADOS: ${(result.riesgos || []).slice(0, 4).join('; ')}`;
      const combinedQuery = `${result.task}. Profundización solicitada: ${q}`;
      const { rawData, source } = await fetchFromBackend(combinedQuery, priorCtx);
      const enriched = enrichAdvisorResponse(rawData, combinedQuery, userCountry, { sector, mode, source });

      const mergeUnique = (base: string[] = [], extra: string[] = []) => {
        const set = new Set<string>(base);
        extra.forEach((item) => {
          if (item && !set.has(item)) set.add(item);
        });
        return Array.from(set);
      };

      const summary =
        (enriched.recomendaciones?.[0] || enriched.planDeAccion?.[0] || 'Se actualizaron riesgos, EPP y controles.');

      const newFollowUp = {
        id: Date.now().toString(),
        date: new Date().toISOString(),
        question: q,
        answer: enriched.chatResponse,
        summary,
        source
      };

      const updatedResult = {
        ...result,
        riesgos: mergeUnique(result.riesgos, enriched.riesgos).slice(0, 10),
        epp: mergeUnique(result.epp, enriched.epp).slice(0, 10),
        recomendaciones: mergeUnique(result.recomendaciones, enriched.recomendaciones).slice(0, 10),
        normativa: mergeUnique(result.normativa, enriched.normativa).slice(0, 10),
        followUps: [...(result.followUps || []), newFollowUp]
      };

      setResult(updatedResult);
      setFollowUpInput('');

      // Persistir en historial
      const updatedHistory = history.map((h) => (h.id === updatedResult.id ? updatedResult : h));
      if (updatedHistory.some((h) => h.id === updatedResult.id)) {
        setHistory(updatedHistory);
        localStorage.setItem('ai_advisor_history', JSON.stringify(updatedHistory));
        syncCollection('ai_advisor_history', updatedHistory);
      }

      toast.success('Análisis actualizado con tu repregunta');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoadingFollowUp(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    let text = `ANÁLISIS DE SEGURIDAD IA\nTarea: ${result.task}\n\n`;
    if (result.planDeAccion?.length) {
      text += `PLAN DE ACCIÓN Y PROCEDIMIENTOS:\n- ${result.planDeAccion.join('\n- ')}\n\n`;
    }
    text += `RIESGOS:\n- ${(result.riesgos || []).join('\n- ')}\n\n`;
    text += `EPP RECOMENDADO:\n- ${(result.epp || []).join('\n- ')}\n\n`;
    text += `RECOMENDACIONES:\n- ${(result.recomendaciones || []).join('\n- ')}\n\n`;
    text += `NORMATIVA:\n- ${(result.normativa || []).join('\n- ')}\n\n`;
    if (result.modulosRecomendados?.length) {
      text += `MÓDULOS RECOMENDADOS DEL SISTEMA:\n- ${result.modulosRecomendados
        .map((m: any) => `${m.nombre} (${m.ruta}): ${m.motivo}`)
        .join('\n- ')}\n`;
    }
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const confirmDelete = () => {
    const updated = history.filter((item: any) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('ai_advisor_history', JSON.stringify(updated));
    syncCollection('ai_advisor_history', updated);
    setDeleteTarget(null);
  };

  const handleExportCSV = () => {
    downloadCSV(
      history.map((i: any) => ({
        fecha: new Date(i.date).toLocaleDateString(),
        tarea: i.task || '',
        rubro: i.sector || 'general',
        origen: i.source === 'local-engine' ? 'Motor Local EHS' : 'IA Nube',
        riesgos: (i.riesgos || []).join(' | '),
        epp: (i.epp || []).join(' | '),
        normativa: (i.normativa || []).join(' | ')
      })),
      'asesor_ia_historial',
      {
        fecha: 'Fecha',
        tarea: 'Tarea Consultada',
        rubro: 'Rubro',
        origen: 'Origen',
        riesgos: 'Riesgos Detectados',
        epp: 'EPP Recomendado',
        normativa: 'Normativa Aplicable'
      }
    );
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'date',
      sortable: true,
      render: (item: any) => (
        <span className="inline-flex items-center gap-1.5 text-[var(--color-text-muted)] whitespace-nowrap font-mono text-xs">
          <Calendar size={13} /> {new Date(item.date).toLocaleDateString()}
        </span>
      )
    },
    {
      header: 'Tarea Analizada',
      accessor: 'task',
      sortable: true,
      render: (item: any) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="bg-[var(--color-background)] border border-[var(--color-border)] p-1.5 rounded-md text-[var(--color-text-muted)] shrink-0">
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm text-[var(--color-text)] max-w-[340px] truncate">
              {item.task || 'Sin nombre'}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              {item.sector && item.sector !== 'general' && (
                <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                  {item.sector}
                </span>
              )}
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {(item.riesgos || []).length} riesgos · {(item.epp || []).length} EPP
              </span>
            </div>
          </div>
        </div>
      )
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <TableActions
          actions={[
            {
              id: 'view',
              icon: <Eye size={15} />,
              label: 'Ver análisis',
              onClick: () => handleLoadHistory(item)
            },
            {
              id: 'pdf',
              icon: <Download size={15} />,
              label: 'Descargar PDF',
              onClick: () => handleDownloadPDF(item)
            },
            {
              id: 'share',
              icon: <Share2 size={15} />,
              label: 'Compartir',
              onClick: () => setShareItem(item)
            },
            {
              id: 'delete',
              icon: <Trash2 size={15} />,
              label: 'Eliminar',
              onClick: () => setDeleteTarget(item.id),
              danger: true
            }
          ]}
        />
      )
    }
  ];

  const filteredHistory = history.filter((e: any) => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;
    const haystack = [
      e.task || '',
      e.sector || '',
      ...(e.riesgos || []),
      ...(e.epp || []),
      ...(e.normativa || [])
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  if (loadingPaywall) {
    return (
      <div className="container flex items-center justify-center min-h-[50vh]">
        <div className="text-[var(--color-text-muted)] font-mono text-xs uppercase tracking-wider">
          Cargando permisos...
        </div>
      </div>
    );
  }

  if (!isPro) return null;

  return (
    <div className="container max-w-[1200px] pb-28">
      <ModuleHeader
        breadcrumbs={
          showForm
            ? [
                { label: 'Inicio', to: '/' },
                {
                  label: 'Asesor IA',
                  onClick: () => {
                    setShowForm(false);
                    navigate('/ai-advisor');
                  }
                },
                { label: result ? 'Resultado' : 'Nueva Consulta' }
              ]
            : [
                { label: 'Inicio', to: '/' },
                { label: 'Asesor IA' }
              ]
        }
        title="Asesor de Seguridad IA"
        subtitle="Análisis normativo, evaluación de riesgos y generación guiada de documentos SRT"
        onBack={
          showForm
            ? () => {
                setShowForm(false);
                navigate('/ai-advisor');
              }
            : undefined
        }
        backLabel={showForm ? 'Volver al Historial' : 'Volver'}
        action={
          !showForm ? (
            <button
              type="button"
              onClick={() => {
                handleNewQuery();
                setShowForm(true);
                navigate('/ai-advisor/nueva');
              }}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} /> Nueva Consulta
            </button>
          ) : undefined
        }
      />

      {!showForm ? (
        <>
          <div className="mb-5 flex gap-2.5 flex-wrap items-center">
            <div className="flex-[1_1_280px] relative h-[40px]">
              <Search
                size={15}
                className="pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <input
                type="text"
                placeholder="Buscar por tarea, riesgo, EPP o normativa..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0 }}
                className="w-full h-[40px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleExportCSV}
                style={{ boxShadow: 'none' }}
                className="h-[40px] inline-flex items-center gap-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md px-3.5 text-xs font-semibold cursor-pointer text-[var(--color-text)] transition-colors whitespace-nowrap"
              >
                <Download size={14} /> Exportar CSV
              </button>
            )}
          </div>

          <DataTable
            data={filteredHistory}
            columns={columns}
            hideHeader={true}
            searchPlaceholder="Buscar..."
            emptyMessage="No hay consultas registradas."
            emptyIcon={<Sparkles size={28} className="text-[var(--color-text-muted)]" />}
          />

          {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
          {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}

          <ShareModal
            isOpen={!!shareItem}
            open={!!shareItem}
            onClose={() => setShareItem(null)}
            title={`Análisis IA - ${shareItem?.task || ''}`}
            text={
              shareItem
                ? `Análisis de Seguridad (IA)\nTarea: ${shareItem.task}\nRiesgos: ${(shareItem.riesgos || []).slice(0, 2).join(', ')}...\nEPP: ${(shareItem.epp || []).slice(0, 2).join(', ')}...\nNormativa: ${(shareItem.normativa || []).join(', ')}`
                : ''
            }
            rawMessage={
              shareItem
                ? `Análisis de Seguridad (IA)\nTarea: ${shareItem.task}\nRiesgos: ${(shareItem.riesgos || []).slice(0, 2).join(', ')}...\nEPP: ${(shareItem.epp || []).slice(0, 2).join(', ')}...\nNormativa: ${(shareItem.normativa || []).join(', ')}`
                : ''
            }
            elementIdToPrint="pdf-content-ai"
            fileName={`Analisis_IA_${shareItem?.task?.replace(/\s+/g, '_') || 'Sin_Nombre'}.pdf`}
          />

          <div className="absolute left-0 opacity-[0.01] top-[-12000px] pointer-events-none">
            {shareItem && <AiAdvisorPdfGenerator data={shareItem} elementId="pdf-content-ai" />}
          </div>
        </>
      ) : (
        <>
          {/* History Panel */}
          <HistoryPanel onLoad={handleLoadHistory} />

          {/* Input Section */}
          <div className="p-5 sm:p-6 mb-6 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
            <div className="flex items-center gap-2.5 mb-1.5">
              <Sparkles size={18} className="text-[#F59E0B] shrink-0" />
              <h3 className="m-0 text-base sm:text-lg font-bold text-[var(--color-text)]">
                ¿Qué necesitás hacer o qué te pidieron hoy?
              </h3>
            </div>
            <p className="m-0 mb-5 text-[var(--color-text-muted)] text-sm leading-relaxed">
              Describí la tarea o consulta técnica (ej.: <em>&ldquo;necesito hacer un plano de evacuación&rdquo;</em>,{' '}
              <em>&ldquo;me piden un ATS para soldadura en altura&rdquo;</em>). El asesor indica{' '}
              <strong className="text-[var(--color-text)]">qué hacer paso a paso, qué normativa aplica y te permite crear el documento en 1 clic</strong>.
            </p>

            {/* Selectores de Rubro y Formato */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-4">
              <div>
                <label className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  <Building2 size={12} /> Rubro Normativo
                </label>
                <select
                  value={sector}
                  onChange={(e) => setSector(e.target.value as AdvisorSector)}
                  disabled={loading}
                  className="w-full h-[38px] px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-medium outline-none focus:border-[#F59E0B] transition-colors"
                >
                  {ADVISOR_SECTORS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} — {s.norm}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  <FileText size={12} /> Formato de Respuesta
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ADVISOR_RESPONSE_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={loading}
                      onClick={() => setMode(m.id)}
                      style={{ boxShadow: 'none' }}
                      className={`h-[38px] px-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer truncate ${
                        mode === m.id
                          ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                          : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                      }`}
                      title={m.desc}
                    >
                      {m.id === 'completo' ? 'Completo' : m.id === 'campo' ? 'Campo' : 'Charla 5m'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
              <div className="relative">
                <textarea
                  placeholder="Ej: Necesito hacer un plano de evacuación para un depósito, o me piden hacer un ATS para soldadura en altura..."
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  disabled={loading}
                  className="w-full min-h-[120px] p-3.5 pr-14 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm resize-y transition-colors focus:border-[#F59E0B] outline-none leading-relaxed disabled:opacity-70"
                />

                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={loading}
                  title={isListening ? 'Detener dictado' : 'Dictar por voz'}
                  style={{
                    padding: 0,
                    width: '36px',
                    height: '36px',
                    minWidth: '36px',
                    minHeight: '36px',
                    boxShadow: 'none'
                  }}
                  className={`absolute right-2.5 top-2.5 flex items-center justify-center rounded-md transition-colors z-10 cursor-pointer border ${
                    isListening
                      ? 'bg-red-600 text-white border-red-600 animate-pulse'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
                  }`}
                >
                  {isListening ? <MicOff size={16} className="shrink-0" /> : <Mic size={16} className="shrink-0" />}
                </button>
              </div>

              {/* Quick Prompts */}
              {!task && !loading && (
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1 mr-1">
                    <Zap size={12} className="text-[#F59E0B]" /> Sugerencias:
                  </span>
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTask(prompt)}
                      style={{ boxShadow: 'none' }}
                      className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md px-2.5 py-1 text-xs text-[var(--color-text)] cursor-pointer transition-colors hover:border-[#F59E0B] text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between flex-wrap gap-3 pt-1">
                <div className="inline-flex items-center gap-2 text-[var(--color-text-muted)] font-mono text-[11px] bg-[var(--color-background)] px-3 py-1.5 rounded-md border border-[var(--color-border)]">
                  <Database size={12} className="text-[#16A34A] shrink-0" />
                  <span>Cruzando contexto del establecimiento (ATS, CAPAs, aptitudes y permisos)</span>
                </div>

                <button
                  type="submit"
                  disabled={loading || !task.trim()}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center justify-center gap-2 py-2.5 px-6 text-sm font-bold rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50 w-full sm:w-auto bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span className="min-w-0 text-left">{LOADING_MESSAGES[loadingTextIndex]}</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      Generar Análisis IA
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Results Section */}
          {result && !loading && (
            <div className="space-y-5">
              {/* Header + Source Badge + Export Buttons */}
              <div className="flex justify-between items-start sm:items-center flex-wrap gap-3 pb-3 border-b border-[var(--color-border)]">
                <div>
                  <h2 className="m-0 text-lg sm:text-xl font-bold text-[var(--color-text)]">
                    Resultados del Análisis
                  </h2>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {result.source === 'local-engine' ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded font-mono text-[11px] font-semibold uppercase tracking-wider bg-[var(--color-surface)] text-[#D97706] dark:text-[#F59E0B] border border-[var(--color-border)]">
                          <Cpu size={12} /> Motor Local EHS (Offline)
                        </span>
                        <button
                          type="button"
                          onClick={() => executeMainQuery(result.task || task)}
                          style={{ boxShadow: 'none' }}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-mono text-[11px] font-semibold uppercase tracking-wider bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] cursor-pointer hover:border-[#F59E0B] transition-colors"
                        >
                          <RefreshCw size={11} /> Reintentar con IA Nube
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded font-mono text-[11px] font-semibold uppercase tracking-wider bg-[var(--color-surface)] text-[#16A34A] border border-[var(--color-border)]">
                        <Cloud size={12} /> IA en la Nube · Enriquecedor Normativo
                      </span>
                    )}
                    {result.sector && result.sector !== 'general' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[11px] font-semibold uppercase bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                        {result.sector}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopy}
                    style={{ boxShadow: 'none' }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md cursor-pointer text-xs font-semibold transition-colors border ${
                      copied
                        ? 'bg-[var(--color-surface)] border-[#16A34A] text-[#16A34A]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B]'
                    }`}
                  >
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? 'Copiado' : 'Copiar Todo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPDF(result)}
                    style={{ boxShadow: 'none' }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Download size={14} /> Exportar PDF
                  </button>
                </div>
              </div>

              {/* Barra de Acciones Directas: Convertir en Documento en 1 clic */}
              <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-1.5">
                    <Zap size={13} className="text-[#F59E0B]" /> Convertir en documento oficial (1 clic)
                  </div>
                  <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                    Transferí automáticamente tarea, riesgos, EPP y medidas sin volver a cargar datos.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/ats/nuevo', { state: { prefillFromAI: result } })}
                    style={{ boxShadow: 'none' }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold border border-[var(--color-border)] cursor-pointer transition-colors"
                  >
                    <ShieldCheck size={14} className="text-[#16A34A]" /> Crear ATS Pre-cargado
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/toolbox-talk', { state: { prefillFromAI: result } })}
                    style={{ boxShadow: 'none' }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold border border-[var(--color-border)] cursor-pointer transition-colors"
                  >
                    <MessageSquarePlus size={14} className="text-[var(--color-text-muted)]" /> Charla de 5 Min
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/capa', { state: { prefillFromAI: result } })}
                    style={{ boxShadow: 'none' }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold border border-[var(--color-border)] cursor-pointer transition-colors"
                  >
                    <ClipboardCheck size={14} className="text-[#F59E0B]" /> Hallazgo CAPA
                  </button>
                </div>
              </div>

              {/* Módulos Recomendados */}
              {result.modulosRecomendados?.length > 0 && (
                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[var(--color-border)] flex-wrap">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <Layers size={16} className="text-[#F59E0B]" />
                      <h4 className="m-0 font-bold text-sm sm:text-base">
                        Módulos recomendados para esta gestión
                      </h4>
                    </div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Acceso directo
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(result.modulosRecomendados || []).map((mod: any, i: number) => (
                      <div
                        key={i}
                        className="p-4 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-[var(--color-text)]">
                              {mod.nombre}
                            </span>
                            <span className="text-[11px] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] px-2 py-0.5 rounded font-mono shrink-0">
                              {mod.ruta}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--color-text)] m-0 leading-relaxed">
                            <strong className="text-[var(--color-text)]">Para qué sirve: </strong>
                            {mod.motivo}
                          </p>
                          {mod.comoUsarlo && (
                            <div className="p-2.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] leading-relaxed">
                              <strong className="text-[var(--color-text)]">Cómo hacerlo: </strong>
                              {mod.comoUsarlo}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(mod.ruta)}
                          style={{ boxShadow: 'none' }}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <span>Abrir {mod.nombre}</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Guía Narrativa */}
              {result.chatResponse && (
                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <div className="flex items-center gap-2 text-[var(--color-text)] pb-3 mb-4 border-b border-[var(--color-border)]">
                    <Sparkles size={16} className="text-[#F59E0B]" />
                    <h4 className="m-0 font-bold text-sm sm:text-base">
                      Guía Técnica del Asesor
                    </h4>
                  </div>
                  <div className="text-sm leading-relaxed text-[var(--color-text)] space-y-1.5">
                    {String(result.chatResponse)
                      .split('\n')
                      .map((line: string, idx: number) => {
                        const trimmed = line.trim();
                        if (!trimmed) return <div key={idx} className="h-2" />;
                        if (trimmed.startsWith('## ')) {
                          return (
                            <h3 key={idx} className="text-sm font-bold text-[var(--color-text)] mt-3 mb-1">
                              {trimmed.replace(/^##\s+/, '')}
                            </h3>
                          );
                        }
                        if (trimmed.startsWith('### ')) {
                          return (
                            <h4 key={idx} className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mt-2.5 mb-1">
                              {trimmed.replace(/^###\s+/, '')}
                            </h4>
                          );
                        }
                        const parts = line.split(/(\*\*.*?\*\*)/g);
                        return (
                          <p key={idx} className="m-0 leading-relaxed">
                            {parts.map((part, pIdx) =>
                              part.startsWith('**') && part.endsWith('**') ? (
                                <strong key={pIdx} className="font-semibold text-[var(--color-text)]">
                                  {part.slice(2, -2)}
                                </strong>
                              ) : (
                                part
                              )
                            )}
                          </p>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Plan de Acción Paso a Paso */}
              {result.planDeAccion?.length > 0 && (
                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
                  <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <CheckSquare size={16} className="text-[#16A34A]" />
                      <h4 className="m-0 font-bold text-sm sm:text-base">Paso a Paso Operativo y de Gestión</h4>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {result.planDeAccion.length} PASOS
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {(result.planDeAccion || []).map((step: string, i: number) => (
                      <div
                        key={i}
                        className="flex items-start gap-3 p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]"
                      >
                        <span className="w-6 h-6 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] font-mono font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <p className="m-0 text-sm text-[var(--color-text)] leading-relaxed flex-1">
                          {step.replace(/^(Paso\s*\d+\s*[:.-]?\s*|\d+[.)-]\s*)/i, '')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Grilla 2x2: Riesgos, EPP, Medidas, Normativa */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <ShieldAlert size={16} className="text-red-500" />
                      <h4 className="m-0 font-bold text-sm">Riesgos Detectados</h4>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {(result.riesgos || []).length}
                    </span>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.riesgos || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.riesgos || result.riesgos.length === 0) && <li>No hay riesgos detectados</li>}
                  </ul>
                </div>

                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <HardHat size={16} className="text-[#F59E0B]" />
                      <h4 className="m-0 font-bold text-sm">EPP Recomendado</h4>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {(result.epp || []).length}
                    </span>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.epp || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.epp || result.epp.length === 0) && <li>No hay EPP recomendados</li>}
                  </ul>
                </div>

                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <Lightbulb size={16} className="text-[#16A34A]" />
                      <h4 className="m-0 font-bold text-sm">Medidas Preventivas</h4>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {(result.recomendaciones || []).length}
                    </span>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.recomendaciones || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.recomendaciones || result.recomendaciones.length === 0) && (
                      <li>No hay medidas preventivas</li>
                    )}
                  </ul>
                </div>

                <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-[var(--color-text)]">
                      <Gavel size={16} className="text-[var(--color-text-muted)]" />
                      <h4 className="m-0 font-bold text-sm">
                        Marco Legal ({(result.country || userCountry).charAt(0).toUpperCase() + (result.country || userCountry).slice(1)})
                      </h4>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {(result.normativa || []).length}
                    </span>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.normativa || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.normativa || result.normativa.length === 0) && <li>No hay normativa registrada</li>}
                  </ul>
                </div>
              </div>

              {/* Historial de Repreguntas + Caja de Profundización */}
              <div className="p-5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-4">
                <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[var(--color-text)]">
                  <MessageSquarePlus size={16} className="text-[#F59E0B]" />
                  Profundizar o repreguntar sobre este análisis
                </div>

                {result.followUps?.length > 0 && (
                  <div className="space-y-2.5">
                    {result.followUps.map((fu: any) => (
                      <div
                        key={fu.id}
                        className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] space-y-1.5"
                      >
                        <div className="font-mono text-xs font-semibold text-[var(--color-text)]">
                          Repregunta: &ldquo;{fu.question}&rdquo;
                        </div>
                        <div className="text-xs sm:text-sm text-[var(--color-text-muted)] whitespace-pre-line leading-relaxed">
                          {String(fu.answer || fu.summary).replace(/[#*`]/g, '')}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {FOLLOWUP_CHIPS.map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loadingFollowUp}
                      onClick={() => handleFollowUp(chip)}
                      style={{ boxShadow: 'none' }}
                      className="text-xs px-2.5 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer transition-colors"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2 flex-col sm:flex-row">
                  <input
                    type="text"
                    value={followUpInput}
                    onChange={(e) => setFollowUpInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleFollowUp(followUpInput);
                      }
                    }}
                    disabled={loadingFollowUp}
                    placeholder="Ej: ¿Qué cambia si trabajan 2 contratistas a la vez o hay tensión cerca?"
                    className="flex-1 h-[40px] px-3.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
                  />
                  <button
                    type="button"
                    disabled={loadingFollowUp || !followUpInput.trim()}
                    onClick={() => handleFollowUp(followUpInput)}
                    style={{ boxShadow: 'none' }}
                    className="h-[40px] px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold border-none cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    {loadingFollowUp ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    Repreguntar
                  </button>
                </div>
              </div>

              {/* Nueva Consulta Button */}
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    handleNewQuery();
                    navigate('/ai-advisor/nueva');
                  }}
                  style={{ boxShadow: 'none' }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md font-semibold text-sm cursor-pointer transition-colors"
                >
                  <RotateCcw size={15} /> Realizar Nueva Consulta
                </button>
              </div>

              <AdBanner />
            </div>
          )}
        </>
      )}
    </div>
  );
}
