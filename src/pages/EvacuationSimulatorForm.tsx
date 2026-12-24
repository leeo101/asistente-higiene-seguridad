import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Save, Users, Printer, Share2, Timer, Pencil, Building2, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { toast } from 'react-hot-toast';
import ModuleHeader from '../components/ModuleHeader';
import ShareModal from '../components/ShareModal';
import { usePaywall } from '../hooks/usePaywall';
import SignatureCanvas from '../components/SignatureCanvas';
import PdfSignatures from '../components/PdfSignatures';
import EvacuationPdfGenerator from '../components/EvacuationPdfGenerator';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import AnimatedPage from '../components/AnimatedPage';
import { calculateEvacuationUASAndRSET } from '../utils/srtProtocols';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { sanitizeEvacuationDateInput } from '../utils/evacuationHelpers';

const sanitizeDateInput = (val: any): string => sanitizeEvacuationDateInput(val);

export default function EvacuationSimulatorForm(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const navigate = useNavigate();
  const location = useLocation();
  const [showShareModal, setShowShareModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);

  useDocumentTitle(isEdit ? 'Editar Simulador de Evacuación' : 'Simulador de Evacuación');

  const [form, setForm] = useState<any>({
    sector: '',
    date: sanitizeDateInput(null),
    evaluator: '',

    // Variables de cálculo por defecto
    peopleCount: 50,
    exitWidth: 1.2, // metros
    maxDistance: 30, // metros
    walkingSpeed: 1.2, // m/s
    specificFlow: 1.3, // pers/(m*s)
    buildingType: 'nuevo', // 'nuevo' | 'existente' (Dec. 351/79 Anexo VII)
    isBasement: false,
    preMovementSec: 60, // Tiempo de detección + reacción (NFPA 101)

    observations: '',
    signatures: {
      evaluator: '',
      manager: ''
    },
    evaluatorSignature: '',
    professionalSignature: '',
    supervisorSignature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  });

  const [professional, setProfessional] = useState<any>({
    name: '',
    license: '',
    signature: null,
    stamp: null
  });

  const setShowSignatures = (updater: any) => {
    setForm((prev: any) => {
      const currentObj = (prev && typeof prev.showSignatures === 'object' && prev.showSignatures !== null)
        ? prev.showSignatures
        : { operator: true, professional: true, supervisor: true };
      const updated = typeof updater === 'function' ? updater(currentObj) : updater;
      return { ...prev, showSignatures: updated };
    });
  };

  const showSignatures = (form && typeof form.showSignatures === 'object' && form.showSignatures !== null)
    ? form.showSignatures
    : { operator: true, professional: true, supervisor: true };

  useEffect(() => {
    try {
      const savedData = localStorage.getItem('personalData');
      const savedSigData = localStorage.getItem('signatureStampData');
      const legacySignature = localStorage.getItem('capturedSignature');

      let signature = legacySignature || null;
      let stamp = null;
      if (savedSigData) {
        const parsed = JSON.parse(savedSigData);
        signature = parsed?.signature || signature;
        stamp = parsed?.stamp || null;
      }

      if (savedData) {
        const data = JSON.parse(savedData);
        setProfessional({
          name: data?.name || '',
          license: data?.license || '',
          signature: signature,
          stamp: stamp
        });
        if (data?.name && !location.state?.editData) {
          setForm((prev: any) => ({
            ...prev,
            evaluator: prev.evaluator || data.name
          }));
        }
      } else {
        setProfessional((prev: any) => ({ ...prev, signature, stamp }));
      }
    } catch (e) {
      console.error('Error al cargar datos profesionales:', e);
    }
  }, [location.state]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (location.state?.editData) {
      const editData = location.state.editData;
      setForm({
        companyId: editData.companyId || activeCompany?.id,
        companyName: editData.companyName || activeCompany?.name || '',
        sector: editData.sector || '',
        date: sanitizeDateInput(editData.date),
        evaluator: editData.evaluator || '',
        peopleCount: Number(editData.peopleCount) || 50,
        exitWidth: Number(editData.exitWidth) || 1.2,
        maxDistance: Number(editData.maxDistance) || 30,
        walkingSpeed: Number(editData.walkingSpeed) || 1.2,
        specificFlow: Number(editData.specificFlow) || 1.3,
        buildingType: editData.buildingType || 'nuevo',
        isBasement: Boolean(editData.isBasement),
        preMovementSec: editData.preMovementSec !== undefined ? Number(editData.preMovementSec) : 60,
        observations: editData.observations || '',
        signatures: editData.signatures || { evaluator: '', manager: '' },
        evaluatorSignature: editData.evaluatorSignature || editData.signatures?.evaluator || '',
        professionalSignature: editData.professionalSignature || '',
        supervisorSignature: editData.supervisorSignature || editData.signatures?.manager || '',
        showSignatures: editData.showSignatures || { operator: true, professional: true, supervisor: true },
        id: editData.id
      });
      setIsEdit(true);
    }
  }, [location.state]);

  const calculateEvacuationTime = () => {
    const peopleCount = Number(form?.peopleCount) || 1;
    const exitWidth = Number(form?.exitWidth) || 1.2;
    const maxDistance = Number(form?.maxDistance) || 30;
    const walkingSpeed = Number(form?.walkingSpeed) || 1.2;
    const specificFlow = Number(form?.specificFlow) || 1.3;

    // Tiempo de flujo (pasar por la puerta)
    const flowTime = peopleCount / (exitWidth * specificFlow);

    // Tiempo de viaje (caminar hasta la salida)
    const travelTime = maxDistance / walkingSpeed;

    // Tiempo total
    const total = flowTime + travelTime;

    return {
      flowTime: (isNaN(flowTime) ? 0 : flowTime).toFixed(1),
      travelTime: (isNaN(travelTime) ? 0 : travelTime).toFixed(1),
      total: (isNaN(total) ? 0 : total).toFixed(1)
    };
  };

  const results = calculateEvacuationTime();
  const uasEval = calculateEvacuationUASAndRSET({
    occupants: Number(form?.peopleCount) || 1,
    exitWidthM: Number(form?.exitWidth) || 1.2,
    distanceM: Number(form?.maxDistance) || 30,
    buildingType: form?.buildingType || 'nuevo',
    isBasement: Boolean(form?.isBasement),
    preMovementSec: Number(form?.preMovementSec ?? 60),
    flowRate: Number(form?.specificFlow) || 1.3,
    walkSpeed: Number(form?.walkingSpeed) || 1.2
  });

  const handleSave = () => {
    if (!form?.sector || !form?.evaluator) {
      toast.error('Por favor complete el Sector y el Evaluador');
      return;
    }

    try {
      const saved = safeGetLocalStorage<any[]>('evacuation_simulator_db', []);
      let updated;

      const dataToSave = {
        ...form,
        companyId: form.companyId || activeCompany?.id,
        companyName: form.companyName || activeCompany?.name || '',
        calculatedTime: results.total,
        flowTime: results.flowTime,
        travelTime: results.travelTime,
        uasEval,
        professionalSignature: form.professionalSignature || professional.signature,
        professionalName: form.professionalName || professional.name,
        professionalLicense: form.professionalLicense || professional.license,
        professionalStamp: form.professionalStamp || professional.stamp,
        signatures: {
          evaluator: form.evaluatorSignature || '',
          manager: form.supervisorSignature || ''
        }
      };

      if (isEdit) {
        updated = saved.map((p: any) => (p.id === form.id ? dataToSave : p));
        toast.success('Simulación actualizada correctamente');
      } else {
        const newForm = {
          ...dataToSave,
          id: `EVAC-${Date.now()}`,
          createdAt: new Date().toISOString()
        };
        updated = [newForm, ...saved];
        toast.success('Simulación guardada correctamente');
      }

      localStorage.setItem('evacuation_simulator_db', JSON.stringify(updated));
      syncCollection('evacuation_simulator_db', updated);
      navigate('/evacuation-history');
    } catch (e) {
      console.error('Error al guardar simulación:', e);
      toast.error('Error al guardar la simulación');
    }
  };

  return (
    <AnimatedPage>
      <div className="container max-w-5xl mx-auto px-4 sm:px-6 pb-20 text-[var(--color-text)]">

        {/* Estilo estricto de impresión */}
        <style type="text/css">
          {`
            @media print {
              @page { size: A4 portrait; margin: 4mm; }
              body { background: #ffffff !important; color: #0f172a !important; margin: 0 !important; padding: 0 !important; }
              .screen-only, .no-print, header, nav, aside, .sidebar { display: none !important; }
              .ats-pdf-offscreen {
                position: static !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                height: auto !important;
                opacity: 1 !important;
                overflow: visible !important;
              }
              #pdf-portal-container {
                display: block !important;
                position: static !important;
                left: 0 !important;
                top: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
              }
            }
          `}
        </style>

        <div className="space-y-5 screen-only">

          {/* Modal de Compartir / Exportar PDF */}
          <ShareModal
            isOpen={showShareModal}
            open={showShareModal}
            onClose={() => setShowShareModal(false)}
            elementIdToPrint="pdf-portal-container"
            title="Simulación de Evacuación"
            text={`Simulación Sector ${form?.sector || 'General'} - Tiempo Total Estimado: ${results.total} segundos`}
            rawMessage={`Simulación Sector ${form?.sector || 'General'} - Tiempo Total Estimado: ${results.total} segundos`}
            fileName={`Evacuacion_${form?.sector || 'Nuevo'}.pdf`}
          />

          <ModuleHeader
            title={isEdit ? 'Editar Simulación de Evacuación' : 'Simulador de Evacuación (Teórico)'}
            subtitle="Cálculo de tiempos de escape · Guía NFPA 101 y Dec. 351/79 Anexo VII"
            onBack={() => navigate('/evacuation-history')}
          />

          {/* Sección 1: Datos del Establecimiento */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5">
              <Building2 size={16} className="text-[#F59E0B]" />
              <h2 className="m-0 text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">
                1. Datos del Establecimiento
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Sector / Edificio *
                </label>
                <input
                  type="text"
                  value={form?.sector || ''}
                  onChange={(e) => setForm({ ...form, sector: e.target.value })}
                  className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-medium text-xs focus:outline-none focus:border-[#F59E0B] transition-colors"
                  placeholder="Ej: Planta Baja, Oficinas"
                />
              </div>

              <div>
                <label className="block mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Fecha de Evaluación
                </label>
                <input
                  type="date"
                  value={form?.date || ''}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono text-xs focus:outline-none focus:border-[#F59E0B] transition-colors"
                />
              </div>

              <div>
                <label className="block mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Evaluador a Cargo *
                </label>
                <input
                  type="text"
                  value={form?.evaluator || ''}
                  onChange={(e) => setForm({ ...form, evaluator: e.target.value })}
                  className="w-full px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-medium text-xs focus:outline-none focus:border-[#F59E0B] transition-colors"
                  placeholder="Nombre del evaluador"
                />
              </div>
            </div>
          </div>

          {/* Sección 2: Parámetros de Cálculo Teórico */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5">
              <Users size={16} className="text-[#F59E0B]" />
              <h2 className="m-0 text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">
                2. Parámetros de Cálculo (NFPA 101 / Dec. 351/79)
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Población (N)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={form?.peopleCount ?? 50}
                    onChange={(e) => setForm({ ...form, peopleCount: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">pers.</span>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Ancho Salidas (A)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0.8"
                    value={form?.exitWidth ?? 1.2}
                    onChange={(e) => setForm({ ...form, exitWidth: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">m</span>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Dist. Máx. (D)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    value={form?.maxDistance ?? 30}
                    onChange={(e) => setForm({ ...form, maxDistance: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">m</span>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Velocidad (V)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    value={form?.walkingSpeed ?? 1.2}
                    onChange={(e) => setForm({ ...form, walkingSpeed: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">m/s</span>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Pre-movimiento (NFPA)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    value={form?.preMovementSec ?? 60}
                    onChange={(e) => setForm({ ...form, preMovementSec: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0">seg</span>
                </div>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Edificio (Dec. 351/79)
                </label>
                <select
                  value={form?.buildingType || 'nuevo'}
                  onChange={(e) => setForm({ ...form, buildingType: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-semibold text-xs focus:outline-none focus:border-[#F59E0B]"
                >
                  <option value="nuevo">Nuevo (1.10 m / 2 UAS)</option>
                  <option value="existente">Existente (0.96 m / 2 UAS)</option>
                </select>
              </div>

              <div>
                <label className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Flujo (k)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    value={form?.specificFlow ?? 1.3}
                    onChange={(e) => setForm({ ...form, specificFlow: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] font-mono font-bold text-xs focus:outline-none focus:border-[#F59E0B]"
                  />
                  <span className="text-[9px] font-mono text-[var(--color-text-muted)] shrink-0">p/(m·s)</span>
                </div>
              </div>

              <div className="flex items-end">
                <label className="w-full flex items-center gap-2 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] cursor-pointer text-xs font-semibold text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={Boolean(form?.isBasement)}
                    onChange={(e) => setForm({ ...form, isBasement: e.target.checked })}
                    className="accent-[#F59E0B] w-4 h-4"
                  />
                  <span>Subsuelo (≤ 15 m)</span>
                </label>
              </div>
            </div>

            {/* Panel Normativo UAS Dec. 351/79 Anexo VII + RSET */}
            <div className="p-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Ancho Mínimo (UAS)</div>
                <div className={`font-mono font-bold text-sm mt-1 ${uasEval.cumpleAnchoSalida ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {uasEval.uasRequeridas} UAS · ≥ {uasEval.anchoMinimoReglamentarioM} m {uasEval.cumpleAnchoSalida ? '✓' : '✗'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">Recorrido Máximo</div>
                <div className={`font-mono font-bold text-sm mt-1 ${uasEval.cumpleDistanciaRecorrido ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {form?.maxDistance} m / {uasEval.distanciaMaximaAdmisibleM} m {uasEval.cumpleDistanciaRecorrido ? '✓' : '✗'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">RSET Total (con pre-mov.)</div>
                <div className="font-mono font-bold text-sm mt-1 text-[#D97706]">
                  {uasEval.rsetTotalSeg} seg ({(uasEval.rsetTotalSeg / 60).toFixed(1)} min)
                </div>
              </div>
            </div>

            {/* Resultados del Cálculo */}
            <div className="bg-[var(--color-background)] border border-[var(--color-border)] border-l-4 border-l-[#16A34A] p-4 rounded-lg flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex-1 w-full space-y-1.5 text-xs">
                <div className="flex justify-between border-b border-[var(--color-border)] pb-1.5">
                  <span className="text-[var(--color-text-muted)] font-semibold">Tiempo Desplazamiento (D / V):</span>
                  <span className="font-mono font-bold text-[var(--color-text)]">{results.travelTime} seg</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-muted)] font-semibold">Tiempo Paso Salidas (N / (A · k)):</span>
                  <span className="font-mono font-bold text-[var(--color-text)]">{results.flowTime} seg</span>
                </div>
              </div>

              <div className={`text-center p-3 rounded-md min-w-[180px] w-full sm:w-auto border ${
                Number(results.total) > 180
                  ? 'bg-[#DC2626]/10 border-[#DC2626]/40 text-[#DC2626]'
                  : 'bg-[#16A34A]/10 border-[#16A34A]/40 text-[#16A34A]'
              }`}>
                <span className="text-[10px] font-bold uppercase tracking-wider block">Tiempo Total Estimado</span>
                <div className="font-mono text-2xl font-bold my-0.5">
                  {results.total} <span className="text-xs font-semibold">seg</span>
                </div>
                <span className="font-mono text-[10px] font-semibold block">(~{(Number(results.total) / 60).toFixed(1)} min)</span>
              </div>
            </div>

            <div>
              <label className="block mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                Conclusiones y Observaciones Técnicas
              </label>
              <textarea
                value={form?.observations || ''}
                onChange={(e) => setForm({ ...form, observations: e.target.value })}
                rows={2}
                className="w-full p-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs focus:outline-none focus:border-[#F59E0B]"
                placeholder="El tiempo de evacuación teórico es aceptable. Se recomienda realizar simulacro práctico para validar tiempos reales."
              />
            </div>
          </div>

          {/* Sección 3: Firmas y Autorizaciones */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-2.5">
              <Pencil size={16} className="text-[#F59E0B]" />
              <h2 className="m-0 text-xs font-bold text-[var(--color-text)] uppercase tracking-wider">
                3. Firmas y Autorizaciones del Reporte
              </h2>
            </div>

            <div className="p-4 bg-[var(--color-background)] rounded-lg border border-[var(--color-border)] space-y-3">
              <div>
                <span className="text-[var(--color-text)] text-xs font-bold uppercase tracking-wider block">
                  Visibilidad de Bloques de Firma en el PDF
                </span>
                <span className="text-[var(--color-text-muted)] text-[11px] block mt-0.5">
                  Seleccioná las firmas que deseás incluir en el documento imprimible
                </span>
              </div>

              <div className="flex gap-2 flex-wrap">
                {[
                  { id: 'operator', label: 'Evaluador Técnico' },
                  { id: 'professional', label: 'Profesional H&S' },
                  { id: 'supervisor', label: 'Responsable Sector' }
                ].map((sig) => {
                  const isChecked = !!showSignatures[sig.id as keyof typeof showSignatures];
                  return (
                    <button
                      type="button"
                      key={sig.id}
                      onClick={() => setShowSignatures((s: any) => ({ ...s, [sig.id]: !isChecked }))}
                      className={`flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-bold border cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/40'
                          : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                      }`}
                    >
                      <CheckCircle2 size={14} className={isChecked ? 'text-[#16A34A]' : 'opacity-40'} />
                      <span>{sig.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Canvas de Dibujo de Firma */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {showSignatures.operator && (
                <div className="bg-[var(--color-background)] rounded-lg p-3 border border-[var(--color-border)] space-y-1">
                  <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase">
                    Firma Evaluador Técnico
                  </div>
                  <SignatureCanvas
                    onSave={(sig) => setForm((prev: any) => ({ ...prev, evaluatorSignature: sig || '' }))}
                    initialImage={form?.evaluatorSignature}
                    label=""
                  />
                </div>
              )}

              {showSignatures.professional && (
                <div className="bg-[var(--color-background)] rounded-lg p-3 border border-[var(--color-border)] space-y-1">
                  <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase">
                    Firma del Profesional
                  </div>
                  <SignatureCanvas
                    onSave={(sig) => setForm((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                    initialImage={form?.professionalSignature || professional?.signature}
                    label=""
                  />
                </div>
              )}

              {showSignatures.supervisor && (
                <div className="bg-[var(--color-background)] rounded-lg p-3 border border-[var(--color-border)] space-y-1">
                  <div className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase">
                    Firma Responsable Sector
                  </div>
                  <SignatureCanvas
                    onSave={(sig) => setForm((prev: any) => ({ ...prev, supervisorSignature: sig || '' }))}
                    initialImage={form?.supervisorSignature}
                    label=""
                  />
                </div>
              )}
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="flex items-center justify-end gap-2.5 pt-2 pb-6">
            <button
              type="button"
              onClick={() => requirePro(() => setShowShareModal(true))}
              className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Share2 size={14} /> Compartir
            </button>

            <button
              type="button"
              onClick={() => requirePro(() => window.print())}
              className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer size={14} /> Imprimir PDF
            </button>

            <button
              type="button"
              onClick={() => requirePro(handleSave)}
              className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <CheckCircle2 size={15} /> Guardar Simulación
            </button>
          </div>

        </div>

        {/* Portal Offscreen para PDF Vectorial (Compartir e Imprimir) */}
        <div
          id="pdf-portal-container"
          className="ats-pdf-offscreen"
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '-9999px',
            top: '-99999px',
            width: '210mm',
            height: 'auto',
            overflow: 'visible',
            opacity: 1,
            pointerEvents: 'none',
            zIndex: -9999,
            background: '#ffffff'
          }}
        >
          <EvacuationPdfGenerator
            data={{
              ...form,
              calculatedTime: results.total,
              flowTime: results.flowTime,
              travelTime: results.travelTime,
              uasEval,
              professionalSignature: form?.professionalSignature || professional?.signature,
              professionalName: form?.professionalName || professional?.name,
              professionalLicense: form?.professionalLicense || professional?.license,
              professionalStamp: form?.professionalStamp || professional?.stamp,
              signatures: {
                evaluator: form?.evaluatorSignature || form?.signatures?.evaluator || '',
                manager: form?.supervisorSignature || form?.signatures?.manager || ''
              }
            }}
          />
        </div>

      </div>
    </AnimatedPage>
  );
}