import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive, Download, CheckCircle2,
  Building, Shield, FileText, Check,
  Folder, Sparkles, FolderArchive, Layers,
  Clock, ShieldAlert, AlertTriangle, ArrowRight, HardHat,
  Info, Lock
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import ModuleHeader from '../components/ModuleHeader';
import AnimatedPage from '../components/AnimatedPage';
import toast from 'react-hot-toast';
import {
  generateDossierZipArchive,
  collectDossierData,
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
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const navigate = useNavigate();

  // Opciones de auditoría
  const [selectedAuditProfile, setSelectedAuditProfile] = useState<string>('art');

  // Datos de la empresa
  const [companyName, setCompanyName] = useState('');
  const [companyCuit, setCompanyCuit] = useState('');
  const [companyAddress, setCompanyAddress] = useState('Parque Industrial, Buenos Aires');
  const [inspectorName, setInspectorName] = useState('Lic. en Higiene y Seguridad');
  const [inspectorReg, setInspectorReg] = useState('Mat. Ley 19.587');

  // Secciones seleccionadas para incluir en el ZIP
  const [sections, setSections] = useState<Record<string, boolean>>({
    programas: true,
    mediciones: true,
    equipos: true,
    permisos: true,
    personal: true
  });

  // Estado de generación
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<DossierGenerationProgress | null>(null);

  // Historial de descargas
  const [history, setHistory] = useState<HistoricalDossier[]>([]);

  useEffect(() => {
    if (activeCompany) {
      setCompanyName(activeCompany.name || 'Establecimiento Industrial S.A.');
      setCompanyCuit(activeCompany.cuit || '30-71234567-8');
      if (activeCompany.address) setCompanyAddress(activeCompany.address);
    } else {
      setCompanyName('Establecimiento Industrial S.A.');
      setCompanyCuit('30-71234567-8');
    }

    try {
      const pdRaw = localStorage.getItem('personalData');
      if (pdRaw) {
        const pd = JSON.parse(pdRaw);
        const profName = pd.fullName || pd.name;
        const profMat = pd.matricula || pd.license;
        if (profName) setInspectorName(profName);
        if (profMat) setInspectorReg(profMat);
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
  }, [activeCompany, syncPulse]);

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
      toast.success('Perfil ART aplicado: Mediciones, Equipos, EPP y Matriz Legal');
    } else if (profile === 'bomberos') {
      setSections({
        programas: false,
        mediciones: true,
        equipos: false,
        permisos: true,
        personal: false
      });
      toast.success('Perfil Bomberos / Habilitación aplicado: Carga de Fuego y PAT');
    } else if (profile === 'iso') {
      setSections({
        programas: true,
        mediciones: true,
        equipos: true,
        permisos: true,
        personal: true
      });
      toast.success('Perfil ISO 45001 aplicado: Auditoría integral completa (100%)');
    } else if (profile === 'srt') {
      setSections({
        programas: true,
        mediciones: true,
        equipos: true,
        permisos: true,
        personal: true
      });
      toast.success('Perfil SRT / Ministerio aplicado: Paquete documental completo');
    }
  };

  const toggleSection = (key: string) => {
    setSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const activeSectionsCount = Object.values(sections).filter(Boolean).length;

  // Recolección real de todos los módulos filtrada por empresa activa
  const dossierSnapshot = useMemo(
    () => collectDossierData(activeCompany?.name || ''),
    [activeCompany?.name, syncPulse]
  );

  // Diagnóstico en vivo de la Carpeta de Inspección SRT basado en claves reales
  const srtReadiness = useMemo(() => {
    const items = [
      { id: 'rgrl', label: 'RGRL (Res. 463/09)', count: dossierSnapshot.rgrl.length, route: '/rgrl' },
      { id: 'rar', label: 'RAR (Res. 37/10)', count: dossierSnapshot.rar.length, route: '/rar' },
      { id: 'epp', label: 'Entrega EPP (Res. 299/11)', count: dossierSnapshot.ppe.length, route: '/ppe-tracker' },
      { id: 'cap', label: 'Capacitaciones y Charlas', count: dossierSnapshot.trainings.length + dossierSnapshot.toolboxTalks.length, route: '/training-management' },
      { id: 'ext', label: 'Extintores / Carga de Fuego', count: dossierSnapshot.extinguishers.length + dossierSnapshot.fireLoad.length, route: '/extintores' },
      { id: 'med', label: 'Mediciones (PAT / Lux / Ruido)', count: dossierSnapshot.lighting.length + dossierSnapshot.noise.length + dossierSnapshot.grounding.length + dossierSnapshot.ventilation.length, route: '/lighting' },
    ];
    const readyCount = items.filter((i) => i.count > 0).length;
    const pct = Math.round((readyCount / items.length) * 100);
    return { items, readyCount, total: items.length, pct };
  }, [dossierSnapshot]);

  const handleOneClickSrtZip = async () => {
    setSelectedAuditProfile('srt');
    const allSections = {
      programas: true,
      mediciones: true,
      equipos: true,
      permisos: true,
      personal: true,
    };
    setSections(allSections);
    setIsGenerating(true);
    setProgress({ currentStep: 'Compilando Carpeta de Inspección SRT completa...', percentage: 5, completed: false });
    try {
      const auditLabel = 'Inspección Oficial SRT / Ministerio de Trabajo';
      await generateDossierZipArchive(
        companyName,
        companyCuit,
        companyAddress,
        allSections,
        auditLabel,
        (p) => setProgress(p),
        {
          inspectorName,
          inspectorReg,
          companyFilter: activeCompany?.name || '',
          snapshot: dossierSnapshot,
        }
      );
      const newHistoryItem: HistoricalDossier = {
        id: `dos-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        auditType: auditLabel,
        sectionsCount: 5,
        fileName: `Carpeta_SRT_${companyName.replace(/[^a-zA-Z0-9]/g, '_')}.zip`,
      };
      const updatedHistory = [newHistoryItem, ...history.slice(0, 9)];
      setHistory(updatedHistory);
      localStorage.setItem(STORAGE_DOSSIER_KEY, JSON.stringify(updatedHistory));
      syncCollection(STORAGE_DOSSIER_KEY, updatedHistory);
      toast.success(`¡Carpeta SRT descargada (${dossierSnapshot.totalRecords} registros reales)!`);
    } catch (error) {
      console.error('Error generando carpeta SRT:', error);
      toast.error('Ocurrió un error al compilar la Carpeta SRT');
    } finally {
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const handleGenerateZip = async () => {
    if (activeSectionsCount === 0) {
      toast.error('Seleccione al menos una sección para compilar el archivo ZIP');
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

      await generateDossierZipArchive(
        companyName,
        companyCuit,
        companyAddress,
        sections,
        auditLabel,
        p => setProgress(p),
        {
          inspectorName,
          inspectorReg,
          companyFilter: activeCompany?.name || '',
          snapshot: dossierSnapshot,
        }
      );

      // Guardar en historial
      const newHistoryItem: HistoricalDossier = {
        id: `dos-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        auditType: auditLabel,
        sectionsCount: activeSectionsCount,
        fileName: `Dossier_Inspeccion_HyS_${companyName.replace(/[^a-zA-Z0-9]/g, '_')}.zip`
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
              disabled={isGenerating}
              onClick={handleOneClickSrtZip}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Download size={15} />
              <span>{isGenerating ? 'Compilando ZIP...' : 'Carpeta SRT en 1 Clic (ZIP)'}</span>
            </button>
          }
        />

        {/* Semáforo de Carpeta de Inspección SRT por Empresa Activa */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)]">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <Shield size={13} className="text-[#F59E0B]" />
                <span>
                  Carpeta de Inspección SRT · {activeCompany ? activeCompany.name : 'Todas las empresas'}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[var(--color-text)] m-0 mt-1">
                Estado documental listo para ART / SRT: {srtReadiness.readyCount}/{srtReadiness.total} rubros ({srtReadiness.pct}%)
              </h3>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] w-fit">
              {dossierSnapshot.totalRecords} registros totales
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {srtReadiness.items.map((item) => {
              const ready = item.count > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  style={{ boxShadow: 'none' }}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
                >
                  <span className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-2 min-w-0">
                    {ready ? (
                      <CheckCircle2 size={15} className="text-[#16a34a] shrink-0" />
                    ) : (
                      <AlertTriangle size={15} className="text-[#d97706] shrink-0" />
                    )}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className="font-mono text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ml-2"
                    style={{
                      color: ready ? '#16a34a' : '#d97706',
                      backgroundColor: ready ? 'rgba(22,163,74,0.12)' : 'rgba(217,119,6,0.12)'
                    }}
                  >
                    {ready ? `${item.count} reg.` : 'Cargar →'}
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
                sub: 'Res. SRT 960/15, 299/11 y Mediciones Anuales',
                badge: 'Ley 24.557'
              },
              {
                id: 'bomberos',
                title: 'Bomberos / Municipal',
                sub: 'Carga de Fuego, Extintores y Puesta a Tierra',
                badge: 'Dec. 351/79'
              },
              {
                id: 'iso',
                title: 'ISO 45001 / Corporativo',
                sub: 'Matriz Legal, PTS, CAPA y Control de Cambios',
                badge: 'ISO 45001'
              },
              {
                id: 'srt',
                title: 'SRT / Ministerio',
                sub: 'Inspección Pericial Completa y Relevamientos',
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
                Encabezará el acta de entrega y la carátula pericial del ZIP.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Razón Social de la Empresa</label>
                <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} style={{ marginBottom: 0 }} className={inputClass} />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">CUIT / Identificación Tributaria</label>
                <input type="text" value={companyCuit} onChange={(e) => setCompanyCuit(e.target.value)} style={{ marginBottom: 0 }} className={inputClass} />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Ubicación / Planta Industrial</label>
                <input type="text" value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} style={{ marginBottom: 0 }} className={inputClass} />
              </div>

              <div className="pt-2 border-t border-[var(--color-border)]">
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Profesional HyS Firmante</label>
                <input type="text" value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} style={{ marginBottom: 0 }} className={inputClass} />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)] mb-1">Matrícula Profesional Habilitante</label>
                <input type="text" value={inspectorReg} onChange={(e) => setInspectorReg(e.target.value)} style={{ marginBottom: 0 }} className={inputClass} />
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
                    desc: 'Carga de Fuego (Anexo VII), Iluminación (Res. 84), Ruido (Res. 85), PAT (Res. 900) y Ventilación.',
                    count: dossierSnapshot.folderCounts.mediciones,
                    icon: <Layers size={16} />
                  },
                  {
                    key: 'equipos',
                    folder: '03_Equipos_y_Maquinarias_Criticas/',
                    title: 'Maquinarias, Extintores y Checklists',
                    desc: 'Inventario de Extintores, Autoelevadores (Res. SRT 960/15) y Checklists de Inspección.',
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
                    desc: 'Constancias EPP Res. SRT 299/11, Capacitaciones Res. 905/15, Charlas 5\' y Aptitudes Médicas.',
                    count: dossierSnapshot.folderCounts.personal,
                    icon: <HardHat size={16} />
                  }
                ].map((sec) => {
                  const active = !!sections[sec.key];
                  return (
                    <div
                      key={sec.key}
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
                  );
                })}
              </div>
            </div>

            {/* Progreso y Botón de Descarga ZIP */}
            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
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
                disabled={isGenerating || activeSectionsCount === 0}
                style={{ boxShadow: 'none' }}
                className="w-full py-3 px-5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-sm border-none transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Archive size={17} />
                {isGenerating
                  ? 'Compilando y Comprimiendo Archivo ZIP...'
                  : `Generar y Descargar Dossier ZIP (${activeSectionsCount} Carpetas)`}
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
              [ZIP] Dossier_Inspeccion_HyS_{companyName.replace(/[^a-zA-Z0-9]/g, '_')}_{new Date().toISOString().split('T')[0]}.zip
            </p>
            <p className="text-[#d97706] ml-4 m-0">├── 00_INDICE_Y_ACTA_DEL_DOSSIER.pdf (Carátula pericial firmada por {inspectorName})</p>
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
              </>
            )}
            <p className="text-[#16a34a] ml-4 m-0">└── RESUMEN_DATOS_DOSSIER.json (Manifiesto de trazabilidad — {dossierSnapshot.totalRecords} registros)</p>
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
