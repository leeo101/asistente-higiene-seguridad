import React from 'react';
import { CheckCircle2, Download, ArrowUpRight } from 'lucide-react';
import { isFindingOverdue } from '../utils/auditHelpers';

interface AuditFindingsListProps {
  findings: any[];
  audits: any[];
  onUpdateStatus: (findingId: string, status: string) => void;
  onEscalateCapa: (finding: any) => void;
  onOpenCapa: () => void;
  onExportCsv: () => void;
  severityFilter: string;
  onSeverityFilterChange: (val: string) => void;
  stateFilter: string;
  onStateFilterChange: (val: string) => void;
  severityConfig: Record<string, any>;
  statusConfig: Record<string, any>;
  isMobile: boolean;
}

export default function AuditFindingsList({
  findings,
  audits,
  onUpdateStatus,
  onEscalateCapa,
  onOpenCapa,
  onExportCsv,
  severityFilter,
  onSeverityFilterChange,
  stateFilter,
  onStateFilterChange,
  severityConfig,
  statusConfig,
  isMobile
}: AuditFindingsListProps): React.ReactElement {
  const filteredFindings = findings.filter((f: any) => {
    const ov = isFindingOverdue(f);
    if (severityFilter && severityFilter !== 'all' && f.severity !== severityFilter) return false;
    if (stateFilter === 'overdue') return ov.overdue;
    if (stateFilter === 'open') return f.status === 'open' || f.status === 'in_progress';
    if (stateFilter === 'closed') return f.status === 'closed' || f.status === 'verified';
    return true;
  });

  if (findings.length === 0) {
    return (
      <div className="p-10 text-center bg-[var(--gradient-card)] rounded-2xl border-2 border-dashed border-[var(--color-border)]">
        <CheckCircle2 size={48} color="#16a34a" className="mx-auto mb-3" />
        <h3 className="m-0 mb-2 text-lg font-extrabold">¡Sin Hallazgos!</h3>
        <p className="text-[var(--color-text-muted)] text-sm">No hay hallazgos registrados en las auditorías.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'Todos' },
            { id: 'open', label: 'Abiertos' },
            { id: 'overdue', label: 'Vencidos' },
            { id: 'closed', label: 'Cerrados' }
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onStateFilterChange(st.id)}
              className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer border transition-all ${
                stateFilter === st.id
                  ? st.id === 'overdue'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={severityFilter || 'all'}
            onChange={(e) => onSeverityFilterChange(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="all">Todas las Severidades</option>
            <option value="critical">🔴 Crítico</option>
            <option value="major">🟠 Mayor</option>
            <option value="minor">🟡 Menor</option>
            <option value="observation">🔵 Observación</option>
          </select>

          <button
            type="button"
            onClick={onExportCsv}
            style={{ padding: '6px 12px', margin: 0 }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white border-none text-xs font-extrabold cursor-pointer"
          >
            <Download size={13} /> Exportar CSV
          </button>
        </div>
      </div>

      {filteredFindings.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-500">
          No hay hallazgos que coincidan con los filtros seleccionados.
        </div>
      ) : (
        filteredFindings.map((finding: any) => {
          const audit = audits.find((a: any) => a.id === finding.auditId);
          const severity = severityConfig[finding.severity] || severityConfig.observation;
          const status = statusConfig[finding.status] || statusConfig.open;
          const ov = isFindingOverdue(finding);

          return (
            <div
              key={finding.id}
              className="card"
              style={{
                padding: isMobile ? '1rem' : '1.25rem',
                borderLeft: `4px solid ${ov.overdue ? '#dc2626' : severity.color}`
              }}
            >
              <div
                style={{
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  gap: isMobile ? '0.75rem' : '1rem'
                }}
                className="flex"
              >
                <div
                  style={{ gap: isMobile ? '0.75rem' : '1rem', width: isMobile ? '100%' : 'auto' }}
                  className="flex items-center flex-1 min-w-0"
                >
                  <span style={{ fontSize: isMobile ? '1.5rem' : '2rem' }}>{severity.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                      <h4 style={{ fontSize: isMobile ? '0.95rem' : '1rem' }} className="m-0 font-extrabold">
                        {finding.title}
                      </h4>
                      <span
                        style={{ background: severity.bg, color: severity.color }}
                        className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                      >
                        {severity.label}
                      </span>
                      <span
                        style={{ background: status.bg, color: status.color }}
                        className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                      >
                        {status.label}
                      </span>
                      {ov.overdue && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white">
                          VENCIDO (+{ov.daysOverdue}d)
                        </span>
                      )}
                    </div>
                    <p className="m-0 mb-1.5 text-xs sm:text-sm text-[var(--color-text-muted)]">
                      {finding.description}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-muted)]">
                      <span>Auditoría: {audit?.title || 'N/A'}</span>
                      {finding.responsible && <span>Responsable: {finding.responsible}</span>}
                      {finding.dueDate && <span>Vence: {finding.dueDate}</span>}
                      <span>Creado: {new Date(finding.createdAt).toLocaleDateString('es-AR')}</span>
                    </div>
                  </div>
                </div>
                <div
                  style={{
                    width: isMobile ? '100%' : 'auto',
                    borderTop: isMobile ? '1px solid var(--color-border)' : 'none',
                    paddingTop: isMobile ? '0.5rem' : '0'
                  }}
                  className="flex items-center gap-2 flex-wrap sm:flex-nowrap"
                >
                  {finding.capaId ? (
                    <button
                      type="button"
                      onClick={onOpenCapa}
                      style={{ padding: '7px 10px', margin: 0 }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpRight size={13} /> Ver CAPA
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEscalateCapa(finding)}
                      style={{ padding: '7px 10px', margin: 0 }}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white border-none text-xs font-extrabold cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpRight size={13} /> Crear CAPA
                    </button>
                  )}
                  <select
                    value={finding.status}
                    onChange={(e: any) => onUpdateStatus(finding.id, e.target.value)}
                    style={{ margin: 0, marginBottom: 0 }}
                    className="p-2 rounded-lg border border-[var(--color-border)] text-xs font-bold bg-[var(--color-background)]"
                  >
                    {Object.entries(statusConfig).map(([key, value]: any) => (
                      <option key={key} value={key}>
                        {value.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
