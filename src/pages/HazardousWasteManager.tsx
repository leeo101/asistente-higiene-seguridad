import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, FileText, Download,
  Trash2, CheckCircle2, Clock, ShieldAlert, Edit3, AlertTriangle
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { safeGetLocalStorage } from '../utils/storageHelper';
import {
  formatContainerTypeLabel,
  normalizeHazardCode,
  evaluateWasteCompliance,
  buildHazardousWasteCapaPayload,
} from '../utils/hazardousWasteHelpers';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import { HazardousWasteRecord } from '../data/hazardousWasteData';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';
import { drawJsPdfSignatures, getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';

function formatDateAr(iso?: string): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export default function HazardousWasteManager(): React.ReactElement | null {
  useDocumentTitle('Gestión de Residuos Peligrosos (Ley 24.051)');
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [records, setRecords] = useState<HazardousWasteRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const loadRecords = () => {
      const parsed = safeGetLocalStorage<HazardousWasteRecord[]>('hazardous_waste_db', []);
      setRecords(Array.isArray(parsed) ? parsed : []);
    };
    loadRecords();
    window.addEventListener('storage', loadRecords);
    return () => window.removeEventListener('storage', loadRecords);
  }, [syncPulse]);

  const companyRecords = useMemo(
    () => records.filter(r => !(activeCompany && r.companyId && r.companyId !== activeCompany.id)),
    [records, activeCompany]
  );

  const filteredRecords = useMemo(() => {
    return companyRecords.filter(r => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          r.currentY.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.generatorArea.toLowerCase().includes(q) ||
          (r.manifestNumber && r.manifestNumber.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [companyRecords, filterStatus, searchTerm]);

  // Métricas
  const totalKgStored = companyRecords
    .filter(r => r.status === 'stored')
    .reduce((sum, r) => sum + (r.quantityKg || 0), 0);

  const totalKgDisposed = companyRecords
    .filter(r => r.status === 'disposed')
    .reduce((sum, r) => sum + (r.quantityKg || 0), 0);

  const alertsCount = companyRecords.filter(r => evaluateWasteCompliance(r).needsCapa).length;

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = records.filter(r => r.id !== deleteId);
    setRecords(updated);
    localStorage.setItem('hazardous_waste_db', JSON.stringify(updated));
    syncCollection('hazardous_waste_db', updated);
    setDeleteId(null);
    toast.success('Registro de residuo eliminado');
  };

  const handleCreateCapa = (record: HazardousWasteRecord) => {
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const payload = buildHazardousWasteCapaPayload(record, activeCompany?.name);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`CAPA creada por desvío Ley 24.051 en corriente ${record.currentY}`);
  };

  const exportPDF = () => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();

      // Encabezado Industrial Técnico (#0F172A + #F59E0B)
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageWidth, 25, 'F');
      doc.setFillColor(245, 158, 11);
      doc.rect(0, 25, pageWidth, 1.5, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13.5);
      doc.setFont('helvetica', 'bold');
      doc.text('LIBRO DE REGISTRO DE GENERACIÓN DE RESIDUOS PELIGROSOS', 14, 12);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(226, 232, 240);
      doc.text('Ley Nacional N° 24.051 / Ley Prov. 11.720 — Control de Acopio, Manifiestos y Disposición Final', 14, 19);

      doc.setTextColor(15, 23, 42);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Generador: ${activeCompany ? `${activeCompany.name} (CUIT: ${activeCompany.cuit})` : 'Establecimiento Industrial'}`, 14, 34);
      doc.setFont('helvetica', 'normal');
      doc.text(`Fecha Emisión: ${new Date().toLocaleDateString('es-AR')}`, pageWidth - 14, 34, { align: 'right' });

      // Resumen cuantitativo
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.rect(14, 37, pageWidth - 28, 8, 'FD');
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Partidas: ${filteredRecords.length}`, 18, 42.2);
      doc.text(`Acopiado: ${totalKgStored.toLocaleString('es-AR')} kg`, 65, 42.2);
      doc.text(`Tratado / Dispuesto: ${totalKgDisposed.toLocaleString('es-AR')} kg`, 125, 42.2);

      const tableData = filteredRecords.map(r => [
        formatDateAr(r.entryDate),
        `${r.currentY} / ${normalizeHazardCode(r.hazardR)}`,
        r.description,
        `${r.quantityKg} kg`,
        r.physicalState.toUpperCase(),
        r.generatorArea,
        r.status === 'stored' ? 'ACOPIADO' : r.status === 'in_transit' ? 'EN TRANSPORTE' : 'DISPUESTO',
        r.manifestNumber || 'S/D',
        r.disposalCertificateNumber || 'Pendiente'
      ]);

      autoTable(doc, {
        startY: 48,
        theme: 'grid',
        head: [['Fecha', 'Corr. / H', 'Descripción Residuo', 'Cant (kg)', 'Estado', 'Sector', 'Condición', 'Manifiesto', 'Cert. Disp.']],
        body: tableData,
        styles: { fontSize: 6.8, cellPadding: 2 },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' }
      });

      // Bloque de Firmas Normalizado y Centrado
      const proData = getSavedProfessionalData();
      const proTitle = (proData.profession || 'RESPONSABLE AMBIENTAL / HYS').toUpperCase();
      const proName = (proData.name || 'PROFESIONAL DE HIGIENE, SEGURIDAD Y MEDIO AMBIENTE').toUpperCase();

      drawJsPdfSignatures(doc, {
        startY: (doc as any).lastAutoTable.finalY + 14,
        maxY: 245,
        box1: {
          title: proTitle,
          subtitle: proName,
          license: proData.license || null,
          signatureUrl: proData.signature,
          stampUrl: proData.stamp,
          isProfessional: true
        },
        box2: {
          title: 'REPRESENTANTE LEGAL DE LA EMPRESA',
          subtitle: (activeCompany?.name || 'ESTABLECIMIENTO GENERADOR').toUpperCase(),
          secondarySubtitle: 'Ley Nacional 24.051 de Residuos Peligrosos',
          isProfessional: false
        }
      });

      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setFontSize(6.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(
          `Libro de Residuos Peligrosos (Ley 24.051) — ${activeCompany?.name || 'Establecimiento'} | Página ${i} de ${totalPages}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 6,
          { align: 'center' }
        );
      }

      doc.save(`Libro_Residuos_Peligrosos_${Date.now()}.pdf`);
      toast.success('Libro de residuos exportado en PDF');
    } catch (e) {
      console.error(e);
      toast.error('Error al generar PDF');
    }
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 space-y-6">
        <ModuleHeader
          title="Gestión de Residuos Peligrosos y Especiales"
          subtitle="Control de acopio transitorio, Manifiestos de transporte y Certificados de Disposición Final bajo Ley Nac. 24.051 y Ley Prov. 11.720."
          onBack={() => navigate('/')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={exportPDF}
                disabled={filteredRecords.length === 0}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] transition-colors disabled:opacity-50"
              >
                <Download size={15} className="text-[#F59E0B]" />
                Exportar Libro PDF
              </button>
              <button
                onClick={() => navigate('/hazardous-waste/new')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] transition-colors"
              >
                <Plus size={15} />
                Registrar Partida
              </button>
            </div>
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'stored' ? 'all' : 'stored')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'stored' ? 'border-[#D97706]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">En Acopio</span>
              <p className="text-2xl font-bold font-mono text-[#D97706] mt-1">{totalKgStored.toLocaleString('es-AR')} kg</p>
              <span className="text-[11px] text-[var(--color-text-muted)]">Límite legal: &lt; 1 año</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#D97706]/10 border border-[#D97706]/25 text-[#D97706] flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus(filterStatus === 'disposed' ? 'all' : 'disposed')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'disposed' ? 'border-[#16A34A]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Tratado / Dispuesto</span>
              <p className="text-2xl font-bold font-mono text-[#16A34A] mt-1">{totalKgDisposed.toLocaleString('es-AR')} kg</p>
              <span className="text-[11px] text-[var(--color-text-muted)]">Con certificado oficial</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[#16A34A]/10 border border-[#16A34A]/25 text-[#16A34A] flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`text-left bg-[var(--color-surface)] p-4 rounded-lg border transition-colors flex items-center justify-between ${
              filterStatus === 'all' ? 'border-[#F59E0B]' : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
            }`}
          >
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Partidas</span>
              <p className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1">{companyRecords.length}</p>
              <span className="text-[11px] text-[var(--color-text-muted)]">Historial auditable</span>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
          </button>

          <div className="bg-[var(--color-surface)] p-4 rounded-lg border border-[var(--color-border)] flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] block">Alertas Ley 24.051</span>
              <p className={`text-2xl font-bold font-mono mt-1 ${alertsCount > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>{alertsCount}</p>
              <span className="text-[11px] text-[var(--color-text-muted)]">Acopio &gt; 1 año / sin cert.</span>
            </div>
            <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              alertsCount > 0
                ? 'bg-[#DC2626]/10 border-[#DC2626]/25 text-[#DC2626]'
                : 'bg-[#16A34A]/10 border-[#16A34A]/25 text-[#16A34A]'
            }`}>
              <AlertTriangle size={20} />
            </div>
          </div>
        </div>

        {/* Toolbar de búsqueda y filtro */}
        <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-[var(--color-surface)] p-3.5 rounded-lg border border-[var(--color-border)]">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" size={15} />
            <input
              type="text"
              placeholder="Buscar por corriente (Y8, Y9...), descripción, sector o manifiesto..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder-[var(--color-text-muted)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'stored', label: 'En Acopio' },
              { id: 'in_transit', label: 'En Transporte' },
              { id: 'disposed', label: 'Tratado' },
            ].map(tab => {
              const active = filterStatus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap border transition-colors ${
                    active
                      ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] font-bold'
                      : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Records Table */}
        {filteredRecords.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)]">
            <EmptyStateIllustrated
              title="No hay registros de residuos peligrosos"
              description="Registra una nueva generación de residuos para llevar el libro digital con corrientes Y, acopio transitorio, manifiestos y certificados."
              actionLabel="Nuevo Registro de Residuo"
              onAction={() => navigate('/hazardous-waste/new')}
            />
          </div>
        ) : (
          <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--color-background)] border-b border-[var(--color-border)] text-[var(--color-text-muted)] uppercase font-semibold text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-4">Corriente Y / H</th>
                    <th className="py-3 px-4">Descripción</th>
                    <th className="py-3 px-4">Cantidad</th>
                    <th className="py-3 px-4">Sector Generador</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4">Trazabilidad</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                  {filteredRecords.map(item => {
                    const compliance = evaluateWasteCompliance(item);
                    return (
                      <tr key={item.id} className="hover:bg-[var(--color-background)]/60 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[var(--color-text-muted)]">
                          {formatDateAr(item.entryDate)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-[#D97706] bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-2 py-0.5 rounded mr-1">
                            {item.currentY}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--color-text-muted)] bg-[var(--color-background)] border border-[var(--color-border)] px-1.5 py-0.5 rounded">
                            {normalizeHazardCode(item.hazardR)}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-xs truncate font-medium">{item.description}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-[var(--color-text)]">{item.quantityKg} kg</span>
                          <span className="text-[10px] text-[var(--color-text-muted)] block font-normal">
                            {item.containerQuantity} × {formatContainerTypeLabel(item.containerType)}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-[var(--color-text-muted)]">{item.generatorArea}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider border ${
                              item.status === 'stored'
                                ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
                                : item.status === 'in_transit'
                                ? 'bg-[#0284C7]/10 text-[#0284C7] border-[#0284C7]/30'
                                : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            }`}>
                              {item.status === 'stored' ? 'En Acopio' : item.status === 'in_transit' ? 'En Transporte' : 'Tratado'}
                            </span>
                            {compliance.storageExceeded && (
                              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-[#DC2626] text-white uppercase">
                                Acopio &gt; 1 año ({compliance.daysStored}d)
                              </span>
                            )}
                            {compliance.storageNearLimit && (
                              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0D10] uppercase">
                                Acopio {compliance.daysStored}d / 365d
                              </span>
                            )}
                            {compliance.missingDisposalCert && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 uppercase">
                                Sin Cert. Disp. Final
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-[var(--color-text-muted)]">
                          {item.manifestNumber ? (
                            <div>
                              <span className="font-mono text-[var(--color-text)] font-semibold">N° {item.manifestNumber}</span>
                              <span className="block text-[10px] text-[var(--color-text-muted)]">Tr: {item.transporterName || 'Asignado'}</span>
                            </div>
                          ) : (
                            <span className="italic opacity-70">Sin despacho aún</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {compliance.needsCapa && (
                              <button
                                onClick={() => handleCreateCapa(item)}
                                title="Generar CAPA por incumplimiento Ley 24.051"
                                className="px-2 py-1 rounded-md bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#DC2626] border border-[#DC2626]/30 text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                              >
                                <ShieldAlert size={12} /> CAPA
                              </button>
                            )}
                            <TableActions
                              actions={[
                                {
                                  id: 'edit',
                                  label: 'Editar / Actualizar despacho',
                                  icon: <Edit3 size={14} />,
                                  onClick: () => navigate('/hazardous-waste/new', { state: { editData: item } }),
                                },
                                {
                                  id: 'delete',
                                  label: 'Eliminar partida',
                                  icon: <Trash2 size={14} />,
                                  onClick: () => setDeleteId(item.id),
                                  danger: true,
                                },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Registro de Residuo"
          message="¿Estás seguro de que deseas eliminar este registro de residuo peligroso? Se quitará del libro oficial."
          confirmText="Eliminar"
          cancelText="Cancelar"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
