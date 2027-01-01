import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Calculator, Info, RefreshCw, Printer, Search, Settings2, CheckCircle2, 
  TriangleAlert, Share2, Save, ArrowLeft, ThermometerSun, Pencil, MapPin, 
  Trash2, QrCode, Plus, Download, Building2, Wrench, Shirt, Wind, Droplets,
  ShieldAlert, Clock, AlertCircle, Eye, Copy, XCircle, FileText
} from 'lucide-react';
import AnimatedPage from '../components/AnimatedPage';
import ShareModal from '../components/ShareModal';
import ThermalStressPdfGenerator from '../components/ThermalStressPdfGenerator';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import { DataTable } from '../components/DataTable';
import QRModal from '../components/QRModal';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import ModuleHeader from '../components/ModuleHeader';
import { usePaywall } from '../hooks/usePaywall';
import AdBanner from '../components/AdBanner';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import ThermalStressRegimenCalculator from '../components/ThermalStressRegimenCalculator';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  validateThermalProtocolInput,
  summarizeThermalHistory,
  cloneThermalRecordForRemeasure,
  buildThermalCapaPayload,
  formatThermalCsv,
  isThermalNonCompliant,
  formatThermalArgDate,
  buildThermalPdfFileName,
} from '../utils/thermalHelpers';
import { 
  CLOTHING_CAV_OPTIONS, 
  evaluateFullThermalStressProtocol, 
  evaluateColdStressWindChill 
} from '../utils/srtProtocols';
import type { 
  MetabolicWorkload, 
  WorkRestCycle, 
  ThermalAssessmentProtocol,
  ThermalEvaluationMetrics
} from '../types/thermal';

const METABOLIC_PREFS: { id: MetabolicWorkload; label: string; watts: number; kcal: number }[] = [
  { id: 'liviano', label: 'Liviano (≤ 200 W / ≤ 172 kcal/h) — Sentado, trabajo fino en banco', watts: 175, kcal: 150 },
  { id: 'moderado', label: 'Moderado (200–350 W / 172–300 kcal/h) — De pie, caminar con carga ligera', watts: 275, kcal: 235 },
  { id: 'pesado', label: 'Pesado (350–500 W / 300–430 kcal/h) — Trabajo intenso, pico y pala', watts: 400, kcal: 345 },
  { id: 'muy_pesado', label: 'Muy Pesado (> 500 W / > 430 kcal/h) — Actividad física extrema', watts: 550, kcal: 470 }
];

export default function ThermalStress(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { syncCollection, syncing, syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const [currentEditItem, setCurrentEditItem] = useState(location.state?.editData || null);

  useDocumentTitle(currentEditItem ? 'Editar Protocolo de Estrés Térmico' : 'Protocolo Oficial Estrés Térmico — Res. 295/03 & SRT 30/23');

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);
  const [isFormVisible, setIsFormVisible] = useState(!!currentEditItem);
  const [selectedForPrint, setSelectedForPrint] = useState<any>(null);
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const [history, setHistory] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);

  useEffect(() => {
    const loadHistory = () => {
      try {
        const h = JSON.parse(localStorage.getItem('thermal_history') || '[]');
        setHistory(h.sort((a: any, b: any) => (new Date(b.fecha || b.date) as any) - (new Date(a.fecha || a.date) as any)));
      } catch (err) {
        console.error('[ThermalStress] Error loading history:', err);
      }
    };
    loadHistory();
    window.addEventListener('storage', loadHistory);
    return () => window.removeEventListener('storage', loadHistory);
  }, [syncing, syncPulse]);

  const confirmDelete = () => {
    const updated = history.filter((item) => item.id !== deleteTarget);
    setHistory(updated);
    localStorage.setItem('thermal_history', JSON.stringify(updated));
    syncCollection('thermal_history', updated);
    setDeleteTarget(null);
    toast.success('Evaluación eliminada correctamente.');
  };

  // Carga de metadatos de empresa (sin valores ficticios ni datos personales del profesional)
  const getInitialCompanyDefaults = () => {
    try {
      const savedCompany = localStorage.getItem('companyData');
      const comp = savedCompany ? JSON.parse(savedCompany) : {};
      const hasActive = Boolean(activeCompany && activeCompany.id !== 'all');
      return {
        cuit: (hasActive ? activeCompany?.cuit : '') || comp.cuit || '',
        razonSocial: (hasActive ? activeCompany?.name : '') || comp.name || comp.razonSocial || '',
        direccion: (hasActive ? activeCompany?.address : '') || comp.address || '',
        localidad: comp.city || '',
        art: (hasActive ? activeCompany?.art : '') || comp.art || '',
        establecimiento: (hasActive ? activeCompany?.establishment : '') || comp.branch || ''
      };
    } catch {
      return { cuit: '', razonSocial: '', direccion: '', localidad: '', art: '', establecimiento: '' };
    }
  };

  const initialDefaults = getInitialCompanyDefaults();

  const combineInstrumentLabel = (marca?: string, modelo?: string) => {
    const m1 = String(marca || '').trim();
    const m2 = String(modelo || '').trim();
    if (m1 && m2) return m2.toLowerCase().includes(m1.toLowerCase()) ? m2 : `${m1} - ${m2}`;
    return m1 || m2 || '';
  };

  const [formData, setFormData] = useState<any>(() => {
    if (currentEditItem) {
      return {
        ...currentEditItem,
        cuit: currentEditItem.cuit || currentEditItem.empresaCuit || initialDefaults.cuit,
        razonSocial: currentEditItem.razonSocial || currentEditItem.empresa || initialDefaults.razonSocial,
        direccion: currentEditItem.direccion || initialDefaults.direccion,
        localidad: currentEditItem.localidad || initialDefaults.localidad,
        art: currentEditItem.art || initialDefaults.art,
        establecimiento: currentEditItem.establecimiento || initialDefaults.establecimiento,

        instMarca: '',
        instModelo: combineInstrumentLabel(
          currentEditItem.instrumento?.marca ?? currentEditItem.instMarca,
          currentEditItem.instrumento?.modelo ?? currentEditItem.instModelo
        ),
        instSerie: currentEditItem.instrumento?.numeroSerie || currentEditItem.instSerie || '',
        fechaCalibracion: currentEditItem.instrumento?.fechaCalibracionLaboratorio || currentEditItem.fechaCalibracion || '',
        verifPre: currentEditItem.instrumento?.verificacionInSituPre ?? currentEditItem.verifPre ?? '',
        verifPost: currentEditItem.instrumento?.verificacionInSituPost ?? currentEditItem.verifPost ?? '',
        viento: currentEditItem.ambiental?.velocidadViento !== undefined && currentEditItem.ambiental?.velocidadViento !== null
          ? String(currentEditItem.ambiental.velocidadViento)
          : String(currentEditItem.viento ?? ''),

        cantTrabajadores: currentEditItem.trabajador?.cantTrabajadoresExpuestos || currentEditItem.cantTrabajadores || 1,
        indumentariaId: currentEditItem.trabajador?.indumentariaId || currentEditItem.indumentariaId || 'standard',
        cav: currentEditItem.trabajador?.cav ?? currentEditItem.cav ?? 0,

        evaluarFrio: currentEditItem.frio?.evaluarFrio ?? currentEditItem.evaluarFrio ?? false,
        tempAireSeco: currentEditItem.frio?.temperaturaAireSeco ?? currentEditItem.tempAireSeco ?? '',
        velocidadVientoKmH: currentEditItem.frio?.velocidadVientoKmH ?? currentEditItem.velocidadVientoKmH ?? '',

        operatorSignature: currentEditItem.operatorSignature || '',
        supervisorSignature: currentEditItem.supervisorSignature || currentEditItem.signature || '',
        signature: currentEditItem.signature || currentEditItem.supervisorSignature || '',
        showSignatures: currentEditItem.showSignatures || { operator: true, professional: true, supervisor: true }
      };
    }

    return {
      cuit: initialDefaults.cuit,
      razonSocial: initialDefaults.razonSocial,
      direccion: initialDefaults.direccion,
      localidad: initialDefaults.localidad,
      art: initialDefaults.art,
      establecimiento: initialDefaults.establecimiento,

      puesto: '',
      sector: '',
      tarea: '',
      fecha: new Date().toISOString().split('T')[0],
      cantTrabajadores: 1,

      // Instrumental (sin equipos ficticios precargados)
      instMarca: '',
      instModelo: '',
      instSerie: '',
      fechaCalibracion: '',
      verifPre: '',
      verifPost: '',

      // Mediciones ambientales
      cargaSolar: false,
      tbh: '',
      tg: '',
      tbs: '',
      viento: '',

      // Condiciones del trabajador
      aptaMedica: true,
      aclimatado: true,
      ritmo: 'moderado' as MetabolicWorkload,
      ciclo: 'continuo' as WorkRestCycle,
      indumentariaId: 'standard',
      cav: 0.0,

      // Estrés por Frío opcional
      evaluarFrio: false,
      tempAireSeco: '',
      velocidadVientoKmH: '',

      // Firmas
      operatorSignature: '',
      supervisorSignature: '',
      signature: '',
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

  useEffect(() => {
    window.scrollTo(0, 0);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);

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
          name: data.fullName || data.name || '',
          license: data.matricula || data.license || '',
          signature: signature,
          stamp: stamp
        });
      } catch (e) {}
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [shareItem, setShareItem] = useState<any>(null);

  const handleInput = (field: string, value: any) => {
    setFormData((p: any) => {
      const updated = { ...p, [field]: value };
      if (field === 'indumentariaId') {
        const cloth = CLOTHING_CAV_OPTIONS.find(c => c.id === value);
        if (cloth) updated.cav = cloth.cav;
      }
      return updated;
    });
  };

  // Autocompletar datos de empresa si el usuario cambia la empresa activa en un protocolo nuevo
  useEffect(() => {
    if (!currentEditItem && activeCompany && activeCompany.id !== 'all') {
      setFormData((prev: any) => ({
        ...prev,
        razonSocial: activeCompany.name || prev.razonSocial,
        cuit: activeCompany.cuit || prev.cuit,
        direccion: activeCompany.address || prev.direccion,
        art: activeCompany.art || prev.art,
        establecimiento: activeCompany.establishment || prev.establecimiento,
      }));
    }
  }, [activeCompany, currentEditItem]);

  // Motor de cálculo unificado oficial Res. 295/03 y Res. SRT 30/2023
  const [evalResult, setEvalResult] = useState<ThermalEvaluationMetrics>(() => {
    return evaluateFullThermalStressProtocol({
      fecha: formData.fecha,
      ambiental: {
        tbh: parseFloat(formData.tbh) || 0,
        tg: parseFloat(formData.tg) || 0,
        tbs: formData.cargaSolar ? (parseFloat(formData.tbs) || 0) : undefined,
        cargaSolar: formData.cargaSolar,
        velocidadViento: formData.viento !== '' && formData.viento !== undefined ? parseFloat(formData.viento) : undefined
      },
      trabajador: {
        puesto: formData.puesto,
        sector: formData.sector,
        tarea: formData.tarea,
        ritmo: formData.ritmo,
        ciclo: formData.ciclo,
        indumentariaId: formData.indumentariaId,
        cav: parseFloat(formData.cav) || 0,
        aclimatado: formData.aclimatado,
        aptaMedica: formData.aptaMedica
      },
      instrumento: {
        marca: formData.instMarca,
        modelo: formData.instModelo,
        numeroSerie: formData.instSerie,
        fechaCalibracionLaboratorio: formData.fechaCalibracion
      }
    });
  });

  useEffect(() => {
    const res = evaluateFullThermalStressProtocol({
      fecha: formData.fecha,
      ambiental: {
        tbh: parseFloat(formData.tbh) || 0,
        tg: parseFloat(formData.tg) || 0,
        tbs: formData.cargaSolar ? (parseFloat(formData.tbs) || 0) : undefined,
        cargaSolar: formData.cargaSolar,
        velocidadViento: formData.viento !== '' && formData.viento !== undefined ? parseFloat(formData.viento) : undefined
      },
      trabajador: {
        puesto: formData.puesto,
        sector: formData.sector,
        tarea: formData.tarea,
        ritmo: formData.ritmo,
        ciclo: formData.ciclo,
        indumentariaId: formData.indumentariaId,
        cav: parseFloat(formData.cav) || 0,
        aclimatado: formData.aclimatado,
        aptaMedica: formData.aptaMedica
      },
      instrumento: {
        marca: formData.instMarca,
        modelo: formData.instModelo,
        numeroSerie: formData.instSerie,
        fechaCalibracionLaboratorio: formData.fechaCalibracion
      }
    });
    setEvalResult(res);
  }, [
    formData.fecha, formData.tbh, formData.tg, formData.tbs, formData.cargaSolar, formData.viento,
    formData.ritmo, formData.ciclo, formData.indumentariaId, formData.cav,
    formData.aclimatado, formData.aptaMedica, formData.fechaCalibracion
  ]);

  const doSave = () => {
    const validation = validateThermalProtocolInput({
      razonSocial: formData.razonSocial,
      puesto: formData.puesto,
      instMarca: formData.instMarca,
      instModelo: formData.instModelo,
      tbh: formData.tbh,
      tg: formData.tg,
      tbs: formData.tbs,
      cargaSolar: formData.cargaSolar,
      verifPre: formData.verifPre,
      verifPost: formData.verifPost,
      fechaCalibracion: formData.fechaCalibracion,
      fecha: formData.fecha,
    });
    if (!validation.valid) {
      toast.error(validation.errors[0]);
      return;
    }
    if (validation.warnings.length > 0) {
      toast(validation.warnings[0], { icon: '⚠️', duration: 5000 });
    }

    let coldData = undefined;
    if (formData.evaluarFrio && formData.tempAireSeco !== '') {
      coldData = evaluateColdStressWindChill(
        parseFloat(formData.tempAireSeco) || 0,
        parseFloat(formData.velocidadVientoKmH) || 0
      );
    }

    const parsedPre = formData.verifPre !== '' && formData.verifPre !== null && formData.verifPre !== undefined
      ? parseFloat(formData.verifPre)
      : undefined;
    const parsedPost = formData.verifPost !== '' && formData.verifPost !== null && formData.verifPost !== undefined
      ? parseFloat(formData.verifPost)
      : undefined;
    const parsedViento = formData.viento !== '' && formData.viento !== null && formData.viento !== undefined
      ? parseFloat(formData.viento)
      : undefined;

    const report: ThermalAssessmentProtocol & Record<string, any> = {
      id: currentEditItem?.id || Date.now(),
      fecha: formData.fecha,
      normativa: 'Res. MTEySS 295/03 & Res. SRT 30/2023',
      cuit: formData.cuit,
      razonSocial: formData.razonSocial,
      direccion: formData.direccion,
      localidad: formData.localidad,
      art: formData.art,
      establecimiento: formData.establecimiento,

      instrumento: {
        marca: formData.instMarca,
        modelo: formData.instModelo,
        numeroSerie: formData.instSerie,
        fechaCalibracionLaboratorio: formData.fechaCalibracion,
        verificacionInSituPre: Number.isFinite(parsedPre as number) ? parsedPre : undefined,
        verificacionInSituPost: Number.isFinite(parsedPost as number) ? parsedPost : undefined,
        derivaCalibracionInSitu:
          Number.isFinite(parsedPre as number) && Number.isFinite(parsedPost as number)
            ? Number(Math.abs((parsedPost as number) - (parsedPre as number)).toFixed(2))
            : undefined
      },

      ambiental: {
        tbh: parseFloat(formData.tbh) || 0,
        tg: parseFloat(formData.tg) || 0,
        tbs: formData.cargaSolar ? (parseFloat(formData.tbs) || 0) : undefined,
        cargaSolar: formData.cargaSolar,
        velocidadViento: Number.isFinite(parsedViento as number) ? parsedViento : undefined
      },

      trabajador: {
        puesto: formData.puesto,
        sector: formData.sector,
        tarea: formData.tarea,
        ritmo: formData.ritmo,
        ciclo: formData.ciclo,
        indumentariaId: formData.indumentariaId,
        cav: parseFloat(formData.cav) || 0,
        aclimatado: formData.aclimatado,
        aptaMedica: formData.aptaMedica,
        cantTrabajadoresExpuestos: parseInt(formData.cantTrabajadores) || 1
      },

      frio: coldData,
      metricas: evalResult,

      // Compatibilidad con registros legados
      puesto: formData.puesto,
      sector: formData.sector,
      tarea: formData.tarea,
      tbh: formData.tbh,
      tg: formData.tg,
      tbs: formData.tbs,
      cargaSolar: formData.cargaSolar,
      viento: formData.viento,
      ritmo: formData.ritmo,
      ciclo: formData.ciclo,
      cav: formData.cav,
      aclimatado: formData.aclimatado,
      aptaMedica: formData.aptaMedica,
      resultados: {
        tgbh: evalResult.tgbhEfectivo,
        vle: evalResult.vlePermisible,
        vla: evalResult.vlaAccion,
        limite: evalResult.vlePermisible,
        admisible: !evalResult.limiteExcedido,
        enVLA: evalResult.nivelAccionAlcanzado
      },

      evaluador: currentUser?.displayName || professional.name || 'Profesional HSE',
      professionalName: professional.name,
      professionalLicense: professional.license,
      professionalSignature: formData.professionalSignature || professional.signature,
      professionalStamp: formData.professionalStamp || professional.stamp,
      operatorSignature: formData.operatorSignature || null,
      supervisorSignature: formData.supervisorSignature || formData.signature || null,
      showSignatures: formData.showSignatures
    };

    let historyList = [];
    try {
      const savedHistory = localStorage.getItem('thermal_history');
      if (savedHistory) historyList = JSON.parse(savedHistory);
    } catch (e) {
      console.error('[ThermalStress] Error reading thermal_history:', e);
    }

    if (currentEditItem) {
      historyList = historyList.map((item: any) => item.id === currentEditItem.id ? report : item);
    } else {
      historyList.unshift(report);
    }

    localStorage.setItem('thermal_history', JSON.stringify(historyList));
    syncCollection('thermal_history', historyList);
    setHistory(historyList);

    toast.success(currentEditItem ? 'Protocolo térmico actualizado.' : 'Medición guardada en el historial oficial.');
    setIsFormVisible(false);
    window.scrollTo(0, 0);
  };

  const buildDraftReportForPreview = () => {
    const parsedPre = formData.verifPre !== '' && formData.verifPre !== null && formData.verifPre !== undefined
      ? parseFloat(formData.verifPre)
      : undefined;
    const parsedPost = formData.verifPost !== '' && formData.verifPost !== null && formData.verifPost !== undefined
      ? parseFloat(formData.verifPost)
      : undefined;
    const parsedViento = formData.viento !== '' && formData.viento !== null && formData.viento !== undefined
      ? parseFloat(formData.viento)
      : undefined;
    const coldData = formData.evaluarFrio && formData.tempAireSeco !== ''
      ? evaluateColdStressWindChill(
          parseFloat(formData.tempAireSeco) || 0,
          parseFloat(formData.velocidadVientoKmH) || 0
        )
      : undefined;

    return {
      id: currentEditItem?.id || Date.now(),
      fecha: formData.fecha,
      ...formData,
      frio: coldData,
      instrumento: {
        marca: formData.instMarca,
        modelo: formData.instModelo,
        numeroSerie: formData.instSerie,
        fechaCalibracionLaboratorio: formData.fechaCalibracion,
        verificacionInSituPre: Number.isFinite(parsedPre as number) ? parsedPre : undefined,
        verificacionInSituPost: Number.isFinite(parsedPost as number) ? parsedPost : undefined,
      },
      ambiental: {
        tbh: parseFloat(formData.tbh) || 0,
        tg: parseFloat(formData.tg) || 0,
        tbs: formData.cargaSolar ? (parseFloat(formData.tbs) || 0) : undefined,
        cargaSolar: formData.cargaSolar,
        velocidadViento: Number.isFinite(parsedViento as number) ? parsedViento : undefined,
      },
      trabajador: {
        puesto: formData.puesto,
        sector: formData.sector,
        tarea: formData.tarea,
        ritmo: formData.ritmo,
        ciclo: formData.ciclo,
        indumentariaId: formData.indumentariaId,
        cav: parseFloat(formData.cav) || 0,
        aclimatado: formData.aclimatado,
        aptaMedica: formData.aptaMedica,
        cantTrabajadoresExpuestos: parseInt(formData.cantTrabajadores) || 1,
      },
      metricas: evalResult,
      resultados: {
        tgbh: evalResult.tgbhEfectivo,
        vle: evalResult.vlePermisible,
        vla: evalResult.vlaAccion,
        limite: evalResult.vlePermisible,
        admisible: !evalResult.limiteExcedido,
        enVLA: evalResult.nivelAccionAlcanzado,
      },
      professionalName: professional.name,
      professionalLicense: professional.license,
      professionalSignature: formData.professionalSignature || professional.signature,
      professionalStamp: formData.professionalStamp || professional.stamp,
    };
  };

  const handlePreview = (itemToPreview?: any) => {
    setPreviewItem(itemToPreview || buildDraftReportForPreview());
  };

  const handlePrint = (itemToPrint?: any) => {
    const target = itemToPrint || buildDraftReportForPreview();
    setSelectedForPrint(target);
    requirePro(() => {
      setTimeout(() => {
        printElementAsDocument(
          'thermal-print-pdf',
          buildThermalPdfFileName(target),
          false
        );
      }, 150);
    });
  };

  const handleDownloadPreviewPdf = async (item: any) => {
    if (!item || isDownloadingPdf) return;
    requirePro(async () => {
      setIsDownloadingPdf(true);
      try {
        const fileName = `${buildThermalPdfFileName(item)}.pdf`;
        const blob = await generatePdfBlob('thermal-preview-pdf');
        if (!blob) {
          toast.error('No se pudo generar el PDF. Probá con Imprimir / PDF.');
          return;
        }
        await deliverPdfBlob(blob, fileName);
        toast.success('PDF descargado correctamente.');
      } catch (e) {
        console.error(e);
        toast.error('Error al descargar el PDF.');
      } finally {
        setIsDownloadingPdf(false);
      }
    });
  };

  const handleClone = (item: any) => {
    const cloned = cloneThermalRecordForRemeasure(item);
    setCurrentEditItem(null);
    setFormData(cloned);
    setIsFormVisible(true);
    window.scrollTo(0, 0);
    toast.success('Relevamiento clonado para nueva medición (fecha y firmas reiniciadas).');
  };

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildThermalCapaPayload(item, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('CAPA creada por desvío térmico en el gestor de acciones correctivas.');
  };

  const activeCompanyName = activeCompany?.name?.trim().toLowerCase() || '';
  const activeCompanyCuit = activeCompany?.cuit?.trim() || '';

  const filteredHistory = history.filter((item) => {
    if (!activeCompany) return true;
    const itemName = (item.razonSocial || item.empresa || item.companyName || '').toLowerCase();
    const itemCuit = (item.cuit || item.empresaCuit || '').trim();
    if (!itemName && !itemCuit) return true;
    if (activeCompanyCuit && itemCuit === activeCompanyCuit) return true;
    if (activeCompanyName && itemName.includes(activeCompanyName)) return true;
    return false;
  });

  const kpiSummary = summarizeThermalHistory(filteredHistory);

  const exportCsv = () => {
    if (!filteredHistory.length) {
      toast.error('No hay datos registrados para exportar.');
      return;
    }
    const csvContent = formatThermalCsv(filteredHistory);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Protocolo_Estres_Termico_SRT30_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Archivo CSV oficial exportado.');
  };

  const openNewProtocolForm = () => {
    const freshDefaults = getInitialCompanyDefaults();
    setCurrentEditItem(null);
    setFormData({
      cuit: freshDefaults.cuit,
      razonSocial: freshDefaults.razonSocial,
      direccion: freshDefaults.direccion,
      localidad: freshDefaults.localidad,
      art: freshDefaults.art,
      establecimiento: freshDefaults.establecimiento,
      puesto: '',
      sector: '',
      tarea: '',
      fecha: new Date().toISOString().split('T')[0],
      cantTrabajadores: 1,
      instMarca: '',
      instModelo: '',
      instSerie: '',
      fechaCalibracion: '',
      verifPre: '',
      verifPost: '',
      cargaSolar: false,
      tbh: '',
      tg: '',
      tbs: '',
      viento: '',
      aptaMedica: true,
      aclimatado: true,
      ritmo: 'moderado',
      ciclo: 'continuo',
      indumentariaId: 'standard',
      cav: 0.0,
      evaluarFrio: false,
      tempAireSeco: '',
      velocidadVientoKmH: '',
      operatorSignature: '',
      supervisorSignature: '',
      signature: '',
      showSignatures: { operator: true, professional: true, supervisor: true }
    });
    setIsFormVisible(true);
    window.scrollTo(0, 0);
  };

  const columns = [
    {
      header: 'Fecha',
      accessor: 'fecha',
      sortable: true,
      render: (item: any) => (
        <span className="font-mono text-xs font-semibold text-[var(--color-text-muted)] whitespace-nowrap">
          {formatThermalArgDate(item.fecha, 'S/F')}
        </span>
      )
    },
    {
      header: 'Puesto / Empresa',
      accessor: 'puesto',
      sortable: true,
      render: (item: any) => {
        const puesto = item.trabajador?.puesto || item.puesto || 'Puesto S/N';
        const emp = item.razonSocial || item.empresa || 'Empresa S/N';
        const cuit = item.cuit || item.empresaCuit || '';
        return (
          <div>
            <div className="font-bold text-[13px] text-[var(--color-text)] flex items-center gap-1.5">
              <ThermometerSun size={14} style={{ color: 'var(--color-text-muted)' }} />
              {puesto}
            </div>
            <div className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1">
              <span>{emp}</span>
              {cuit && <span className="font-mono opacity-80">({cuit})</span>}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Sector',
      accessor: 'sector',
      render: (item: any) => (
        <span className="flex items-center gap-1 text-[var(--color-text-muted)] text-xs">
          <MapPin size={13} className="shrink-0" />
          {item.trabajador?.sector || item.sector || 'N/A'}
        </span>
      )
    },
    {
      header: 'TGBH Efectivo',
      accessor: 'resultados',
      sortable: true,
      render: (item: any) => {
        const val = item.metricas?.tgbhEfectivo ?? item.resultados?.tgbh ?? '--';
        const cav = item.trabajador?.cav ?? item.cav ?? 0;
        return (
          <div className="flex items-center gap-1.5">
            <span
              className="px-2 py-0.5 rounded font-mono font-bold text-xs"
              style={{
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text)'
              }}
            >
              {val}°C
            </span>
            {cav > 0 && (
              <span
                className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded"
                style={{
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  color: 'var(--color-text-muted)'
                }}
              >
                +{cav}°C
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Dictamen Oficial',
      accessor: 'id',
      render: (item: any) => {
        const dictamen = item.metricas?.dictamenGeneral || (
          item.resultados?.admisible ? 'CONFORME' : item.resultados?.enVLA ? 'ZONA DE ACCIÓN' : 'SUPERA LMPE'
        );
        const isOk = dictamen.includes('CONFORME');
        const isVla = dictamen.includes('ACCIÓN') || dictamen.includes('VLA');
        const isCrit = dictamen.includes('CRÍTICO') || dictamen.includes('SUSPENDIDO');

        const badgeStyle = isCrit || (!isOk && !isVla)
          ? { bg: 'rgba(220, 38, 38, 0.1)', color: '#DC2626', border: '1px solid rgba(220, 38, 38, 0.3)' }
          : isVla
          ? { bg: 'rgba(245, 158, 11, 0.12)', color: '#D97706', border: '1px solid rgba(245, 158, 11, 0.35)' }
          : { bg: 'rgba(22, 163, 74, 0.1)', color: '#16A34A', border: '1px solid rgba(22, 163, 74, 0.3)' };

        return (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase"
            style={{ background: badgeStyle.bg, color: badgeStyle.color, border: badgeStyle.border }}
          >
            {isOk ? <CheckCircle2 size={12} /> : <TriangleAlert size={12} />}
            {dictamen}
          </span>
        );
      }
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => (
        <div className="flex items-center gap-1 flex-nowrap">
          <button
            type="button"
            onClick={() => handlePreview(item)}
            title="Vista Previa A4 / Descargar PDF"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Eye size={14} />
          </button>
          <button
            type="button"
            onClick={() => handlePrint(item)}
            title="Imprimir / PDF Oficial"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Printer size={14} />
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentEditItem(item);
              setFormData({
                ...item,
                cuit: item.cuit || item.empresaCuit || '',
                razonSocial: item.razonSocial || item.empresa || '',
                direccion: item.direccion || '',
                localidad: item.localidad || '',
                art: item.art || '',
                establecimiento: item.establecimiento || '',
                instMarca: '',
                instModelo: combineInstrumentLabel(
                  item.instrumento?.marca ?? item.instMarca,
                  item.instrumento?.modelo ?? item.instModelo
                ),
                instSerie: item.instrumento?.numeroSerie || item.instSerie || '',
                fechaCalibracion: item.instrumento?.fechaCalibracionLaboratorio || item.fechaCalibracion || '',
                verifPre: item.instrumento?.verificacionInSituPre ?? item.verifPre ?? '',
                verifPost: item.instrumento?.verificacionInSituPost ?? item.verifPost ?? '',
                tbh: item.ambiental?.tbh ?? item.tbh ?? '',
                tg: item.ambiental?.tg ?? item.tg ?? '',
                tbs: item.ambiental?.tbs ?? item.tbs ?? '',
                cargaSolar: item.ambiental?.cargaSolar ?? item.cargaSolar ?? false,
                viento: item.ambiental?.velocidadViento !== undefined && item.ambiental?.velocidadViento !== null
                  ? String(item.ambiental.velocidadViento)
                  : String(item.viento ?? ''),
                puesto: item.trabajador?.puesto || item.puesto || '',
                sector: item.trabajador?.sector || item.sector || '',
                tarea: item.trabajador?.tarea || item.tarea || '',
                ritmo: item.trabajador?.ritmo || item.ritmo || 'moderado',
                ciclo: item.trabajador?.ciclo || item.ciclo || 'continuo',
                indumentariaId: item.trabajador?.indumentariaId || item.indumentariaId || 'standard',
                cav: item.trabajador?.cav ?? item.cav ?? 0,
                aclimatado: item.trabajador?.aclimatado ?? item.aclimatado ?? true,
                aptaMedica: item.trabajador?.aptaMedica ?? item.aptaMedica ?? true,
                cantTrabajadores: item.trabajador?.cantTrabajadoresExpuestos || item.cantTrabajadores || 1,
                evaluarFrio: item.frio?.evaluarFrio ?? item.evaluarFrio ?? false,
                tempAireSeco: item.frio?.temperaturaAireSeco ?? item.tempAireSeco ?? '',
                velocidadVientoKmH: item.frio?.velocidadVientoKmH ?? item.velocidadVientoKmH ?? '',
                operatorSignature: item.operatorSignature || '',
                supervisorSignature: item.supervisorSignature || item.signature || '',
                signature: item.signature || item.supervisorSignature || '',
                showSignatures: item.showSignatures || { operator: true, professional: true, supervisor: true }
              });
              setIsFormVisible(true);
              window.scrollTo(0, 0);
            }}
            title="Editar Protocolo"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => handleClone(item)}
            title="Clonar para nueva medición"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Copy size={14} />
          </button>
          {isThermalNonCompliant(item) && (
            <button
              type="button"
              onClick={() => handleCreateCapa(item)}
              title="Crear CAPA por desvío térmico"
              style={{
                padding: '5px',
                minHeight: 'unset',
                background: 'rgba(220, 38, 38, 0.08)',
                color: '#DC2626',
                border: '1px solid rgba(220, 38, 38, 0.3)',
                borderRadius: '5px',
                boxShadow: 'none',
                marginBottom: 0
              }}
              className="cursor-pointer inline-flex items-center justify-center"
            >
              <ShieldAlert size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={() => requirePro(() => {
              const url = `${window.location.origin}/v/${currentUser?.uid}/thermal/${item.id}?print=true`;
              setQrTarget({ text: url, title: `Estrés Térmico — ${item.trabajador?.puesto || item.puesto}` });
            })}
            title="Código QR"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <QrCode size={14} />
          </button>
          <button
            type="button"
            onClick={() => requirePro(() => setShareItem(item))}
            title="Compartir Informe"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Share2 size={14} />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(item.id)}
            title="Eliminar"
            style={{
              padding: '5px',
              minHeight: 'unset',
              background: 'var(--color-background)',
              color: '#DC2626',
              border: '1px solid var(--color-border)',
              borderRadius: '5px',
              boxShadow: 'none',
              marginBottom: 0
            }}
            className="cursor-pointer inline-flex items-center justify-center"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )
    }
  ];

  return (
    <AnimatedPage>
      <div className="container mx-auto px-3 sm:px-6 pb-[5.5rem]" style={{ paddingTop: '6.25rem' }}>
        {/* Modal de Eliminación */}
        {deleteTarget && (
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4"
            style={{ backgroundColor: 'rgba(11, 13, 16, 0.72)' }}
          >
            <div
              className="p-5 rounded-lg max-w-sm w-full text-center"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <Trash2 size={32} className="text-[#DC2626] mx-auto mb-3" />
              <h3 className="text-base font-bold text-[var(--color-text)] m-0 mb-1">
                ¿Eliminar protocolo?
              </h3>
              <p className="text-xs text-[var(--color-text-muted)] mb-5">
                Esta acción no se puede deshacer. Se removerá del historial local.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  style={{
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex-1 py-2 font-semibold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  style={{
                    background: '#DC2626',
                    color: '#FFFFFF',
                    border: '1px solid #B91C1C',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex-1 py-2 font-bold text-xs cursor-pointer"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal de Vista Previa A4 */}
        {previewItem && (
          <div
            className="fixed inset-0 z-[1050] flex items-center justify-center p-2 sm:p-4"
            style={{ backgroundColor: 'rgba(11, 13, 16, 0.76)' }}
          >
            <div
              className="relative w-full max-w-[960px] h-[92dvh] flex flex-col rounded-lg overflow-hidden"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div
                className="flex items-center justify-between px-4 sm:px-5 py-3 gap-2"
                style={{ borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="p-2 rounded-md shrink-0"
                    style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  >
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold leading-tight m-0 truncate text-[var(--color-text)]">
                      Vista Previa A4 · Protocolo de Carga Térmica
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)] m-0 truncate">
                      {previewItem.trabajador?.puesto || previewItem.puesto || 'Puesto'} · Res. MTEySS 295/03 &amp; Res. SRT 30/2023
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadPreviewPdf(previewItem)}
                    disabled={isDownloadingPdf}
                    style={{
                      padding: '8px 12px',
                      minHeight: 'unset',
                      background: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '6px',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="flex items-center gap-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <Download size={14} /> <span className="hidden sm:inline">{isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      requirePro(() =>
                        printElementAsDocument(
                          'thermal-preview-pdf',
                          buildThermalPdfFileName(previewItem),
                          false
                        )
                      )
                    }
                    style={{
                      padding: '8px 14px',
                      minHeight: 'unset',
                      background: '#F59E0B',
                      color: '#0B0D10',
                      border: '1px solid #D97706',
                      borderRadius: '6px',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="flex items-center gap-1.5 text-xs font-bold cursor-pointer"
                  >
                    <Printer size={14} /> Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    style={{
                      padding: 0,
                      minHeight: 'unset',
                      background: 'var(--color-background)',
                      color: 'var(--color-text)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '6px',
                      boxShadow: 'none',
                      marginBottom: 0
                    }}
                    className="w-8 h-8 flex items-center justify-center cursor-pointer"
                    title="Cerrar vista previa"
                  >
                    <XCircle size={18} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-200 dark:bg-slate-950">
                <div className="mx-auto w-full max-w-[210mm] bg-white rounded-md border border-slate-300 h-fit">
                  <ThermalStressPdfGenerator data={previewItem} customId="thermal-preview-pdf" onBack={() => setPreviewItem(null)} />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Compartir */}
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title="Compartir Protocolo Oficial de Estrés Térmico"
          text={shareItem ? `Protocolo Oficial Estrés Térmico (Res. MTEySS 295/03 & Res. SRT 30/2023)\nEmpresa: ${shareItem.razonSocial || shareItem.empresa || 'S/N'}\nPuesto: ${shareItem.trabajador?.puesto || shareItem.puesto}\nTGBH Efectivo: ${shareItem.metricas?.tgbhEfectivo ?? shareItem.resultados?.tgbh}°C | VLE: ${shareItem.metricas?.vlePermisible ?? shareItem.resultados?.vle}°C\nDictamen: ${shareItem.metricas?.dictamenGeneral || (shareItem.resultados?.admisible ? 'CONFORME' : 'SUPERA LMPE')}\n\nGenerado con Asistente de Higiene y Seguridad` : ''}
          rawMessage={shareItem ? `Protocolo Oficial Estrés Térmico (Res. MTEySS 295/03 & Res. SRT 30/2023)\nEmpresa: ${shareItem.razonSocial || shareItem.empresa || 'S/N'}\nPuesto: ${shareItem.trabajador?.puesto || shareItem.puesto}\nTGBH Efectivo: ${shareItem.metricas?.tgbhEfectivo ?? shareItem.resultados?.tgbh}°C | VLE: ${shareItem.metricas?.vlePermisible ?? shareItem.resultados?.vle}°C\nDictamen: ${shareItem.metricas?.dictamenGeneral || (shareItem.resultados?.admisible ? 'CONFORME' : 'SUPERA LMPE')}\n\nGenerado con Asistente de Higiene y Seguridad` : ''}
          elementIdToPrint="thermal-share-pdf"
          fileName={`${buildThermalPdfFileName(shareItem)}.pdf`}
        />

        {/* Elemento Oculto para Renderizar ShareModal */}
        <div className="absolute left-0 opacity-[0.001] top-[-9999px] pointer-events-none" aria-hidden="true">
          {shareItem && <ThermalStressPdfGenerator data={shareItem} customId="thermal-share-pdf" isHeadless={true} onBack={() => {}} />}
        </div>

        {/* Elemento para Imprimir Seleccionado */}
        <div className="ats-pdf-offscreen" aria-hidden="true">
          {selectedForPrint && (
            <ThermalStressPdfGenerator data={selectedForPrint} customId="thermal-print-pdf" onBack={() => {}} />
          )}
        </div>

        {!isFormVisible ? (
          /* ─── VISTA 1: LISTADO DE HISTORIAL ─── */
          <div className="animate-fade-in w-full max-w-6xl mx-auto space-y-5">
            <ModuleHeader
              breadcrumbs={[
                { label: 'Inicio', to: '/' },
                { label: 'Estrés Térmico' }
              ]}
              title="Protocolos de Carga Térmica y Frío"
              subtitle={`Res. MTEySS 295/03 Anexo II & Res. SRT 30/2023 · ${filteredHistory.length} ${filteredHistory.length === 1 ? 'relevamiento' : 'relevamientos'}`}
              action={
                <button
                  type="button"
                  onClick={openNewProtocolForm}
                  style={{
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    padding: '9px 16px',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0,
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Plus size={16} /> Nuevo Relevamiento
                </button>
              }
            />

            {/* 4 Tarjetas KPI Uniformes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Total Relevamientos', value: kpiSummary.total, dot: '#64748B', color: 'var(--color-text)' },
                { label: 'Conformes', value: kpiSummary.conformes, dot: '#16A34A', color: '#16A34A' },
                { label: 'Zona de Acción (VLA)', value: kpiSummary.zonaAccion, dot: '#F59E0B', color: '#D97706' },
                { label: 'Supera VLE / Críticos', value: kpiSummary.superaLmpe + kpiSummary.criticos, dot: '#DC2626', color: '#DC2626' }
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="p-3.5 rounded-lg"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                    {kpi.label}
                  </div>
                  <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: kpi.color }}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Barra de Acciones Sobria */}
            <div
              className="flex gap-3 flex-wrap justify-between items-center p-3.5 rounded-lg"
              style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Estándar Vigente:
                </span>
                <span
                  className="text-[11px] font-mono font-bold px-2 py-0.5 rounded"
                  style={{
                    background: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-text)'
                  }}
                >
                  Res. SRT 30/2023 (TGBH + CAV + VLA/VLE)
                </span>
              </div>
              <button
                type="button"
                onClick={exportCsv}
                style={{
                  padding: '8px 12px',
                  minHeight: 'unset',
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="flex items-center justify-center gap-1.5 font-semibold text-xs cursor-pointer"
              >
                <Download size={14} /> Exportar CSV
              </button>
            </div>

            {/* Tabla de Historial */}
            <div
              className="p-4 rounded-lg"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                touchAction: 'pan-y'
              }}
            >
              <DataTable
                data={filteredHistory}
                columns={columns}
                searchPlaceholder="Buscar por puesto, empresa o sector..."
                searchFields={['puesto', 'sector', 'tarea', 'razonSocial', 'cuit']}
                emptyMessage="No hay evaluaciones térmicas registradas. Inicie una nueva con el botón superior."
                emptyIcon={<ThermometerSun size={40} />}
              />
            </div>

            {qrTarget && <QRModal text={qrTarget.text} title={qrTarget.title} onClose={() => setQrTarget(null)} />}
          </div>
        ) : (
          /* ─── VISTA 2: FORMULARIO OFICIAL EN DOS COLUMNAS ─── */
          <div className="no-print animate-fade-in w-full max-w-6xl mx-auto space-y-5">
            <ModuleHeader
              breadcrumbs={[
                { label: 'Inicio', to: '/' },
                { label: 'Estrés Térmico', to: '/thermal-stress' },
                { label: currentEditItem ? 'Editar Protocolo' : 'Nuevo Protocolo' }
              ]}
              title={currentEditItem ? 'Editar Protocolo de Estrés Térmico' : 'Nuevo Protocolo de Estrés Térmico y Frío'}
              subtitle="Res. MTEySS 295/03 Anexo II & Res. SRT 30/2023 · Carga Térmica, CAV y Aclimatación"
              action={
                <button
                  type="button"
                  onClick={() => setIsFormVisible(false)}
                  style={{
                    background: 'var(--color-surface)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                >
                  <ArrowLeft size={15} /> Volver al Listado
                </button>
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Columna Izquierda: Formulario (7 columnas) */}
              <div className="lg:col-span-7 space-y-4">
                {/* 1. Datos del Establecimiento */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <h3
                    className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0 pb-3"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <Building2 size={15} style={{ color: 'var(--color-text-muted)' }} />
                    1. Identificación de la Empresa y Puesto
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">C.U.I.T. N°</label>
                      <input
                        type="text"
                        value={formData.cuit}
                        onChange={(e) => handleInput('cuit', e.target.value)}
                        placeholder="30-12345678-9"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-mono p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Razón Social *</label>
                      <input
                        type="text"
                        value={formData.razonSocial}
                        onChange={(e) => handleInput('razonSocial', e.target.value)}
                        placeholder="Ej. Industrias Metalúrgicas S.A."
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-semibold p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Dirección / Planta</label>
                      <input
                        type="text"
                        value={formData.direccion}
                        onChange={(e) => handleInput('direccion', e.target.value)}
                        placeholder="Ej. Parque Industrial Ruta 9 Km 45"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">A.R.T.</label>
                      <input
                        type="text"
                        value={formData.art}
                        onChange={(e) => handleInput('art', e.target.value)}
                        placeholder="Ej. Prevención ART / Galeno ART"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Puesto de Trabajo a Evaluar *</label>
                      <input
                        type="text"
                        value={formData.puesto}
                        onChange={(e) => handleInput('puesto', e.target.value)}
                        placeholder="Ej. Operador de Horno de Fundición"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-bold p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Sector / Área</label>
                      <input
                        type="text"
                        value={formData.sector}
                        onChange={(e) => handleInput('sector', e.target.value)}
                        placeholder="Ej. Nave 2 - Fundición"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Tarea Principal Realizada</label>
                      <input
                        type="text"
                        value={formData.tarea}
                        onChange={(e) => handleInput('tarea', e.target.value)}
                        placeholder="Ej. Carga y colada de lingotes en cubilote con pala y empuje manual"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Fecha del Relevamiento</label>
                      <input
                        type="date"
                        value={formData.fecha}
                        onChange={(e) => handleInput('fecha', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">N° Trabajadores Expuestos</label>
                      <input
                        type="number"
                        min="1"
                        value={formData.cantTrabajadores}
                        onChange={(e) => handleInput('cantTrabajadores', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Instrumental y Calibración */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <h3
                    className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0 pb-3"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <Wrench size={15} style={{ color: 'var(--color-text-muted)' }} />
                    2. Instrumental de Medición y Calibración
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Marca y Modelo *</label>
                      <input
                        type="text"
                        value={formData.instModelo}
                        onChange={(e) => handleInput('instModelo', e.target.value)}
                        placeholder="Ej. Quest Technologies / 3M - QUESTemp° 34"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">N° de Serie</label>
                      <input
                        type="text"
                        value={formData.instSerie}
                        onChange={(e) => handleInput('instSerie', e.target.value)}
                        placeholder="Ej. QT-34-8841"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-mono p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">Calibración Lab.</label>
                      <input
                        type="date"
                        value={formData.fechaCalibracion}
                        onChange={(e) => handleInput('fechaCalibracion', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs p-2.5 rounded-md outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Verif. In-Situ Pre (°C · Opcional)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={formData.verifPre}
                        onChange={(e) => handleInput('verifPre', e.target.value)}
                        placeholder="Ej. 25.0"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-mono p-2 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Verif. In-Situ Post (°C · Opcional)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={formData.verifPost}
                        onChange={(e) => handleInput('verifPost', e.target.value)}
                        placeholder="Ej. 25.1"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-mono p-2 rounded-md outline-none"
                      />
                    </div>
                  </div>
                  {evalResult.calibracionLaboratorioVencida && (
                    <div
                      className="p-2.5 rounded-md flex items-center gap-2 text-xs font-semibold"
                      style={{
                        background: 'rgba(220, 38, 38, 0.08)',
                        border: '1px solid rgba(220, 38, 38, 0.35)',
                        color: '#DC2626'
                      }}
                    >
                      <AlertCircle size={15} className="shrink-0" /> Certificado de calibración vencido (&gt; 12 meses respecto a la fecha del relevamiento). Se requiere recalibración anual trazable (INTI/SAC).
                    </div>
                  )}
                </div>

                {/* 3. Variables Ambientales */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <div
                    className="flex justify-between items-center pb-3 flex-wrap gap-2"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0">
                      <ThermometerSun size={15} style={{ color: 'var(--color-text-muted)' }} />
                      3. Variables Ambientales Medidas
                    </h3>
                    <label
                      style={{
                        background: formData.cargaSolar ? '#F59E0B' : 'var(--color-background)',
                        color: formData.cargaSolar ? '#0B0D10' : 'var(--color-text-muted)',
                        border: formData.cargaSolar ? '1px solid #D97706' : '1px solid var(--color-border)',
                        borderRadius: '6px'
                      }}
                      className="flex items-center gap-2 text-xs font-bold px-3 py-1.5 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={formData.cargaSolar}
                        onChange={(e) => handleInput('cargaSolar', e.target.checked)}
                        className="sr-only"
                      />
                      <span>{formData.cargaSolar ? 'Con Carga Solar Directa' : 'Interior / Sombra'}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Bulbo Húmedo (Tbh) °C *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={formData.tbh}
                        onChange={(e) => handleInput('tbh', e.target.value)}
                        placeholder="24.5"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-sm font-mono font-bold p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Globo Térmico (Tg) °C *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={formData.tg}
                        onChange={(e) => handleInput('tg', e.target.value)}
                        placeholder="31.0"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-sm font-mono font-bold p-2.5 rounded-md outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Bulbo Seco (Tbs) °C
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        disabled={!formData.cargaSolar}
                        value={formData.cargaSolar ? formData.tbs : ''}
                        onChange={(e) => handleInput('tbs', e.target.value)}
                        placeholder={formData.cargaSolar ? "30.0" : "N/A"}
                        style={{
                          marginBottom: 0,
                          background: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          color: formData.cargaSolar ? 'var(--color-text)' : 'var(--color-text-muted)',
                          opacity: formData.cargaSolar ? 1 : 0.6
                        }}
                        className={`w-full text-sm font-mono font-bold p-2.5 rounded-md outline-none ${!formData.cargaSolar ? 'cursor-not-allowed' : ''}`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Viento (m/s)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={formData.viento}
                        onChange={(e) => handleInput('viento', e.target.value)}
                        placeholder="0.3"
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-sm font-mono font-bold p-2.5 rounded-md outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Carga Metabólica, Indumentaria (CAV) y Condiciones Médicas */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <h3
                    className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0 pb-3"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <Shirt size={15} style={{ color: 'var(--color-text-muted)' }} />
                    4. Exigencia Física, Indumentaria (CAV) y Salud
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Carga Metabólica (Gasto Energético)
                      </label>
                      <select
                        value={formData.ritmo}
                        onChange={(e) => handleInput('ritmo', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-semibold p-2.5 rounded-md outline-none"
                      >
                        {METABOLIC_PREFS.map(m => (
                          <option key={m.id} value={m.id}>{m.label}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Régimen Trabajo / Descanso Declarado
                      </label>
                      <select
                        value={formData.ciclo}
                        onChange={(e) => handleInput('ciclo', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-semibold p-2.5 rounded-md outline-none"
                      >
                        <option value="continuo">Continuo (100% Trabajo)</option>
                        <option value="75_25">75% Trabajo / 25% Descanso c/hora</option>
                        <option value="50_50">50% Trabajo / 50% Descanso c/hora</option>
                        <option value="25_75">25% Trabajo / 75% Descanso c/hora</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                        Indumentaria de Trabajo (Factor de Ajuste CAV — Res. SRT 30/23)
                      </label>
                      <select
                        value={formData.indumentariaId}
                        onChange={(e) => handleInput('indumentariaId', e.target.value)}
                        style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                        className="w-full text-xs font-semibold p-2.5 rounded-md outline-none"
                      >
                        {CLOTHING_CAV_OPTIONS.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.label} (CAV: +{c.cav}°C)
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Toggles Aclimatado y Apto Médico */}
                    <div>
                      <label
                        style={{
                          background: formData.aclimatado ? 'rgba(22, 163, 74, 0.08)' : 'rgba(245, 158, 11, 0.1)',
                          border: formData.aclimatado ? '1px solid rgba(22, 163, 74, 0.4)' : '1px solid rgba(245, 158, 11, 0.45)',
                          color: 'var(--color-text)',
                          borderRadius: '6px'
                        }}
                        className="flex items-center gap-3 p-3 cursor-pointer font-semibold text-xs transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={formData.aclimatado}
                          onChange={(e) => handleInput('aclimatado', e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <div>
                          <div style={{ color: formData.aclimatado ? '#16A34A' : '#D97706' }} className="font-bold">
                            {formData.aclimatado ? 'Personal Aclimatado' : 'No Aclimatado (-2.0°C)'}
                          </div>
                          <div className="text-[10px] text-[var(--color-text-muted)] font-normal">Plan de 5 a 14 días cumplido</div>
                        </div>
                      </label>
                    </div>

                    <div>
                      <label
                        style={{
                          background: formData.aptaMedica ? 'rgba(22, 163, 74, 0.08)' : 'rgba(220, 38, 38, 0.08)',
                          border: formData.aptaMedica ? '1px solid rgba(22, 163, 74, 0.4)' : '1px solid rgba(220, 38, 38, 0.35)',
                          color: 'var(--color-text)',
                          borderRadius: '6px'
                        }}
                        className="flex items-center gap-3 p-3 cursor-pointer font-semibold text-xs transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={formData.aptaMedica}
                          onChange={(e) => handleInput('aptaMedica', e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <div>
                          <div style={{ color: formData.aptaMedica ? '#16A34A' : '#DC2626' }} className="font-bold">
                            {formData.aptaMedica ? 'Apto Médico Específico' : 'Falta Apto Médico'}
                          </div>
                          <div className="text-[10px] text-[var(--color-text-muted)] font-normal">Obligatorio por Res. SRT 30/23</div>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>

                {/* 5. Módulo Opcional: Estrés por Frío (Wind Chill) */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <div
                    className="flex justify-between items-center pb-3"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0">
                      <Wind size={15} style={{ color: 'var(--color-text-muted)' }} />
                      5. Estrés por Frío (Sensación Térmica / Wind Chill)
                    </h3>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.evaluarFrio}
                        onChange={(e) => handleInput('evaluarFrio', e.target.checked)}
                        className="w-4 h-4 rounded"
                      />
                      <span>Evaluar Frío</span>
                    </label>
                  </div>

                  {formData.evaluarFrio && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                          Temperatura de Aire Seco (°C)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={formData.tempAireSeco}
                          onChange={(e) => handleInput('tempAireSeco', e.target.value)}
                          placeholder="Ej. -5.0"
                          style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                          className="w-full text-xs font-mono font-bold p-2.5 rounded-md outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-mono font-bold uppercase text-[var(--color-text-muted)] mb-1">
                          Velocidad del Viento (km/h)
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={formData.velocidadVientoKmH}
                          onChange={(e) => handleInput('velocidadVientoKmH', e.target.value)}
                          placeholder="Ej. 25"
                          style={{ marginBottom: 0, background: 'var(--color-background)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                          className="w-full text-xs font-mono font-bold p-2.5 rounded-md outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Columna Derecha: Tarjeta de Dictamen y Firmas (5 columnas) */}
              <div className="lg:col-span-5 space-y-4">
                {/* Tarjeta de Dictamen Oficial */}
                <div
                  className="rounded-lg overflow-hidden"
                  style={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  <div
                    className="px-4 py-3 text-white font-mono font-bold text-xs uppercase tracking-wider flex items-center justify-between"
                    style={{
                      background: '#0F172A',
                      borderBottom: `3px solid ${
                        evalResult.trabajoCriticoSuspendido || evalResult.limiteExcedido
                          ? '#DC2626'
                          : evalResult.nivelAccionAlcanzado
                          ? '#F59E0B'
                          : '#16A34A'
                      }`
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <Calculator size={15} className="text-[#F59E0B]" /> Dictamen Oficial Res. SRT 30/23
                    </span>
                    <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded">
                      ACGIH
                    </span>
                  </div>

                  <div className="p-5 text-center space-y-4">
                    <div>
                      <div className="text-[10px] font-mono font-bold text-[var(--color-text-muted)] uppercase tracking-widest">
                        TGBH EFECTIVO (CON CAV)
                      </div>
                      <div className="text-4xl font-extrabold text-[var(--color-text)] my-1 tabular-nums">
                        {evalResult.tgbhEfectivo}°C
                      </div>
                      <div className="text-xs font-mono text-[var(--color-text-muted)]">
                        Base: {evalResult.tgbhMedido}°C · CAV: +{evalResult.cavAplicado}°C
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div
                        className="p-2.5 rounded-md"
                        style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                      >
                        <span className="text-[10px] font-mono font-bold text-[var(--color-text-muted)] block uppercase">
                          VLA (Acción)
                        </span>
                        <span className="text-lg font-extrabold text-[#D97706] tabular-nums">
                          {evalResult.vlaAccion}°C
                        </span>
                      </div>
                      <div
                        className="p-2.5 rounded-md"
                        style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                      >
                        <span className="text-[10px] font-mono font-bold text-[var(--color-text-muted)] block uppercase">
                          VLE (Límite)
                        </span>
                        <span className="text-lg font-extrabold text-[#DC2626] tabular-nums">
                          {evalResult.vlePermisible}°C
                        </span>
                      </div>
                    </div>

                    {/* Badge Dictamen */}
                    <div
                      className="p-3.5 rounded-md flex items-center gap-3 text-left"
                      style={
                        evalResult.trabajoCriticoSuspendido || evalResult.limiteExcedido
                          ? { background: 'rgba(220, 38, 38, 0.08)', border: '1px solid rgba(220, 38, 38, 0.35)', color: '#DC2626' }
                          : evalResult.nivelAccionAlcanzado || evalResult.calibracionLaboratorioVencida
                          ? { background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.4)', color: '#D97706' }
                          : { background: 'rgba(22, 163, 74, 0.08)', border: '1px solid rgba(22, 163, 74, 0.35)', color: '#16A34A' }
                      }
                    >
                      {evalResult.dictamenGeneral === 'CONFORME' && !evalResult.calibracionLaboratorioVencida ? (
                        <CheckCircle2 size={24} className="shrink-0" />
                      ) : (
                        <ShieldAlert size={24} className="shrink-0" />
                      )}
                      <div>
                        <div className="text-xs font-mono font-bold uppercase tracking-tight">
                          {evalResult.dictamenGeneral === 'CONFORME' && evalResult.calibracionLaboratorioVencida
                            ? 'CONFORME TÉRMICO — CALIBRACIÓN VENCIDA'
                            : evalResult.dictamenGeneral}
                        </div>
                        <div className="text-[11px] font-medium text-[var(--color-text)] mt-0.5">
                          {evalResult.regimenRecomendado}
                        </div>
                        {!formData.aptaMedica && (
                          <div className="text-[10px] font-bold text-[#DC2626] mt-1">
                            Obs. pendiente: falta Apto Médico Específico (Res. SRT 30/2023).
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Hidratación Requerida */}
                    <div
                      className="p-3 rounded-md text-left flex items-center gap-3"
                      style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)' }}
                    >
                      <Droplets size={18} style={{ color: 'var(--color-text-muted)' }} className="shrink-0" />
                      <div>
                        <div className="text-[10px] font-mono font-bold text-[var(--color-text-muted)] uppercase">
                          Hidratación Obligatoria
                        </div>
                        <div className="text-xs font-bold text-[var(--color-text)]">
                          {evalResult.tasaHidratacionMlPorHora} ml/hora (1 vaso cada 15-20 min)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Firmas Digitales */}
                <div
                  className="p-5 rounded-lg space-y-4"
                  style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <div
                    className="flex items-center justify-between flex-wrap gap-2 pb-3"
                    style={{ borderBottom: '1px solid var(--color-border)' }}
                  >
                    <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-wider flex items-center gap-2 m-0">
                      <Pencil size={14} style={{ color: 'var(--color-text-muted)' }} />
                      Firmas y Validación
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'operator', label: 'Trabajador' },
                        { id: 'professional', label: 'Profesional' },
                        { id: 'supervisor', label: 'Empleador' }
                      ].map((sig) => {
                        const active = showSignatures[sig.id as keyof typeof showSignatures];
                        return (
                          <button
                            key={sig.id}
                            type="button"
                            onClick={() => setShowSignatures((s: any) => ({ ...s, [sig.id]: !active }))}
                            style={{
                              padding: '4px 8px',
                              minHeight: 'unset',
                              background: active ? '#F59E0B' : 'var(--color-background)',
                              color: active ? '#0B0D10' : 'var(--color-text-muted)',
                              border: active ? '1px solid #D97706' : '1px solid var(--color-border)',
                              borderRadius: '4px',
                              boxShadow: 'none',
                              marginBottom: 0
                            }}
                            className="text-[11px] font-bold cursor-pointer"
                          >
                            {active ? '✓ ' : '+ '}{sig.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {showSignatures.operator && (
                      <SignatureCanvas
                        label="Firma del Trabajador Evaluado"
                        initialImage={formData.operatorSignature}
                        onSave={(sig) => handleInput('operatorSignature', sig || '')}
                      />
                    )}
                    {showSignatures.professional && (
                      <SignatureCanvas
                        label="Firma del Profesional HyS"
                        initialImage={formData.professionalSignature || professional.signature}
                        onSave={(sig) => handleInput('professionalSignature', sig || '')}
                      />
                    )}
                    {showSignatures.supervisor && (
                      <SignatureCanvas
                        label="Firma del Empleador / Responsable"
                        initialImage={formData.supervisorSignature || formData.signature}
                        onSave={(sig) => {
                          handleInput('supervisorSignature', sig || '');
                          handleInput('signature', sig || '');
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Barra Inferior de Guardar y Generar PDF */}
            <div
              className="sticky bottom-4 z-20 p-3.5 rounded-lg flex justify-between items-center flex-wrap gap-3"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)'
              }}
            >
              <button
                type="button"
                onClick={() => setIsFormVisible(false)}
                style={{
                  padding: '8px 14px',
                  minHeight: 'unset',
                  background: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  borderRadius: '6px',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
                className="flex items-center gap-1.5 font-semibold text-xs cursor-pointer"
              >
                <ArrowLeft size={15} /> Volver al Listado
              </button>

              <div className="flex gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handlePreview()}
                  style={{
                    padding: '8px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 font-semibold text-xs cursor-pointer"
                >
                  <Eye size={15} /> Previa A4 / PDF
                </button>
                <button
                  type="button"
                  onClick={() => handlePrint()}
                  style={{
                    padding: '8px 14px',
                    minHeight: 'unset',
                    background: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 font-semibold text-xs cursor-pointer"
                >
                  <Printer size={15} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => requirePro(doSave)}
                  style={{
                    padding: '8px 18px',
                    minHeight: 'unset',
                    background: '#F59E0B',
                    color: '#0B0D10',
                    border: '1px solid #D97706',
                    borderRadius: '6px',
                    boxShadow: 'none',
                    marginBottom: 0
                  }}
                  className="flex items-center gap-1.5 font-bold text-xs cursor-pointer"
                >
                  <Save size={15} /> Guardar Protocolo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Banner Publicitario PRO */}
        <div className="mt-8">
          <AdBanner />
        </div>
      </div>
    </AnimatedPage>
  );
}
