import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive, Download, CheckCircle2,
  Building, Shield, FileText, Check,
  Folder, FolderArchive, Layers,
  Clock, ShieldAlert, AlertTriangle, HardHat,
  Info, Lock
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import toast from 'react-hot-toast';
import {
  generateDossierZipArchive,
  collectDossierData,
  evaluateDossierReadiness,
  buildDossierZipFileName,
  formatArgDate,
  DossierGenerationProgress
} from '../utils/dossierZipGenerator';

interface HistoricalDossier {
  id: string;
  date: string;
  auditType: string;
  sectionsCount: number;
  fileName: string;
}

const STORAGE_DOSSIER_KEY = 'hys_dossier_history';

export default function DossierZipManager(): React.ReactElement | null {
  const { companies, activeCompany, activeCompanyId, setActiveCompanyId, isAllCompanies } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const navigate = useNavigate();

  // Opciones de auditoría
  const [selectedAuditProfile, setSelectedAuditProfile] = useState<string>('art');

  // Datos de la empresa (siempre desde empresa real seleccionada, sin defaults hardcodeados)
  const [companyName, setCompanyName] = useState('');
  const [companyCuit, setCompanyCuit] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [inspectorName, setInspectorName] = useState('');
  const [inspectorReg, setInspectorReg] = useState('');

  // Secciones seleccionadas para incluir en el ZIP
  const [sections, setSections] = useState<Record<string, boolean>>({
    programas: true,
    mediciones: true,
    equipos: true,
    permisos: false,
    personal: true
  });

  // Confidencialidad médica (Ley 26.529) y respaldo JSON técnico (ambos desactivados por defecto)
  const [includeMedicalSensitive, setIncludeMedicalSensitive] = useState(false);
  const [includeJsonManifest, setIncludeJsonManifest] = useState(false);

  // Estado de generación
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<DossierGenerationProgress | null>(null);

  // Historial de descargas
  const [history, setHistory] = useState<HistoricalDossier[]>([]);

  const hasSingleCompanySelected = Boolean(activeCompany && !isAllCompanies);

  useEffect(() => {
    if (activeCompany && !isAllCompanies) {
      setCompanyName(activeCompany.name || '');
      setCompanyCuit(activeCompany.cuit || '');
      setCompanyAddress(activeCompany.address || '');
    } else {
      setCompanyName('');
      setCompanyCuit('');
      setCompanyAddress('');
    }

    try {
      const pdRaw = localStorage.getItem('personalData');
      if (pdRaw) {
        const pd = JSON.parse(pdRaw);
        const profName = pd.fullName || pd.name;
        const profMat = pd.matricula || pd.license;
        if (profName) setInspectorName(String(profName).trim());
        if (profMat) setInspectorReg(String(profMat).trim());
      }
    } catch {
      // Ignorar error de parsing
    }

    try {
      const stored = localStorage.getItem(STORAGE_DOSSIER_KEY);
      if (stored) {
        setHistory(JSON.parse(stored));
      }
    } catch {
      // Ignorar error de parsing
    }
  }, [activeCompany, isAllCompanies, syncPulse]);

  // Aplicar perfiles de auditoría preconfigurados
  const handleSelectAuditProfile = (profile: string) => {
    setSelectedAuditProfile(profile);
    if (profile === 'art') {
      setSections({
        programas: true,
        mediciones: true,
        equipos: true,
        permisos: false,
        personal: true
      });
      toast.success('Perfil Auditoría ART aplicado: RGRL, RAR, EPP, Capacitaciones y Mediciones Anuales');
    } else if (profile === 'bomberos') {
      setSections({
        programas: false,
        mediciones: true,
        equipos: true,
        permisos: false,
        personal: false
      });
      setIncludeMedicalSensitive(false);
      toast.success('Perfil Bomberos / Municipal aplicado: Carga de Fuego, Extintores y PAT (sin datos médicos)');
    } else if (profile === 'iso') {
      setSections({
        programas: true,
        mediciones: true,
        equipos: true,
        permisos: true,
        personal: true
      });
      toast.success('Perfil ISO 45001 aplicado: Auditoría integral completa');
    } else if (profile === 'srt') {
      setSections({
        programas: true,
        mediciones: true,
        equipos: true,
        permisos: true,
        personal: true
      });
      toast.success('Perfil SRT / Ministerio aplicado: Inspección Integral de H&S');
    }
  };

  const toggleSection = (key: string) => {
    setSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const activeSectionsCount = Object.values(sections).filter(Boolean).length;

  // Recolección real filtrada estrictamente por empresa única seleccionada
  const dossierSnapshot = useMemo(
    () =>
      hasSingleCompanySelected && activeCompany?.name
        ? collectDossierData(activeCompany.name, undefined, { includeMedicalSensitive })
        : collectDossierData('__NO_COMPANY_SELECTED__', () => [], { includeMedicalSensitive }),
    [hasSingleCompanySelected, activeCompany?.name, includeMedicalSensitive, syncPulse]
  );

  // Semáforo documental con evaluación real de vigencias y vencimientos
  const srtReadiness = useMemo(
    () => evaluateDossierReadiness(dossierSnapshot),
    [dossierSnapshot]
  );

  const zipPreviewFileName = useMemo(
    () => buildDossierZipFileName(companyName || activeCompany?.name || 'Empresa'),
    [companyName, activeCompany?.name]
  );

  const handleGenerateZip = async () => {
    if (!hasSingleCompanySelected || !companyName.trim()) {
      toast.error('Seleccioná una única empresa antes de generar el Dossier ZIP (Ley 25.326).');
      return;
    }
    if (activeSectionsCount === 0) {
      toast.error('Seleccioná al menos una carpeta para compilar el archivo ZIP.');
      return;
    }

    setIsGenerating(true);
    setProgress({ currentStep: 'Preparando documentos y estructuras...', percentage: 0, completed: false });

    try {
      const auditLabel =
        selectedAuditProfile === 'art'
          ? 'Auditoría Periódica de ART (Ley 24.557)'
          : selectedAuditProfile === 'bomberos'
          ? 'Inspección Municipal y Habilitación de Bomberos'
          : selectedAuditProfile === 'iso'
          ? 'Auditoría de Certificación ISO 45001'
          : 'Inspección Oficial SRT / Ministerio de Trabajo';

      const generatedFileName = await generateDossierZipArchive(
        companyName.trim(),
        companyCuit.trim(),
        companyAddress.trim(),
        sections,
        auditLabel,
        (p) => setProgress(p),
        {
          inspectorName: inspectorName.trim(),
          inspectorReg: inspectorReg.trim(),
          companyFilter: activeCompany?.name || companyName.trim(),
          snapshot: dossierSnapshot,
          includeMedicalSensitive,
          includeJsonManifest,
        }
      );

      const newHistoryItem: HistoricalDossier = {
        id: `dos-${Date.now()}`,
        date: formatArgDate(new Date()),
        auditType: auditLabel,
        sectionsCount: activeSectionsCount,
        fileName: generatedFileName
      };

      const updatedHistory = [newHistoryItem, ...history.slice(0, 9)];
      setHistory(updatedHistory);
      localStorage.setItem(STORAGE_DOSSIER_KEY, JSON.stringify(updatedHistory));
      syncCollection(STORAGE_DOSSIER_KEY, updatedHistory);

      toast.success(`¡Dossier ZIP compilado con ${dossierSnapshot.totalRecords} registros reales!`);
    } catch (error) {
      console.error('Error generando dossier ZIP:', error);
      toast.error('Ocurrió un error al compilar el archivo ZIP');
    } finally {
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const inputClass =
    'w-full px-3 h-10 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B] transition-colors';

  const cleanInspectorDisplay = (inspectorName || 'Profesional HyS').trim();

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-5">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Dossier ZIP — Legajo Único' }
          ]}
          title="Dossier de Inspección & Legajo Único"
          subtitle="Compilador integral en formato ZIP por carpetas para auditorías de ART, Municipios, ISO 45001 y SRT"
          action={
            <button
              type="button"
              disabled={isGenerating || !hasSingleCompanySelected || activeSectionsCount === 0}
              onClick={handleGenerateZip}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 disabled:cursor-not-allowed text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download size={15} />
              <span>
                {isGenerating
                  ? 'Compilando ZIP...'
                  : `Descargar Dossier ZIP (${activeSectionsCount} ${activeSectionsCount === 1 ? 'carpeta' : 'carpetas'})`}
              </span>
            </button>
          }
        />

        {/* Alerta de selección obligatoria de empresa (Ley 25.326) + Selector directo */}
        <div
          className={`rounded-lg p-4 border flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            hasSingleCompanySelected
              ? 'bg-[var(--color-surface)] border-[var(--color-border)]'
              : 'bg-amber-500/10 border-amber-500/40'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {hasSingleCompanySelected ? (
              <Building size={18} className="text-[#F59E0B] shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--color-text)]">
                {hasSingleCompanySelected
                  ? `Empresa seleccionada para el Dossier: ${activeCompany?.name}`
                  : 'Seleccioná una única empresa para armar el Dossier ZIP (Protección de Datos — Ley 25.326)'}
              </div>
              <p className="m-0 text-[11px] text-[var(--color-text-muted)] mt-0.5">
                {hasSingleCompanySelected
                  ? 'Todos los registros y protocolos empaquetados corresponden exclusivamente a esta razón social.'
                  : 'Por confidencialidad no se permite mezclar registros de "Todas las Empresas" en un mismo paquete ZIP.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={activeCompanyId}
              onChange={(e) => setActiveCompanyId(e.target.value)}
              aria-label="Seleccionar empresa para el Dossier"
              className="h-10 px-3 py-2 leading-normal rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold outline-none focus:border-[#F59E0B] min-w-[230px]"
            >
              <option value="all">— Seleccionar empresa puntual —</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}{c.cuit ? ` (${c.cuit})` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Semáforo de Carpeta de Inspección SRT con Vigencias Reales */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Shield size={13} className="text-[#F59E0B]" />
                <span>
                  Semáforo de Vigencia Documental · {hasSingleCompanySelected ? activeCompany?.name : 'Sin empresa seleccionada'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[var(--color-text)] m-0 mt-1">
                {!hasSingleCompanySelected
                  ? 'Elegí una empresa para verificar vigencias y vencimientos'
                  : srtReadiness.totalExpired > 0
                  ? `Estado documental: ${srtReadiness.vigenteCount}/${srtReadiness.total} rubros vigentes · ${srtReadiness.totalExpired} vencimiento(s) a regularizar`
                  : `Estado documental listo para ART / SRT: ${srtReadiness.vigenteCount}/${srtReadiness.total} rubros vigentes (${srtReadiness.pct}%)`}
              </h3>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] w-fit">
              {dossierSnapshot.totalRecords} registros de la empresa
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {srtReadiness.items.map((item) => {
              const isVigente = item.status === 'vigente';
              const isObservado = item.status === 'observado';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  style={{ boxShadow: 'none' }}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-2 min-w-0">
                    {isVigente ? (
                      <CheckCircle2 size={15} className="text-[#16a34a] shrink-0" />
                    ) : isObservado ? (
                      <AlertTriangle size={15} className="text-red-500 shrink-0" />
                    ) : (
                      <Info size={15} className="text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ml-2"
                    style={{
                      color: isVigente ? '#16a34a' : isObservado ? '#dc2626' : '#64748b',
                      backgroundColor: isVigente
                        ? 'rgba(22,163,74,0.12)'
                        : isObservado
                        ? 'rgba(220,38,38,0.12)'
                        : 'rgba(100,116,139,0.12)'
                    }}
                  >
                    {isVigente
                      ? `Vigente (${item.count})`
                      : isObservado
                      ? `${item.expiredCount} venc.`
                      : 'Sin registros'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Perfiles de Auditoría Rápida */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
          <div>
            <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)]">
              Perfiles de Auditoría e Inspección
            </h3>
            <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
              Seleccioná el destinatario para preconfigurar automáticamente las carpetas y exigencias legales
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'art',
                title: 'Auditoría ART',
                sub: 'RGRL (Res. 463/09), RAR (Res. 37/10), EPP (Res. 299/11), Capacitaciones (Res. 905/15) y Mediciones Anuales',
                badge: 'Ley 24.557'
              },
              {
                id: 'bomberos',
                title: 'Bomberos / Municipal',
                sub: 'Carga de Fuego, Extintores y Puesta a Tierra (sin datos médicos)',
                badge: 'Dec. 351/79'
              },
              {
                id: 'iso',
                title: 'ISO 45001 / Corporativo',
                sub: 'Matriz Legal, PTS, CAPA, Mediciones y Control de Cambios',
                badge: 'ISO 45001'
              },
              {
                id: 'srt',
                title: 'SRT / Ministerio',
                sub: 'Inspección Integral de H&S y Relevamientos',
                badge: 'Ley 19.587'
              }
            ].map((profile) => {
              const isSelected = selectedAuditProfile === profile.id;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => handleSelectAuditProfile(profile.id)}
                  style={{
                    boxShadow: 'none',
                    borderColor: isSelected ? '#F59E0B' : 'var(--color-border)',
                    backgroundColor: isSelected ? 'rgba(245, 158, 11, 0.08)' : 'var(--color-background)'
                  }}
                  className="p-3.5 rounded-md border cursor-pointer transition-colors text-left"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                      {profile.badge}
                    </span>
                    {isSelected && <CheckCircle2 size={15} className="text-[#F59E0B]" />}
                  </div>
                  <h4 className="m-0 font-bold text-[var(--color-text)] text-sm">{profile.title}</h4>
                  <p className="m-0 text-[11px] text-[var(--color-text-muted)] mt-1 leading-snug">{profile.sub}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sección de Configuración de Datos + Selector de Carpetas */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-1 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
            <div>
              <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
                <Building size={15} className="text-[#F59E0B]" />
                Datos del Establecimiento
              </h3>
              <p className="m-0 text-xs text-[var(--color-text-muted)] mt-1">
                Encabezará el acta de entrega y la carátula técnica del ZIP.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Razón Social de la Empresa</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Seleccioná una empresa arriba..."
                  style={{ marginBottom: 0 }}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">CUIT / Identificación Tributaria</label>
                <input
                  type="text"
                  value={companyCuit}
                  onChange={(e) => setCompanyCuit(e.target.value)}
                  placeholder="XX-XXXXXXXX-X"
                  style={{ marginBottom: 0 }}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Domicilio / Planta Industrial</label>
                <input
                  type="text"
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Domicilio del establecimiento..."
                  style={{ marginBottom: 0 }}
                  className={inputClass}
                />
              </div>

              <div className="pt-2 border-t border-[var(--color-border)]">
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Profesional HyS Firmante</label>
                <input
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  placeholder="Nombre y Apellido"
                  style={{ marginBottom: 0 }}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Matrícula Profesional Habilitante</label>
                <input
                  type="text"
                  value={inspectorReg}
                  onChange={(e) => setInspectorReg(e.target.value)}
                  placeholder="Mat. N°..."
                  style={{ marginBottom: 0 }}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Selector de Carpetas y Estructura del ZIP */}
          <div className="lg:col-span-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4 flex flex-col justify-between">
            <div>
              <div className="mb-4">
                <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
                  <Folder size={15} className="text-[#F59E0B]" />
                  Estructura de Carpetas a Empaquetar
                </h3>
                <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                  Seleccioná los módulos que formarán parte del archivo ZIP ({activeSectionsCount} de 5 seleccionados)
                </p>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    key: 'programas',
                    folder: '01_Programas_y_Matriz_Legal/',
                    title: 'Programas de Gestión y Matriz Legal',
                    desc: 'Matriz ISO 45001 & Ley 19.587, RGRL, RAR, Auditorías Internas y Acciones CAPA.',
                    count: dossierSnapshot.folderCounts.programas,
                    icon: <FileText size={16} />
                  },
                  {
                    key: 'mediciones',
                    folder: '02_Protocolos_Mediciones_Dec351/',
                    title: 'Protocolos Oficiales de Medición (Dec. 351/79)',
                    desc: 'Carga de Fuego (Anexo VII), Iluminación (Res. 84/12), Ruido (Res. 85/12), PAT (Res. 900/15) y Ventilación.',
                    count: dossierSnapshot.folderCounts.mediciones,
                    icon: <Layers size={16} />
                  },
                  {
                    key: 'equipos',
                    folder: '03_Equipos_y_Maquinarias_Criticas/',
                    title: 'Maquinarias, Extintores y Checklists',
                    desc: 'Inventario de Extintores (IRAM 3517-II), Autoelevadores (Res. SRT 960/15) y Checklists.',
                    count: dossierSnapshot.folderCounts.equipos,
                    icon: <ShieldAlert size={16} />
                  },
                  {
                    key: 'permisos',
                    folder: '04_Permisos_Alto_Riesgo_y_ATS/',
                    title: 'Permisos de Trabajo de Alto Riesgo y ATS',
                    desc: 'Análisis de Trabajo Seguro (ATS) y Permisos PTAR (Altura, Caliente, Confinados, LOTO).',
                    count: dossierSnapshot.folderCounts.permisos,
                    icon: <Shield size={16} />
                  },
                  {
                    key: 'personal',
                    folder: '05_Personal_Capacitacion_y_EPP/',
                    title: 'Personal, Capacitaciones y EPP',
                    desc: "Constancias EPP Res. SRT 299/11, Capacitaciones Res. 905/15, Charlas 5' y Contratistas.",
                    count: dossierSnapshot.folderCounts.personal,
                    icon: <HardHat size={16} />
                  }
                ].map((sec) => {
                  const active = !!sections[sec.key];
                  return (
                    <div key={sec.key} className="space-y-1.5">
                      <div
                        onClick={() => toggleSection(sec.key)}
                        style={{
                          borderColor: active ? '#F59E0B' : 'var(--color-border)',
                          backgroundColor: active ? 'var(--color-background)' : 'transparent',
                          opacity: active ? 1 : 0.65
                        }}
                        className="p-3.5 rounded-md border cursor-pointer transition-colors flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="text-[var(--color-text-muted)] shrink-0 mt-0.5">{sec.icon}</span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-[var(--color-text)]">{sec.folder}</span>
                              <span className="font-semibold text-xs text-[var(--color-text)]">{sec.title}</span>
                              <span
                                className="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
                                style={{
                                  color: sec.count > 0 ? '#16a34a' : 'var(--color-text-muted)',
                                  backgroundColor: sec.count > 0 ? 'rgba(22,163,74,0.12)' : 'var(--color-surface)'
                                }}
                              >
                                {sec.count} reg.
                              </span>
                            </div>
                            <p className="m-0 text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">{sec.desc}</p>
                          </div>
                        </div>
                        <div className="shrink-0 pt-0.5">
                          <div
                            className="w-5 h-5 rounded flex items-center justify-center border transition-colors"
                            style={{
                              backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                              borderColor: active ? '#F59E0B' : 'var(--color-border)',
                              color: '#0B0D10'
                            }}
                          >
                            {active && <Check size={13} strokeWidth={3} />}
                          </div>
                        </div>
                      </div>

                      {/* Toggle independiente de confidencialidad médica para Carpeta 05 */}
                      {sec.key === 'personal' && active && (
                        <label className="ml-4 flex items-center gap-2.5 px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={includeMedicalSensitive}
                            onChange={(e) => setIncludeMedicalSensitive(e.target.checked)}
                            className="accent-[#F59E0B] w-4 h-4 shrink-0"
                          />
                          <Lock size={13} className="text-amber-500 shrink-0" />
                          <span className="text-[var(--color-text)] font-medium">
                            Incluir Aptitudes Médicas / PSA (Confidencial — Ley 26.529)
                          </span>
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Opciones avanzadas + Progreso + Botón de Descarga ZIP */}
            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
              <label className="flex items-center gap-2.5 text-xs text-[var(--color-text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeJsonManifest}
                  onChange={(e) => setIncludeJsonManifest(e.target.checked)}
                  className="accent-[#F59E0B] w-4 h-4 shrink-0"
                />
                <span>Incluir respaldo técnico JSON (RESUMEN_DATOS_DOSSIER.json)</span>
              </label>

              {isGenerating && progress && (
                <div className="p-3.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--color-text)]">{progress.currentStep}</span>
                    <span className="font-mono font-bold text-[#F59E0B]">{progress.percentage}%</span>
                  </div>
                  <div className="w-full bg-[var(--color-border)] rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-[#F59E0B] h-full transition-all duration-300"
                      style={{ width: `${progress.percentage}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerateZip}
                disabled={isGenerating || !hasSingleCompanySelected || activeSectionsCount === 0}
                style={{ boxShadow: 'none' }}
                className="w-full py-3 px-5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-sm border-none transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Archive size={17} />
                {isGenerating
                  ? 'Compilando y Comprimiendo Archivo ZIP...'
                  : !hasSingleCompanySelected
                  ? 'Seleccioná una empresa para generar el Dossier ZIP'
                  : `Generar y Descargar Dossier ZIP (${activeSectionsCount} ${activeSectionsCount === 1 ? 'Carpeta' : 'Carpetas'})`}
              </button>
            </div>
          </div>
        </div>

        {/* Vista previa de cómo lo recibe el auditor */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
              <FolderArchive size={15} className="text-[#F59E0B]" />
              Estructura Final del Paquete ZIP (Árbol de Directorios)
            </h3>
            <span className="text-xs text-[var(--color-text-muted)]">Listo para descomprimir por auditores de ART o SRT</span>
          </div>

          <div className="bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-4 font-mono text-xs text-[var(--color-text)] overflow-x-auto leading-relaxed">
            <p className="font-bold mb-1.5 text-[var(--color-text)]">
              [ZIP] {zipPreviewFileName}
            </p>
            <p className="text-[#d97706] ml-4 m-0">
              ├── 00_INDICE_Y_ACTA_DEL_DOSSIER.pdf (Carátula técnica y acta de entrega firmada por {cleanInspectorDisplay})
            </p>
            {sections['programas'] && (
              <>
                <p className="ml-4 m-0 font-semibold">├── 01_Programas_y_Matriz_Legal/ ({dossierSnapshot.folderCounts.programas} reg.)</p>
                <p className="text-[var(--color-text-muted)] ml-8 m-0">│   └── Matriz_Cumplimiento_Legal_y_CAPA.pdf</p>
              </>
            )}
            {sections['mediciones'] && (
              <>
                <p className="ml-4 m-0 font-semibold">├── 02_Protocolos_Mediciones_Dec351/ ({dossierSnapshot.folderCounts.mediciones} reg.)</p>
                <p className="text-[var(--color-text-muted)] ml-8 m-0">│   └── Protocolos_Mediciones_y_Carga_Fuego.pdf</p>
              </>
            )}
            {sections['equipos'] && (
              <>
                <p className="ml-4 m-0 font-semibold">├── 03_Equipos_y_Maquinarias_Criticas/ ({dossierSnapshot.folderCounts.equipos} reg.)</p>
                <p className="text-[var(--color-text-muted)] ml-8 m-0">│   └── Registro_Extintores_Equipos_y_Checklists.pdf</p>
              </>
            )}
            {sections['permisos'] && (
              <>
                <p className="ml-4 m-0 font-semibold">├── 04_Permisos_Alto_Riesgo_y_ATS/ ({dossierSnapshot.folderCounts.permisos} reg.)</p>
                <p className="text-[var(--color-text-muted)] ml-8 m-0">│   └── Registro_ATS_y_Permisos_PTAR.pdf</p>
              </>
            )}
            {sections['personal'] && (
              <>
                <p className="ml-4 m-0 font-semibold">├── 05_Personal_Capacitacion_y_EPP/ ({dossierSnapshot.folderCounts.personal} reg.)</p>
                <p className="text-[var(--color-text-muted)] ml-8 m-0">│   └── Registro_EPP_Capacitaciones_y_Charlas.pdf</p>
                {includeMedicalSensitive && (
                  <p className="text-amber-600 dark:text-amber-400 ml-8 m-0">│   └── Anexo_Confidencial_Aptitudes_Medicas_y_PSA_Ley26529.pdf</p>
                )}
              </>
            )}
            {includeJsonManifest && (
              <p className="text-[#16a34a] ml-4 m-0">└── RESUMEN_DATOS_DOSSIER.json (Respaldo técnico — {dossierSnapshot.totalRecords} registros)</p>
            )}
          </div>
        </div>

        {/* Historial de Dossiers Generados */}
        {history.length > 0 && (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-3">
            <h4 className="m-0 font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-text)] flex items-center gap-2">
              <Clock size={14} className="text-[var(--color-text-muted)]" />
              Historial de Dossiers Generados en este Equipo
            </h4>

            <div className="divide-y divide-[var(--color-border)] text-xs">
              {history.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <span className="font-semibold text-[var(--color-text)] block truncate">{item.auditType}</span>
                    <p className="m-0 text-[11px] text-[var(--color-text-muted)] font-mono truncate">
                      {item.date} · {item.sectionsCount} secciones · {item.fileName}
                    </p>
                  </div>
                  <span className="font-mono inline-flex items-center gap-1 text-[#16a34a] text-[10px] font-bold bg-[#16a34a]/10 px-2 py-0.5 rounded border border-[#16a34a]/25 shrink-0">
                    <CheckCircle2 size={12} /> DESCARGADO
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AnimatedPage>
  );
}
