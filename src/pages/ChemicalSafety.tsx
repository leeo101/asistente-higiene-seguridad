import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlaskConical, Plus, Search, Download,
  AlertTriangle, FileText, Eye, Edit3, Trash2, Shield,
  Share2, Calendar, MapPin, Building2, Package, Activity, CheckCircle2, ShieldAlert
} from 'lucide-react';
import ShareModal from '../components/ShareModal';
import ChemicalSafetyPdf from '../components/ChemicalSafetyPdf';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import ConfirmModal from '../components/ConfirmModal';
import { DataTable } from '../components/DataTable';
import AnimatedPage from '../components/AnimatedPage';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import toast from 'react-hot-toast';
import { evaluateChemicalAgentExposure } from '../utils/srtProtocols';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  getChemicalLocalTodayIso,
  formatChemicalLocalDate,
  isHighRiskCarcinogen,
  filterChemicalsByCompany,
  buildChemicalCapaPayload,
} from '../utils/chemicalSafetyHelpers';

// Pictogramas GHS/SGA
const GHS_CONFIG: Record<string, { icon: string; name: string; color: string }> = {
  explosive: { icon: '🧨', name: 'Explosivo', color: '#dc2626' },
  flammable: { icon: '🔥', name: 'Inflamable', color: '#dc2626' },
  oxidizing: { icon: '⭕', name: 'Comburente', color: '#dc2626' },
  pressure: { icon: '🍾', name: 'Gas a Presión', color: '#dc2626' },
  corrosive: { icon: '🧪', name: 'Corrosivo', color: '#dc2626' },
  toxic: { icon: '☠️', name: 'Toxicidad Aguda', color: '#dc2626' },
  harmful: { icon: '⚠️', name: 'Nocivo / Irritante', color: '#f59e0b' },
  irritant: { icon: '⚠️', name: 'Irritante', color: '#f59e0b' },
  sensitizing: { icon: '🗣️', name: 'Sensibilizante', color: '#f59e0b' },
  carcinogenic: { icon: '🗣️', name: 'Carcinógeno / Peligro Salud', color: '#dc2626' },
  environmental: { icon: '🐟', name: 'Peligro Ambiente', color: '#16a34a' }
};

const formatDateSafe = (dateVal: any): string => formatChemicalLocalDate(dateVal);

export default function ChemicalSafety(): React.ReactElement | null {
  useDocumentTitle('Seguridad Química y Contaminantes (Res. 295/03 & SGA)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [chemicals, setChemicals] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [shareItem, setShareItem] = useState<any>(null);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, payload: null as any });
  const [selectedChemical, setSelectedChemical] = useState<any>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const loadChemicals = () => {
      const parsed = safeGetLocalStorage<any[]>('chemical_safety_db', []);
      setChemicals(Array.isArray(parsed) ? parsed : []);
    };

    loadChemicals();

    const handleStorageChange = (e: any) => {
      if (!e.key || e.key === 'chemical_safety_db') {
        loadChemicals();
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [syncPulse]);

  const saveToStorage = (updated: any[]) => {
    setChemicals(updated);
    localStorage.setItem('chemical_safety_db', JSON.stringify(updated));
    syncCollection('chemical_safety_db', updated);
  };

  const companyChemicals = useMemo(
    () => filterChemicalsByCompany(chemicals, activeCompany),
    [chemicals, activeCompany]
  );

  const handleCreateCapa = (item: any) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildChemicalCapaPayload(item);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada por agente químico ${item.name || ''}`);
  };

  const handleDelete = (id: string) => {
    setConfirmModal({ isOpen: true, payload: id });
  };

  const executeDelete = () => {
    if (confirmModal.payload) {
      const updated = chemicals.filter((c) => c.id !== confirmModal.payload);
      saveToStorage(updated);
      toast.success('Sustancia química eliminada correctamente');
    }
    setConfirmModal({ isOpen: false, payload: null });
  };

  const getHazardLevel = (chemical: any) => {
    const criticalPictograms = ['toxic', 'carcinogenic', 'explosive', 'corrosive'];
    const warningPictograms = ['flammable', 'oxidizing', 'harmful', 'irritant'];

    const hasCritical = chemical.pictograms?.some((p: any) => criticalPictograms.includes(p));
    const hasWarning = chemical.pictograms?.some((p: any) => warningPictograms.includes(p));

    if (hasCritical || (chemical.signalWord || '').toUpperCase() === 'PELIGRO') {
      return { level: 'critical', color: '#dc2626', label: 'Crítico / Peligro' };
    }
    if (hasWarning || (chemical.signalWord || '').toUpperCase() === 'ATENCIÓN') {
      return { level: 'warning', color: '#d97706', label: 'Atención' };
    }
    return { level: 'low', color: '#16a34a', label: 'Bajo' };
  };

  const filteredChemicals = useMemo(() => {
    return companyChemicals.filter((c) => {
      const name = String(c.name || '').toLowerCase();
      const cas = String(c.casNumber || '').toLowerCase();
      const supplier = String(c.supplier || '').toLowerCase();
      const empresa = String(c.empresa || '').toLowerCase();
      const cuit = String(c.cuit || '').toLowerCase();
      const puesto = String(c.puesto || '').toLowerCase();
      const sector = String(c.sector || '').toLowerCase();
      const term = String(searchTerm || '').toLowerCase();

      const matchesSearch =
        name.includes(term) ||
        cas.includes(term) ||
        supplier.includes(term) ||
        empresa.includes(term) ||
        cuit.includes(term) ||
        puesto.includes(term) ||
        sector.includes(term);

      if (!matchesSearch) return false;

      if (filterCategory === 'critical') {
        return getHazardLevel(c).level === 'critical';
      }
      if (filterCategory === 'salud') {
        return c.pictograms?.includes('carcinogenic') || c.pictograms?.includes('toxic') || c.viaDermica;
      }
      if (filterCategory === 'fisico') {
        return c.pictograms?.includes('flammable') || c.pictograms?.includes('explosive') || c.pictograms?.includes('oxidizing');
      }
      if (filterCategory === 'ambiental') {
        return c.pictograms?.includes('environmental');
      }
      return true;
    });
  }, [companyChemicals, searchTerm, filterCategory]);

  const handleExportCSV = () => {
    if (filteredChemicals.length === 0) {
      toast.error('No hay datos para exportar');
      return;
    }

    const rows = filteredChemicals.map(item => {
      const exp = evaluateChemicalAgentExposure({
        cmp: Number(item.cmp || 0),
        concentracionMedida: Number(item.concentracionMedida || 0),
        unidadMedicion: item.unidadMedicion,
        viaDermica: item.viaDermica,
        carcinogenicidad: item.carcinogenicidad
      });

      return {
        'Sustancia': item.name || '',
        'CAS': item.casNumber || '',
        'UN': item.unNumber || '',
        'Empresa': item.empresa || '',
        'CUIT': item.cuit || '',
        'Sector': item.sector || item.location || '',
        'Puesto': item.puesto || '',
        'Unidad': item.unidadMedicion || 'ppm',
        'CMP (8 hs)': item.cmp || '',
        'Concentración Medida': item.concentracionMedida || '',
        'Índice Exposición (IE)': exp.indiceExposicion,
        'Dictamen Higiénico': exp.dictamenExposicion,
        'Vía Dérmica': item.viaDermica ? 'SÍ' : 'NO',
        'Carcinogenicidad': item.carcinogenicidad || 'No clasificado',
        'Palabra Advertencia SGA': item.signalWord || '',
        'Fecha Muestreo': formatDateSafe(item.fechaMuestreo || item.sdsDate)
      };
    });

    downloadCSV(rows, `Contaminantes_Quimicos_Res_295_03_SGA_${getChemicalLocalTodayIso()}.csv`);
    toast.success('📊 Inventario y protocolo químico exportado');
  };

  const columns = [
    {
      header: 'Sustancia / CAS / Empresa',
      accessor: 'name',
      sortable: true,
      render: (item: any) => {
        const hazard = getHazardLevel(item);
        return (
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-md border flex items-center justify-center text-base shrink-0"
              style={{
                backgroundColor: `${hazard.color}18`,
                borderColor: `${hazard.color}40`,
                color: hazard.color
              }}
            >
              {item.pictograms?.[0] ? (GHS_CONFIG as any)[item.pictograms[0]]?.icon : '⚗️'}
            </div>
            <div>
              <span className="block font-bold text-sm text-[var(--color-text)] leading-tight">
                {item.name}
              </span>
              <span className="text-xs font-mono font-semibold text-[var(--color-text-muted)]">
                CAS: {item.casNumber || 'N/A'} {item.unNumber ? `· UN ${item.unNumber}` : ''}
              </span>
              {item.empresa && (
                <span className="block text-[11px] text-[var(--color-text-muted)] mt-0.5">
                  {item.empresa} {item.cuit ? `· CUIT ${item.cuit}` : ''}
                </span>
              )}
            </div>
          </div>
        );
      }
    },
    {
      header: 'SGA / GHS',
      accessor: 'signalWord',
      sortable: true,
      render: (item: any) => {
        const word = (item.signalWord || 'ATENCIÓN').toUpperCase();
        const isDanger = word === 'PELIGRO';
        return (
          <div className="flex flex-col gap-1">
            <span
              className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold uppercase tracking-wider w-fit ${
                isDanger
                  ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
                  : 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
              }`}
            >
              {word}
            </span>
            <div className="flex gap-1 flex-wrap mt-0.5">
              {item.pictograms?.map((picto: any, idx: number) => (
                <span key={idx} title={(GHS_CONFIG as any)[picto]?.name} className="text-sm">
                  {(GHS_CONFIG as any)[picto]?.icon}
                </span>
              ))}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Monitoreo Res. 295/03',
      accessor: 'concentracionMedida',
      sortable: true,
      render: (item: any) => {
        const exp = evaluateChemicalAgentExposure({
          cmp: Number(item.cmp || 0),
          concentracionMedida: Number(item.concentracionMedida || 0),
          unidadMedicion: item.unidadMedicion,
          viaDermica: item.viaDermica,
          carcinogenicidad: item.carcinogenicidad
        });
        const isCarcinogen = isHighRiskCarcinogen(item.carcinogenicidad);

        const badgeClass = exp.superaCMP
          ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
          : exp.alcanzaNivelAccion
          ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
          : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30';

        return (
          <div>
            <div className="font-mono font-semibold text-xs text-[var(--color-text)]">
              {item.concentracionMedida ?? '-'} / CMP {item.cmp ?? '-'} {item.unidadMedicion || 'ppm'}
            </div>
            <div className="mt-1 flex items-center gap-1 flex-wrap">
              <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold uppercase ${badgeClass}`}>
                IE {exp.indiceExposicion} ({exp.dictamenExposicion.split(' ')[0]})
              </span>
              {item.viaDermica && (
                <span className="bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 px-1.5 py-0.5 rounded-md font-mono text-[9px] font-bold uppercase">
                  Skin
                </span>
              )}
              {isCarcinogen && (
                <span className="bg-[#DC2626] text-white px-1.5 py-0.5 rounded-md font-mono text-[9px] font-bold uppercase">
                  {String(item.carcinogenicidad).slice(0, 2)}
                </span>
              )}
            </div>
          </div>
        );
      }
    },
    {
      header: 'Puesto / Sector',
      accessor: 'puesto',
      sortable: true,
      render: (item: any) => (
        <div>
          <div className="flex items-center gap-1 font-semibold text-[var(--color-text)] text-xs">
            <MapPin size={12} className="text-[#F59E0B] shrink-0" /> {item.puesto || item.location || 'Sin puesto'}
          </div>
          <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
            {item.sector || 'Sector general'}
          </div>
        </div>
      )
    },
    {
      header: 'Acciones',
      accessor: 'id',
      render: (item: any) => {
        const exp = evaluateChemicalAgentExposure({
          cmp: Number(item.cmp || 0),
          concentracionMedida: Number(item.concentracionMedida || 0),
          unidadMedicion: item.unidadMedicion,
          viaDermica: item.viaDermica,
          carcinogenicidad: item.carcinogenicidad
        });
        const needsCapa = exp.superaCMP || exp.alcanzaNivelAccion || isHighRiskCarcinogen(item.carcinogenicidad);
        return (
          <div className="flex items-center gap-1.5 justify-end">
            {needsCapa && (
              <button
                type="button"
                onClick={() => handleCreateCapa(item)}
                title="Generar Acción Correctiva (CAPA) Res. MTEySS 295/03"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-xs font-bold cursor-pointer transition-colors"
              >
                <ShieldAlert size={13} /> CAPA
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedChemical(item)}
              title="Ver / Imprimir PDF Oficial"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Eye size={13} /> Ver PDF
            </button>
            <TableActions
              actions={[
                {
                  id: 'edit',
                  label: 'Editar sustancia',
                  icon: <Edit3 size={14} />,
                  onClick: () => navigate('/chemical-safety/new', { state: { editData: item } })
                },
                {
                  id: 'share',
                  label: 'Compartir / Exportar',
                  icon: <Share2 size={14} />,
                  onClick: () => setShareItem(item)
                },
                {
                  id: 'delete',
                  label: 'Eliminar sustancia',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => handleDelete(item.id)
                }
              ]}
            />
          </div>
        );
      }
    }
  ];

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Protocolo Químico — ${shareItem?.name || ''}`}
          text={shareItem ? `⚗️ Protocolo Seguridad Química (Res. 295/03 & SGA)\n🧪 Sustancia: ${shareItem.name} (CAS: ${shareItem.casNumber || 'N/A'})\n🏢 Empresa: ${shareItem.empresa || '-'}\n📊 Medición: ${shareItem.concentracionMedida ?? '-'} / CMP ${shareItem.cmp ?? '-'} ${shareItem.unidadMedicion || 'ppm'}` : ''}
          rawMessage={shareItem ? `Protocolo Químico - ${shareItem.name || 'SGA'}` : ''}
          elementIdToPrint="chemical-share-pdf"
          fileName={`Protocolo_Quimico_${shareItem?.name || 'SGA'}.pdf`}
        />

        <div className="fixed left-[-9999px] top-0 opacity-0 pointer-events-none" id="chemical-share-pdf">
          {shareItem && <ChemicalSafetyPdf data={shareItem} />}
        </div>

        {/* Modal de visualización rápida PDF */}
        {selectedChemical && (
          <div className="fixed inset-0 bg-[#0B0D10]/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#0B0D10] border border-slate-700 rounded-lg max-w-4xl w-full max-h-[92dvh] overflow-y-auto p-4 shadow-2xl relative">
              <div className="flex justify-between items-center pb-3 border-b border-slate-800 mb-4 no-print">
                <div>
                  <h3 className="text-sm font-bold text-white m-0">
                    Protocolo Oficial SGA / Res. 295/03 — {selectedChemical.name}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    CAS: {selectedChemical.casNumber || 'N/A'} {selectedChemical.empresa ? `· ${selectedChemical.empresa}` : ''}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      printElementAsDocument(
                        'pdf-modal-content',
                        `Protocolo_Quimico_${selectedChemical.name || 'SGA'}`
                      )
                    }
                    className="px-3.5 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <FileText size={14} /> Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedChemical(null)}
                    className="px-3.5 py-2 bg-[#161B22] hover:bg-[#1F2630] text-slate-200 border border-slate-700 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
              <div id="pdf-modal-content" className="rounded-md overflow-hidden">
                <ChemicalSafetyPdf data={selectedChemical} />
              </div>
            </div>
          </div>
        )}

        <ModuleHeader
          title="Seguridad Química y Contaminantes"
          subtitle="Res. MTEySS N° 295/03 Anexo IV (CMP, Vía Dérmica) · Res. SRT N° 801/15 (SGA / GHS)"
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
              >
                <Download size={15} /> Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => navigate('/chemical-safety/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold cursor-pointer transition-colors"
              >
                <Plus size={15} /> Nueva Sustancia
              </button>
            </div>
          }
        />

        {/* KPIs Industrial Técnico */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterCategory === 'all'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Sustancias</span>
              <FlaskConical size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">{companyChemicals.length}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterCategory('critical')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterCategory === 'critical'
                ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30'
                : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Peligro Crítico</span>
              <ShieldAlert size={15} className="text-[#DC2626]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[#DC2626]">
              {companyChemicals.filter((c) => getHazardLevel(c).level === 'critical').length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterCategory('salud')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterCategory === 'salud'
                ? 'border-[#D97706] ring-1 ring-[#D97706]/30'
                : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Riesgo Salud / Skin</span>
              <Activity size={15} className="text-[#D97706]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">
              {companyChemicals.filter((c) => c.viaDermica || c.pictograms?.includes('carcinogenic') || c.pictograms?.includes('toxic')).length}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterCategory('fisico')}
            className={`text-left p-4 rounded-lg border transition-colors cursor-pointer bg-[var(--color-surface)] ${
              filterCategory === 'fisico'
                ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                : 'border-[var(--color-border)] hover:border-[#F59E0B]/50'
            }`}
          >
            <div className="flex items-center justify-between text-[var(--color-text-muted)] mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider">Inflamables / Físico</span>
              <AlertTriangle size={15} className="text-[#F59E0B]" />
            </div>
            <div className="font-mono text-2xl font-bold text-[var(--color-text)]">
              {companyChemicals.filter((c) => c.pictograms?.includes('flammable') || c.pictograms?.includes('explosive')).length}
            </div>
          </button>
        </div>

        {/* Filtros y Buscador */}
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            {[
              { id: 'all', label: 'Todos los productos' },
              { id: 'fisico', label: 'Inflamables / Físico' },
              { id: 'salud', label: 'Salud / Skin' },
              { id: 'ambiental', label: 'Ambiental' },
              { id: 'critical', label: 'Crítico SGA' }
            ].map((tab) => {
              const isSelected = filterCategory === tab.id;
              const isCriticalTab = tab.id === 'critical';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterCategory(tab.id)}
                  className={`px-3.5 py-2 rounded-md font-bold text-xs transition-colors border cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? isCriticalTab
                        ? 'bg-[#DC2626] text-white border-[#DC2626]'
                        : 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                      : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative md:w-80">
            <Search
              size={15}
              className="text-[var(--color-text-muted)] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              placeholder="Buscar producto, CAS, empresa, sector..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-xs focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>
        </div>

        {/* Tabla de Sustancias */}
        {filteredChemicals.length === 0 ? (
          <EmptyStateIllustrated
            title="Sin Productos Químicos"
            description="Registrá sustancias químicas según el SGA (Res. SRT 801/15) y evaluá contaminantes en aire (Res. MTEySS 295/03)."
            icon={<FlaskConical />}
          />
        ) : (
          <DataTable
            data={filteredChemicals}
            columns={columns}
            searchPlaceholder="Filtrar tabla..."
          />
        )}

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => setConfirmModal({ isOpen: false, payload: null })}
          onConfirm={executeDelete}
          title="¿Eliminar producto químico?"
          message="Esta acción eliminará el producto del inventario permanentemente."
          iconEmoji="🗑️"
        />
      </div>
    </AnimatedPage>
  );
}