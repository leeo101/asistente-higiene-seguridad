import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Factory, ArrowLeft, Save, Wind, Droplets,
  AlertTriangle, CheckCircle2, Info,
  Printer, Download, ShieldCheck
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import SignatureCanvas from '../components/SignatureCanvas';
import IndustrialEnvironmentPdfGenerator, {
  buildIndustrialEnvPdfFileName
} from '../components/IndustrialEnvironmentPdfGenerator';
import {
  EmissionSampleRecord,
  DISCHARGE_DESTINATION_LABELS,
  NORMATIVE_JURISDICTION_OPTIONS,
  evaluateIndustrialEnvironmentSample,
  buildEnvironmentalCapaPayload,
  type DischargeDestination,
  type NormativeJurisdiction,
} from '../data/industrialEnvironmentData';
import { safeGetLocalStorage } from '../utils/storageHelper';
import toast from 'react-hot-toast';
import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';

function toNumStr(v?: number): string {
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
}

function parseOptNum(s: string): number | undefined {
  const clean = s.trim().replace(',', '.');
  if (!clean) return undefined;
  const n = Number(clean);
  return Number.isFinite(n) ? n : undefined;
}

export default function IndustrialEnvironmentForm(): React.ReactElement | null {
  const navigate = useNavigate();
  const location = useLocation();
  const { companies, activeCompany, setActiveCompanyId } = useCompany();
  const { syncCollection } = useSync();

  const editRecord = (location.state as any)?.editRecord as EmissionSampleRecord | undefined;

  const [reportNumber] = useState(editRecord?.reportNumber || `AMB-${Date.now().toString().slice(-6)}`);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    editRecord?.companyId || activeCompany?.id || ''
  );
  const [date, setDate] = useState(editRecord?.date || new Date().toISOString().split('T')[0]);
  const [sampleType, setSampleType] = useState<'gas_emission' | 'liquid_effluent'>(
    editRecord?.sampleType || 'liquid_effluent'
  );
  const [pointName, setPointName] = useState(editRecord?.pointName || '');
  const [laboratoryName, setLaboratoryName] = useState(editRecord?.laboratoryName || '');
  const [sampleProtocolNumber, setSampleProtocolNumber] = useState(editRecord?.sampleProtocolNumber || '');
  const [responsibleAuditor, setResponsibleAuditor] = useState(editRecord?.responsibleAuditor || '');
  const [notes, setNotes] = useState(editRecord?.notes || '');
  const [auditorSig, setAuditorSig] = useState<string | null>(editRecord?.auditorSignature || null);

  // Jurisdicción / Marco normativo editable
  const [normativeJurisdiction, setNormativeJurisdiction] = useState<NormativeJurisdiction>(
    editRecord?.normativeJurisdiction || 'nacional_amba'
  );
  const [customNormativeRef, setCustomNormativeRef] = useState<string>(editRecord?.customNormativeRef || '');

  // Límites editables opcionales (cuando normativa es personalizada)
  const [customPhMin, setCustomPhMin] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.phMin));
  const [customPhMax, setCustomPhMax] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.phMax));
  const [customTempMax, setCustomTempMax] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.tempMax));
  const [customDbo5Max, setCustomDbo5Max] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.dbo5Max));
  const [customDqoMax, setCustomDqoMax] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.dqoMax));
  const [customOilsMax, setCustomOilsMax] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.oilsMax));
  const [customSettleableMax, setCustomSettleableMax] = useState<string>(toNumStr(editRecord?.customLiquidLimits?.settleableMax));

  const [customPmMax, setCustomPmMax] = useState<string>(toNumStr(editRecord?.customGasLimits?.pmMax));
  const [customCoMax, setCustomCoMax] = useState<string>(toNumStr(editRecord?.customGasLimits?.coMax));
  const [customNoxMax, setCustomNoxMax] = useState<string>(toNumStr(editRecord?.customGasLimits?.noxMax));
  const [customSo2Max, setCustomSo2Max] = useState<string>(toNumStr(editRecord?.customGasLimits?.so2Max));

  // Parámetros Gases (inician VACÍOS en nuevos registros)
  const [particulateMatter, setParticulateMatter] = useState<string>(toNumStr(editRecord?.gasParameters?.particulateMatterMgNm3));
  const [coPpm, setCoPpm] = useState<string>(toNumStr(editRecord?.gasParameters?.coPpm));
  const [noxMgNm3, setNoxMgNm3] = useState<string>(toNumStr(editRecord?.gasParameters?.noxMgNm3));
  const [so2MgNm3, setSo2MgNm3] = useState<string>(toNumStr(editRecord?.gasParameters?.so2MgNm3));
  const [gasFlowM3H, setGasFlowM3H] = useState<string>(toNumStr(editRecord?.gasParameters?.gasFlowM3H));
  const [gasTempC, setGasTempC] = useState<string>(toNumStr(editRecord?.gasParameters?.gasTempC));

  // Parámetros Líquidos (inician VACÍOS en nuevos registros)
  const [ph, setPh] = useState<string>(toNumStr(editRecord?.liquidParameters?.ph));
  const [tempC, setTempC] = useState<string>(toNumStr(editRecord?.liquidParameters?.tempC));
  const [dbo5MgL, setDbo5MgL] = useState<string>(toNumStr(editRecord?.liquidParameters?.dbo5MgL));
  const [dqoMgL, setDqoMgL] = useState<string>(toNumStr(editRecord?.liquidParameters?.dqoMgL));
  const [oilsAndGreaseMgL, setOilsAndGreaseMgL] = useState<string>(toNumStr(editRecord?.liquidParameters?.oilsAndGreaseMgL));
  const [settleableSolidsMlL, setSettleableSolidsMlL] = useState<string>(toNumStr(editRecord?.liquidParameters?.settleableSolidsMlL));
  const [dailyFlowM3Day, setDailyFlowM3Day] = useState<string>(toNumStr(editRecord?.liquidParameters?.dailyFlowM3Day));
  const [dischargeDestination, setDischargeDestination] = useState<DischargeDestination>(
    editRecord?.dischargeDestination || 'cloaca'
  );

  useEffect(() => {
    if (!selectedCompanyId && activeCompany?.id) {
      setSelectedCompanyId(activeCompany.id);
    }
  }, [activeCompany?.id, selectedCompanyId]);

  const resolvedCompany = useMemo(() => {
    if (selectedCompanyId) {
      const found = companies.find((c) => c.id === selectedCompanyId);
      if (found) return found;
    }
    return activeCompany || null;
  }, [selectedCompanyId, companies, activeCompany]);

  const resolvedCompanyName = resolvedCompany?.name || editRecord?.companyName || '';
  const resolvedCompanyCuit = resolvedCompany?.cuit || editRecord?.companyCuit || '';

  // Precargar profesional responsable y firma desde personalData si es un nuevo monitoreo
  useEffect(() => {
    if (editRecord) return;
    try {
      const pdRaw = localStorage.getItem('personalData');
      if (pdRaw) {
        const pd = JSON.parse(pdRaw);
        const name = pd.fullName || pd.name || '';
        const mat = pd.matricula || pd.license || '';
        if (name) {
          setResponsibleAuditor((prev) => prev || (mat ? `${name} (Mat. ${mat})` : name));
        }
      }
      const sigRaw = localStorage.getItem('signatureStampData');
      if (sigRaw) {
        const parsed = JSON.parse(sigRaw);
        if (parsed.signature) setAuditorSig((prev) => prev || parsed.signature);
      }
    } catch {}
  }, [editRecord]);

  const parsedGasParams = useMemo(
    () => ({
      particulateMatterMgNm3: parseOptNum(particulateMatter),
      coPpm: parseOptNum(coPpm),
      noxMgNm3: parseOptNum(noxMgNm3),
      so2MgNm3: parseOptNum(so2MgNm3),
      gasFlowM3H: parseOptNum(gasFlowM3H),
      gasTempC: parseOptNum(gasTempC),
    }),
    [particulateMatter, coPpm, noxMgNm3, so2MgNm3, gasFlowM3H, gasTempC]
  );

  const parsedLiquidParams = useMemo(
    () => ({
      ph: parseOptNum(ph),
      tempC: parseOptNum(tempC),
      dbo5MgL: parseOptNum(dbo5MgL),
      dqoMgL: parseOptNum(dqoMgL),
      oilsAndGreaseMgL: parseOptNum(oilsAndGreaseMgL),
      settleableSolidsMlL: parseOptNum(settleableSolidsMlL),
      dailyFlowM3Day: parseOptNum(dailyFlowM3Day),
    }),
    [ph, tempC, dbo5MgL, dqoMgL, oilsAndGreaseMgL, settleableSolidsMlL, dailyFlowM3Day]
  );

  const customLiquidLimitsObj = useMemo(
    () =>
      normativeJurisdiction === 'provincial_custom'
        ? {
            phMin: parseOptNum(customPhMin),
            phMax: parseOptNum(customPhMax),
            tempMax: parseOptNum(customTempMax),
            dbo5Max: parseOptNum(customDbo5Max),
            dqoMax: parseOptNum(customDqoMax),
            oilsMax: parseOptNum(customOilsMax),
            settleableMax: parseOptNum(customSettleableMax),
          }
        : undefined,
    [normativeJurisdiction, customPhMin, customPhMax, customTempMax, customDbo5Max, customDqoMax, customOilsMax, customSettleableMax]
  );

  const customGasLimitsObj = useMemo(
    () =>
      normativeJurisdiction === 'provincial_custom'
        ? {
            pmMax: parseOptNum(customPmMax),
            coMax: parseOptNum(customCoMax),
            noxMax: parseOptNum(customNoxMax),
            so2Max: parseOptNum(customSo2Max),
          }
        : undefined,
    [normativeJurisdiction, customPmMax, customCoMax, customNoxMax, customSo2Max]
  );

  // Evaluación dinámica según matriz, cuerpo receptor y jurisdicción
  const evaluation = useMemo(
    () =>
      evaluateIndustrialEnvironmentSample({
        sampleType,
        dischargeDestination,
        normativeJurisdiction,
        customNormativeRef,
        customLiquidLimits: customLiquidLimitsObj,
        customGasLimits: customGasLimitsObj,
        gasParameters: parsedGasParams,
        liquidParameters: parsedLiquidParams,
      }),
    [
      sampleType,
      dischargeDestination,
      normativeJurisdiction,
      customNormativeRef,
      customLiquidLimitsObj,
      customGasLimitsObj,
      parsedGasParams,
      parsedLiquidParams,
    ]
  );

  const isPending = evaluation.status === 'pending';
  const isCompliant = evaluation.status === 'compliant';
  const activeLiquidLimits = evaluation.liquidLimits;
  const activeGasLimits = evaluation.gasLimits;

  const currentRecord: EmissionSampleRecord = useMemo(
    () => ({
      id: editRecord?.id || `amb_${Date.now()}`,
      companyId: resolvedCompany?.id || editRecord?.companyId,
      companyName: resolvedCompanyName,
      companyCuit: resolvedCompanyCuit,
      reportNumber,
      date,
      sampleType,
      pointName: pointName.trim(),
      laboratoryName: laboratoryName.trim(),
      sampleProtocolNumber: sampleProtocolNumber.trim(),
      responsibleAuditor: responsibleAuditor.trim(),
      normativeJurisdiction,
      customNormativeRef: customNormativeRef.trim() || undefined,
      customLiquidLimits: customLiquidLimitsObj,
      customGasLimits: customGasLimitsObj,
      gasParameters: sampleType === 'gas_emission' ? parsedGasParams : undefined,
      liquidParameters: sampleType === 'liquid_effluent' ? parsedLiquidParams : undefined,
      complianceOverall: isCompliant ? 'compliant' : 'exceeded_limits',
      dischargeDestination: sampleType === 'liquid_effluent' ? dischargeDestination : undefined,
      auditorSignature: auditorSig || undefined,
      notes: notes.trim() || undefined,
      createdAt: editRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      editRecord,
      resolvedCompany?.id,
      resolvedCompanyName,
      resolvedCompanyCuit,
      reportNumber,
      date,
      sampleType,
      pointName,
      laboratoryName,
      sampleProtocolNumber,
      responsibleAuditor,
      normativeJurisdiction,
      customNormativeRef,
      customLiquidLimitsObj,
      customGasLimitsObj,
      parsedGasParams,
      parsedLiquidParams,
      isCompliant,
      dischargeDestination,
      auditorSig,
      notes,
    ]
  );

  const validateRequiredFields = (): string[] => {
    const missing: string[] = [];
    if (!resolvedCompanyName.trim()) missing.push('Empresa');
    if (!date.trim()) missing.push('Fecha de Muestreo');
    if (!pointName.trim()) missing.push('Punto de Toma / Chimenea / Cámara');
    if (!laboratoryName.trim()) missing.push('Laboratorio Analítico Habilitado');
    if (!evaluation.hasMeasuredParams) missing.push('al menos un parámetro medido');
    return missing;
  };

  const handleCreateEnvironmentalCapa = () => {
    const payload = buildEnvironmentalCapaPayload(currentRecord, resolvedCompanyName);
    if (!payload) {
      toast('No hay parámetros excedidos para derivar a CAPA.');
      return;
    }
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success('Acción CAPA ambiental creada y sincronizada ✅');
  };

  const handlePrintOrDownloadPdf = async (downloadOnly: boolean = false) => {
    const missing = validateRequiredFields();
    if (missing.length > 0) {
      toast.error(`Completá los campos obligatorios antes de exportar: ${missing.join(', ')}.`);
      return;
    }

    const fileName = buildIndustrialEnvPdfFileName(currentRecord);
    const toastId = toast.loading(downloadOnly ? 'Generando PDF A4...' : 'Preparando impresión A4...');
    try {
      await new Promise((r) => setTimeout(r, 120));
      if (downloadOnly) {
        const blob = await generatePdfBlob('pdf-industrial-env-form', false);
        await deliverPdfBlob(blob, fileName);
        toast.success('Protocolo ambiental descargado en PDF', { id: toastId });
      } else {
        await printElementAsDocument('pdf-industrial-env-form', fileName.replace(/\.pdf$/i, ''), false);
        toast.dismiss(toastId);
      }
    } catch (err) {
      console.error(err);
      toast.error('Error al generar el documento PDF', { id: toastId });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = validateRequiredFields();
    if (missing.length > 0) {
      toast.error(`Completá los campos obligatorios: ${missing.join(', ')}.`);
      return;
    }

    const raw = localStorage.getItem('industrial_environment_db');
    let list: EmissionSampleRecord[] = [];
    if (raw) {
      try {
        list = JSON.parse(raw);
      } catch {}
    }
    if (editRecord) {
      list = list.map((r) => (r.id === editRecord.id ? currentRecord : r));
    } else {
      list.unshift(currentRecord);
    }
    localStorage.setItem('industrial_environment_db', JSON.stringify(list));
    syncCollection('industrial_environment_db', list);

    toast.success(editRecord ? 'Monitoreo ambiental actualizado con éxito' : 'Monitoreo ambiental registrado con éxito');
    navigate('/industrial-environment');
  };

  const numericBorderColor = (valStr: string, isOk: boolean) => {
    if (!valStr.trim()) return { color: '#0f172a', borderColor: '#cbd5e1' };
    return isOk
      ? { color: '#047857', borderColor: '#10b981' }
      : { color: '#b91c1c', borderColor: '#ef4444' };
  };

  const phNum = parseOptNum(ph);
  const tempNum = parseOptNum(tempC);
  const dbo5Num = parseOptNum(dbo5MgL);
  const dqoNum = parseOptNum(dqoMgL);
  const oilsNum = parseOptNum(oilsAndGreaseMgL);
  const settNum = parseOptNum(settleableSolidsMlL);

  const pmNum = parseOptNum(particulateMatter);
  const coNum = parseOptNum(coPpm);
  const noxNum = parseOptNum(noxMgNm3);
  const so2Num = parseOptNum(so2MgNm3);

  return (
    <AnimatedPage>
      <div className="container max-w-5xl mx-auto px-4 sm:px-6 pb-24 min-h-[100vh] flex flex-col pt-2">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Efluentes y Emisiones', to: '/industrial-environment' },
            { label: editRecord ? 'Editar Monitoreo' : 'Nuevo Monitoreo' }
          ]}
          onBack={() => navigate('/industrial-environment')}
          title={editRecord ? 'Editar Monitoreo Ambiental' : 'Registrar Monitoreo Ambiental'}
          subtitle={
            sampleType === 'gas_emission'
              ? 'Ley N° 25.675 · Ley N° 20.284 · Carga de resultados de laboratorio de emisiones gaseosas'
              : 'Ley N° 25.675 · Cotejo interno de parámetros de efluentes líquidos industriales'
          }
        />

        <div className="w-full mt-2">
          {/* Barra Superior */}
          <div className="flex items-center justify-end mb-4 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePrintOrDownloadPdf(false)}
                title="Abrir cuadro de diálogo de impresión directa A4"
                style={{
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '7px 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  fontWeight: 800,
                  fontSize: '12px',
                  minHeight: 'unset',
                  boxShadow: 'none'
                }}
              >
                <Printer size={15} />
                <span>Imprimir Informe</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintOrDownloadPdf(true)}
                title="Descargar archivo PDF A4"
                style={{
                  backgroundColor: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '7px 14px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                  fontWeight: 800,
                  fontSize: '12px',
                  minHeight: 'unset',
                  boxShadow: 'none'
                }}
              >
                <Download size={15} />
                <span>Descargar PDF</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="space-y-6">
            {/* BLOQUE 1: Identificación del Monitoreo y Tipo */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 sm:p-7 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
                <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center flex-shrink-0">
                  <Factory size={22} />
                </div>
                <div>
                  <h2 style={{ color: '#0f172a' }} className="text-base font-extrabold m-0 dark:text-white">
                    1. Identificación del Monitoreo y Tipo de Muestra
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 m-0 font-medium">
                    Empresa, datos del protocolo de laboratorio habilitado y matriz ambiental
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Empresa / Establecimiento *
                  </label>
                  <select
                    value={selectedCompanyId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCompanyId(val);
                      if (val) setActiveCompanyId(val);
                    }}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-bold px-3 py-2 leading-normal border rounded-xl outline-none"
                    required
                  >
                    <option value="">— Seleccionar empresa —</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.cuit ? ` (${c.cuit})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    N° Informe Interno
                  </label>
                  <input
                    type="text"
                    value={reportNumber}
                    readOnly
                    style={{ backgroundColor: '#f1f5f9', color: '#334155', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-mono font-bold px-3 py-2 border rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Fecha de Muestreo *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-semibold px-3 py-2 border rounded-xl focus:border-teal-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Matriz Ambiental a Controlar *
                  </label>
                  <select
                    value={sampleType}
                    onChange={e => setSampleType(e.target.value as 'gas_emission' | 'liquid_effluent')}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-bold px-3 py-2 leading-normal border rounded-xl outline-none"
                  >
                    <option value="liquid_effluent">Efluentes Líquidos Industriales</option>
                    <option value="gas_emission">Emisiones Gaseosas (Chimeneas / Calderas)</option>
                  </select>
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Punto de Toma / Chimenea / Cámara *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Cámara de Toma Final o Chimenea Caldera 1"
                    value={pointName}
                    onChange={e => setPointName(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-semibold px-3 py-2 border rounded-xl outline-none"
                    required
                  />
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Laboratorio Analítico Habilitado *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Laboratorio Acreditado ISO 17025"
                    value={laboratoryName}
                    onChange={e => setLaboratoryName(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-semibold px-3 py-2 border rounded-xl outline-none"
                    required
                  />
                </div>

                <div className="md:col-span-3">
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    N° Protocolo de Laboratorio
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. PROT-2026-889 (referencia del ensayo emitido por el laboratorio)"
                    value={sampleProtocolNumber}
                    onChange={e => setSampleProtocolNumber(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-semibold px-3 py-2 border rounded-xl outline-none"
                  />
                </div>
              </div>
            </div>

            {/* BLOQUE 2: Parámetros del Ensayo y Jurisdicción */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 sm:p-7 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center flex-shrink-0">
                  {sampleType === 'gas_emission' ? <Wind size={22} /> : <Droplets size={22} />}
                </div>
                <div>
                  <h2 style={{ color: '#0f172a' }} className="text-base font-extrabold m-0 dark:text-white">
                    2. Parámetros Físico-Químicos Medidos y Marco Normativo
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 m-0 font-medium">
                    {evaluation.resolvedNormRef}
                  </p>
                </div>
              </div>

              {/* Selector de Jurisdicción / Marco Normativo Editable */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 dark:text-slate-200 uppercase tracking-wide mb-1">
                      Jurisdicción / Marco Normativo de Referencia
                    </label>
                    <select
                      value={normativeJurisdiction}
                      onChange={(e) => setNormativeJurisdiction(e.target.value as NormativeJurisdiction)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                      className="w-full h-10 px-3 py-2 leading-normal rounded-xl border text-xs font-bold outline-none"
                    >
                      {(Object.keys(NORMATIVE_JURISDICTION_OPTIONS) as NormativeJurisdiction[]).map((key) => (
                        <option key={key} value={key}>
                          {NORMATIVE_JURISDICTION_OPTIONS[key].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {sampleType === 'liquid_effluent' && (
                    <div>
                      <label className="block text-xs font-black text-blue-900 dark:text-blue-200 uppercase tracking-wide mb-1">
                        Destino de Vuelco / Cuerpo Receptor *
                      </label>
                      <select
                        value={dischargeDestination}
                        onChange={(e) => setDischargeDestination(e.target.value as DischargeDestination)}
                        style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#93c5fd' }}
                        className="w-full h-10 px-3 py-2 leading-normal rounded-xl border text-xs font-bold outline-none"
                      >
                        {(Object.keys(DISCHARGE_DESTINATION_LABELS) as DischargeDestination[]).map((dest) => (
                          <option key={dest} value={dest}>
                            {DISCHARGE_DESTINATION_LABELS[dest]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {normativeJurisdiction === 'provincial_custom' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">
                        Norma Provincial / Municipal Aplicable (editable)
                      </label>
                      <input
                        type="text"
                        value={customNormativeRef}
                        onChange={(e) => setCustomNormativeRef(e.target.value)}
                        placeholder={
                          sampleType === 'gas_emission'
                            ? 'Ej. Decreto Provincial / Ordenanza Municipal de Emisiones Gaseosas'
                            : 'Ej. Res. DGI Mendoza 778/96 · Dec. Córdoba 847/16 · Ley Santa Fe 11.220'
                        }
                        style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                        className="w-full h-9 px-3 text-xs font-semibold rounded-lg border outline-none"
                      />
                    </div>
                    {sampleType === 'liquid_effluent' ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                        {[
                          { label: 'pH Mín', val: customPhMin, set: setCustomPhMin, ph: String(activeLiquidLimits.phMin) },
                          { label: 'pH Máx', val: customPhMax, set: setCustomPhMax, ph: String(activeLiquidLimits.phMax) },
                          { label: 'Temp Máx', val: customTempMax, set: setCustomTempMax, ph: String(activeLiquidLimits.tempMax) },
                          { label: 'DBO5 Máx', val: customDbo5Max, set: setCustomDbo5Max, ph: String(activeLiquidLimits.dbo5Max) },
                          { label: 'DQO Máx', val: customDqoMax, set: setCustomDqoMax, ph: String(activeLiquidLimits.dqoMax) },
                          { label: 'Grasas Máx', val: customOilsMax, set: setCustomOilsMax, ph: String(activeLiquidLimits.oilsMax) },
                          { label: 'Sól. Sed. Máx', val: customSettleableMax, set: setCustomSettleableMax, ph: String(activeLiquidLimits.settleableMax) },
                        ].map((f) => (
                          <div key={f.label}>
                            <label className="block text-[10px] font-mono font-bold text-slate-500 uppercase mb-0.5">{f.label}</label>
                            <input
                              type="number"
                              step="0.1"
                              value={f.val}
                              onChange={(e) => f.set(e.target.value)}
                              placeholder={f.ph}
                              style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                              className="w-full h-8 px-2 text-xs font-mono rounded border outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {[
                          { label: 'MP Máx (mg/Nm³)', val: customPmMax, set: setCustomPmMax, ph: String(activeGasLimits.pmMax) },
                          { label: 'CO Máx (ppm)', val: customCoMax, set: setCustomCoMax, ph: String(activeGasLimits.coMax) },
                          { label: 'NOx Máx (mg/Nm³)', val: customNoxMax, set: setCustomNoxMax, ph: String(activeGasLimits.noxMax) },
                          { label: 'SO2 Máx (mg/Nm³)', val: customSo2Max, set: setCustomSo2Max, ph: String(activeGasLimits.so2Max) },
                        ].map((f) => (
                          <div key={f.label}>
                            <label className="block text-[10px] font-mono font-bold text-slate-500 uppercase mb-0.5">{f.label}</label>
                            <input
                              type="number"
                              value={f.val}
                              onChange={(e) => f.set(e.target.value)}
                              placeholder={f.ph}
                              style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                              className="w-full h-8 px-2 text-xs font-mono rounded border outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {sampleType === 'gas_emission' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Material Particulado (MP)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeGasLimits.pmMax} mg/Nm³</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 45"
                      value={particulateMatter}
                      onChange={e => setParticulateMatter(e.target.value)}
                      style={{ backgroundColor: '#ffffff', ...numericBorderColor(particulateMatter, pmNum !== undefined && pmNum <= activeGasLimits.pmMax) }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Monóxido de Carbono (CO)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeGasLimits.coMax} ppm</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 120"
                      value={coPpm}
                      onChange={e => setCoPpm(e.target.value)}
                      style={{ backgroundColor: '#ffffff', ...numericBorderColor(coPpm, coNum !== undefined && coNum <= activeGasLimits.coMax) }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Óxidos de Nitrógeno (NOx)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeGasLimits.noxMax} mg/Nm³</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 180"
                      value={noxMgNm3}
                      onChange={e => setNoxMgNm3(e.target.value)}
                      style={{ backgroundColor: '#ffffff', ...numericBorderColor(noxMgNm3, noxNum !== undefined && noxNum <= activeGasLimits.noxMax) }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Dióxido de Azufre (SO2)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeGasLimits.so2Max} mg/Nm³</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 65"
                      value={so2MgNm3}
                      onChange={e => setSo2MgNm3(e.target.value)}
                      style={{ backgroundColor: '#ffffff', ...numericBorderColor(so2MgNm3, so2Num !== undefined && so2Num <= activeGasLimits.so2Max) }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Caudal de Emisión (m³/h)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Referencia operativa</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 3500"
                      value={gasFlowM3H}
                      onChange={e => setGasFlowM3H(e.target.value)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Temperatura Gases (°C)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Referencia operativa</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 140"
                      value={gasTempC}
                      onChange={e => setGasTempC(e.target.value)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Potencial pH
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">
                      Rango: {activeLiquidLimits.phMin} – {activeLiquidLimits.phMax}
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Ej. 7.2"
                      value={ph}
                      onChange={e => setPh(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(ph, phNum !== undefined && phNum >= activeLiquidLimits.phMin && phNum <= activeLiquidLimits.phMax)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Temperatura (°C)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeLiquidLimits.tempMax} °C</span>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="Ej. 24"
                      value={tempC}
                      onChange={e => setTempC(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(tempC, tempNum !== undefined && tempNum <= activeLiquidLimits.tempMax)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      DBO5 (mg/L)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeLiquidLimits.dbo5Max} mg/L</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 85"
                      value={dbo5MgL}
                      onChange={e => setDbo5MgL(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(dbo5MgL, dbo5Num !== undefined && dbo5Num <= activeLiquidLimits.dbo5Max)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      DQO (mg/L)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeLiquidLimits.dqoMax} mg/L</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 220"
                      value={dqoMgL}
                      onChange={e => setDqoMgL(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(dqoMgL, dqoNum !== undefined && dqoNum <= activeLiquidLimits.dqoMax)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Grasas y Aceites (mg/L)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeLiquidLimits.oilsMax} mg/L</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 18"
                      value={oilsAndGreaseMgL}
                      onChange={e => setOilsAndGreaseMgL(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(oilsAndGreaseMgL, oilsNum !== undefined && oilsNum <= activeLiquidLimits.oilsMax)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Sólidos Sedim. 2h (ml/L)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Máx. {activeLiquidLimits.settleableMax} ml/L</span>
                    <input
                      type="number"
                      step="0.1"
                      placeholder="Ej. 0.4"
                      value={settleableSolidsMlL}
                      onChange={e => setSettleableSolidsMlL(e.target.value)}
                      style={{
                        backgroundColor: '#ffffff',
                        ...numericBorderColor(settleableSolidsMlL, settNum !== undefined && settNum <= activeLiquidLimits.settleableMax)
                      }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>

                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 sm:col-span-2">
                    <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1 dark:text-slate-200">
                      Caudal Diario de Vuelco (m³/día)
                    </label>
                    <span className="text-[10px] text-slate-500 block mb-1.5 font-mono">Referencia operativa declarada ante autoridad local</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ej. 45"
                      value={dailyFlowM3Day}
                      onChange={e => setDailyFlowM3Day(e.target.value)}
                      style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                      className="w-full text-base font-black px-2.5 py-1.5 rounded-lg border outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Tarjeta de Dictamen Inmediato de Cumplimiento */}
              <div
                style={{
                  backgroundColor: isPending ? '#f8fafc' : isCompliant ? '#f0fdf4' : '#fef2f2',
                  border: isPending ? '2px solid #cbd5e1' : isCompliant ? '2px solid #10b981' : '2px solid #ef4444',
                  borderRadius: '14px',
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div className="flex items-center gap-3">
                  {isPending ? (
                    <Info style={{ color: '#64748b', flexShrink: 0 }} size={24} />
                  ) : isCompliant ? (
                    <CheckCircle2 style={{ color: '#047857', flexShrink: 0 }} size={24} />
                  ) : (
                    <AlertTriangle style={{ color: '#b91c1c', flexShrink: 0 }} size={24} />
                  )}
                  <div>
                    <strong style={{ color: isPending ? '#334155' : isCompliant ? '#064e3b' : '#7f1d1d', fontSize: '13px', display: 'block' }}>
                      {isPending
                        ? 'Pendiente de carga de resultados'
                        : isCompliant
                        ? 'Resultado Conforme: Dentro de Límites de Referencia'
                        : `Resultado Excedido: ${evaluation.exceededParams.length} Parámetro(s) Fuera de Norma`}
                    </strong>
                    <p style={{ color: isPending ? '#64748b' : isCompliant ? '#047857' : '#991b1b', fontSize: '11.5px', margin: '2px 0 0 0' }}>
                      {isPending
                        ? 'Ingresá al menos un resultado informado por el laboratorio para calcular el dictamen de cumplimiento.'
                        : isCompliant
                        ? sampleType === 'gas_emission'
                          ? 'Todos los parámetros de emisión gaseosa cargados cumplen con los límites de referencia.'
                          : `Todos los parámetros del efluente cargados cumplen con los límites para ${activeLiquidLimits.label}.`
                        : evaluation.exceededParams.map((p) => `${p.name} (${p.value} vs ${p.limit})`).join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {!isPending && !isCompliant && (
                    <button
                      type="button"
                      onClick={handleCreateEnvironmentalCapa}
                      style={{
                        backgroundColor: '#b91c1c',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: '11px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      + Crear CAPA por desvío
                    </button>
                  )}
                  <span
                    style={{
                      backgroundColor: isPending ? '#64748b' : isCompliant ? '#10b981' : '#dc2626',
                      color: '#ffffff',
                      fontWeight: 900,
                      fontSize: '11px',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      textTransform: 'uppercase'
                    }}
                  >
                    {isPending ? 'PENDIENTE' : isCompliant ? 'CONFORME' : 'EXCEDIDO'}
                  </span>
                </div>
              </div>
            </div>

            {/* BLOQUE 3: Profesional Responsable H&S y Firma de Registro (sin campo duplicado de destino ni doble etiqueta) */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 sm:p-7 border border-slate-200 dark:border-slate-700 shadow-sm space-y-5">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-700">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center flex-shrink-0">
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <h2 style={{ color: '#0f172a' }} className="text-base font-extrabold m-0 dark:text-white">
                    3. Profesional Responsable H&S y Firma de Registro
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 m-0 font-medium">
                    Control y seguimiento interno H&S sobre el ensayo emitido por el laboratorio habilitado
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Profesional Responsable H&S *
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre, Apellido y Matrícula Profesional"
                    value={responsibleAuditor}
                    onChange={e => setResponsibleAuditor(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full h-10 text-xs font-semibold px-3 py-2 border rounded-xl outline-none"
                    required
                  />
                </div>

                <div>
                  <label style={{ color: '#334155' }} className="block text-xs font-bold mb-1.5 uppercase tracking-wider dark:text-slate-300">
                    Observaciones Técnicas o Recomendaciones (opcional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Detalle sobre estado del tratamiento de efluentes, limpieza de filtros o calibraciones..."
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={{ backgroundColor: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
                    className="w-full text-xs px-3 py-2 border rounded-xl outline-none"
                  />
                </div>
              </div>

              {/* Firma Digital (una única etiqueta limpia) */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
                <div className="max-w-md">
                  <SignatureCanvas
                    label="Firma del Profesional Responsable H&S"
                    onSave={setAuditorSig}
                    initialImage={auditorSig || undefined}
                  />
                </div>
              </div>
            </div>

            {/* BARRA DE BOTONES FINAL */}
            <div className="flex items-center justify-between flex-wrap gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => navigate('/industrial-environment')}
                style={{
                  color: '#475569',
                  backgroundColor: '#ffffff',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '10px',
                  padding: '10px 20px',
                  cursor: 'pointer',
                  fontWeight: 700,
                  fontSize: '13px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <ArrowLeft size={16} />
                <span>Cancelar</span>
              </button>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => handlePrintOrDownloadPdf(false)}
                  style={{
                    backgroundColor: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 20px',
                    fontSize: '13px',
                    fontWeight: 800,
                    borderRadius: '10px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: 'unset',
                    boxShadow: 'none'
                  }}
                >
                  <Printer size={16} />
                  <span>Imprimir Informe</span>
                </button>

                <button
                  type="button"
                  onClick={() => handlePrintOrDownloadPdf(true)}
                  style={{
                    backgroundColor: '#0d9488',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 20px',
                    fontSize: '13px',
                    fontWeight: 800,
                    borderRadius: '10px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: 'unset',
                    boxShadow: 'none'
                  }}
                >
                  <Download size={16} />
                  <span>Descargar PDF</span>
                </button>

                <button
                  type="submit"
                  style={{
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    border: 'none',
                    padding: '10px 24px',
                    fontSize: '13px',
                    fontWeight: 800,
                    borderRadius: '10px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    minHeight: 'unset',
                    boxShadow: 'none'
                  }}
                >
                  <Save size={16} />
                  <span>Guardar Monitoreo</span>
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Plantilla oficial A4 offscreen para impresión/descarga PDF */}
        <div className="ats-pdf-offscreen" aria-hidden="true">
          <IndustrialEnvironmentPdfGenerator
            record={currentRecord}
            elementId="pdf-industrial-env-form"
          />
        </div>
      </div>
    </AnimatedPage>
  );
}
