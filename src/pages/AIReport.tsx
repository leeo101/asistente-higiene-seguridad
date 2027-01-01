import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  Share2,
  CheckCircle2,
  Save,
  Building2,
  MapPin,
  User,
  FileText,
  ShieldCheck,
  AlertTriangle,
  Download,
  ClipboardCheck
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import ConfirmModal from '../components/ConfirmModal';
import SignatureCanvas from '../components/SignatureCanvas';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import AiReportPdfGenerator, {
  buildEppPdfFileName,
  computeCoherentPpeRiskLevel
} from '../components/AiReportPdfGenerator';
import { toast } from 'react-hot-toast';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';

export default function AIReport(): React.ReactElement | null {
  const { requirePro, isPro, loading } = usePaywall();
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();

  const [pendingExportAction, setPendingExportAction] = useState<'print' | 'pdf' | null>(null);

  const [data, setData] = useState<any>(null);
  const [company, setCompany] = useState('');
  const [location, setLocation] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [generalAssessment, setGeneralAssessment] = useState('');
  const [immediateAction, setImmediateAction] = useState('');
  const [foundRisks, setFoundRisks] = useState<string[]>([]);
  const [newRiskInput, setNewRiskInput] = useState('');
  const [riskLevel, setRiskLevel] = useState('Medio');
  const [ppeOverrides, setPpeOverrides] = useState({
    helmetUsed: true,
    shoesUsed: true,
    glovesUsed: true,
    clothingUsed: true,
    glassesUsed: true,
    hearingUsed: true
  });
  const [showShare, setShowShare] = useState(false);
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });
  const [operatorSignature, setOperatorSignature] = useState('');
  const [supervisorSignature, setSupervisorSignature] = useState('');
  const [supervisorName, setSupervisorName] = useState('');

  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'ai' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  useEffect(() => {
    if (loading || !isPro) return;
    const parsedData = safeGetLocalStorage<any>('current_ai_inspection', null);
    if (parsedData) {
      const fullCached = parsedData.id
        ? safeGetLocalStorage<any>(`ai_report_full_${parsedData.id}`, null)
        : null;
      const hydrated = {
        ...(fullCached || {}),
        ...parsedData,
        image: parsedData.image || fullCached?.image || '',
        localImage: parsedData.localImage || fullCached?.localImage || ''
      };
      setData(hydrated);
      const rawComp = (hydrated.company || '').trim();
      const isGenericComp = !rawComp || rawComp.toLowerCase() === 'empresa local' || rawComp.toLowerCase() === 'establecimiento';
      setCompany(isGenericComp ? (activeCompany?.name || '') : rawComp);
      const rawLoc = (hydrated.location || '').trim();
      const isGenericLoc = !rawLoc || rawLoc.toLowerCase() === 'planta principal';
      setLocation(isGenericLoc ? (activeCompany?.establishment || '') : rawLoc);
      const rawWorker = (hydrated.workerName || hydrated.operator || '').trim();
      const isGenericWorker =
        !rawWorker ||
        rawWorker.toLowerCase() === 'responsable del sector' ||
        rawWorker.toLowerCase() === 'responsable de sector' ||
        rawWorker.toLowerCase() === 'operario en puesto' ||
        rawWorker.toLowerCase() === 'operario auditado';
      setWorkerName(isGenericWorker ? '' : rawWorker);
      setTaskDescription(
        hydrated.taskDescription ||
          (hydrated.type === 'general_risks'
            ? 'Inspección ocular general de condiciones y medio ambiente de trabajo (CyMAT)'
            : 'Verificación en puesto de uso obligatorio de Elementos de Protección Personal')
      );
      setNotes(hydrated.notes || hydrated.observations || '');
      setGeneralAssessment(hydrated.analysis?.generalAssessment || '');
      setImmediateAction(hydrated.analysis?.immediateAction || '');
      const initialFoundRisks: string[] = Array.isArray(hydrated.analysis?.foundRisks)
        ? hydrated.analysis.foundRisks.map((r: any) => String(r || '').trim()).filter(Boolean)
        : [];
      setFoundRisks(initialFoundRisks);

      const initialPpe = {
        helmetUsed: Boolean(hydrated.analysis?.helmetUsed),
        shoesUsed: Boolean(hydrated.analysis?.shoesUsed),
        glovesUsed: Boolean(hydrated.analysis?.glovesUsed),
        clothingUsed: Boolean(hydrated.analysis?.clothingUsed),
        glassesUsed:
          hydrated.analysis?.glassesUsed !== undefined
            ? Boolean(hydrated.analysis.glassesUsed)
            : Boolean(hydrated.analysis?.ppeComplete),
        hearingUsed:
          hydrated.analysis?.hearingUsed !== undefined
            ? Boolean(hydrated.analysis.hearingUsed)
            : Boolean(hydrated.analysis?.ppeComplete)
      };
      setPpeOverrides(initialPpe);

      if (hydrated.type === 'general_risks') {
        setRiskLevel(hydrated.analysis?.riskLevel || (initialFoundRisks.length > 0 ? 'Alto' : 'Bajo'));
      } else {
        const coreCount = [
          initialPpe.helmetUsed,
          initialPpe.shoesUsed,
          initialPpe.glovesUsed,
          initialPpe.clothingUsed
        ].filter(Boolean).length;
        const pct = Math.round((coreCount / 4) * 100);
        setRiskLevel(computeCoherentPpeRiskLevel(pct, initialFoundRisks.length > 0, hydrated.analysis?.riskLevel));
      }
      setOperatorSignature(hydrated.operatorSignature || '');
      setSupervisorSignature(hydrated.supervisorSignature || hydrated.capatazSignature || '');
      setSupervisorName(hydrated.supervisorName || '');
      if (hydrated.showSignatures && typeof hydrated.showSignatures === 'object') {
        setShowSignatures({
          operator: hydrated.showSignatures.operator !== false,
          supervisor: hydrated.showSignatures.supervisor !== false,
          professional: hydrated.showSignatures.professional !== false
        });
      }
    }
  }, [isPro, loading, activeCompany?.name, activeCompany?.establishment]);

  if (loading) {
    return (
      <div className="container flex items-center justify-center min-h-[50vh]">
        <div className="text-slate-500 font-bold">Cargando permisos...</div>
      </div>
    );
  }

  if (!isPro) return null;
  if (!data) return <div className="container">Cargando informe técnico...</div>;

  const isGeneralRisks = data.type === 'general_risks';
  const computedPpeComplete =
    ppeOverrides.helmetUsed &&
    ppeOverrides.shoesUsed &&
    ppeOverrides.glovesUsed &&
    ppeOverrides.clothingUsed;

  const mergedReportData = {
    ...data,
    company,
    location,
    workerName,
    supervisorName,
    taskDescription,
    notes,
    operatorSignature,
    supervisorSignature,
    showSignatures,
    analysis: {
      ...(data.analysis || {}),
      riskLevel,
      generalAssessment,
      immediateAction,
      foundRisks,
      ...(isGeneralRisks
        ? {}
        : {
            ...ppeOverrides,
            ppeComplete: computedPpeComplete
          })
    }
  };

  const handleSaveChanges = () => {
    try {
      localStorage.setItem('current_ai_inspection', JSON.stringify(mergedReportData));
      const storageKey = isGeneralRisks ? 'ai_general_camera_history' : 'ai_camera_history';
      const history = safeGetLocalStorage<any[]>(storageKey, []);
      if (Array.isArray(history) && history.length > 0) {
        const updated = history.map((item: any) =>
          String(item.id) === String(mergedReportData.id)
            ? {
                ...item,
                company: mergedReportData.company,
                location: mergedReportData.location,
                workerName: mergedReportData.workerName,
                supervisorName: mergedReportData.supervisorName,
                taskDescription: mergedReportData.taskDescription,
                notes: mergedReportData.notes,
                operatorSignature: mergedReportData.operatorSignature,
                supervisorSignature: mergedReportData.supervisorSignature,
                showSignatures: mergedReportData.showSignatures,
                ppeComplete: mergedReportData.analysis?.ppeComplete,
                analysis: mergedReportData.analysis
              }
            : item
        );
        localStorage.setItem(storageKey, JSON.stringify(updated));
        syncCollection(storageKey, updated);
      }
      setData(mergedReportData);
      toast.success('Datos del informe técnico actualizados y sincronizados');
    } catch (err) {
      console.error('Error al actualizar informe IA:', err);
      toast.error('No se pudieron guardar los cambios');
    }
  };

  const missingRecommendedFields = [
    !company.trim() || company.trim().toLowerCase() === 'empresa local' ? 'Empresa / Cliente' : null,
    !workerName.trim() ||
    workerName.trim().toLowerCase() === 'responsable del sector' ||
    workerName.trim().toLowerCase() === 'responsable de sector'
      ? isGeneralRisks
        ? 'Responsable del Sector'
        : 'Operario Auditado'
      : null
  ].filter(Boolean) as string[];

  const executePrint = async () => {
    handleSaveChanges();
    try {
      toast.loading('Preparando documento A4...', { id: 'pdf-print' });
      const pdfTitle = buildEppPdfFileName(mergedReportData).replace(/\.pdf$/i, '');
      await printElementAsDocument('pdf-content', pdfTitle);
      toast.dismiss('pdf-print');
    } catch (err) {
      toast.dismiss('pdf-print');
      console.error('Error al imprimir con iframe, usando fallback nativo:', err);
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
    }
  };

  const executeDownloadDirectPdf = async () => {
    handleSaveChanges();
    const toastId = toast.loading('Generando PDF oficial A4...');
    try {
      await new Promise((r) => setTimeout(r, 150));
      const blob = await generatePdfBlob('pdf-content', false);
      await deliverPdfBlob(blob, buildEppPdfFileName(mergedReportData));
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[AIReport] Error generando PDF directo:', err);
      toast.error('No se pudo generar el PDF directo; probá con Imprimir A4.', { id: toastId });
    }
  };

  const handlePrint = () =>
    requirePro(async () => {
      if (missingRecommendedFields.length > 0) {
        setPendingExportAction('print');
        return;
      }
      await executePrint();
    });

  const handleDownloadDirectPdf = () =>
    requirePro(async () => {
      if (missingRecommendedFields.length > 0) {
        setPendingExportAction('pdf');
        return;
      }
      await executeDownloadDirectPdf();
    });

  const handleCreateCapaFromReport = () => {
    const detections: any[] = Array.isArray(data?.analysis?.detections) ? data.analysis.detections : [];
    const missingPpe: string[] = [];
    if (!isGeneralRisks) {
      if (!ppeOverrides.helmetUsed) missingPpe.push('Casco');
      if (!ppeOverrides.shoesUsed) missingPpe.push('Calzado de seguridad');
      if (!ppeOverrides.glovesUsed) missingPpe.push('Guantes');
      if (!ppeOverrides.clothingUsed) missingPpe.push('Ropa de trabajo / Chaleco');
    }

    const due = new Date();
    const riskLower = riskLevel.toLowerCase();
    const priority =
      riskLower.includes('crít') || riskLower.includes('crit')
        ? 'critical'
        : riskLower.includes('alt')
        ? 'high'
        : riskLower.includes('med')
        ? 'medium'
        : 'low';
    due.setDate(due.getDate() + (priority === 'critical' ? 3 : priority === 'high' ? 7 : 15));

    const nowIso = new Date().toISOString();
    const shortId = `CAPA-${String(Date.now()).slice(-6)}`;
    const summaryText = isGeneralRisks
      ? detections.map((d: any) => `${d.label}: ${d.recommendation || 'Corregir desvío'}`).join('\n• ') ||
        immediateAction ||
        'Regularizar condición insegura detectada en inspección ocular.'
      : missingPpe.length > 0
      ? `Falta de EPP obligatorio detectado en puesto: ${missingPpe.join(', ')}. ${immediateAction || ''}`
      : immediateAction || 'Verificación preventiva de EPP registrada en inspección ocular.';

    const newCapa = {
      id: shortId,
      title: `${isGeneralRisks ? 'Desvío en Inspección Ocular' : 'Incumplimiento de EPP'}${location || company ? ` — ${location || company}` : ''}`,
      description: summaryText,
      capaType: 'corrective',
      source: 'inspection',
      priority,
      originDate: nowIso.split('T')[0],
      dueDate: due.toISOString().split('T')[0],
      responsible: workerName || '',
      team: [],
      relatedProcess: [company, location].filter(Boolean).join(' — '),
      problemStatement: data?.analysis?.generalAssessment || summaryText,
      rootCauseMethod: '5why',
      rootCauseAnalysis: '',
      immediateAction: '',
      immediateActions: [],
      correctiveActions: [],
      controlType: isGeneralRisks ? 'engineering' : 'ppe',
      effectivenessCriteria: 'Nueva inspección ocular en campo verificando condición conforme',
      status: 'open',
      createdAt: nowIso,
      openedAt: nowIso,
      completedAt: '',
      closedAt: '',
      observations: notes || 'Origen: Inspección ocular en campo.'
    };

    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [newCapa, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Hallazgo escalado a CAPA correctamente ✅');
  };

  return (
    <div className="container max-w-5xl mx-auto pt-4 md:pt-8 pb-28 px-3 sm:px-4">
      <ShareModal
        isOpen={showShare}
        open={showShare}
        onClose={() => setShowShare(false)}
        title={`Informe IA – ${company}`}
        text={`🤖 INFORME TÉCNICO DE INSPECCIÓN IA\n\n🏢 Empresa: ${company}\n📍 Sector: ${location}\n👤 Auditado: ${workerName}\n📅 Fecha: ${data ? new Date(data.date).toLocaleString('es-AR') : ''}\n⚠️ Nivel de Riesgo: ${riskLevel}\n\nGenerado con Asistente HYS`}
        rawMessage={`🤖 INFORME TÉCNICO DE INSPECCIÓN IA\n\n🏢 Empresa: ${company}\n📍 Sector: ${location}\n👤 Auditado: ${workerName}\n📅 Fecha: ${data ? new Date(data.date).toLocaleString('es-AR') : ''}\n⚠️ Nivel de Riesgo: ${riskLevel}\n\nGenerado con Asistente HYS`}
        elementIdToPrint="pdf-content"
        fileName={buildEppPdfFileName(mergedReportData)}
      />

      {/* BARRA SUPERIOR RESPONSIVA */}
      <div
        className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-5 p-3 sm:p-4 rounded-lg"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          style={{
            margin: 0,
            padding: '0 12px',
            height: '36px',
            fontSize: '0.78rem',
            backgroundColor: 'var(--color-background)',
            color: 'var(--color-text)',
            border: '1px solid var(--color-border)',
            boxShadow: 'none'
          }}
          className="flex items-center justify-center gap-2 rounded-md font-semibold cursor-pointer w-full sm:w-auto"
        >
          <ArrowLeft size={15} className="shrink-0" />
          <span>Volver al Historial</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={handleSaveChanges}
            style={{
              margin: 0,
              padding: '0 11px',
              height: '36px',
              fontSize: '0.76rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              boxShadow: 'none'
            }}
            className="flex items-center justify-center gap-1.5 rounded-md font-semibold cursor-pointer whitespace-nowrap"
          >
            <Save size={14} className="shrink-0" />
            <span>Guardar</span>
          </button>
          <button
            type="button"
            onClick={handleCreateCapaFromReport}
            style={{
              margin: 0,
              padding: '0 11px',
              height: '36px',
              fontSize: '0.76rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              boxShadow: 'none'
            }}
            className="flex items-center justify-center gap-1.5 rounded-md font-semibold cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck size={14} className="shrink-0" />
            <span>Crear CAPA</span>
          </button>
          <button
            type="button"
            onClick={() => {
              handleSaveChanges();
              requirePro(() => setShowShare(true));
            }}
            style={{
              margin: 0,
              padding: '0 11px',
              height: '36px',
              fontSize: '0.76rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              boxShadow: 'none'
            }}
            className="flex items-center justify-center gap-1.5 rounded-md font-semibold cursor-pointer whitespace-nowrap"
          >
            <Share2 size={14} className="shrink-0" />
            <span>Compartir</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadDirectPdf}
            style={{
              margin: 0,
              padding: '0 11px',
              height: '36px',
              fontSize: '0.76rem',
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              boxShadow: 'none'
            }}
            className="flex items-center justify-center gap-1.5 rounded-md font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download size={14} className="shrink-0" />
            <span>Descargar PDF</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            style={{
              margin: 0,
              padding: '0 14px',
              height: '36px',
              fontSize: '0.78rem',
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: 'none',
              boxShadow: 'none'
            }}
            className="flex items-center justify-center gap-1.5 rounded-md font-bold cursor-pointer whitespace-nowrap"
          >
            <Printer size={14} className="shrink-0" />
            <span>Imprimir A4</span>
          </button>
        </div>
      </div>

      {/* PANEL DE EDICIÓN TÉCNICA (NO SE IMPRIME, ACTUALIZA EL PDF EN VIVO) */}
      <div
        className="no-print rounded-lg p-4 sm:p-5 mb-6"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div>
            <h3 className="m-0 text-sm sm:text-base font-bold flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
              <FileText size={16} className="shrink-0" style={{ color: 'var(--color-text-muted)' }} />
              Datos Técnicos del Acta (Edición en Vivo para el PDF)
            </h3>
            <p className="m-0 text-xs" style={{ color: 'var(--color-text-muted)' }}>
              Completá o ajustá los datos y firmas digitales antes de exportar o imprimir el PDF oficial.
            </p>
          </div>
          <span
            className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded"
            style={{
              backgroundColor: 'var(--color-background)',
              color: 'var(--color-text-muted)',
              border: '1px solid var(--color-border)'
            }}
          >
            {isGeneralRisks ? 'Modo: Riesgos IA' : 'Modo: Cámara EPP IA'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1"
            >
              <Building2 size={13} /> Empresa / Cliente
            </label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Nombre de la empresa"
              style={{ margin: 0, padding: '0.5rem 0.75rem', height: '38px', fontSize: '0.84rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
            />
          </div>

          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1"
            >
              <MapPin size={13} /> Sector / Ubicación
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ej: Nave 2 / Taller"
              style={{ margin: 0, padding: '0.5rem 0.75rem', height: '38px', fontSize: '0.84rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
            />
          </div>

          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1"
            >
              <User size={13} /> {isGeneralRisks ? 'Responsable Sector' : 'Operario Auditado'}
            </label>
            <input
              type="text"
              value={workerName}
              onChange={(e) => setWorkerName(e.target.value)}
              placeholder="Nombre y Apellido / Legajo"
              style={{ margin: 0, padding: '0.5rem 0.75rem', height: '38px', fontSize: '0.84rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
            />
          </div>

          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase flex items-center gap-1"
            >
              <AlertTriangle size={13} /> Nivel de Riesgo
            </label>
            <select
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
              style={{ margin: 0, padding: '0.45rem 0.75rem', height: '38px', fontSize: '0.84rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
            >
              <option value="Bajo">Bajo / Controlado</option>
              <option value="Medio">Medio</option>
              <option value="Alto">Alto</option>
              <option value="Crítico">Crítico</option>
            </select>
          </div>
        </div>

        <div className="mb-3">
          <label
            style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
            className="text-slate-600 dark:text-slate-300 uppercase block"
          >
            Diagnóstico Técnico (editable para el PDF)
          </label>
          <textarea
            rows={2}
            value={generalAssessment}
            onChange={(e) => setGeneralAssessment(e.target.value)}
            placeholder="Dejá vacío para usar el diagnóstico automático según el cumplimiento de EPP, o redactá tu evaluación técnica..."
            style={{ margin: 0, padding: '0.5rem 0.75rem', fontSize: '0.83rem' }}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium resize-y"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase block"
            >
              Acción Correctiva / Preventiva Inmediata (24 hs)
            </label>
            <input
              type="text"
              value={immediateAction}
              onChange={(e) => setImmediateAction(e.target.value)}
              placeholder="Medida inmediata exigida al sector u operario..."
              style={{ margin: 0, padding: '0.5rem 0.75rem', height: '38px', fontSize: '0.83rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
            />
          </div>

          <div>
            <label
              style={{ margin: '0 0 4px 0', fontSize: '0.72rem', fontWeight: 800 }}
              className="text-slate-600 dark:text-slate-300 uppercase block"
            >
              Observaciones Adicionales del Profesional
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones técnicas, N° de OT, condiciones del puesto..."
              style={{ margin: 0, padding: '0.5rem 0.75rem', height: '38px', fontSize: '0.83rem' }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
            />
          </div>
        </div>

        {/* Edición de Hallazgos Adicionales */}
        <div className="mb-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300 uppercase mb-2">
            Hallazgos Adicionales en Escena (Editables / Eliminables):
          </div>
          {foundRisks.length > 0 && (
            <div className="space-y-1.5 mb-2">
              {foundRisks.map((riskText, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={riskText}
                    onChange={(e) =>
                      setFoundRisks((prev) => prev.map((r, i) => (i === idx ? e.target.value : r)))
                    }
                    style={{ margin: 0, padding: '0.35rem 0.65rem', height: '34px', fontSize: '0.8rem' }}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setFoundRisks((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ margin: 0, padding: '0 10px', height: '34px', fontSize: '0.75rem', boxShadow: 'none' }}
                    className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-bold cursor-pointer shrink-0"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newRiskInput}
              onChange={(e) => setNewRiskInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newRiskInput.trim()) {
                  e.preventDefault();
                  setFoundRisks((prev) => [...prev, newRiskInput.trim()]);
                  setNewRiskInput('');
                }
              }}
              placeholder="Agregar nuevo hallazgo o recomendación específica..."
              style={{ margin: 0, padding: '0.35rem 0.65rem', height: '34px', fontSize: '0.8rem' }}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
            />
            <button
              type="button"
              onClick={() => {
                if (!newRiskInput.trim()) return;
                setFoundRisks((prev) => [...prev, newRiskInput.trim()]);
                setNewRiskInput('');
              }}
              style={{ margin: 0, padding: '0 12px', height: '34px', fontSize: '0.75rem', boxShadow: 'none' }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold cursor-pointer shrink-0"
            >
              + Agregar
            </button>
          </div>
        </div>

        {/* En modo EPP: Botones rápidos para validar/corregir detección de cada EPP */}
        {!isGeneralRisks && (
          <div className="mb-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300 uppercase mb-2 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-500" />
              Validación Profesional de EPP en Escena (Tocá para alternar Cumple / Falta):
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {[
                { key: 'helmetUsed', label: 'Casco IRAM 3620' },
                { key: 'shoesUsed', label: 'Calzado IRAM 3610' },
                { key: 'glovesUsed', label: 'Guantes IRAM 3607' },
                { key: 'clothingUsed', label: 'Ropa / Chaleco' },
                { key: 'glassesUsed', label: 'Prot. Ocular' },
                { key: 'hearingUsed', label: 'Prot. Auditiva' }
              ].map((item) => {
                const active = Boolean((ppeOverrides as any)[item.key]);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setPpeOverrides((prev) => {
                        const next = { ...prev, [item.key]: !(prev as any)[item.key] };
                        const coreCount = [
                          next.helmetUsed,
                          next.shoesUsed,
                          next.glovesUsed,
                          next.clothingUsed
                        ].filter(Boolean).length;
                        const pct = Math.round((coreCount / 4) * 100);
                        setRiskLevel(computeCoherentPpeRiskLevel(pct, foundRisks.length > 0));
                        return next;
                      })
                    }
                    style={{
                      margin: 0,
                      padding: '6px 10px',
                      height: '36px',
                      fontSize: '0.73rem',
                      backgroundColor: active ? '#dcfce7' : '#fee2e2',
                      color: active ? '#166534' : '#991b1b',
                      border: `1.5px solid ${active ? '#86efac' : '#fca5a5'}`
                    }}
                    className="rounded-xl font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                  >
                    <span>{active ? '✓' : '✕'}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* VISTA PREVIA Y DOCUMENTO IMPRIMIBLE A4 */}
      <div
        className="bg-white rounded-lg overflow-x-auto"
        style={{ border: '1px solid var(--color-border)' }}
      >
        <AiReportPdfGenerator data={mergedReportData} showSignatures={showSignatures} />
      </div>

      {/* Configuración de Firmas y Captura Digital (al final, debajo del PDF) */}
      <div
        className="no-print rounded-lg p-4 sm:p-5 space-y-4"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span
            className="text-[11px] font-mono font-bold uppercase tracking-wider"
            style={{ color: 'var(--color-text-muted)' }}
          >
            Incluir Firmas en el PDF A4:
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full sm:w-auto">
            {[
              { key: 'operator', label: isGeneralRisks ? 'Resp. Sector' : 'Operador' },
              { key: 'supervisor', label: 'Supervisor' },
              { key: 'professional', label: 'Profesional H&S' }
            ].map((sig) => {
              const checked = Boolean((showSignatures as any)[sig.key]);
              return (
                <button
                  key={sig.key}
                  type="button"
                  onClick={() =>
                    setShowSignatures((prev) => ({
                      ...prev,
                      [sig.key]: !(prev as any)[sig.key]
                    }))
                  }
                  style={{
                    margin: 0,
                    padding: '0 12px',
                    height: '34px',
                    fontSize: '0.74rem',
                    backgroundColor: checked ? '#F59E0B' : 'var(--color-background)',
                    color: checked ? '#0B0D10' : 'var(--color-text-muted)',
                    border: `1px solid ${checked ? '#F59E0B' : 'var(--color-border)'}`,
                    boxShadow: 'none'
                  }}
                  className="rounded-md font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CheckCircle2 size={13} />
                  <span>{sig.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Captura de Firmas Digitales en Pantalla */}
        {(showSignatures.operator || showSignatures.supervisor) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
            {showSignatures.operator && (
              <div
                className="p-3.5 rounded-lg"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <SignatureCanvas
                  onSave={(sig) => setOperatorSignature(sig || '')}
                  initialImage={operatorSignature}
                  label={
                    isGeneralRisks
                      ? 'Firma Digital — Responsable del Sector'
                      : 'Firma Digital — Trabajador / Operador'
                  }
                />
              </div>
            )}

            {showSignatures.supervisor && (
              <div
                className="p-3.5 rounded-lg space-y-2.5"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div>
                  <label
                    style={{ margin: '0 0 4px 0', fontSize: '0.7rem', fontWeight: 700 }}
                    className="uppercase block font-mono"
                  >
                    Nombre del Supervisor / Empleador (opcional)
                  </label>
                  <input
                    type="text"
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    placeholder="Ej: Jefe de Planta / Supervisor de Turno"
                    style={{
                      margin: 0,
                      padding: '0.45rem 0.7rem',
                      height: '34px',
                      fontSize: '0.8rem',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)'
                    }}
                    className="w-full rounded-md font-medium"
                  />
                </div>
                <SignatureCanvas
                  onSave={(sig) => setSupervisorSignature(sig || '')}
                  initialImage={supervisorSignature}
                  label="Firma Digital — Supervisor / Empleador"
                />
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={pendingExportAction !== null}
        type="warning"
        title="Campos sin completar antes de exportar"
        message={`Los siguientes datos quedaron vacíos o con texto genérico: ${missingRecommendedFields.join(', ')}.\n\nSi continuás, esos campos se imprimirán con una línea en blanco para completar a mano. ¿Deseás exportar el PDF igualmente?`}
        confirmText="Exportar igualmente"
        cancelText="Completar datos"
        onConfirm={async () => {
          const action = pendingExportAction;
          setPendingExportAction(null);
          if (action === 'print') await executePrint();
          else if (action === 'pdf') await executeDownloadDirectPdf();
        }}
        onClose={() => setPendingExportAction(null)}
      />
    </div>
  );
}
