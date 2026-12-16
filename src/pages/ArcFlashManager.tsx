import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, Plus, Search, Calendar, FileText,
  Trash2, AlertTriangle, CheckCircle2, ShieldAlert,
  FileSpreadsheet, Eye, X, ShieldCheck, Printer, Download,
  Tag, Pencil, PauseCircle, PlayCircle, User, Shield
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ArcFlashPdfGenerator from '../components/ArcFlashPdfGenerator';
import ArcFlashLabelModal from '../components/ArcFlashLabelModal';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import { ArcFlashPermitData, PPE_CATEGORY_DESCRIPTIONS } from '../data/arcFlashData';
import toast from 'react-hot-toast';

export default function ArcFlashManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const [permits, setPermits] = useState<ArcFlashPermitData[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'completed' | 'suspended'>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewPermit, setViewPermit] = useState<ArcFlashPermitData | null>(null);
  const [labelPermit, setLabelPermit] = useState<ArcFlashPermitData | null>(null);
  const [targetPrintPermit, setTargetPrintPermit] = useState<ArcFlashPermitData | null>(null);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raw = localStorage.getItem('arc_flash_permits_db');
    if (raw) {
      try {
        setPermits(JSON.parse(raw));
      } catch (e) {
        console.error('Error loading arc flash permits', e);
      }
    }
  }, []);

  // KPIs Metrics idénticos a Aptitudes Médicas
  const metrics = useMemo(() => {
    const scoped = activeCompany
      ? permits.filter(p => !p.companyId || p.companyId === activeCompany.id)
      : permits;

    const total = scoped.length;
    const cat1 = scoped.filter(p => String(p.ppeCategory) === '1').length;
    const cat2 = scoped.filter(p => String(p.ppeCategory) === '2').length;
    const cat3 = scoped.filter(p => String(p.ppeCategory) === '3').length;
    const cat4 = scoped.filter(p => String(p.ppeCategory) === '4').length;
    const prohibited = scoped.filter(p => String(p.ppeCategory) === 'prohibited').length;
    const lowRisk = cat1 + cat2;
    const highRisk = cat3 + cat4;

    return { total, cat1, cat2, cat3, cat4, prohibited, lowRisk, highRisk };
  }, [permits, activeCompany]);

  const filtered = useMemo(() => {
    return permits.filter(p => {
      if (activeCompany && p.companyId && p.companyId !== activeCompany.id) return false;

      // Filtro de estado
      if (filterStatus !== 'all' && (p.status || 'active') !== filterStatus) return false;

      // Filtro de categorías
      if (filterCategory === 'low') {
        if (p.ppeCategory !== 1 && p.ppeCategory !== 2) return false;
      } else if (filterCategory === 'high') {
        if (p.ppeCategory !== 3 && p.ppeCategory !== 4) return false;
      } else if (filterCategory !== 'all') {
        if (String(p.ppeCategory) !== filterCategory) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          p.permitNumber?.toLowerCase().includes(q) ||
          p.panelOrEquipmentTag?.toLowerCase().includes(q) ||
          p.substationOrLocation?.toLowerCase().includes(q) ||
          p.leadElectrician?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [permits, activeCompany, filterCategory, filterStatus, searchTerm]);

  const updatePermitStatus = (id: string, status: ArcFlashPermitData['status']) => {
    const updated = permits.map((p) => (p.id === id ? { ...p, status } : p));
    setPermits(updated);
    localStorage.setItem('arc_flash_permits_db', JSON.stringify(updated));
    toast.success(
      status === 'completed'
        ? 'Permiso eléctrico cerrado / completado'
        : status === 'suspended'
        ? 'Permiso eléctrico suspendido'
        : 'Permiso eléctrico reactivado'
    );
  };

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = permits.filter(p => p.id !== deleteId);
    setPermits(updated);
    localStorage.setItem('arc_flash_permits_db', JSON.stringify(updated));
    setDeleteId(null);
    toast.success('Permiso de riesgo eléctrico eliminado');
  };

  const exportToCsv = () => {
    if (permits.length === 0) {
      toast.error('No hay permisos registrados para exportar.');
      return;
    }

    const headers = [
      'Nro Permiso',
      'Fecha',
      'Horario',
      'Tablero/Equipo',
      'Subestacion/Sector',
      'Tension (V)',
      'Cortocircuito (kA)',
      'Tiempo Apertura (s)',
      'Distancia Trabajo (cm)',
      'Energia Incidente (cal/cm2)',
      'Frontera Arco (m)',
      'Categoria EPP',
      'Clase Guantes',
      'Electricista Habilitado',
      'Supervisor HyS',
      'Estado'
    ];

    const rows = permits.map(p => [
      `"${p.permitNumber || ''}"`,
      `"${p.date || ''}"`,
      `"${p.startTime || ''} a ${p.endTime || ''}"`,
      `"${(p.panelOrEquipmentTag || '').replace(/"/g, '""')}"`,
      `"${(p.substationOrLocation || '').replace(/"/g, '""')}"`,
      p.nominalVoltageV || '',
      p.shortCircuitKa || '',
      p.clearingTimeSeconds || '',
      p.workingDistanceCm || '',
      p.calculatedIncidentEnergyCalCm2 || '',
      p.arcFlashBoundaryMeters || '',
      `"${p.ppeCategory === 'prohibited' ? 'PROHIBIDO' : `CAT ${p.ppeCategory}`}"`,
      `"Clase ${p.gloveClass || ''}"`,
      `"${(p.leadElectrician || '').replace(/"/g, '""')}"`,
      `"${(p.safetySupervisor || '').replace(/"/g, '""')}"`,
      `"${p.status || 'active'}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Permisos_Arco_Electrico_NFPA70E_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Padrón de permisos de arco eléctrico exportado a CSV.');
  };

  const exportPDF = (permit: ArcFlashPermitData, downloadOnly: boolean = false) => {
    setTargetPrintPermit(permit);
    setTimeout(async () => {
      const sanitizedTag = (permit.panelOrEquipmentTag || 'Tablero').replace(/\s+/g, '_');
      const fileName = `Permiso_Arco_Electrico_${permit.permitNumber}_${sanitizedTag}.pdf`;
      const targetId = viewPermit?.id === permit.id && !downloadOnly
        ? 'pdf-content-arc-flash-modal'
        : 'pdf-content-arc-flash-manager';

      if (downloadOnly) {
        const loadingToast = toast.loading('Generando documento PDF oficial...');
        try {
          const blob = await generatePdfBlob('pdf-content-arc-flash-manager', false);
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          toast.success('Permiso eléctrico descargado en PDF con firmas oficiales', { id: loadingToast });
        } catch (e) {
          console.error(e);
          toast.error('Error al generar PDF', { id: loadingToast });
        }
      } else {
        await printElementAsDocument(targetId, `Permiso de Trabajo con Tensión ${permit.permitNumber}`, false);
      }
    }, 150);
  };

  const getCategoryColor = (cat: any) => {
    switch (String(cat)) {
      case '1': return { border: '#059669', bg: 'rgba(5, 150, 105, 0.1)', text: '#059669', label: 'CAT 1 (≤ 4 cal/cm²)' };
      case '2': return { border: '#d97706', bg: 'rgba(217, 119, 6, 0.1)', text: '#d97706', label: 'CAT 2 (≤ 8 cal/cm²)' };
      case '3': return { border: '#ea580c', bg: 'rgba(234, 88, 12, 0.1)', text: '#ea580c', label: 'CAT 3 (≤ 25 cal/cm²)' };
      case '4': return { border: '#dc2626', bg: 'rgba(220, 38, 38, 0.1)', text: '#dc2626', label: 'CAT 4 (≤ 40 cal/cm²)' };
      case 'prohibited': return { border: '#7f1d1d', bg: 'rgba(127, 29, 29, 0.15)', text: '#7f1d1d', label: 'PELIGRO PROHIBIDO (> 40 cal)' };
      default: return { border: '#64748b', bg: 'rgba(100, 116, 139, 0.1)', text: '#64748b', label: 'EVALUADO' };
    }
  };

  return (
    <AnimatedPage>
      <div className="container pb-[6rem] min-h-[100vh] flex flex-col pt-4">
        <ModuleHeader
          title="Riesgo Eléctrico y Arco Eléctrico (Arc Flash)"
          subtitle="Cálculo de energía incidente (cal/cm²), categorías de EPP y permisos con tensión bajo NFPA 70E y Res. SRT 3068/14"
          action={
            <button
              type="button"
              onClick={() => navigate('/arc-flash/new')}
              style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
              className="px-4 py-2 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-95 transition-all"
            >
              <Plus size={15} />
              <span>Nuevo Permiso Eléctrico</span>
            </button>
          }
        />

        {/* Top Summary Cards (KPIs) — Uniformes y neutros */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          {[
            {
              key: 'all',
              label: 'Total Registrados',
              value: metrics.total,
              sub: 'Permisos documentados',
              dotColor: '#64748B',
              numClass: 'text-[var(--color-text)]',
            },
            {
              key: 'low',
              label: 'Bajo Riesgo (Cat 1-2)',
              value: metrics.lowRisk,
              sub: '≤ 8 cal/cm² (EPP Básico)',
              dotColor: '#16A34A',
              numClass: 'text-[#16A34A]',
            },
            {
              key: 'high',
              label: 'Alto Riesgo (Cat 3-4)',
              value: metrics.highRisk,
              sub: '≤ 40 cal/cm² (Traje y Escafandra)',
              dotColor: '#D97706',
              numClass: 'text-[#D97706] dark:text-[#F59E0B]',
            },
            {
              key: 'prohibited',
              label: 'Peligro Prohibido',
              value: metrics.prohibited,
              sub: '> 40 cal/cm² (Desenergizar)',
              dotColor: '#DC2626',
              numClass: 'text-[#DC2626] dark:text-[#F87171]',
            },
          ].map((kpi) => (
            <div
              key={kpi.key}
              onClick={() => setFilterCategory(kpi.key)}
              className={`p-4 rounded-lg bg-[var(--color-surface)] border transition-colors cursor-pointer ${
                filterCategory === kpi.key
                  ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                  : 'border-[var(--color-border)] hover:border-[var(--color-border-hover)]'
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span style={{ backgroundColor: kpi.dotColor }} className="w-2 h-2 rounded-full shrink-0" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                  {kpi.label}
                </span>
              </div>
              <div className={`font-mono text-2xl font-extrabold leading-none ${kpi.numClass}`}>
                {kpi.value}
              </div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                {kpi.sub}
              </span>
            </div>
          ))}
        </div>

        {/* Toolbar & Search Bar Section */}
        <div className="mt-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Input de Búsqueda */}
            <div className="relative flex-1 max-w-md">
              <Search
                size={15}
                className="text-[var(--color-text-muted)] pointer-events-none z-10 absolute left-3 top-1/2 -translate-y-1/2"
              />
              <input
                type="text"
                placeholder="Buscar N°, tablero, electricista..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.2rem', marginBottom: 0 }}
                className="w-full py-2 pr-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md text-xs font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:border-[#F59E0B] outline-none transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={exportToCsv}
                title="Exportar base oficial a formato CSV compatible con Excel"
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <FileSpreadsheet size={14} className="text-[var(--color-text-muted)]" />
                <span>Exportar CSV</span>
              </button>
            </div>
          </div>

          {/* Filtros de Estado y Categoría unificados */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'all', label: 'Todos los estados' },
                { id: 'active', label: 'Activos' },
                { id: 'completed', label: 'Completados' },
                { id: 'suspended', label: 'Suspendidos' }
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setFilterStatus(st.id as any)}
                  style={filterStatus === st.id ? { background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' } : { boxShadow: 'none' }}
                  className={`px-3 py-1.5 rounded-md border font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    filterStatus === st.id
                      ? ''
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <span className="hidden sm:inline text-[var(--color-border)]">|</span>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'all', label: `Todas (${metrics.total})` },
                { id: '1', label: `Cat 1 (${metrics.cat1})` },
                { id: '2', label: `Cat 2 (${metrics.cat2})` },
                { id: '3', label: `Cat 3 (${metrics.cat3})` },
                { id: '4', label: `Cat 4 (${metrics.cat4})` },
                { id: 'prohibited', label: `Prohibido (${metrics.prohibited})` },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFilterCategory(cat.id)}
                  style={filterCategory === cat.id ? { background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' } : { boxShadow: 'none' }}
                  className={`px-3 py-1.5 rounded-md border font-mono text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    filterCategory === cat.id
                      ? ''
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Content Section: Cards or EmptyState */}
        {filtered.length === 0 ? (
          <div className="mt-6 bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)]">
            <EmptyStateIllustrated
              title="No hay permisos de arco eléctrico registrados"
              description="Calculá la energía incidente de tableros o celdas, determiná la categoría de ropa ignífuga requerida y emití permisos según NFPA 70E y Res. SRT 3068/14."
              color="#F59E0B"
            />
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {filtered.map(p => {
              const catConfig = getCategoryColor(p.ppeCategory);
              const ppeDesc = (PPE_CATEGORY_DESCRIPTIONS as any)[p.ppeCategory]?.desc || '';
              const isActive = (p.status || 'active') === 'active';

              return (
                <div
                  key={p.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] hover:border-[var(--color-border-hover)]"
                >
                  {/* Left: Icon & Info */}
                  <div className="flex items-start md:items-center gap-3.5 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-center flex-shrink-0">
                      <Zap size={18} color={catConfig.border} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="m-0 text-sm sm:text-[15px] font-bold text-[var(--color-text)] truncate">
                          {p.panelOrEquipmentTag}
                        </h3>
                        <span
                          style={{ backgroundColor: catConfig.bg, color: catConfig.text, borderColor: `${catConfig.border}55` }}
                          className="font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border"
                        >
                          {catConfig.label}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                          {p.permitNumber}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)] font-medium">
                        <span className="inline-flex items-center gap-1 text-[var(--color-text)]">
                          <Zap size={12} className="text-[#F59E0B]" />
                          <span className="font-mono font-bold">{p.calculatedIncidentEnergyCalCm2} cal/cm²</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Shield size={12} /> Frontera: <strong className="font-mono text-[var(--color-text)]">{p.arcFlashBoundaryMeters} m</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          Tensión: <strong className="font-mono text-[var(--color-text)]">{p.nominalVoltageV} V</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <Calendar size={12} /> {p.date} ({p.startTime}–{p.endTime})
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User size={12} /> {p.leadElectrician}
                        </span>
                      </div>

                      {ppeDesc && (
                        <p className="mt-1.5 mb-0 text-[11px] text-[var(--color-text-muted)] line-clamp-1">
                          EPP requerido: {ppeDesc}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Compact Monochrome TableActions */}
                  <div className="flex items-center justify-end pt-2 md:pt-0 border-t md:border-t-0 border-[var(--color-border)] shrink-0">
                    <TableActions
                      actions={[
                        {
                          id: 'view',
                          label: 'Vista previa A4 del permiso',
                          icon: <Eye size={15} />,
                          onClick: () => setViewPermit(p),
                        },
                        {
                          id: 'pdf',
                          label: 'Imprimir / Exportar PDF',
                          icon: <FileText size={15} />,
                          onClick: () => exportPDF(p),
                        },
                        {
                          id: 'label',
                          label: 'Etiqueta de tablero NFPA 70E',
                          icon: <Tag size={15} />,
                          onClick: () => setLabelPermit(p),
                        },
                        {
                          id: 'edit',
                          label: 'Editar permiso',
                          icon: <Pencil size={15} />,
                          onClick: () => navigate('/arc-flash/new', { state: { editPermit: p } }),
                        },
                        {
                          id: 'complete',
                          label: 'Cerrar / Completar permiso',
                          icon: <CheckCircle2 size={15} />,
                          highlight: true,
                          hidden: !isActive,
                          onClick: () => updatePermitStatus(p.id, 'completed'),
                        },
                        {
                          id: 'suspend',
                          label: 'Suspender permiso',
                          icon: <PauseCircle size={15} />,
                          hidden: !isActive,
                          onClick: () => updatePermitStatus(p.id, 'suspended'),
                        },
                        {
                          id: 'reactivate',
                          label: 'Reactivar permiso',
                          icon: <PlayCircle size={15} />,
                          highlight: true,
                          hidden: isActive,
                          onClick: () => updatePermitStatus(p.id, 'active'),
                        },
                        {
                          id: 'delete',
                          label: 'Eliminar permiso',
                          icon: <Trash2 size={15} />,
                          danger: true,
                          onClick: () => setDeleteId(p.id),
                        },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* CONTENEDOR A4 OFFSCREEN PARA IMPRESIÓN Y DESCARGA PDF DIRECTA */}
        {targetPrintPermit && (
          <div
            className="ats-pdf-offscreen"
            style={{
              position: 'fixed',
              left: '-9999px',
              top: 0,
              width: '210mm',
              backgroundColor: '#ffffff',
              zIndex: -1
            }}
            ref={printRef}
          >
            <ArcFlashPdfGenerator
              permit={targetPrintPermit}
              companyName={activeCompany?.name}
              pdfElementId="pdf-content-arc-flash-manager"
            />
          </div>
        )}

        {/* Modal Vista Previa Oficial A4 del Permiso */}
        {viewPermit && (
          <div className="fixed inset-0 z-[9999] bg-black/75 flex flex-col items-center p-3 sm:p-5 overflow-y-auto no-print">
            <div className="w-full max-w-[210mm] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-t-lg px-4 py-3 flex justify-between items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <Zap size={16} className="text-[#F59E0B] shrink-0" />
                <span className="font-bold text-xs sm:text-sm text-[var(--color-text)] truncate">
                  Permiso N° {viewPermit.permitNumber} · {viewPermit.panelOrEquipmentTag}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => exportPDF(viewPermit, false)}
                  style={{ boxShadow: 'none' }}
                  className="px-3 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => exportPDF(viewPermit, true)}
                  style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
                  className="px-3 py-1.5 rounded-md border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-95 transition-all"
                >
                  <Download size={14} /> Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setViewPermit(null)}
                  style={{ padding: '6px', boxShadow: 'none' }}
                  className="rounded-md bg-transparent border border-transparent hover:border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer inline-flex items-center"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="w-full max-w-[210mm] bg-white border-x border-b border-[var(--color-border)] rounded-b-lg overflow-hidden">
              <ArcFlashPdfGenerator
                permit={viewPermit}
                companyName={activeCompany?.name}
                pdfElementId="pdf-content-arc-flash-modal"
              />
            </div>
          </div>
        )}

        {/* Modal de confirmación de eliminación */}
        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Permiso de Riesgo Eléctrico"
          message="¿Estás seguro de que deseas eliminar este permiso? Esta acción no se puede deshacer y el registro no aparecerá en las auditorías."
          confirmText="Sí, eliminar"
          cancelText="Cancelar"
          type="danger"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
        <ArcFlashLabelModal
          permit={labelPermit}
          onClose={() => setLabelPermit(null)}
        />
      </div>
    </AnimatedPage>
  );
}
