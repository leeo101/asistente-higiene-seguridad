import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

import {
  ArrowLeft, Save, Plus, Trash2, Lightbulb, Calculator,
  FileText, Printer, Building2, Layout, Maximize2,
  Info, TriangleAlert, ShieldCheck, History, Share2, Sun, Sparkles, Loader2, Check,
  CheckCircle2, XCircle, Pencil, QrCode, Download, Eye, X, ZoomIn, ZoomOut, RotateCcw,
  Copy, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { usePaywall } from '../hooks/usePaywall';
import ShareModal from '../components/ShareModal';
import QRModal from '../components/QRModal';
import AnimatedPage from '../components/AnimatedPage';
import { DataTable } from '../components/DataTable';
import LightingPdfGenerator from '../components/LightingPdfGenerator';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { formatLocalDate } from '../utils/dateHelper';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  validateLightingReportInput,
  isLightingNonCompliant,
  cloneLightingStudyForRemeasure,
  buildLightingCapaPayload
} from '../utils/lightingHelpers';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import CompanyLogo from '../components/CompanyLogo';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import PremiumHeader from '../components/PremiumHeader';
import { getErrorMessage } from '../utils/errorUtils';
import { API_BASE_URL } from '../config';
import { getCountryNormativa } from '../data/legislationData';
import { auth } from '../firebase';
import { Search } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { ModuleActionBar } from '../components/module';
import { evaluateLightingLevel } from '../utils/hygieneCalculators';
import { calculateLightingGridMinimumPoints } from '../utils/srtProtocols';
import { OFFICIAL_SRT_VISUAL_TASKS, evaluateFullLightingProtocolSRT84 } from '../utils/srtProtocols';
import LightingCalculatorWidget from '../components/LightingCalculatorWidget';
import MeasurementTrendChart from '../components/MeasurementTrendChart';
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.85rem 1.2rem',
  borderRadius: '14px',
  border: '1px solid var(--color-input-border)',
  background: 'var(--color-input-bg)',
  color: 'var(--color-text)',
  fontSize: '0.95rem',
  fontWeight: 500,
  outline: 'none',
  boxSizing: 'border-box' as any,
  transition: 'all 0.3s ease',
  boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.1)'
};

// Tipos de tareas visuales oficiales basados en Dec. 351/79 (Anexo IV) y Res. SRT 84/12
const visualTasks = [
  ...OFFICIAL_SRT_VISUAL_TASKS,
  { id: 'exteriores', label: 'Áreas exteriores generales y patios', minLux: 20 },
  { id: 'simples', label: 'Tareas visuales simples (Depósitos, vestuarios)', minLux: 200 }
];


export default function LightingReport(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const [editingId, setEditingId] = useState<string | null>(location.state?.editData?.id || null);
  const [editingDate, setEditingDate] = useState<string | null>(location.state?.editData?.date || null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [formData, setFormData] = useState({
    empresa: activeCompany?.name || '',
    cuit: activeCompany?.cuit || '',
    sector: '',
    descripcionActividad: '',
    tipoTarea: 'Oficinas, tareas administrativas, lectura y computación',
    luxRequerido: 500,
    conclusion: '',
    operatorSignature: '',
    supervisorSignature: '',
    instrumento: {
      marca: '',
      modelo: '',
      numeroSerie: '',
      fechaCalibracion: ''
    },
    largoLocalM: '' as any,
    anchoLocalM: '' as any,
    alturaMontajeM: '' as any,
    condicionMeteorologica: 'Despejado',
    mediciones: [
      {
        id: Date.now().toString(),
        codigoPunto: 'P1',
        ubicacion: 'Puesto 1',
        alturaPlanoTrabajoM: 0.8,
        tipoIluminacion: 'Artificial' as 'Natural' | 'Artificial' | 'Mixta',
        luxMedido: 0 as any
      }
    ]
  });

  const [isFormVisible, setIsFormVisible] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });
  const [statusFilter, setStatusFilter] = useState<'all' | 'cumple' | 'noCumple'>('all');
  const [a4PreviewReport, setA4PreviewReport] = useState<any | null>(null);
  const [previewZoom, setPreviewZoom] = useState(typeof window !== 'undefined' && window.innerWidth < 640 ? 0.45 : 1);
  const [directPrintReport, setDirectPrintReport] = useState<any | null>(null);
  const [isFormPreviewOpen, setIsFormPreviewOpen] = useState(false);

  const handleDirectPrint = (item: any) => {
    const reportData = item.datos ? { ...item.datos, results: item.results, fecha: item.date } : item;
    setDirectPrintReport(reportData);
    setTimeout(() => {
      printElementAsDocument('lighting-direct-print', `Protocolo_Iluminacion_${reportData.empresa || 'Estudio'}`);
    }, 120);
  };
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);

  const companyHistory = React.useMemo(() => {
    if (!activeCompany) return history;
    const compName = (activeCompany.name || '').trim().toLowerCase();
    const compCuit = (activeCompany.cuit || '').trim();
    return history.filter((item: any) => {
      if (item.companyId) return item.companyId === activeCompany.id;
      const itemName = String(item.empresa || item.datos?.empresa || '').trim().toLowerCase();
      const itemCuit = String(item.datos?.cuit || item.cuit || '').trim();
      if (!itemName && !itemCuit) return true;
      if (compCuit && itemCuit === compCuit) return true;
      return !compName || itemName.includes(compName);
    });
  }, [history, activeCompany]);

  const metrics = React.useMemo(() => {
    const total = companyHistory.length;
    let cumple = 0;
    let noCumple = 0;
    let sumaLux = 0;

    companyHistory.forEach((item: any) => {
      const isApto = item.results?.cumplePromedio;
      if (isApto) cumple++;
      else noCumple++;
      if (item.results?.promedioLux) sumaLux += parseFloat(item.results.promedioLux);
    });

    const promedioGeneral = total > 0 ? Math.round(sumaLux / total) : 0;
    return { total, cumple, noCumple, promedioGeneral };
  }, [companyHistory]);

  const [showTrendChart, setShowTrendChart] = useState(false);

  const trendChartData = React.useMemo(() => {
    return companyHistory
      .filter((h: any) => h.date && h.results?.promedioLux)
      .map((h: any) => ({
        date: h.date,
        value: Number(h.results?.promedioLux) || 0,
        label: `${h.empresa || ''} - ${h.sector || ''}`
      }));
  }, [companyHistory]);

  const filteredHistoryData = React.useMemo(() => {
    return companyHistory.filter((item: any) => {
      const isApto = item.results?.cumplePromedio;
      if (statusFilter === 'cumple') return isApto;
      if (statusFilter === 'noCumple') return !isApto;
      return true;
    });
  }, [companyHistory, statusFilter]);

  const handleExportCSV = () => {
    if (companyHistory.length === 0) {
      toast.error('No hay estudios de iluminación para exportar.');
      return;
    }
    requirePro(() => {
      downloadCSV(companyHistory.map((i: any) => ({
        empresa: i.empresa || i.datos?.empresa,
        sector: i.sector || i.datos?.sector,
        fecha: i.date ? new Date(i.date).toLocaleDateString('es-AR') : '',
        promedioLux: i.results?.promedioLux || 0,
        uniformidad: i.results?.factorUniformidad ? Number(i.results.factorUniformidad).toFixed(2) : '',
        cumplimiento: i.results?.cumplePromedio ? 'CUMPLE' : 'NO CUMPLE'
      })), 'historial_estudios_iluminacion', {
        empresa: 'Empresa / Cliente', sector: 'Sector Evaluado', fecha: 'Fecha de Medición',
        promedioLux: 'Promedio Lux Medido', uniformidad: 'Factor Uniformidad (U)', cumplimiento: 'Dictamen Normativo'
      });
    });
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const load = () => {
      setHistory(safeGetLocalStorage<any[]>('lighting_history', []));
    };
    load();
    window.addEventListener('storage', load);
    return () => window.removeEventListener('storage', load);
  }, [isFormVisible, syncPulse]);

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = history.filter((p: any) => p.id !== confirmModal.payload);
      localStorage.setItem('lighting_history', JSON.stringify(updated));
      syncCollection('lighting_history', updated);
      setHistory(updated);
      toast.success('Estudio eliminado');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const handleCloneStudy = (item: any) => {
    const cloned = cloneLightingStudyForRemeasure(item);
    setEditingId(null);
    setEditingDate(null);
    setFormData(cloned);
    setIsFormVisible(true);
    window.scrollTo(0, 0);
    toast.success('Estudio clonado para nueva medición (lux y firmas reiniciados)');
  };

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildLightingCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por desvío lumínico (Res. SRT 84/12)');
  };

  const handleDownloadPreviewPdf = async (report: any) => {
    if (!report || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const safeEmp = (report.empresa || 'Estudio').replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `Protocolo_Iluminacion_SRT84_${safeEmp}_${new Date().toISOString().split('T')[0]}.pdf`;
        const blob = await generatePdfBlob('lighting-preview-modal');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.');
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('PDF descargado correctamente');
      } catch (err) {
        console.error(err);
        toast.error('Error al descargar el PDF');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  const filteredHistory = history.filter((item: any) =>
  item.empresa?.toLowerCase().includes(searchTerm.toLowerCase()) ||
  item.sector?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const [isGeneratingConclusion, setIsGeneratingConclusion] = useState(false);

  const handleGenerateConclusion = async () => {
    setIsGeneratingConclusion(true);
    const loadingToast = toast.loading('Redactando conclusión técnica...');
    try {
      const res = await fetch(`${API_BASE_URL}/api/ai-report-conclusion`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await auth.currentUser?.getIdToken(true)}`
        },
        body: JSON.stringify({
          reportType: `Iluminación en Ambiente Laboral (${countryNorms.lighting})`,
          reportData: {
            luxRequerido: formData.luxRequerido,
            promedioLux: results.promedioLux,
            cumplePromedio: results.cumplePromedio,
            puntosCumplen: results.puntosCumplen,
            puntosNoCumplen: results.puntosNoCumplen,
            descripcionActividad: formData.descripcionActividad
          }
        })
      });
      if (!res.ok) throw new Error('Error al conectar con la IA');
      const data = await res.json();
      setFormData((prev) => ({ ...prev, conclusion: data.conclusion }));
      toast.success('Conclusión generada con éxito ✨', { id: loadingToast });
    } catch (error) {
      const cumpleTxt = results.cumplePromedio
        ? `CUMPLE con el nivel mínimo exigido de ${formData.luxRequerido} lux`
        : `NO ALCANZA el nivel mínimo exigido de ${formData.luxRequerido} lux, requiriendo adecuación lumínica`;
      const fallbackConclusion = `DICTAMEN TÉCNICO DE ILUMINACIÓN (${countryNorms.lighting}):\nDe acuerdo con las mediciones fotométricas efectuadas en el sector "${formData.sector || 'Evaluado'}" para la tarea "${formData.descripcionActividad || 'Operativa general'}", se obtuvo una iluminancia media de ${results.promedioLux} lux (${results.puntosCumplen} puntos en norma y ${results.puntosNoCumplen} con desvío), por lo cual el sector ${cumpleTxt}.\nSe recomienda efectuar mantenimiento preventivo de luminarias, limpieza periódica de difusores y reposición de artefactos agotados para preservar la uniformidad visual (Emín ≥ Emed / 2).`;
      setFormData((prev) => ({ ...prev, conclusion: fallbackConclusion }));
      toast.success('Conclusión técnica generada ✨', { id: loadingToast });
    } finally {
      setIsGeneratingConclusion(false);
    }
  };

  const [professional, setProfessional] = useState<{name: string;license: string;signature: any;stamp?: any;}>({
    name: 'Profesional',
    license: '',
    signature: null,
    stamp: null
  });

  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });

  const [showShare, setShowShare] = useState(false);

  let userCountry = 'argentina';
  try {
    const savedData = localStorage.getItem('personalData');
    if (savedData) {
      const parsed = JSON.parse(savedData);
      userCountry = parsed.country || 'argentina';
    }
  } catch (error) {
    console.error('[LightingReport] Error parsing personalData:', error);
  }
  const countryNorms = getCountryNormativa(userCountry);

  useEffect(() => {
    try {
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

      let profData = {
        name: 'Profesional',
        license: '',
        signature: signature,
        stamp: stamp
      };

      if (savedData) {
        try {
          const data = JSON.parse(savedData);
          profData.name = data.fullName || data.name || 'Profesional';
          profData.license = data.matricula || data.license || '';
        } catch (e) {}
      }

      setProfessional(profData);
    } catch (error) {
      console.error('Error loading professional data:', error);
    }
  }, []);

  useEffect(() => {
    if (location.state?.editData) {
      setEditingId(location.state.editData.id || null);
      setEditingDate(location.state.editData.date || null);
      setFormData(location.state.editData.datos || location.state.editData);
      setIsFormVisible(true);
    }
  }, [location.state]);

  const [results, setResults] = useState({
    promedioLux: 0,
    cumplePromedio: false,
    puntosCumplen: 0,
    puntosNoCumplen: 0,
    minLux: 0,
    maxLux: 0,
    factorUniformidad: 0,
    uniformidadConforme: false,
    calibracionVencida: false,
    dictamenGeneral: 'DEFICIENTE' as 'CONFORME' | 'DEFICIENTE' | 'OBSERVADO (UNIFORMIDAD)'
  });

  // Actualizar lux requerido cuando cambia la tarea Y NO SE ESCRIBIÓ MANUALMENTE
  useEffect(() => {
    // Find if the current text matches any of the labels exactly (via the datalist)
    const task = visualTasks.find((t) => t.label === formData.tipoTarea);
    if (task) {
      setFormData((prev) => ({ ...prev, luxRequerido: task.minLux }));
    }
  }, [formData.tipoTarea]);

  // Calcular promedios, factor de uniformidad y cumplimiento normativo (Res. SRT 84/12)
  useEffect(() => {
    const meds = formData.mediciones || [];
    if (meds.length === 0) {
      setResults({
        promedioLux: 0,
        cumplePromedio: false,
        puntosCumplen: 0,
        puntosNoCumplen: 0,
        minLux: 0,
        maxLux: 0,
        factorUniformidad: 0,
        uniformidadConforme: false,
        calibracionVencida: false,
        dictamenGeneral: 'DEFICIENTE'
      });
      return;
    }

    const puntosFormatted = meds.map((m: any, idx: number) => ({
      id: m.id || String(idx + 1),
      codigoPunto: m.codigoPunto || `P${idx + 1}`,
      sector: formData.sector || 'General',
      puestoTrabajo: m.ubicacion || `Puesto ${idx + 1}`,
      tareaVisual: formData.tipoTarea || 'Tarea General',
      alturaPlanoTrabajoM: Number(m.alturaPlanoTrabajoM) || 0.8,
      tipoIluminacion: (m.tipoIluminacion as any) || 'Artificial',
      luxRequeridoNorma: Number(formData.luxRequerido) || 500,
      luxMedido: parseFloat(m.luxMedido) || 0,
      conformeNivel: (parseFloat(m.luxMedido) || 0) >= (Number(formData.luxRequerido) || 500)
    }));

    const evalResult = evaluateFullLightingProtocolSRT84(
      puntosFormatted,
      formData.instrumento?.fechaCalibracion
    );

    setResults({
      promedioLux: evalResult.iluminanciaMedia,
      cumplePromedio: evalResult.dictamenGeneral === 'CONFORME',
      puntosCumplen: evalResult.puntosConformes,
      puntosNoCumplen: evalResult.puntosDeficientes,
      minLux: evalResult.iluminanciaMinima,
      maxLux: evalResult.iluminanciaMaxima,
      factorUniformidad: evalResult.factorUniformidad,
      uniformidadConforme: evalResult.uniformidadConforme,
      calibracionVencida: evalResult.calibracionVencida,
      dictamenGeneral: evalResult.dictamenGeneral
    });

  }, [formData.mediciones, formData.luxRequerido, formData.instrumento?.fechaCalibracion, formData.sector, formData.tipoTarea]);

  const handleDataChange = (field: string, value: any) => {
    setFormData({ ...formData, [field]: value });
  };

  const handleInstrumentChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      instrumento: {
        ...prev.instrumento,
        [field]: value
      }
    }));
  };

  const addMedicion = () => {
    const nextIdx = formData.mediciones.length + 1;
    setFormData({
      ...formData,
      mediciones: [
        ...formData.mediciones,
        {
          id: Date.now().toString(),
          codigoPunto: `P${nextIdx}`,
          ubicacion: `Puesto ${nextIdx}`,
          alturaPlanoTrabajoM: 0.8,
          tipoIluminacion: 'Artificial',
          luxMedido: '' as any
        }
      ]
    });
  };

  const removeMedicion = (index: number) => {
    const newMeds = [...formData.mediciones];
    newMeds.splice(index, 1);
    setFormData({ ...formData, mediciones: newMeds });
  };

  const updateMedicion = (index: number, field: string, value: any) => {
    const newMeds = [...formData.mediciones];
    (newMeds[index] as any)[field] = value;
    setFormData({ ...formData, mediciones: newMeds });
  };

  const saveReport = async () => {
    const validation = validateLightingReportInput(formData, results);
    if (!validation.valid) {
      toast.error(validation.errors[0]);
      return;
    }
    if (validation.warnings.length > 0) {
      toast(validation.warnings[0], { icon: '⚠️', duration: 5000 });
    }

    try {
      const targetId = editingId || location.state?.editData?.id || Date.now().toString();
      const targetDate = editingDate || location.state?.editData?.date || new Date().toISOString();
      const isUpdating = Boolean(editingId || location.state?.editData?.id);

      const reportData = {
        id: targetId,
        date: targetDate,
        companyId: activeCompany?.id,
        empresa: formData.empresa || activeCompany?.name || 'Empresa Sin Nombre',
        sector: formData.sector || 'Sin Sector',
        results: results,
        datos: formData,
        profesionalResponsable: professional?.name || 'Profesional no registrado'
      };

      let existingHistory = [];
      try {
        const savedHistory = localStorage.getItem('lighting_history');
        if (savedHistory) {
          existingHistory = JSON.parse(savedHistory);
        }
      } catch (e) {}

      if (isUpdating) {
        const exists = existingHistory.some((item: any) => item.id === targetId);
        existingHistory = exists
          ? existingHistory.map((item: any) => (item.id === targetId ? reportData : item))
          : [reportData, ...existingHistory];
      } else {
        existingHistory = [reportData, ...existingHistory];
      }

      localStorage.setItem('lighting_history', JSON.stringify(existingHistory));
      setHistory(existingHistory);

      await syncCollection('lighting_history', existingHistory);

      toast.success(isUpdating ? 'Informe actualizado correctamente.' : 'Informe guardado en el Historial');
      setEditingId(null);
      setEditingDate(null);
      setIsFormVisible(false);
      window.scrollTo(0, 0);
    } catch (err) {
      console.error("Error saving document:", err);
      toast.error("Error al guardar en la base de datos.");
    }
  };

  if (selectedReport) {
    return (
      <div className="print-only-wrapper min-h-[100vh] bg-slate-900 pb-12 pt-4">
        <div className="no-print flex items-center justify-between max-w-[210mm] mx-auto mb-4 px-4">
          <button 
            onClick={() => setSelectedReport(null)} 
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs cursor-pointer border border-slate-700 transition-all">
            <ArrowLeft size={16} /> Volver al Historial
          </button>
          <button 
            onClick={() => printElementAsDocument('lighting-report-print', `Protocolo_Iluminacion_${selectedReport.empresa || 'Estudio'}`)} 
            className="flex items-center gap-2 px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-extrabold text-xs cursor-pointer shadow-lg shadow-amber-500/30 transition-all">
            <Printer size={16} /> Imprimir / PDF
          </button>
        </div>
        <LightingPdfGenerator data={selectedReport} customId="lighting-report-print" />
      </div>
    );
  }

  if (!isFormVisible) {
    const columns = [
      {
        header: 'Fecha Medición',
        accessor: 'date',
        sortable: true,
        render: (item: any) => (
          <span style={{ color: '#000000', fontWeight: '900', fontSize: '13px', display: 'block' }}>
            {formatLocalDate(item.date || item.datos?.fecha || Date.now())}
          </span>
        )
      },
      {
        header: 'Empresa / Cliente',
        accessor: 'empresa',
        sortable: true,
        render: (item: any) => (
          <div>
            <div style={{ color: '#000000', fontWeight: '900', fontSize: '14px', lineHeight: '1.2' }}>
              {item.empresa || item.datos?.empresa || 'Empresa sin especificar'}
            </div>
            <div style={{ color: '#475569', fontWeight: '700', fontSize: '12px', marginTop: '2px' }}>
              📍 Sector: {item.sector || item.datos?.sector || 'General'}
            </div>
          </div>
        )
      },
      {
        header: 'Tarea / Niveles Lux',
        accessor: 'datos.tipoTarea',
        sortable: true,
        render: (item: any) => {
          const d = item.datos || item;
          const medido = item.results?.promedioLux || 0;
          const req = d.luxRequerido || 500;
          return (
            <div>
              <span style={{ color: '#0f172a', fontWeight: '800', fontSize: '12px', display: 'block' }}>
                💡 {d.tipoTarea || 'Estudio de Luxometría'}
              </span>
              <span style={{ color: '#64748b', fontWeight: '600', fontSize: '11px' }}>
                Exigido: <strong>{req} Lux</strong> | Medido: <strong>{medido} Lux</strong>
              </span>
            </div>
          );
        }
      },
      {
        header: 'Resultado Normativo',
        accessor: 'results.cumplePromedio',
        sortable: true,
        render: (item: any) => {
          const isApto = item.results?.cumplePromedio;
          if (isApto) {
            return (
              <span style={{ backgroundColor: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <CheckCircle2 size={13} /> CUMPLE NORMATIVA
              </span>
            );
          }
          return (
            <span style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecdd3', padding: '4px 10px', borderRadius: '6px', fontWeight: '900', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <XCircle size={13} /> NO CUMPLE NORMATIVA
            </span>
          );
        }
      },
      {
        header: 'Acciones',
        accessor: 'id',
        render: (item: any) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button 
              onClick={() => {
                const reportData = item.datos ? { ...item.datos, results: item.results, fecha: item.date } : item;
                setA4PreviewReport(reportData);
                setPreviewZoom(1);
              }} 
              title="Vista Previa A4 Protocolo Oficial"
              style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)' }}>
              <Eye size={12} /> Previa A4
            </button>

            <button 
              onClick={() => handleDirectPrint(item)} 
              title="Imprimir / Exportar PDF Oficial Directo"
              style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)' }}>
              <Printer size={12} /> PDF
            </button>
            
            <button 
              onClick={() => {
                setEditingId(item.id);
                setEditingDate(item.date);
                setFormData(item.datos || item);
                setIsFormVisible(true);
              }} 
              style={{ backgroundColor: '#d97706', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(217, 119, 6, 0.2)' }}>
              <Pencil size={12} /> Editar
            </button>

            <button 
              onClick={() => handleCloneStudy(item)} 
              title="Clonar estudio para nueva medición anual"
              style={{ backgroundColor: '#7c3aed', color: '#ffffff', border: 'none', padding: '5px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Copy size={12} /> Clonar
            </button>

            {isLightingNonCompliant(item) && (
              <button 
                onClick={() => handleCreateCapa(item)} 
                title="Crear CAPA por desvío lumínico (Res. SRT 84/12)"
                style={{ backgroundColor: '#be123c', color: '#ffffff', border: 'none', padding: '5px 10px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <ShieldAlert size={12} /> CAPA
              </button>
            )}

            <button 
              onClick={() => requirePro(() => {
                const url = `${window.location.origin}/v/${currentUser?.uid}/lighting/${item.id}?print=true`;
                setQrTarget({ text: url, title: `Estudio Iluminación — ${item.empresa || item.datos?.empresa || ''}` });
              })} 
              style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(37, 99, 235, 0.2)' }}>
              <QrCode size={12} /> QR
            </button>

            <button 
              onClick={() => requirePro(() => setShareItem(item.datos ? { ...item.datos, results: item.results, fecha: item.date } : item))} 
              style={{ backgroundColor: '#059669', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(5, 150, 105, 0.2)' }}>
              <Share2 size={12} /> Compartir
            </button>

            <button 
              onClick={(e) => handleDelete(item.id, e)} 
              style={{ backgroundColor: '#dc2626', color: '#ffffff', border: 'none', padding: '5px 11px', fontSize: '11px', fontWeight: '800', borderRadius: '6px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 4px rgba(220, 38, 38, 0.2)' }}>
              <Trash2 size={12} /> Eliminar
            </button>
          </div>
        )
      }
    ];

    return (
      <AnimatedPage>
        <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
          <div className="no-print">
            <PremiumHeader
              title="Estudios de Iluminación"
              subtitle={`Gestión e historial de estudios de luxometría laboral — ${countryNorms.lighting}`}
              icon={<Lightbulb size={36} color="#ffffff" />}
              color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)"
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            <div 
              onClick={() => setStatusFilter('all')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'all' 
                  ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-blue-400'
              }`}>
              <div className="flex items-center justify-between text-blue-600 dark:text-blue-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Total Evaluados</span>
                <Lightbulb size={20} />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">{metrics.total}</div>
              <span className="text-[11px] text-slate-500">Estudios cargados</span>
            </div>

            <div 
              onClick={() => setStatusFilter('cumple')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'cumple' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
              }`}>
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Cumple Normativa</span>
                <CheckCircle2 size={20} />
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{metrics.cumple}</div>
              <span className="text-[11px] text-slate-500">Luxometría conforme</span>
            </div>

            <div 
              onClick={() => setStatusFilter('noCumple')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                statusFilter === 'noCumple' 
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 shadow-md' 
                  : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 hover:border-rose-400'
              }`}>
              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">No Cumple (Deficiente)</span>
                <XCircle size={20} />
              </div>
              <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{metrics.noCumple}</div>
              <span className="text-[11px] text-slate-500">Requiere adecuación</span>
            </div>

            <div 
              className="p-4 rounded-2xl border bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/50">
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider">Promedio General</span>
                <Sun size={20} />
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{metrics.promedioGeneral} <span className="text-xs font-bold text-slate-600">Lux</span></div>
              <span className="text-[11px] text-slate-500">Intensidad acumulada</span>
            </div>
          </div>

          <ConfirmModal
            isOpen={confirmModal.isOpen}
            onClose={() => setConfirmModal({ isOpen: false, payload: null })}
            onConfirm={executeDelete}
            title="¿Eliminar estudio?"
            message="Esta acción no se puede deshacer."
            iconEmoji="🗑️"
          />

          {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
          <ShareModal 
            isOpen={!!shareItem} 
            open={!!shareItem} 
            onClose={() => setShareItem(null)} 
            title={`Estudio de Iluminación - ${shareItem?.empresa || ''}`} 
            text={shareItem ? `💡 Estudio de Iluminación\n🏢 Empresa: ${shareItem.empresa}\n📍 Sector: ${shareItem.sector}\n📅 Fecha: ${shareItem.fecha}\n💡 Promedio: ${shareItem.results?.promedioLux || 0} Lux` : ''} 
            rawMessage={shareItem ? `💡 Estudio de Iluminación\n🏢 Empresa: ${shareItem.empresa}` : ''} 
            elementIdToPrint="lighting-history-share" 
            fileName={`Iluminacion_${shareItem?.empresa || 'Estudio'}.pdf`} 
          />

          <div className="ats-pdf-offscreen" aria-hidden="true">
            {shareItem && <LightingPdfGenerator data={shareItem} customId="lighting-history-share" />}
          </div>

          <main className="w-full max-w-[1200px] mx-auto pb-8 mt-6">
            <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
              <h3 className="m-0 text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Lightbulb className="text-amber-500" size={22} />
                Historial de Estudios de Luxometría
              </h3>
              <div className="flex gap-3 items-center">
                {companyHistory.length > 0 && (
                  <>
                    <button 
                      onClick={handleExportCSV} 
                      style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }} 
                      className="flex items-center gap-1.5 border-none rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer text-white transition-transform hover:-translate-y-0.5">
                      <Download size={14} /> EXCEL
                    </button>
                    <button 
                      type="button"
                      onClick={() => setShowTrendChart(!showTrendChart)} 
                      style={{ background: showTrendChart ? 'linear-gradient(135deg, #2563eb, #1d4ed8)' : 'linear-gradient(135deg, #475569, #334155)' }} 
                      className="flex items-center gap-1.5 border-none rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer text-white transition-transform hover:-translate-y-0.5 shadow-sm">
                      {showTrendChart ? '📋 Ver Tabla' : '📈 Ver Tendencias'}
                    </button>
                  </>
                )}
                <button 
                  onClick={() => {
                    setEditingId(null);
                    setEditingDate(null);
                    setFormData({
                      empresa: activeCompany?.name || '',
                      cuit: activeCompany?.cuit || '',
                      sector: '',
                      descripcionActividad: '',
                      tipoTarea: 'Oficinas, tareas administrativas, lectura y computación',
                      luxRequerido: 500,
                      conclusion: '',
                      operatorSignature: '',
                      supervisorSignature: '',
                      instrumento: {
                        marca: '',
                        modelo: '',
                        numeroSerie: '',
                        fechaCalibracion: ''
                      },
                      largoLocalM: '' as any,
                      anchoLocalM: '' as any,
                      alturaMontajeM: '' as any,
                      condicionMeteorologica: 'Despejado',
                      mediciones: [
                        {
                          id: Date.now().toString(),
                          codigoPunto: 'P1',
                          ubicacion: 'Puesto 1',
                          alturaPlanoTrabajoM: 0.8,
                          tipoIluminacion: 'Artificial',
                          luxMedido: 0 as any
                        }
                      ]
                    });
                    setIsFormVisible(true);
                  }} 
                  className="flex items-center gap-2 px-5 py-2.5 w-auto m-0 bg-gradient-to-br from-amber-500 to-amber-600 text-white border-none rounded-xl font-extrabold shadow-lg shadow-amber-500/30 hover:-translate-y-0.5 transition-all cursor-pointer">
                  <Plus size={18} /> NUEVO ESTUDIO
                </button>
              </div>
            </div>

            {showTrendChart ? (
              <div className="mb-6 animate-fade-in">
                <MeasurementTrendChart
                  title="Evolución Histórica de Iluminación Media (Lux)"
                  subtitle="Seguimiento de luxometría en puestos de trabajo a lo largo del tiempo"
                  unit="Lux"
                  data={trendChartData}
                  legalLimit={formData.luxRequerido || 500}
                  limitLabel={`Exigencia Res. 84/12 (${formData.luxRequerido || 500} Lux)`}
                  limitType="min"
                />
              </div>
            ) : null}

            <DataTable
              data={filteredHistoryData}
              columns={columns}
              searchPlaceholder="Buscar por empresa, cliente, sector o tarea..."
              searchFields={['empresa', 'sector', 'datos.tipoTarea']}
              emptyMessage="No hay estudios de iluminación registrados."
              emptyIcon={<Lightbulb size={48} />}
            />
          </main>
        </div>
              {/* Modal Vista Previa A4 desde Historial */}
        {a4PreviewReport && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-slate-100 dark:bg-slate-900 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-300 dark:border-slate-700">
              <div className="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 rounded-t-2xl">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Protocolo Oficial Res. SRT 84/12 · Vista Previa A4
                  </h3>
                  <p className="text-xs text-slate-500">
                    {a4PreviewReport.empresa || 'Estudio de Iluminación'} · Sector: {a4PreviewReport.sector || 'General'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-700 rounded-lg p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.max(0.6, z - 0.1))}
                      className="p-1 rounded hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
                      title="Reducir Zoom"
                    >
                      <ZoomOut size={15} />
                    </button>
                    <span className="text-[11px] font-bold px-1.5 min-w-[42px] text-center text-slate-700 dark:text-slate-200">
                      {Math.round(previewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(z => Math.min(1.5, z + 0.1))}
                      className="p-1 rounded hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
                      title="Aumentar Zoom"
                    >
                      <ZoomIn size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewZoom(1)}
                      className="p-1 rounded hover:bg-white dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-colors"
                      title="Restablecer Zoom"
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(a4PreviewReport)}
                    disabled={isDownloadingPdf}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download size={15} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      printElementAsDocument('lighting-preview-modal', `Protocolo_Iluminacion_${a4PreviewReport.empresa || 'Estudio'}`);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Printer size={15} /> Imprimir / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setA4PreviewReport(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto flex-1 flex justify-center bg-slate-200/80 dark:bg-slate-950">
                <div style={{ transform: `scale(${previewZoom})`, transformOrigin: 'top center', transition: 'transform 0.2s ease-out' }}>
                  <LightingPdfGenerator data={a4PreviewReport} customId="lighting-preview-modal" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Contenedor offscreen para impresión aislada directa de historial */}
        {directPrintReport && (
          <div className="ats-pdf-offscreen" aria-hidden="true">
            <LightingPdfGenerator data={directPrintReport} customId="lighting-direct-print" />
          </div>
        )}
      </AnimatedPage>
    );
  }

  const currentFormReportData = {
    ...formData,
    id: editingId || `LUZ-${Date.now().toString().slice(-6)}`,
    fecha: editingDate || new Date().toISOString(),
    results,
    showSignatures
  };

  return (
    <div className="min-h-[100vh] bg-[var(--color-background)] pb-[2rem] pt-[6.5rem] lighting-report-container">
      <ShareModal 
        isOpen={showShare} 
        open={showShare} 
        onClose={() => setShowShare(false)} 
        title={`Estudio de Iluminación - ${formData.empresa || 'Protocolo'}`} 
        text={`💡 Estudio de Iluminación\n🏢 Empresa: ${formData.empresa}\n📍 Sector: ${formData.sector}\n💡 Requerido: ${formData.luxRequerido} Lux | Promedio Medido: ${results?.promedioLux || 0} Lux\n\nGenerado con Asistente HYS`} 
        rawMessage={`💡 Estudio de Iluminación\n🏢 Empresa: ${formData.empresa}\n📍 Sector: ${formData.sector}\n💡 Requerido: ${formData.luxRequerido} Lux | Promedio Medido: ${results?.promedioLux || 0} Lux\n\nGenerado con Asistente HYS`} 
        elementIdToPrint="lighting-form-print" 
        fileName={`Iluminacion_${formData.empresa || 'Estudio'}.pdf`} 
      />

      <PremiumHeader onBack={isFormVisible ? () => {setIsFormVisible(false);} : undefined}
        title={location.state?.editData ? 'Editar Protocolo de Iluminación' : 'Nuevo Estudio de Iluminación'}
        subtitle={`Medición según ${countryNorms.lighting}`}
        icon={<Lightbulb size={32} color="#ffffff" />}
        color="linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)" />

            <ModuleActionBar
              actions={[
                {
                  id: 'share',
                  label: 'COMPARTIR',
                  icon: <Share2 size={18} />,
                  variant: 'info',
                  onClick: () => requirePro(() => setShowShare(true)),
                },
                {
                  id: 'print',
                  label: 'IMPRIMIR PDF',
                  icon: <Printer size={18} />,
                  variant: 'warning',
                  onClick: () =>
                    requirePro(() => {
                      printElementAsDocument(
                        'lighting-form-print',
                        `Protocolo_Iluminacion_${formData.empresa || 'Estudio'}`
                      ).catch(() => {
                        toast.error('No se pudo abrir la ventana de impresión PDF');
                      });
                    }),
                },
                {
                  id: 'save',
                  label: 'GUARDAR',
                  icon: <Save size={18} />,
                  variant: 'primary',
                  onClick: (e) => { e.preventDefault(); saveReport(); },
                },
                {
                  id: 'cancel',
                  label: 'CANCELAR',
                  icon: <ArrowLeft size={18} />,
                  variant: 'danger',
                  onClick: () => setIsFormVisible(false),
                },
              ]}
            />

            <main className="no-print p-[2rem_1.5rem] max-w-[1000px] m-[0_auto]">
                <div className="mb-6">
                    <LightingCalculatorWidget
                      luxRequerido={formData.luxRequerido}
                      mediciones={formData.mediciones as any}
                      onConclusionGenerated={(conclusionText) => {
                        setFormData(prev => ({ ...prev, conclusion: conclusionText }));
                      }}
                    />
                </div>

            <div className="grid md:grid-cols-2 gap-8">
                    {/* COLUMNA 1: DATOS GENERALES, INSTRUMENTAL Y REQUERIMIENTO */}
                    <div>
                        <h3 className="flex items-center gap-[0.5rem] mb-[1rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem] border-b border-slate-700/40 pb-[0.5rem]">
                            <Building2 size={20} className="text-amber-500" /> Datos del Establecimiento
                        </h3>

                        <div className="card p-[2rem] mb-[1.5rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border)] rounded-[20px]">
                            <div className="mb-4">
                                <label className="block text-[0.9rem] mb-[0.5rem] font-[700]">Razón Social / Obra</label>
                                <input
                                  type="text"
                                  value={formData.empresa}
                                  onChange={(e) => handleDataChange('empresa', e.target.value)}
                                  className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                                  placeholder="Nombre de la empresa..." />
                            </div>
                            <div className="mb-4">
                                <label className="block text-[0.9rem] mb-[0.5rem] font-[700]">C.U.I.T. N°</label>
                                <input
                                  type="text"
                                  value={formData.cuit}
                                  onChange={(e) => handleDataChange('cuit', e.target.value)}
                                  className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                                  placeholder="Ej: 30-12345678-9" />
                            </div>
                            <div className="mb-4">
                                <label className="block text-[0.9rem] mb-[0.5rem] font-[700]">Sector / Área de Estudio</label>
                                <input
                                  type="text"
                                  value={formData.sector}
                                  onChange={(e) => handleDataChange('sector', e.target.value)}
                                  className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                                  placeholder="Ej: Nave Industrial, Administración..." />
                            </div>
                            <div>
                                <label className="block text-[0.9rem] mb-[0.5rem] font-[700]">Descripción de las Tareas</label>
                                <input
                                  type="text"
                                  value={formData.descripcionActividad}
                                  onChange={(e) => handleDataChange('descripcionActividad', e.target.value)}
                                  className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                                  placeholder="Ej: Trabajo en escritorio, torno mecánico..." />
                            </div>
                        </div>

                        {/* Instrumental y Recinto - Exigencia Res. SRT 84/12 */}
                        <h3 className="flex items-center gap-[0.5rem] mb-[1rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem] border-b border-slate-700/40 pb-[0.5rem]">
                            <Lightbulb size={20} className="text-amber-500" /> Instrumental y Recinto (Res. SRT 84/12)
                        </h3>

                        <div className="card p-[2rem] mb-[1.5rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border)] rounded-[20px]">
                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="block text-[0.85rem] mb-[0.3rem] font-[700]">Marca Luxómetro</label>
                                    <input
                                      type="text"
                                      value={formData.instrumento?.marca || ''}
                                      onChange={(e) => handleInstrumentChange('marca', e.target.value)}
                                      className="w-full px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-sm focus:border-amber-500"
                                      placeholder="Ej: Testo / Lutron" />
                                </div>
                                <div>
                                    <label className="block text-[0.85rem] mb-[0.3rem] font-[700]">Modelo</label>
                                    <input
                                      type="text"
                                      value={formData.instrumento?.modelo || ''}
                                      onChange={(e) => handleInstrumentChange('modelo', e.target.value)}
                                      className="w-full px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-sm focus:border-amber-500"
                                      placeholder="Ej: 540 / LX-1108" />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="block text-[0.85rem] mb-[0.3rem] font-[700]">N° de Serie</label>
                                    <input
                                      type="text"
                                      value={formData.instrumento?.numeroSerie || ''}
                                      onChange={(e) => handleInstrumentChange('numeroSerie', e.target.value)}
                                      className="w-full px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-sm focus:border-amber-500"
                                      placeholder="S/N: 2049102" />
                                </div>
                                <div>
                                    <label className="block text-[0.85rem] mb-[0.3rem] font-[700]">Fecha Calibración</label>
                                    <input
                                      type="date"
                                      value={formData.instrumento?.fechaCalibracion || ''}
                                      onChange={(e) => handleInstrumentChange('fechaCalibracion', e.target.value)}
                                      className="w-full px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-sm focus:border-amber-500" />
                                </div>
                            </div>

                            {results.calibracionVencida && (
                              <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-2">
                                <TriangleAlert size={16} className="shrink-0" />
                                <span>Certificado de calibración con más de 24 meses de antigüedad. Exigido por Res. SRT 84/12 patrón INTI/SAC.</span>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-[0.8rem] mb-[0.2rem] font-[600]">Largo (m)</label>
                                    <input
                                      type="number"
                                      value={formData.largoLocalM}
                                      onChange={(e) => handleDataChange('largoLocalM', e.target.value)}
                                      placeholder="Ej: 12"
                                      className="w-full px-2 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-xs text-center" />
                                </div>
                                <div>
                                    <label className="block text-[0.8rem] mb-[0.2rem] font-[600]">Ancho (m)</label>
                                    <input
                                      type="number"
                                      value={formData.anchoLocalM}
                                      onChange={(e) => handleDataChange('anchoLocalM', e.target.value)}
                                      placeholder="Ej: 8"
                                      className="w-full px-2 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-xs text-center" />
                                </div>
                                <div>
                                    <label className="block text-[0.8rem] mb-[0.2rem] font-[600]">H. Montaje (m)</label>
                                    <input
                                      type="number"
                                      value={formData.alturaMontajeM}
                                      onChange={(e) => handleDataChange('alturaMontajeM', e.target.value)}
                                      placeholder="Ej: 3.5"
                                      className="w-full px-2 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-xs text-center" />
                                </div>
                            </div>
                            {(() => {
                              const grid = calculateLightingGridMinimumPoints(
                                Number(formData.largoLocalM),
                                Number(formData.anchoLocalM),
                                Number(formData.alturaMontajeM)
                              );
                              if (!grid.valido) return null;
                              const actuales = formData.mediciones?.length || 0;
                              const cumplePuntos = actuales >= grid.minimoPuntosRequeridos;
                              return (
                                <div className={`mt-3 p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                                  cumplePuntos
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                                }`}>
                                  <span className="font-bold">
                                    IRAM-AADL J 20-06 · Índice de Local K = <strong>{grid.indiceLocalK}</strong> → Mínimo reglamentario: <strong>{grid.minimoPuntosRequeridos} puntos</strong>
                                  </span>
                                  <span className="font-extrabold">
                                    {cumplePuntos
                                      ? `✓ Grilla cumplida (${actuales}/${grid.minimoPuntosRequeridos})`
                                      : `⚠ Faltan ${grid.minimoPuntosRequeridos - actuales} puntos (${actuales}/${grid.minimoPuntosRequeridos})`}
                                  </span>
                                </div>
                              );
                            })()}
                        </div>

                        <h3 className="flex items-center gap-[0.5rem] mb-[1rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem] border-b border-slate-700/40 pb-[0.5rem]">
                            <Layout size={20} className="text-amber-500" /> Requerimiento Legal
                        </h3>

                        <div className="card p-[2rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border)] rounded-[20px]">
                            <div className="mb-6">
                                <label className="block text-[0.9rem] mb-[0.5rem] font-[700]">Tipo de Tarea Visual ({countryNorms.lighting.split(' ')[0]} / Res. 84/12)</label>
                                <input
                                  list="visualTasksList"
                                  value={formData.tipoTarea}
                                  onChange={(e) => handleDataChange('tipoTarea', e.target.value)}
                                  className="w-full px-4 py-3 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-base focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition-colors"
                                  placeholder="Seleccione o escriba el tipo de tarea..." />
                                <datalist id="visualTasksList">
                                    {visualTasks.map((t) =>
                                      <option key={t.id} value={t.label} />
                                    )}
                                </datalist>
                            </div>
                            <div className="flex items-center gap-[1rem] p-[1.2rem] bg-[rgba(59,_130,_246,_0.05)] rounded-[12px] border-[1px_solid_rgba(59,_130,_246,_0.2)]">
                                <Sun size={32} className="text-amber-500 shrink-0" />
                                <div className="flex-[1]">
                                    <p className="m-[0] text-[0.85rem] text-[var(--color-text-muted)] font-[700] uppercase mb-[0.3rem]">Iluminación Mínima Exigida (Emin)</p>
                                    <div className="flex items-center gap-[0.5rem]">
                                        <input
                                          type="number"
                                          value={formData.luxRequerido}
                                          onChange={(e) => handleDataChange('luxRequerido', e.target.value === '' ? '' : Number(e.target.value))}
                                          style={{ ...inputStyle }}
                                          min="0"
                                          className="w-[110px] text-[1.5rem] font-[900] text-amber-500 p-[0.5rem] bg-[var(--color-surface)]" />
                                        <span className="text-[1.2rem] font-[700] text-[var(--color-text)]">Lux</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* COLUMNA 2: MEDICIONES Y EVALUACIÓN RES. SRT 84/12 */}
                    <div>
                        <h3 className="flex items-center justify-between mb-[1rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem] border-b border-slate-700/40 pb-[0.5rem]">
                            <div className="flex items-center gap-[0.5rem]">
                                <Lightbulb size={20} className="text-amber-500" /> Puntos de Medición ({formData.mediciones.length})
                            </div>
                            <button onClick={addMedicion} className="btn-secondary m-[0] p-[0.4rem_0.8rem] text-[0.8rem] flex items-center gap-[0.3rem] cursor-pointer">
                                <Plus size={14} /> Añadir Punto
                            </button>
                        </h3>

                        <div className="card p-[1rem] mb-[1.5rem] bg-[var(--gradient-card)] border-[1px_solid_var(--glass-border)] rounded-[20px] overflow-hidden">
                            <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                                <table className="w-full border-collapse text-xs min-w-[500px]">
                                    <thead className="sticky top-0 bg-slate-900/90 backdrop-blur-sm z-10">
                                        <tr className="border-b border-slate-700 text-slate-400 font-extrabold text-left">
                                            <th className="p-2 w-12 text-center">Pto</th>
                                            <th className="p-2">Ubicación / Puesto</th>
                                            <th className="p-2 w-24 text-center">H. Plano</th>
                                            <th className="p-2 w-28 text-center">Fuente</th>
                                            <th className="p-2 w-24 text-center">Lux Medido</th>
                                            <th className="p-2 w-16 text-center">Estado</th>
                                            <th className="p-2 w-12 text-center"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-800">
                                        {formData.mediciones.map((med: any, index: number) => {
                                          const val = parseFloat(med.luxMedido) || 0;
                                          const isConforme = val >= formData.luxRequerido;
                                          return (
                                            <tr key={med.id} className="hover:bg-slate-800/40 transition-colors">
                                                <td className="p-2 text-center">
                                                    <input
                                                      type="text"
                                                      value={med.codigoPunto || `P${index + 1}`}
                                                      onChange={(e) => updateMedicion(index, 'codigoPunto', e.target.value)}
                                                      className="w-10 text-center font-bold px-1 py-1 rounded bg-slate-800 border border-slate-700 text-amber-400 text-xs" />
                                                </td>
                                                <td className="p-2">
                                                    <input
                                                      type="text"
                                                      value={med.ubicacion}
                                                      onChange={(e) => updateMedicion(index, 'ubicacion', e.target.value)}
                                                      placeholder={`Puesto ${index + 1}`}
                                                      className="w-full px-2 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-xs" />
                                                </td>
                                                <td className="p-2 text-center">
                                                    <input
                                                      type="number"
                                                      step="0.05"
                                                      value={med.alturaPlanoTrabajoM ?? 0.8}
                                                      onChange={(e) => updateMedicion(index, 'alturaPlanoTrabajoM', e.target.value)}
                                                      className="w-16 text-center px-1 py-1 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-xs" />
                                                </td>
                                                <td className="p-2 text-center">
                                                    <select
                                                      value={med.tipoIluminacion || 'Artificial'}
                                                      onChange={(e) => updateMedicion(index, 'tipoIluminacion', e.target.value)}
                                                      className="w-24 px-1.5 py-1 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 text-xs">
                                                        <option value="Artificial">Artificial</option>
                                                        <option value="Natural">Natural</option>
                                                        <option value="Mixta">Mixta</option>
                                                    </select>
                                                </td>
                                                <td className="p-2 text-center">
                                                    <input
                                                      type="number"
                                                      value={med.luxMedido}
                                                      onChange={(e) => updateMedicion(index, 'luxMedido', e.target.value)}
                                                      placeholder="0"
                                                      min="0"
                                                      className="w-20 text-center font-black px-2 py-1 rounded-lg border border-slate-700 bg-slate-900 text-amber-400 text-xs" />
                                                </td>
                                                <td className="p-2 text-center">
                                                    {val > 0 ? (
                                                      isConforme ? (
                                                        <span className="text-[10px] font-black text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">APTO</span>
                                                      ) : (
                                                        <span className="text-[10px] font-black text-red-400 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">DEFIC.</span>
                                                      )
                                                    ) : (
                                                      <span className="text-[10px] text-slate-500">-</span>
                                                    )}
                                                </td>
                                                <td className="p-2 text-center">
                                                    <button
                                                      onClick={() => removeMedicion(index)}
                                                      className="text-red-400 hover:text-red-300 p-1 rounded hover:bg-red-500/10 transition-colors">
                                                        <Trash2 size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                          );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Caja de Evaluación y Uniformidad Res. SRT 84/12 */}
                        <h3 className="flex items-center gap-[0.5rem] mb-[1rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem] border-b border-slate-700/40 pb-[0.5rem]">
                            <Calculator size={20} className="text-amber-500" /> Evaluación Res. SRT 84/12
                        </h3>

                        <div className="grid gap-3">
                            <div className="card p-5" style={{
                              border: results.cumplePromedio ? '2px solid #10b981' : results.dictamenGeneral === 'OBSERVADO (UNIFORMIDAD)' ? '2px solid #f59e0b' : '2px solid #ef4444',
                              background: results.cumplePromedio ? 'rgba(16, 185, 129, 0.05)' : results.dictamenGeneral === 'OBSERVADO (UNIFORMIDAD)' ? 'rgba(245, 158, 11, 0.05)' : 'rgba(239, 68, 68, 0.05)'
                            }}>
                                <div className="flex justify-between items-center mb-4">
                                    <div>
                                        <p className="m-0 text-xs text-slate-400 font-bold uppercase tracking-wider">Iluminancia Media (Emed)</p>
                                        <p style={{
                                          color: results.cumplePromedio ? '#10b981' : results.dictamenGeneral === 'OBSERVADO (UNIFORMIDAD)' ? '#f59e0b' : '#ef4444'
                                        }} className="m-0 text-3xl font-black">{results.promedioLux} <span className="text-sm font-bold">Lux</span></p>
                                    </div>
                                    <div className="text-white px-3 py-1.5 rounded-full font-black text-xs shadow-md" style={{
                                      background: results.cumplePromedio ? '#10b981' : results.dictamenGeneral === 'OBSERVADO (UNIFORMIDAD)' ? '#f59e0b' : '#ef4444'
                                    }}>
                                        {results.dictamenGeneral}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-900/60 p-3 rounded-xl border border-slate-700/50 mb-3">
                                    <div>
                                        <span className="text-slate-400 block font-semibold">Emin / Emax:</span>
                                        <span className="font-extrabold text-slate-200">{results.minLux} Lux / {results.maxLux} Lux</span>
                                    </div>
                                    <div>
                                        <span className="text-slate-400 block font-semibold">Uniformidad U (Emin/Emed):</span>
                                        <span className={`font-black ${results.uniformidadConforme ? 'text-emerald-400' : 'text-amber-400'}`}>
                                          U = {results.factorUniformidad} ({results.uniformidadConforme ? '≥ 0.50 OK' : '< 0.50 No Conforme'})
                                        </span>
                                    </div>
                                </div>

                                <div className="text-xs space-y-1">
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">Requerido por Dec. 351/79:</span>
                                        <span className="font-bold text-slate-200">{formData.luxRequerido} Lux</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">Puntos Conformes:</span>
                                        <span className="font-extrabold text-emerald-400">{results.puntosCumplen} de {formData.mediciones.length}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">Puntos Deficientes:</span>
                                        <span style={{ color: results.puntosNoCumplen > 0 ? '#ef4444' : '#94a3b8' }} className="font-extrabold">{results.puntosNoCumplen}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* SECCIÓN DE CONCLUSIÓN */}
                <div className="p-8 shadow-sm border-2 border-slate-200 rounded-2xl mb-8 mt-10 block clear-[both] bg-[var(--color-surface)]">
                    <div className="flex justify-between items-center mb-[1.5rem]">
                        <h3 className="m-[0] flex items-center gap-[0.7rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.1rem]">
                            <FileText size={22} className="text-amber-500" /> Conclusión Profesional
                        </h3>
                        <button
                          className="p-[0.6rem_1rem] bg-[linear-gradient(135deg,_#a855f7,_#ec4899)] text-[white] border-none rounded-[12px] font-[800] text-[0.75rem] flex items-center gap-[0.4rem] outline-[none]"
                          onClick={handleGenerateConclusion}
                          disabled={isGeneratingConclusion}
                          style={{ cursor: isGeneratingConclusion ? 'wait' : 'pointer' }}>
                            {isGeneratingConclusion ? <Loader2 size={16} className="animate-spin" /> : null}
                            {isGeneratingConclusion ? 'REDACTANDO...' : 'REDACTAR CON IA'}
                        </button>
                    </div>

                    <textarea
                      value={formData.conclusion || ''}
                      onChange={(e) => handleDataChange('conclusion', e.target.value)}
                      style={{ ...inputStyle }} className="min-h-[160px] resize-[vertical]"
                      placeholder="Escriba la conclusión del estudio o use el botón de IA para generarla..." />
                </div>

                {/* SECCIÓN DE DATOS OBTENIDOS POR */}
                <div className="card animate-fade-in mt-[2.5rem] bg-[rgba(var(--color-surface-rgb),_0.3)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)] p-[2.5rem] shadow-sm clear-[both]">
                    <h3 className="mt-[0] mb-[2rem] flex items-center gap-[0.7rem] text-amber-500 dark:text-amber-400 font-extrabold text-[1.25rem] uppercase tracking-wider">
                        <ShieldCheck size={22} className="text-amber-500" /> Firmas y Validación
                    </h3>
                    {/* Custom visual switches */}
                    <div className="no-print mb-8 p-6 bg-[rgba(30,_41,_59,_0.2)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)] w-[100%] flex flex-col gap-[1.25rem] justify-center items-center">
                        <div className="text-[var(--color-text)] font-[800] text-[0.85rem] uppercase tracking-wider">INCLUIR FIRMAS EN EL DOCUMENTO:</div>
                        <div className="flex gap-[1rem] flex-wrap justify-center">
                            {[
                              { id: 'operator', label: 'Operador / Responsable' },
                              { id: 'supervisor', label: 'Supervisor' },
                              { id: 'professional', label: 'Profesional' }
                            ].map((sig) => {
                              const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                              return (
                                <label
                                  key={sig.id}
                                  className="flex items-center gap-2 cursor-pointer select-none p-[0.6rem_1.25rem] rounded-[99px] transition-[all_0.3s] font-[600] text-[0.875rem] border-[2px_solid_transparent]"
                                  style={{
                                    borderColor: isChecked ? '#3b82f6' : 'var(--color-border)',
                                    background: isChecked ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                                    color: isChecked ? '#3b82f6' : 'var(--color-text-muted)'
                                  }}>
                                  <div className="relative flex items-center justify-center">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={(e) => setShowSignatures((s) => ({ ...s, [sig.id]: e.target.checked }))}
                                      className="absolute opacity-0 w-0 h-0"
                                    />
                                    <div className={`flex items-center justify-center w-[1.25rem] h-[1.25rem] rounded-[50%] border-[2px_solid_transparent] transition-[all_0.3s] ${
                                      isChecked 
                                        ? 'border-[#3b82f6] bg-[#3b82f6]' 
                                        : 'border-[#cbd5e1]'
                                    }`}>
                                      <Check size={12} strokeWidth={3} className={`transition-[all_0.3s] ${
                                        isChecked ? 'text-[#fff] scale-100' : 'text-[transparent] scale-50'
                                      }`} />
                                    </div>
                                  </div>
                                  <span className="font-[800]">{sig.label}</span>
                                </label>
                              );
                            })}
                        </div>
                    </div>
                    {/* Interactive Signature Drawing Pads */}
                    <div className="no-print mt-8 pt-8 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-2 gap-8">
                        {showSignatures.operator &&
                          <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                            <SignatureCanvas
                              onSave={(sig) => setFormData((prev) => ({ ...prev, operatorSignature: sig || '' }))}
                              initialImage={formData.operatorSignature}
                              label="Firma del Operador / Responsable" />
                          </div>
                        }
                        
                        {showSignatures.supervisor &&
                          <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                            <SignatureCanvas
                              onSave={(sig) => setFormData((prev) => ({ ...prev, supervisorSignature: sig || '' }))}
                              initialImage={formData.supervisorSignature}
                              label="Firma del Supervisor" />
                          </div>
                        }
                    </div>
                </div>
            </main>

            {/* Documento A4 offscreen para impresión aislada y Compartir PDF desde el formulario */}
            <div className="ats-pdf-offscreen" aria-hidden="true">
              <LightingPdfGenerator data={currentFormReportData} customId="lighting-form-print" />
            </div>
        </div>);

}