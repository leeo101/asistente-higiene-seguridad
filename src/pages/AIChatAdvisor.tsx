import React, { useState, useEffect, useRef } from 'react';
import { safeJsonParse } from '../utils/storageHelper';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Send, ShieldAlert, HardHat, Lightbulb, Gavel, Copy, Check, Download, Sparkles, Loader2,
  Mic, MicOff, History, ChevronDown, ChevronUp, RotateCcw, Clock, Database, Zap, Plus,
  Trash2, Calendar, FileText, Share2, Search, Layers, CheckSquare, ArrowRight,
  Cloud, Cpu, RefreshCw, MessageSquarePlus, ClipboardCheck, ShieldCheck, Building2
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { API_BASE_URL } from '../config';
import AdBanner from '../components/AdBanner';
import { toast } from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { auth } from '../firebase';
import { useSync } from '../contexts/SyncContext';
import { DataTable } from '../components/DataTable';
import PremiumHeader from '../components/PremiumHeader';
import Breadcrumbs from '../components/Breadcrumbs';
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
      iconEmoji="🗑️"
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
    <div className="mb-6">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between bg-[var(--color-surface)] border border-[var(--color-border)] px-5 py-3.5 cursor-pointer transition-all ${
          open ? 'rounded-t-2xl' : 'rounded-2xl'
        }`}
      >
        <span className="flex items-center gap-2.5 font-bold text-sm text-[var(--color-text)]">
          <History size={16} className="text-[var(--color-primary)]" />
          Consultas anteriores ({history.length})
        </span>
        {open ? (
          <ChevronUp size={16} className="text-[var(--color-text-muted)]" />
        ) : (
          <ChevronDown size={16} className="text-[var(--color-text-muted)]" />
        )}
      </button>
      {open && (
        <div className="border border-t-0 border-[var(--color-border)] rounded-b-2xl overflow-hidden divide-y divide-[var(--color-border)]">
          {history.map((item) => (
            <div
              key={item.id}
              className="px-5 py-3.5 flex items-center gap-4 bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] transition-colors"
            >
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm text-[var(--color-text)] truncate">
                  {item.task}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="inline-flex items-center gap-1">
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
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase">
                      {item.sector}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLoad(item)}
                title="Cargar esta consulta"
                className="bg-blue-500/10 border border-blue-500/20 rounded-lg px-3 py-1.5 text-[var(--color-primary)] cursor-pointer text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-blue-500/20 transition-colors"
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
      window.dispatchEvent(new CustomEvent('show-paywall'));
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

      const colors = {
        primary: [37, 99, 235] as [number, number, number],
        danger: [239, 68, 68] as [number, number, number],
        success: [16, 185, 129] as [number, number, number],
        warning: [249, 115, 22] as [number, number, number],
        text: [31, 41, 55] as [number, number, number],
        muted: [107, 114, 128] as [number, number, number],
        border: [229, 231, 235] as [number, number, number]
      };

      // Header
      doc.setFillColor(colors.primary[0], colors.primary[1], colors.primary[2]);
      doc.rect(0, 0, pageWidth, 40, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text('REPORTE ASESOR IA H&S', 15, 18);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      const sourceLabel = targetResult.source === 'local-engine'
        ? 'Motor Experto EHS Local (Offline)'
        : 'Análisis Preventivo y Normativo con IA';
      doc.text(sourceLabel, 15, 25);

      doc.setFontSize(9);
      const dateVal = targetResult.date ? new Date(targetResult.date) : new Date();
      const countryVal = (targetResult.country || userCountry || 'argentina').toUpperCase();
      doc.text(`Fecha: ${dateVal.toLocaleDateString()}`, pageWidth - 15, 14, { align: 'right' });
      doc.text(`Contexto legal: ${countryVal}`, pageWidth - 15, 20, { align: 'right' });
      if (targetResult.sector && targetResult.sector !== 'general') {
        doc.text(`Rubro: ${String(targetResult.sector).toUpperCase()}`, pageWidth - 15, 26, { align: 'right' });
      }

      doc.setDrawColor(102, 146, 241);
      doc.line(15, 32, pageWidth - 15, 32);

      let currentY = 48;
      const taskLines = doc.splitTextToSize(targetResult.task || 'Consulta H&S', pageWidth - 40);
      const boxHeight = Math.max(22, 16 + taskLines.length * 5);

      doc.setFillColor(249, 250, 251);
      doc.roundedRect(15, currentY, pageWidth - 30, boxHeight, 3, 3, 'F');
      doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
      doc.roundedRect(15, currentY, pageWidth - 30, boxHeight, 3, 3, 'S');

      doc.setTextColor(...colors.text);
      doc.setFontSize(10.5);
      doc.setFont('helvetica', 'bold');
      doc.text('Descripción de la Tarea / Consulta:', 20, currentY + 8);

      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      doc.text(taskLines, 20, currentY + 14);

      currentY += boxHeight + 10;

      const ensurePageSpace = (needed = 25) => {
        if (currentY > doc.internal.pageSize.getHeight() - needed) {
          doc.addPage();
          currentY = 20;
        }
      };

      const createSection = (title: string, items: string[], color: [number, number, number]) => {
        ensurePageSpace(30);
        doc.setFillColor(color[0], color[1], color[2]);
        doc.rect(15, currentY, 5, 8, 'F');
        const bgR = Math.round(color[0] * 0.1 + 255 * 0.9);
        const bgG = Math.round(color[1] * 0.1 + 255 * 0.9);
        const bgB = Math.round(color[2] * 0.1 + 255 * 0.9);
        doc.setFillColor(bgR, bgG, bgB);
        doc.rect(20, currentY, pageWidth - 35, 8, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(color[0], color[1], color[2]);
        doc.text(title.toUpperCase(), 23, currentY + 5.8);
        currentY += 12;

        if (!items || items.length === 0) {
          doc.setTextColor(...colors.muted);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(9.5);
          doc.text('No se detectaron elementos en esta sección.', 20, currentY + 2);
          currentY += 10;
          return;
        }

        autoTable(doc, {
          startY: currentY,
          body: items.map((item) => [item]),
          columns: [{ header: '', dataKey: 'item' }],
          theme: 'plain',
          styles: {
            fontSize: 9.2,
            cellPadding: { top: 2, right: 4, bottom: 2, left: 2 },
            textColor: colors.text
          },
          columnStyles: { 0: { cellWidth: pageWidth - 35 } },
          margin: { left: 20 },
          didDrawCell: (data) => {
            doc.setFillColor(color[0], color[1], color[2]);
            doc.circle(18, data.cell.y + data.cell.height / 2, 0.8, 'F');
          },
          didDrawPage: (data) => {
            currentY = data.cursor ? data.cursor.y : currentY;
          }
        });
        currentY += 8;
      };

      if (targetResult.chatResponse) {
        const cleanNarrative = String(targetResult.chatResponse)
          .replace(/[#*`]/g, '')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 12);
        if (cleanNarrative.length > 0) {
          createSection('Guía del Asesor H&S', cleanNarrative, [79, 70, 229]);
        }
      }

      if (targetResult.planDeAccion?.length) {
        createSection('Plan de Acción y Procedimientos', targetResult.planDeAccion, [14, 165, 233]);
      }
      createSection('Riesgos Detectados', targetResult.riesgos, colors.danger);
      createSection('EPP Recomendado', targetResult.epp, colors.primary);
      createSection('Medidas Preventivas', targetResult.recomendaciones, colors.success);

      const countryLabel = countryVal.charAt(0) + countryVal.slice(1).toLowerCase();
      createSection(`Marco Legal (${countryLabel})`, targetResult.normativa, [139, 92, 246]);

      if (targetResult.modulosRecomendados?.length) {
        const modItems = targetResult.modulosRecomendados.map((m: any) => `${m.nombre} (${m.ruta}): ${m.motivo}`);
        createSection('Módulos Recomendados de la Plataforma', modItems, [13, 148, 136]);
      }

      if (targetResult.followUps?.length) {
        const fuItems = targetResult.followUps.map((f: any) => `Pregunta: ${f.question} -> ${f.summary}`);
        createSection('Profundizaciones / Repreguntas', fuItems, [234, 88, 12]);
      }

      // Signature block
      const personalData = safeJsonParse<any>(localStorage.getItem('personalData'), {});
      const profName = personalData.fullName || 'Profesional de HyS';
      const profMat = personalData.matricula || personalData.license || '---';
      const profTitle = personalData.profesion || personalData.profession || 'Higiene y Seguridad';
      const userSignature = localStorage.getItem('userSignature');

      currentY += 16;
      ensurePageSpace(60);

      const signBoxWidth = 80;
      const signX = pageWidth - signBoxWidth - 15;
      const signBoxHeight = 45;

      doc.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
      doc.setLineWidth(0.3);
      doc.roundedRect(signX, currentY, signBoxWidth, signBoxHeight, 2, 2, 'S');

      try {
        if (userSignature) {
          doc.addImage(userSignature, 'PNG', signX + 15, currentY + 2, 50, 20);
        } else {
          doc.setTextColor(...colors.muted);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(9);
          doc.text('Firma Digital Pendiente', signX + signBoxWidth / 2, currentY + 15, { align: 'center' });
        }
      } catch (e) {
        console.warn('Could not insert signature image', e);
      }

      doc.setDrawColor(colors.muted[0], colors.muted[1], colors.muted[2]);
      doc.setLineWidth(0.4);
      doc.line(signX + 10, currentY + 26, signX + signBoxWidth - 10, currentY + 26);

      doc.setTextColor(...colors.text);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(profName, signX + signBoxWidth / 2, currentY + 31, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...colors.muted);
      doc.text(profTitle, signX + signBoxWidth / 2, currentY + 36, { align: 'center' });
      doc.text(`Mat: ${profMat}`, signX + signBoxWidth / 2, currentY + 41, { align: 'center' });

      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(7);
      doc.setTextColor(...colors.muted);
      doc.text('Generado por Asistente de Higiene y Seguridad Profesional', pageWidth / 2, pageHeight - 10, { align: 'center' });

      const slug = (targetResult.task || 'consulta')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 32);
      const isoDate = dateVal.toISOString().split('T')[0];
      doc.save(`Analisis_HYS_${slug}_${isoDate}.pdf`);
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

    const executeRequest = async (authToken: string) => {
      return await fetch(`${API_BASE_URL}/api/ai-advisor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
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
        <span className="flex items-center gap-1.5 text-[var(--color-text-muted)] whitespace-nowrap text-xs font-medium">
          <Calendar size={14} /> {new Date(item.date).toLocaleDateString()}
        </span>
      )
    },
    {
      header: 'Tarea Analizada',
      accessor: 'task',
      sortable: true,
      render: (item: any) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-blue-500/10 p-2 rounded-lg text-[var(--color-primary)] shrink-0">
            <Sparkles size={16} />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-[var(--color-text)] max-w-[300px] truncate">
              {item.task || 'Sin nombre'}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              {item.sector && item.sector !== 'general' && (
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {item.sector}
                </span>
              )}
              <span className="text-[10px] text-[var(--color-text-muted)]">
                {(item.riesgos || []).length} riesgos • {(item.epp || []).length} EPP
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
        <div className="flex gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => handleLoadHistory(item)}
            className="px-2.5 py-1.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg cursor-pointer text-xs font-bold text-[var(--color-text)] flex items-center gap-1 hover:border-blue-500 transition-colors"
          >
            <FileText size={14} /> Ver
          </button>
          <button
            type="button"
            onClick={() => handleDownloadPDF(item)}
            title="Descargar PDF"
            style={{ padding: '0.45rem' }}
            className="!p-1.5 bg-violet-500/10 border border-violet-500/20 rounded-lg text-violet-600 dark:text-violet-400 cursor-pointer hover:bg-violet-500/20 transition-colors"
          >
            <Download size={14} />
          </button>
          <button
            type="button"
            onClick={() => setShareItem(item)}
            title="Compartir"
            style={{ padding: '0.45rem' }}
            className="!p-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-600 dark:text-emerald-400 cursor-pointer hover:bg-emerald-500/20 transition-colors"
          >
            <Share2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(item.id)}
            title="Eliminar"
            style={{ padding: '0.45rem' }}
            className="!p-1.5 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 cursor-pointer hover:bg-red-500/20 transition-colors"
          >
            <Trash2 size={14} />
          </button>
        </div>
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
        <div className="text-slate-500 font-bold">Cargando permisos...</div>
      </div>
    );
  }

  if (!isPro) return null;

  return (
    <div className="container max-w-[1200px] pb-32">
      <Breadcrumbs />

      <PremiumHeader
        onBack={showForm ? () => setShowForm(false) : undefined}
        title="Asesor de Seguridad IA"
        subtitle="Análisis predictivo, normativo y preventivo con Inteligencia Artificial"
        icon={<Sparkles size={28} />}
      />

      {!showForm ? (
        <>
          <div className="mb-6 flex gap-3 flex-wrap items-center">
            <button
              type="button"
              onClick={() => {
                handleNewQuery();
                setShowForm(true);
                navigate('/ai-advisor/nueva');
              }}
              className="flex-[0_1_auto] px-4 py-3 rounded-xl text-white border-none font-bold text-sm cursor-pointer flex items-center gap-2 whitespace-nowrap transition-transform hover:scale-[1.02] bg-emerald-500 hover:bg-emerald-600 shadow-md"
            >
              <Plus size={18} /> Nueva Consulta
            </button>
            <div className="flex-[1_1_280px] relative h-[48px]">
              <Search
                size={18}
                className="pointer-events-none z-10 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="Buscar por tarea, riesgo, EPP o normativa..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-[48px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-sm font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all shadow-xs"
              />
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex-[0_1_auto] flex items-center gap-2 bg-[var(--color-primary)] border-none rounded-xl px-4 py-3 text-sm font-bold cursor-pointer text-white shadow-sm hover:opacity-95 transition-opacity"
              >
                <Download size={18} /> Excel
              </button>
            )}
          </div>

          <DataTable
            data={filteredHistory}
            columns={columns}
            searchPlaceholder="Buscar..."
            emptyMessage="No hay consultas registradas."
            emptyIcon={<Sparkles size={32} className="text-slate-400" />}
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
                ? `✨ Análisis de Seguridad (IA)\n📋 Tarea: ${shareItem.task}\n🚨 Riesgos: ${(shareItem.riesgos || []).slice(0, 2).join(', ')}...\n🛡️ EPP: ${(shareItem.epp || []).slice(0, 2).join(', ')}...\n📚 Normativa: ${(shareItem.normativa || []).join(', ')}`
                : ''
            }
            rawMessage={
              shareItem
                ? `✨ Análisis de Seguridad (IA)\n📋 Tarea: ${shareItem.task}\n🚨 Riesgos: ${(shareItem.riesgos || []).slice(0, 2).join(', ')}...\n🛡️ EPP: ${(shareItem.epp || []).slice(0, 2).join(', ')}...\n📚 Normativa: ${(shareItem.normativa || []).join(', ')}`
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
          <div className="p-5 sm:p-7 mb-8 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Sparkles size={20} />
              </div>
              <h3 className="m-0 text-lg sm:text-xl font-extrabold text-[var(--color-text)]">
                ¿Qué necesitás hacer o qué te pidieron hoy?
              </h3>
            </div>
            <p className="m-0 mb-5 text-[var(--color-text-muted)] text-sm font-medium sm:pl-[52px]">
              Preguntale con total libertad (ej.: <em>&ldquo;necesito hacer un plano de evacuación&rdquo;</em>,{' '}
              <em>&ldquo;me piden un ATS para soldadura en altura&rdquo;</em>). El Asesor IA te indica{' '}
              <strong>qué hacer paso a paso, qué normativa aplica y te permite crear el documento en 1 clic</strong>.
            </p>

            {/* Selectores de Rubro y Formato */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  <Building2 size={13} /> Rubro Normativo
                </label>
                <select
                  value={sector}
                  onChange={(e) => setSector(e.target.value as AdvisorSector)}
                  disabled={loading}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold outline-none focus:border-emerald-500"
                >
                  {ADVISOR_SECTORS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} — {s.norm}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1.5">
                  <FileText size={13} /> Formato de Respuesta
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {ADVISOR_RESPONSE_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={loading}
                      onClick={() => setMode(m.id)}
                      className={`px-2 py-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer truncate ${
                        mode === m.id
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-[var(--color-background)] text-[var(--color-text)] border-[var(--color-border)] hover:border-emerald-500'
                      }`}
                      title={m.desc}
                    >
                      {m.id === 'completo' ? 'Completo' : m.id === 'campo' ? 'Campo' : 'Charla 5m'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="relative group">
                <textarea
                  placeholder="Ej: Necesito hacer un plano de evacuación para un depósito, o me piden hacer un ATS para soldadura en altura..."
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  disabled={loading}
                  className="w-full min-h-[130px] p-4 pr-16 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm sm:text-base resize-y transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/20 outline-none leading-relaxed disabled:opacity-70"
                />

                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={loading}
                  title={isListening ? 'Detener dictado' : 'Dictar por voz'}
                  style={{
                    padding: 0,
                    width: '42px',
                    height: '42px',
                    minWidth: '42px',
                    minHeight: '42px',
                    borderRadius: '9999px'
                  }}
                  className={`absolute right-3 top-3 !p-0 flex items-center justify-center transition-all z-10 cursor-pointer border ${
                    isListening
                      ? 'bg-red-500 text-white border-red-500 animate-pulse shadow-md'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                  }`}
                >
                  {isListening ? <MicOff size={18} className="shrink-0" /> : <Mic size={18} className="shrink-0" />}
                </button>
              </div>

              {/* Quick Prompts */}
              {!task && !loading && (
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="text-xs text-[var(--color-text-muted)] flex items-center gap-1 font-semibold">
                    <Zap size={13} className="text-amber-500" /> Sugerencias:
                  </span>
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTask(prompt)}
                      className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-full px-3 py-1.5 text-xs text-[var(--color-text)] cursor-pointer transition-all hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-500/5 text-left"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-semibold bg-emerald-500/10 px-3.5 py-2 rounded-lg border border-emerald-500/20 w-fit">
                <Database size={13} /> Cruzando contexto real del establecimiento (ATS, CAPAs, aptitudes y permisos)
              </div>

              <button
                type="submit"
                disabled={loading || !task.trim()}
                className="flex items-center justify-center gap-2.5 py-3.5 px-8 text-base font-extrabold rounded-xl transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 w-full sm:w-fit sm:self-center text-white border-none cursor-pointer shadow-md"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
                  boxShadow: '0 4px 16px rgba(16,185,129,0.35)'
                }}
              >
                {loading ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    <span className="min-w-0 text-left">{LOADING_MESSAGES[loadingTextIndex]}</span>
                  </>
                ) : (
                  <>
                    <Send size={20} />
                    Generar Análisis IA
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Results Section */}
          {result && !loading && (
            <div className="space-y-6">
              {/* Header + Source Badge + Export Buttons */}
              <div className="flex justify-between items-start sm:items-center flex-wrap gap-3">
                <div>
                  <h2 className="m-0 text-xl sm:text-2xl font-extrabold text-[var(--color-text)]">
                    Resultados del Análisis
                  </h2>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {result.source === 'local-engine' ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <Cpu size={13} /> Motor Experto EHS Local (Offline)
                        </span>
                        <button
                          type="button"
                          onClick={() => executeMainQuery(result.task || task)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 cursor-pointer hover:bg-blue-500/20 transition-colors"
                        >
                          <RefreshCw size={12} /> Reintentar con IA en la Nube
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                        <Cloud size={13} /> IA en la Nube + Enriquecedor Normativo
                      </span>
                    )}
                    {result.sector && result.sector !== 'general' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase">
                        {result.sector}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleDownloadPDF(result)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-br from-violet-500 to-violet-700 text-white border-none text-sm font-bold shadow-sm cursor-pointer hover:opacity-95 transition-opacity"
                  >
                    <Download size={16} /> Exportar PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl cursor-pointer text-sm font-bold transition-all border ${
                      copied
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)] hover:border-blue-500'
                    }`}
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? 'Copiado' : 'Copiar Todo'}
                  </button>
                </div>
              </div>

              {/* Barra de Acciones Directas: Convertir en Documento en 1 clic */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-blue-500/10 to-indigo-500/10 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <Zap size={14} /> Convertir este análisis en documento oficial (1 clic)
                  </div>
                  <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                    Transferí automáticamente la tarea, riesgos, EPP y medidas sin volver a tipear.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/ats/nuevo', { state: { prefillFromAI: result } })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold border-none cursor-pointer shadow-xs transition-colors"
                  >
                    <ShieldCheck size={14} /> Crear ATS Pre-cargado
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/toolbox-talk', { state: { prefillFromAI: result } })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold border-none cursor-pointer shadow-xs transition-colors"
                  >
                    <MessageSquarePlus size={14} /> Charla de 5 Min
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/capa', { state: { prefillFromAI: result } })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold border-none cursor-pointer shadow-xs transition-colors"
                  >
                    <ClipboardCheck size={14} /> Hallazgo CAPA
                  </button>
                </div>
              </div>

              {/* Módulos Recomendados */}
              {result.modulosRecomendados?.length > 0 && (
                <div className="card p-5 sm:p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-emerald-500 shadow-sm">
                  <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                    <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-xl">
                      <Layers size={20} />
                      <h4 className="m-0 font-bold text-base sm:text-lg">
                        ¿Qué Módulos usar para cada cosa y cómo hacerlo?
                      </h4>
                    </div>
                    <span className="text-xs text-[var(--color-text-muted)] font-medium">
                      Hacé clic para abrir directamente la herramienta correspondiente
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(result.modulosRecomendados || []).map((mod: any, i: number) => (
                      <div
                        key={i}
                        className="p-4 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] hover:border-emerald-500 transition-all flex flex-col justify-between gap-3 group shadow-xs"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sm sm:text-base text-[var(--color-text)] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                              {mod.nombre}
                            </span>
                            <span className="text-[11px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full font-mono font-bold shrink-0">
                              {mod.ruta}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-[var(--color-text)] m-0 leading-relaxed">
                            <strong className="text-emerald-600 dark:text-emerald-400">¿Para qué sirve?: </strong>
                            {mod.motivo}
                          </p>
                          {mod.comoUsarlo && (
                            <div className="p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/15 text-xs text-[var(--color-text-muted)] leading-relaxed">
                              <strong className="text-[var(--color-text)]">¿Cómo hacerlo?: </strong>
                              {mod.comoUsarlo}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(mod.ruta)}
                          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-none text-xs font-extrabold transition-all cursor-pointer shadow-xs"
                        >
                          <span>Ir al Módulo ({mod.nombre})</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Guía Narrativa */}
              {result.chatResponse && (
                <div className="card p-5 sm:p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-indigo-500 shadow-sm">
                  <div className="flex items-center gap-2.5 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-2 rounded-xl mb-4 w-fit">
                    <Sparkles size={20} />
                    <h4 className="m-0 font-bold text-base sm:text-lg">
                      Guía del Asesor IA: ¿Qué hacer y cómo hacerlo?
                    </h4>
                  </div>
                  <div className="text-sm sm:text-[0.95rem] leading-relaxed text-[var(--color-text)] space-y-1.5">
                    {String(result.chatResponse)
                      .split('\n')
                      .map((line: string, idx: number) => {
                        const trimmed = line.trim();
                        if (!trimmed) return <div key={idx} className="h-2" />;
                        if (trimmed.startsWith('## ')) {
                          return (
                            <h3 key={idx} className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 mt-3 mb-1">
                              {trimmed.replace(/^##\s+/, '')}
                            </h3>
                          );
                        }
                        if (trimmed.startsWith('### ')) {
                          return (
                            <h4 key={idx} className="text-sm font-bold text-[var(--color-text)] mt-2.5 mb-1">
                              {trimmed.replace(/^###\s+/, '')}
                            </h4>
                          );
                        }
                        const parts = line.split(/(\*\*.*?\*\*)/g);
                        return (
                          <p key={idx} className="m-0 leading-relaxed">
                            {parts.map((part, pIdx) =>
                              part.startsWith('**') && part.endsWith('**') ? (
                                <strong key={pIdx} className="font-bold text-[var(--color-text)]">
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
                <div className="card p-5 sm:p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-sky-500 shadow-sm">
                  <div className="flex items-center gap-2.5 text-sky-600 dark:text-sky-400 bg-sky-500/10 px-3 py-2 rounded-xl mb-4 w-fit">
                    <CheckSquare size={20} />
                    <h4 className="m-0 font-bold text-base sm:text-lg">Paso a Paso Operativo y de Gestión</h4>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {(result.planDeAccion || []).map((step: string, i: number) => (
                      <div
                        key={i}
                        className="flex items-start gap-3 p-3 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)]"
                      >
                        <span className="w-6 h-6 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="card p-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-red-500 flex flex-col gap-3 shadow-sm">
                  <div className="flex items-center gap-2.5 text-red-500 bg-red-500/10 px-3 py-2 rounded-xl">
                    <ShieldAlert size={20} />
                    <h4 className="m-0 font-bold text-base">Riesgos Detectados</h4>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.riesgos || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.riesgos || result.riesgos.length === 0) && <li>No hay riesgos detectados</li>}
                  </ul>
                </div>

                <div className="card p-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-blue-500 flex flex-col gap-3 shadow-sm">
                  <div className="flex items-center gap-2.5 text-blue-500 bg-blue-500/10 px-3 py-2 rounded-xl">
                    <HardHat size={20} />
                    <h4 className="m-0 font-bold text-base">EPP Recomendado</h4>
                  </div>
                  <ul className="m-0 pl-5 text-sm leading-relaxed text-[var(--color-text)] list-disc space-y-1.5">
                    {(result.epp || []).map((item: string, i: number) => (
                      <li key={i}>{item}</li>
                    ))}
                    {(!result.epp || result.epp.length === 0) && <li>No hay EPP recomendados</li>}
                  </ul>
                </div>

                <div className="card p-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-emerald-500 flex flex-col gap-3 shadow-sm">
                  <div className="flex items-center gap-2.5 text-emerald-500 bg-emerald-500/10 px-3 py-2 rounded-xl">
                    <Lightbulb size={20} />
                    <h4 className="m-0 font-bold text-base">Medidas Preventivas</h4>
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

                <div className="card p-5 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] border-t-4 border-t-violet-500 flex flex-col gap-3 shadow-sm">
                  <div className="flex items-center gap-2.5 text-violet-500 bg-violet-500/10 px-3 py-2 rounded-xl">
                    <Gavel size={20} />
                    <h4 className="m-0 font-bold text-base">
                      Marco Legal ({(result.country || userCountry).charAt(0).toUpperCase() + (result.country || userCountry).slice(1)})
                    </h4>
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
              <div className="card p-5 sm:p-6 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-base font-extrabold text-[var(--color-text)]">
                  <MessageSquarePlus size={18} className="text-indigo-500" />
                  Profundizar o repreguntar sobre este análisis
                </div>

                {result.followUps?.length > 0 && (
                  <div className="space-y-3">
                    {result.followUps.map((fu: any) => (
                      <div
                        key={fu.id}
                        className="p-3.5 rounded-xl bg-[var(--color-background)] border border-[var(--color-border)] space-y-1.5"
                      >
                        <div className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                          Tu repregunta: &ldquo;{fu.question}&rdquo;
                        </div>
                        <div className="text-xs sm:text-sm text-[var(--color-text)] whitespace-pre-line leading-relaxed">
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
                      className="text-xs px-3 py-1.5 rounded-full bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer transition-colors"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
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
                    className="flex-1 px-4 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-sm outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={loadingFollowUp || !followUpInput.trim()}
                    onClick={() => handleFollowUp(followUpInput)}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold border-none cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                  >
                    {loadingFollowUp ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    Repreguntar
                  </button>
                </div>
              </div>

              {/* Nueva Consulta Button */}
              <div className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    handleNewQuery();
                    navigate('/ai-advisor/nueva');
                  }}
                  className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-[var(--color-surface)] hover:bg-blue-500/10 text-[var(--color-primary)] border-2 border-[var(--color-primary)] rounded-2xl font-extrabold text-sm sm:text-base cursor-pointer transition-all"
                >
                  <RotateCcw size={18} /> Realizar Nueva Consulta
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
