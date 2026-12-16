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
      <div className="p-8 text-center bg-[var(--color-surface)] rounded-lg border border-dashed border-[var(--color-border)]">
        <CheckCircle2 size={36} className="text-[#16A34A] mx-auto mb-2.5" />
        <h3 className="m-0 mb-1 text-base font-bold text-[var(--color-text)]">Sin Hallazgos</h3>
        <p className="text-[var(--color-text-muted)] text-xs m-0">No hay hallazgos registrados en las auditorías.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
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
              style={{ boxShadow: 'none' }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer border transition-colors ${
                stateFilter === st.id
                  ? st.id === 'overdue'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B]'
                  : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[#F59E0B] hover:text-[var(--color-text)]'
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
            style={{ marginBottom: 0 }}
            className="h-[34px] px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-xs font-semibold text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
          >
            <option value="all">Todas las Severidades</option>
            <option value="critical">Crítico</option>
            <option value="major">Mayor</option>
            <option value="minor">Menor</option>
            <option value="observation">Observación</option>
          </select>

          <button
            type="button"
            onClick={onExportCsv}
            style={{ boxShadow: 'none', margin: 0 }}
            className="h-[34px] px-3 inline-flex items-center gap-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download size={13} /> Exportar CSV
          </button>
        </div>
      </div>

      {filteredFindings.length === 0 ? (
        <div className="p-8 text-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-sm text-[var(--color-text-muted)]">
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
              className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]"
              style={{
                padding: isMobile ? '0.9rem' : '1rem 1.15rem',
                borderLeft: `3px solid ${ov.overdue ? '#dc2626' : severity.color}`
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
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: ov.overdue ? '#dc2626' : severity.color }}
                    />
                    <h4 className="m-0 text-sm font-bold text-[var(--color-text)]">
                      {finding.title}
                    </h4>
                    <span className="font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)]">
                      {severity.label}
                    </span>
                    <span className="font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)]">
                      {status.label}
                    </span>
                    {ov.overdue && (
                      <span className="font-mono px-2 py-0.5 rounded text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30">
                        VENCIDO (+{ov.daysOverdue}d)
                      </span>
                    )}
                  </div>
                  <p className="m-0 mb-1.5 text-xs text-[var(--color-text-muted)]">
                    {finding.description}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--color-text-muted)]">
                    <span>Auditoría: {audit?.title || 'N/A'}</span>
                    {finding.responsible && <span>Resp.: {finding.responsible}</span>}
                    {finding.dueDate && <span>Vence: {finding.dueDate}</span>}
                    <span>Creado: {new Date(finding.createdAt).toLocaleDateString('es-AR')}</span>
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
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="h-[34px] px-3 inline-flex items-center gap-1 rounded-md bg-emerald-500/10 text-[#16A34A] border border-emerald-500/30 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <ArrowUpRight size={13} /> Ver CAPA
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onEscalateCapa(finding)}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="h-[34px] px-3 inline-flex items-center gap-1 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      <ArrowUpRight size={13} className="text-[#F59E0B]" /> Crear CAPA
                    </button>
                  )}
                  <select
                    value={finding.status}
                    onChange={(e: any) => onUpdateStatus(finding.id, e.target.value)}
                    style={{ margin: 0, marginBottom: 0 }}
                    className="h-[34px] px-2.5 rounded-md border border-[var(--color-border)] text-xs font-semibold bg-[var(--color-background)] text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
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
