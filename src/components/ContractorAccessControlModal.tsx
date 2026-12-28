import React, { useState } from 'react';
import {
  ShieldCheck, AlertTriangle, CheckCircle2, XCircle,
  Search, Building2, User, X, Printer, Ban
} from 'lucide-react';
import { ContractorCompany, WorkerItem } from '../pages/ContractorMatrix';
import { evaluateMatrixDocStatus } from '../utils/contractorMatrixHelpers';

interface ContractorAccessControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies: ContractorCompany[];
  workers: WorkerItem[];
}

export const ContractorAccessControlModal: React.FC<ContractorAccessControlModalProps> = ({
  isOpen,
  onClose,
  companies,
  workers
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWorker, setSelectedWorker] = useState<WorkerItem | null>(null);

  if (!isOpen) return null;

  const filteredWorkers = workers.filter(w =>
    w.workerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    w.dni.includes(searchTerm) ||
    w.contractorName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getDocState = (dateStr?: string) => {
    const res = evaluateMatrixDocStatus(dateStr);
    if (res.status === 'missing') {
      return { status: 'missing', label: 'Sin Cargar', cls: 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]' };
    }
    if (res.status === 'expired') {
      return { status: 'expired', label: 'VENCIDO', cls: 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30' };
    }
    if (res.status === 'expiring') {
      return { status: 'expiring', label: res.label, cls: 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30' };
    }
    return { status: 'valid', label: 'Vigente', cls: 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30' };
  };

  const evaluateAccess = (worker: WorkerItem) => {
    const company = companies.find(c => c.id === worker.contractorId);

    const companyDocs = [
      { name: 'Cláusula de No Repetición (ART)', status: getDocState(company?.artDocDate) },
      { name: 'Seguro de Vida Obligatorio (Dec. 1567/79)', status: getDocState(company?.seguroVidaDate) },
      { name: 'Programa de Seguridad (Res. SRT 51/97)', status: getDocState(company?.programaSeguridadDate) },
      { name: 'Formulario AFIP F.931', status: getDocState(company?.f931Date) }
    ];

    const workerDocs = [
      { name: 'Apto Médico Laboral (Res. SRT 37/10)', status: getDocState(worker.aptoMedicoDate) },
      { name: 'Constancia Entrega EPP (Res. SRT 299/11)', status: getDocState(worker.entregaEppDate) },
      { name: 'Inducción de Seguridad y Medio Ambiente', status: getDocState(worker.induccionDate) },
      { name: 'Alta AFIP del Trabajador', status: getDocState(worker.altaAfipDate) }
    ];

    const allDocs = [...companyDocs, ...workerDocs];
    const expiredCount = allDocs.filter(d => d.status.status === 'expired' || d.status.status === 'missing').length;
    const expiringCount = allDocs.filter(d => d.status.status === 'expiring').length;

    let overallAccess: 'authorized' | 'warning' | 'denied' = 'authorized';
    if (expiredCount > 0) overallAccess = 'denied';
    else if (expiringCount > 0) overallAccess = 'warning';

    return {
      company,
      companyDocs,
      workerDocs,
      expiredCount,
      expiringCount,
      overallAccess
    };
  };

  const currentEval = selectedWorker ? evaluateAccess(selectedWorker) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto no-print">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] w-full max-w-3xl rounded-lg shadow-2xl overflow-hidden flex flex-col my-8 max-h-[90dvh]">
        {/* Header Modal */}
        <div className="px-5 py-4 bg-[#0B0D10] border-b border-[#232830] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#F59E0B]/15 border border-[#F59E0B]/35 rounded-md text-[#F59E0B]">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white m-0 flex items-center gap-2 flex-wrap">
                Control de Acceso en Garita & Planta
                <span className="text-[10px] font-mono uppercase font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 px-2 py-0.5 rounded">
                  Verificación 1-Clic
                </span>
              </h3>
              <p className="text-xs text-slate-400 m-0 mt-0.5">
                Auditoría en tiempo real de habilitación legal para ingreso de contratistas y operarios.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-[#1E242E] rounded-md transition-colors cursor-pointer border-none bg-transparent"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Búsqueda por DNI o Nombre */}
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar trabajador por DNI, Nombre o Empresa Contratista..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-[var(--color-background)] border border-[var(--color-border)] rounded-md text-[var(--color-text)] text-xs focus:border-[#F59E0B] focus:outline-none font-medium"
            />
          </div>

          {/* Selector de Trabajador */}
          {!selectedWorker && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block font-mono">
                Seleccionar Operario para Control ({filteredWorkers.length} encontrados)
              </span>
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {filteredWorkers.map(w => {
                  const ev = evaluateAccess(w);
                  return (
                    <div
                      key={w.id}
                      onClick={() => setSelectedWorker(w)}
                      className="p-3 bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] rounded-md cursor-pointer transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] flex items-center justify-center font-mono font-bold text-[var(--color-text)] text-xs shrink-0">
                          {w.workerName.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[var(--color-text)] truncate">{w.workerName}</div>
                          <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-2 flex-wrap">
                            <span className="font-mono">DNI: {w.dni}</span>
                            <span>·</span>
                            <span className="font-semibold text-[var(--color-text)]">{w.contractorName}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {ev.overallAccess === 'authorized' && (
                          <span className="px-2.5 py-1 rounded font-bold text-[10px] uppercase tracking-wider bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30 inline-flex items-center gap-1">
                            <CheckCircle2 size={12} /> Autorizado
                          </span>
                        )}
                        {ev.overallAccess === 'warning' && (
                          <span className="px-2.5 py-1 rounded font-bold text-[10px] uppercase tracking-wider bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30 inline-flex items-center gap-1">
                            <AlertTriangle size={12} /> Por Vencer
                          </span>
                        )}
                        {ev.overallAccess === 'denied' && (
                          <span className="px-2.5 py-1 rounded font-bold text-[10px] uppercase tracking-wider bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30 inline-flex items-center gap-1">
                            <XCircle size={12} /> Denegado
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Resultado del Dictamen de Ingreso */}
          {selectedWorker && currentEval && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSelectedWorker(null)}
                className="text-xs text-[var(--color-text-muted)] hover:text-[#F59E0B] font-semibold flex items-center gap-1 cursor-pointer border-none bg-transparent p-0"
              >
                ← Seleccionar otro trabajador
              </button>

              {/* Cartel de Dictamen de Acceso */}
              <div
                className={`p-5 rounded-lg border-2 flex items-center gap-4 ${
                  currentEval.overallAccess === 'authorized'
                    ? 'bg-[#16A34A]/10 border-[#16A34A] text-[var(--color-text)]'
                    : currentEval.overallAccess === 'warning'
                    ? 'bg-[#D97706]/10 border-[#D97706] text-[var(--color-text)]'
                    : 'bg-[#DC2626]/10 border-[#DC2626] text-[var(--color-text)]'
                }`}
              >
                {currentEval.overallAccess === 'authorized' && <ShieldCheck size={40} className="text-[#16A34A] shrink-0" />}
                {currentEval.overallAccess === 'warning' && <AlertTriangle size={40} className="text-[#D97706] shrink-0" />}
                {currentEval.overallAccess === 'denied' && <Ban size={40} className="text-[#DC2626] shrink-0" />}

                <div>
                  <div className="text-[10px] font-mono uppercase font-bold tracking-widest text-[var(--color-text-muted)] mb-0.5">
                    Dictamen de Garita de Acceso
                  </div>
                  <h2
                    className={`text-lg font-bold m-0 tracking-tight ${
                      currentEval.overallAccess === 'authorized'
                        ? 'text-[#16A34A]'
                        : currentEval.overallAccess === 'warning'
                        ? 'text-[#D97706]'
                        : 'text-[#DC2626]'
                    }`}
                  >
                    {currentEval.overallAccess === 'authorized' && 'INGRESO PERMITIDO Y AUTORIZADO'}
                    {currentEval.overallAccess === 'warning' && 'INGRESO AUTORIZADO (DOCS POR VENCER)'}
                    {currentEval.overallAccess === 'denied' && 'INGRESO DENEGADO / TRABAJADOR BLOQUEADO'}
                  </h2>
                  <p className="text-xs m-0 mt-1 text-[var(--color-text-muted)]">
                    Operario: <strong className="text-[var(--color-text)]">{selectedWorker.workerName}</strong> (<span className="font-mono">DNI: {selectedWorker.dni}</span>) · Empresa: <strong className="text-[var(--color-text)]">{selectedWorker.contractorName}</strong>
                  </p>
                </div>
              </div>

              {/* Detalle de Documentación Empresa & Trabajador */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg space-y-2">
                  <span className="font-bold text-[var(--color-text)] flex items-center gap-1.5 text-xs mb-2">
                    <Building2 size={15} className="text-[#F59E0B]" />
                    Documentación de la Empresa Contratista
                  </span>
                  {currentEval.companyDocs.map((doc, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)]">
                      <span className="text-[var(--color-text)] font-medium">{doc.name}</span>
                      <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] border shrink-0 ${doc.status.cls}`}>
                        {doc.status.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="p-4 bg-[var(--color-background)] border border-[var(--color-border)] rounded-lg space-y-2">
                  <span className="font-bold text-[var(--color-text)] flex items-center gap-1.5 text-xs mb-2">
                    <User size={15} className="text-[#F59E0B]" />
                    Documentación Personal del Operario
                  </span>
                  {currentEval.workerDocs.map((doc, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)]">
                      <span className="text-[var(--color-text)] font-medium">{doc.name}</span>
                      <span className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] border shrink-0 ${doc.status.cls}`}>
                        {doc.status.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#0B0D10] border-t border-[#232830] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-[#161B22] hover:bg-[#1E242E] text-slate-200 font-semibold text-xs rounded-md border border-[#2A313D] transition-colors cursor-pointer"
          >
            Cerrar
          </button>

          {selectedWorker && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs rounded-md transition-colors flex items-center gap-1.5 cursor-pointer border-none"
            >
              <Printer size={15} /> Imprimir Planilla de Garita
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContractorAccessControlModal;
