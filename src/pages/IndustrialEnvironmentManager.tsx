import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Factory, Plus, Search, Calendar, FileText, Download,
  Trash2, AlertTriangle, CheckCircle2, Wind, Droplets, ShieldAlert,
  FileSpreadsheet, Eye, X, ShieldCheck, Activity, Edit3
} from 'lucide-react';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import EmptyStateIllustrated from '../components/EmptyStateIllustrated';
import {
  EmissionSampleRecord,
  LEGAL_LIMITS,
  getLiquidLimitsForDestination,
  buildEnvironmentalCapaPayload,
} from '../data/industrialEnvironmentData';
import { safeGetLocalStorage } from '../utils/storageHelper';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';

export default function IndustrialEnvironmentManager(): React.ReactElement | null {
  const navigate = useNavigate();
  const { activeCompany } = useCompany();
  const { syncCollection, syncPulse } = useSync();
  const [records, setRecords] = useState<EmissionSampleRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [viewRecord, setViewRecord] = useState<EmissionSampleRecord | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    const raw = localStorage.getItem('industrial_environment_db');
    if (raw) {
      try {
        setRecords(JSON.parse(raw));
      } catch (e) {
        console.error('Error loading environmental samples', e);
      }
    }
  }, [syncPulse]);

  // Registros filtrados por empresa activa (base para KPIs y listado)
  const companyRecords = useMemo(() => {
    if (!activeCompany) return records;
    return records.filter((r) => !r.companyId || r.companyId === activeCompany.id);
  }, [records, activeCompany]);

  // Métricas para las 4 KPI cards estilo Aptitudes Médicas (filtradas por empresa activa)
  const metrics = useMemo(() => {
    const total = companyRecords.length;
    const compliant = companyRecords.filter(r => r.complianceOverall === 'compliant').length;
    const exceeded = companyRecords.filter(r => r.complianceOverall === 'exceeded_limits').length;
    const liquid = companyRecords.filter(r => r.sampleType === 'liquid_effluent').length;
    const gas = companyRecords.filter(r => r.sampleType === 'gas_emission').length;

    return { total, compliant, exceeded, liquid, gas };
  }, [companyRecords]);

  const filtered = useMemo(() => {
    return companyRecords.filter(r => {
      if (filterType === 'compliant') {
        if (r.complianceOverall !== 'compliant') return false;
      } else if (filterType === 'exceeded') {
        if (r.complianceOverall !== 'exceeded_limits') return false;
      } else if (filterType !== 'all') {
        if (r.sampleType !== filterType) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          r.reportNumber.toLowerCase().includes(q) ||
          r.pointName.toLowerCase().includes(q) ||
          r.laboratoryName.toLowerCase().includes(q) ||
          r.responsibleAuditor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [companyRecords, filterType, searchTerm]);

  const handleDelete = () => {
    if (!deleteId) return;
    const updated = records.filter(r => r.id !== deleteId);
    setRecords(updated);
    localStorage.setItem('industrial_environment_db', JSON.stringify(updated));
    syncCollection('industrial_environment_db', updated);
    setDeleteId(null);
    toast.success('Monitoreo ambiental eliminado');
  };

  const handleCreateCapaFromRecord = (record: EmissionSampleRecord) => {
    const payload = buildEnvironmentalCapaPayload(record, activeCompany?.name);
    if (!payload) {
      toast('Este monitoreo se encuentra dentro de los límites legales.');
      return;
    }
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción CAPA creada para ${record.reportNumber}`);
  };

  const exportToCsv = () => {
    if (records.length === 0) {
      toast.error('No hay registros de monitoreo ambiental para exportar.');
      return;
    }

    const headers = [
      'Nro Informe',
      'Fecha',
      'Tipo Muestreo',
      'Punto de Muestreo',
      'Laboratorio',
      'Nro Protocolo',
      'Auditor Responsable',
      'Estado General'
    ];

    const rows = records.map(r => [
      `"${r.reportNumber || ''}"`,
      `"${r.date || ''}"`,
      `"${r.sampleType === 'gas_emission' ? 'Emision Gaseosa' : 'Efluente Liquido'}"`,
      `"${(r.pointName || '').replace(/"/g, '""')}"`,
      `"${(r.laboratoryName || '').replace(/"/g, '""')}"`,
      `"${r.sampleProtocolNumber || ''}"`,
      `"${(r.responsibleAuditor || '').replace(/"/g, '""')}"`,
      `"${r.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO'}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Monitoreo_Efluentes_Emisiones_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Padrón de monitoreos ambientales exportado en CSV.');
  };

  const exportPDF = (record: EmissionSampleRecord, downloadOnly: boolean = false) => {
    try {
      const doc = new jsPDF();
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 26, 'F');
      doc.setFillColor(245, 158, 11);
      doc.rect(0, 26, 210, 1.5, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text('INFORME TÉCNICO DE MONITOREO AMBIENTAL INDUSTRIAL', 14, 12);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'normal');
      doc.text('Ley General del Ambiente 25.675 - Registro de Emisiones y Efluentes Líquidos', 14, 19);

      doc.setTextColor(30, 41, 59);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`Informe N°: ${record.reportNumber}`, 14, 34);
      doc.text(`Fecha Muestreo: ${record.date}`, 145, 34);

      autoTable(doc, {
        startY: 38,
        theme: 'grid',
        head: [['Parámetros Generales del Monitoreo', 'Detalle']],
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
        body: [
          ['Empresa / Establecimiento', activeCompany ? `${activeCompany.name} (CUIT: ${activeCompany.cuit})` : 'Planta Industrial'],
          ['Tipo de Monitoreo', record.sampleType === 'gas_emission' ? 'Emisiones Gaseosas en Chimenea' : 'Efluentes Líquidos Industriales'],
          ['Punto de Muestreo', record.pointName],
          ['Laboratorio Acreditado', `${record.laboratoryName} (Protocolo N° ${record.sampleProtocolNumber})`],
          ['Responsable Técnico', record.responsibleAuditor],
          ['Resultado Global', record.complianceOverall === 'compliant' ? 'CONFORME (DENTRO DE LÍMITES)' : 'EXCEDIDO (DESVÍO REGISTRADO)']
        ],
        styles: { fontSize: 7.5, cellPadding: 2 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 70 },
          1: { cellWidth: 112 }
        }
      });

      let currentY = (doc as any).lastAutoTable.finalY + 6;

      if (record.sampleType === 'gas_emission' && record.gasParameters) {
        const p = record.gasParameters;
        autoTable(doc, {
          startY: currentY,
          theme: 'striped',
          head: [['Parámetro Gaseoso', 'Valor Medido', 'Límite Máximo', 'Estado']],
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
          body: [
            ['Material Particulado', `${p.particulateMatterMgNm3} mg/Nm³`, `${LEGAL_LIMITS.gas.pmMax} mg/Nm³`, p.particulateMatterMgNm3 <= LEGAL_LIMITS.gas.pmMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Monóxido de Carbono (CO)', `${p.coPpm} ppm`, `${LEGAL_LIMITS.gas.coMax} ppm`, p.coPpm <= LEGAL_LIMITS.gas.coMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Óxidos de Nitrógeno (NOx)', `${p.noxMgNm3} mg/Nm³`, `${LEGAL_LIMITS.gas.noxMax} mg/Nm³`, p.noxMgNm3 <= LEGAL_LIMITS.gas.noxMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Dióxido de Azufre (SO2)', `${p.so2MgNm3} mg/Nm³`, `${LEGAL_LIMITS.gas.so2Max} mg/Nm³`, p.so2MgNm3 <= LEGAL_LIMITS.gas.so2Max ? 'CONFORME' : 'EXCEDIDO'],
            ['Caudal de Emisión', `${p.gasFlowM3H} m³/h`, 'Referencia Operativa', 'NORMAL'],
            ['Temperatura de Gases', `${p.gasTempC} °C`, 'Referencia Operativa', 'NORMAL']
          ],
          styles: { fontSize: 7.5, cellPadding: 2 }
        });
        currentY = (doc as any).lastAutoTable.finalY + 12;
      } else if (record.liquidParameters) {
        const l = record.liquidParameters;
        const lim = getLiquidLimitsForDestination(record.dischargeDestination);
        autoTable(doc, {
          startY: currentY,
          theme: 'striped',
          head: [['Parámetro Físico-Químico', 'Valor Medido', 'Límite Admisible', 'Estado']],
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
          body: [
            ['Destino de Vuelco', lim.label, lim.normRef, 'REFERENCIA'],
            ['pH', `${l.ph}`, `${lim.phMin} - ${lim.phMax}`, l.ph >= lim.phMin && l.ph <= lim.phMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Temperatura', `${l.tempC} °C`, `≤ ${lim.tempMax} °C`, l.tempC <= lim.tempMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Demanda Bioquímica Oxígeno (DBO5)', `${l.dbo5MgL} mg/L`, `≤ ${lim.dbo5Max} mg/L`, l.dbo5MgL <= lim.dbo5Max ? 'CONFORME' : 'EXCEDIDO'],
            ['Demanda Química Oxígeno (DQO)', `${l.dqoMgL} mg/L`, `≤ ${lim.dqoMax} mg/L`, l.dqoMgL <= lim.dqoMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Sólidos Sedimentables 2h', `${l.settleableSolidsMlL} ml/L`, `≤ ${lim.settleableMax} ml/L`, l.settleableSolidsMlL <= lim.settleableMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Aceites y Grasas', `${l.oilsAndGreaseMgL} mg/L`, `≤ ${lim.oilsMax} mg/L`, l.oilsAndGreaseMgL <= lim.oilsMax ? 'CONFORME' : 'EXCEDIDO'],
            ['Caudal Diario de Vuelco', `${l.dailyFlowM3Day} m³/día`, 'Referencia operativa', 'NORMAL']
          ],
          styles: { fontSize: 7.5, cellPadding: 2 }
        });
        currentY = (doc as any).lastAutoTable.finalY + 12;
      }

      if (record.auditorSignature) {
        try {
          doc.addImage(record.auditorSignature, 'PNG', 125, Math.max(currentY - 14, 150), 55, 14);
        } catch {}
      }

      doc.setFontSize(7.5);
      doc.text('________________________________________', 25, currentY);
      doc.setFont('helvetica', 'bold');
      doc.text('Firma Responsable Ambiental / Laboratorio', 25, currentY + 4);
      doc.setFont('helvetica', 'normal');
      doc.text(record.laboratoryName, 25, currentY + 8);

      doc.text('________________________________________', 125, currentY);
      doc.setFont('helvetica', 'bold');
      doc.text('Firma Responsable Higiene y Seguridad', 125, currentY + 4);
      doc.setFont('helvetica', 'normal');
      doc.text(record.responsibleAuditor || 'Servicio HyS', 125, currentY + 8);

      // Pie de página legal
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.4);
      doc.line(14, 285, 196, 285);
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Documento oficial según Ley 25.675 y Res. Ambientales provinciales. Validez legal ante inspecciones de OPDS/ADA/DPA.', 14, 289);
      doc.text('Pág. 1 de 1', 196, 289, { align: 'right' });

      const fileName = `Monitoreo_Ambiental_${record.reportNumber}.pdf`;

      if (downloadOnly) {
        doc.save(fileName);
        toast.success('Informe de monitoreo descargado en PDF');
      } else {
        doc.autoPrint();
        const blob = doc.output('blob');
        const blobUrl = URL.createObjectURL(blob);
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.src = blobUrl;
        document.body.appendChild(iframe);
        iframe.onload = () => {
          setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } catch {
              window.open(blobUrl, '_blank');
            }
            setTimeout(() => {
              try {
                document.body.removeChild(iframe);
                URL.revokeObjectURL(blobUrl);
              } catch {}
            }, 60000);
          }, 300);
        };
        toast.success('Abriendo diálogo de impresión...');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error al generar PDF');
    }
  };

  return (
    <AnimatedPage>
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 min-h-[100vh] flex flex-col pt-2">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Efluentes y Emisiones' }
          ]}
          title="Efluentes y Emisiones Industriales"
          subtitle="Ley 25.675 · Dec. 351/79 · Monitoreo y cotejo de descargas líquidas y chimeneas de gases"
          action={
            <button
              type="button"
              onClick={() => navigate('/industrial-environment/new')}
              style={{ boxShadow: 'none' }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
            >
              <Plus size={16} strokeWidth={2.5} /> Nuevo Monitoreo
            </button>
          }
        />

        {/* 4 Tarjetas KPI uniformes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          {[
            { id: 'all', label: 'Total Monitoreos', value: metrics.total, sub: 'Muestras registradas', dot: '#64748b', color: undefined },
            { id: 'compliant', label: 'Conformes', value: metrics.compliant, sub: 'Dentro de límites legales', dot: '#16a34a', color: metrics.compliant > 0 ? '#16a34a' : undefined },
            { id: 'exceeded', label: 'Desvíos / Excedidos', value: metrics.exceeded, sub: 'Requiere adecuación', dot: '#dc2626', color: metrics.exceeded > 0 ? '#dc2626' : undefined },
            { id: 'liquid_effluent', label: 'Efluentes Líquidos', value: metrics.liquid, sub: 'Descargas industriales', dot: '#f59e0b', color: undefined }
          ].map((kpi) => {
            const active = filterType === kpi.id;
            return (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setFilterType(kpi.id)}
                style={{
                  boxShadow: 'none',
                  borderColor: active ? '#F59E0B' : 'var(--color-border)'
                }}
                className="text-left p-4 rounded-lg border bg-[var(--color-surface)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: kpi.dot }} />
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                    {kpi.label}
                  </span>
                </div>
                <div className="text-2xl font-bold text-[var(--color-text)]" style={kpi.color ? { color: kpi.color } : undefined}>
                  {kpi.value}
                </div>
                <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Barra de búsqueda, filtros y CSV */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <input
                type="text"
                placeholder="Buscar por N°, punto o laboratorio..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ paddingLeft: '2.25rem', paddingRight: '0.85rem', marginBottom: 0, height: '40px' }}
                className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] text-sm outline-none focus:border-[#F59E0B] transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={exportToCsv}
              style={{ boxShadow: 'none', height: '40px', padding: '0 0.85rem' }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileSpreadsheet size={14} /> CSV
            </button>
          </div>

          {/* Filter Pills (Dark & Light safe) */}
          <div className="flex items-center gap-1.5 flex-wrap pb-1">
            {[
              { id: 'all', label: `Todos (${metrics.total})` },
              { id: 'compliant', label: `Conformes (${metrics.compliant})` },
              { id: 'exceeded', label: `Excedidos (${metrics.exceeded})` },
              { id: 'liquid_effluent', label: `Efluentes Líquidos (${metrics.liquid})` },
              { id: 'gas_emission', label: `Emisiones Gaseosas (${metrics.gas})` }
            ].map((pill) => {
              const active = filterType === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterType(pill.id)}
                  style={{
                    boxShadow: 'none',
                    padding: '0.4rem 0.75rem',
                    backgroundColor: active ? '#F59E0B' : 'var(--color-surface)',
                    color: active ? '#0B0D10' : 'var(--color-text-muted)',
                    borderColor: active ? '#F59E0B' : 'var(--color-border)'
                  }}
                  className="rounded-md border text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Listado de Monitoreos */}
          {filtered.length === 0 ? (
            <div className="bg-[var(--color-surface)] rounded-lg p-8 border border-[var(--color-border)] text-center">
              <EmptyStateIllustrated
                title="No hay registros de monitoreo ambiental"
                description="Registra tomas de muestras en chimeneas (gases/humos) o efluentes industriales para cotejar automáticamente contra los límites admisibles legales."
                actionLabel="Nuevo Monitoreo Ambiental"
                onAction={() => navigate('/industrial-environment/new')}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filtered.map((r) => {
                const isOk = r.complianceOverall === 'compliant';
                const actions: TableActionItem[] = [
                  ...(r.complianceOverall === 'exceeded_limits'
                    ? [{
                        id: 'capa',
                        label: 'Derivar desvío a CAPA',
                        icon: <AlertTriangle size={15} />,
                        onClick: () => handleCreateCapaFromRecord(r),
                        highlight: true
                      }]
                    : []),
                  { id: 'view', label: 'Ver detalles', icon: <Eye size={15} />, onClick: () => setViewRecord(r) },
                  { id: 'pdf', label: 'Imprimir / PDF', icon: <FileText size={15} />, onClick: () => exportPDF(r, false) },
                  { id: 'edit', label: 'Editar monitoreo', icon: <Edit3 size={15} />, onClick: () => navigate('/industrial-environment/new', { state: { editRecord: r } }) },
                  { id: 'delete', label: 'Eliminar', icon: <Trash2 size={15} />, onClick: () => setDeleteId(r.id), danger: true }
                ];
                return (
                  <div
                    key={r.id}
                    className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] p-4 flex flex-col justify-between gap-3"
                    style={{ borderLeft: `3px solid ${isOk ? '#16a34a' : '#dc2626'}` }}
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] shrink-0">
                            {r.sampleType === 'gas_emission' ? <Wind size={18} /> : <Droplets size={18} />}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-bold text-[var(--color-text)] text-sm m-0 truncate">
                              {r.pointName}
                            </h3>
                            <p className="text-[11px] text-[var(--color-text-muted)] font-mono m-0 mt-0.5">
                              {r.reportNumber}
                            </p>
                          </div>
                        </div>
                        <span
                          className="font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase shrink-0"
                          style={{
                            color: isOk ? '#16a34a' : '#dc2626',
                            backgroundColor: isOk ? 'rgba(22,163,74,0.12)' : 'rgba(220,38,38,0.12)',
                            border: `1px solid ${isOk ? 'rgba(22,163,74,0.3)' : 'rgba(220,38,38,0.3)'}`
                          }}
                        >
                          {isOk ? 'CONFORME' : 'EXCEDIDO'}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-[var(--color-text-muted)]">
                        <div className="flex items-center gap-2">
                          <Factory size={13} className="shrink-0" />
                          <span>Tipo: <strong className="text-[var(--color-text)]">{r.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido'}</strong></span>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileText size={13} className="shrink-0" />
                          <span className="truncate">Lab: {r.laboratoryName} (Prot: {r.sampleProtocolNumber})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Calendar size={13} className="shrink-0" />
                          <span className="truncate">{r.date} · {r.responsibleAuditor}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--color-border)] flex justify-end">
                      <TableActions actions={actions} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal de Detalle */}
        {viewRecord && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" onClick={() => setViewRecord(null)}>
            <div
              className="bg-[var(--color-surface)] rounded-lg max-w-2xl w-full p-6 border border-[var(--color-border)] space-y-5 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="p-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text-muted)] shrink-0">
                    <Factory size={18} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--color-text)] m-0 truncate">
                      Monitoreo: {viewRecord.pointName}
                    </h3>
                    <span className="text-xs text-[var(--color-text-muted)] font-mono">
                      {viewRecord.reportNumber} · Fecha: {viewRecord.date}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewRecord(null)}
                  style={{ boxShadow: 'none', padding: '0.35rem' }}
                  className="rounded-md bg-transparent border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Tipo Muestreo', val: viewRecord.sampleType === 'gas_emission' ? 'Emisión Gaseosa' : 'Efluente Líquido' },
                  { label: 'Estado Legal', val: viewRecord.complianceOverall === 'compliant' ? 'CONFORME' : 'EXCEDIDO', color: viewRecord.complianceOverall === 'compliant' ? '#16a34a' : '#dc2626' },
                  { label: 'Laboratorio', val: viewRecord.laboratoryName },
                  { label: 'N° Protocolo', val: viewRecord.sampleProtocolNumber, mono: true },
                  { label: 'Auditor HyS', val: viewRecord.responsibleAuditor },
                  { label: 'Establecimiento', val: activeCompany?.name || 'Planta Industrial' }
                ].map((f) => (
                  <div key={f.label} className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)]">
                    <span className="font-mono text-[10px] uppercase font-semibold text-[var(--color-text-muted)] block">{f.label}</span>
                    <span
                      className={`text-xs font-bold block truncate mt-0.5 ${f.mono ? 'font-mono' : ''}`}
                      style={{ color: f.color || 'var(--color-text)' }}
                    >
                      {f.val}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setViewRecord(null)}
                  style={{ boxShadow: 'none', padding: '0.5rem 0.9rem' }}
                  className="bg-transparent border border-[var(--color-border)] text-[var(--color-text)] rounded-md text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => exportPDF(viewRecord, false)}
                  style={{ boxShadow: 'none', padding: '0.5rem 1rem' }}
                  className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} /> Imprimir PDF
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={!!deleteId}
          title="Eliminar Monitoreo Ambiental"
          message="¿Estás seguro de que deseas eliminar este registro de monitoreo de efluentes o emisiones? Esta acción no se puede deshacer."
          confirmText="Sí, eliminar"
          cancelText="Cancelar"
          type="danger"
          onConfirm={handleDelete}
          onClose={() => setDeleteId(null)}
        />
      </div>
    </AnimatedPage>
  );
}
