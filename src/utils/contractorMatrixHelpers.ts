export type MatrixDocStatusType = 'valid' | 'expiring' | 'expired' | 'missing';

export interface MatrixDocStatusResult {
  status: MatrixDocStatusType;
  label: string;
  diffDays: number | null;
  bgStyle: {
    backgroundColor: string;
    color: string;
    border: string;
    fontWeight: number;
  };
}

function parseLocalMidday(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12, 0, 0);
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function evaluateMatrixDocStatus(
  dateStr?: string,
  referenceDate: Date = new Date()
): MatrixDocStatusResult {
  const exp = parseLocalMidday(dateStr);
  if (!exp) {
    return {
      status: 'missing',
      label: 'SIN CARGAR',
      diffDays: null,
      bgStyle: {
        backgroundColor: '#f1f5f9',
        color: '#64748b',
        border: '1px solid #cbd5e1',
        fontWeight: 600,
      },
    };
  }

  const refMid = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0
  );
  const diffDays = Math.ceil((exp.getTime() - refMid.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      status: 'expired',
      label: 'VENCIDO',
      diffDays,
      bgStyle: {
        backgroundColor: '#ffe4e6',
        color: '#e11d48',
        border: '1px solid #f43f5e',
        fontWeight: 900,
      },
    };
  }
  if (diffDays <= 15) {
    return {
      status: 'expiring',
      label: `${diffDays}d`,
      diffDays,
      bgStyle: {
        backgroundColor: '#fef3c7',
        color: '#b45309',
        border: '1px solid #f59e0b',
        fontWeight: 900,
      },
    };
  }
  return {
    status: 'valid',
    label: 'VIGENTE',
    diffDays,
    bgStyle: {
      backgroundColor: '#dcfce7',
      color: '#15803d',
      border: '1px solid #86efac',
      fontWeight: 800,
    },
  };
}

export function evaluateWorkerAccess(
  worker: any,
  company?: any,
  referenceDate: Date = new Date()
): { access: 'apto' | 'expiring' | 'blocked'; label: string } {
  const companyDocs = [
    company?.cuitDocDate,
    company?.artDocDate,
    company?.seguroVidaDate,
    company?.programaSeguridadDate,
    company?.f931Date,
  ];
  const workerDocs = [
    worker?.altaAfipDate,
    worker?.aptoMedicoDate,
    worker?.entregaEppDate,
    worker?.induccionDate,
  ];

  const allDocs = [...companyDocs, ...workerDocs];

  let hasExpired = false;
  let hasExpiring = false;
  let hasMissing = false;

  allDocs.forEach((d) => {
    const st = evaluateMatrixDocStatus(d, referenceDate).status;
    if (st === 'expired') hasExpired = true;
    if (st === 'expiring') hasExpiring = true;
    if (st === 'missing') hasMissing = true;
  });

  if (hasExpired || hasMissing) {
    return { access: 'blocked', label: 'ACCESO BLOQUEADO' };
  }
  if (hasExpiring) {
    return { access: 'expiring', label: 'POR VENCER' };
  }
  return { access: 'apto', label: 'APTO PARA INGRESO' };
}

export function filterContractorsByClient<T extends { clientCompanyId?: string; clientCompanyName?: string }>(
  items: T[],
  activeCompany?: { id?: string; name?: string } | null
): T[] {
  const list = Array.isArray(items) ? items : [];
  if (!activeCompany) return list;
  const targetId = String(activeCompany.id || '').trim();
  const targetName = String(activeCompany.name || '').trim().toLowerCase();

  return list.filter((item) => {
    if (targetId && item.clientCompanyId) return String(item.clientCompanyId) === targetId;
    const comp = String(item.clientCompanyName || '').trim().toLowerCase();
    return !comp || (targetName && comp.includes(targetName));
  });
}

export function buildContractorsCapaPayload(
  blockedWorkers: any[],
  companyName?: string,
  referenceDate: Date = new Date()
) {
  const list = Array.isArray(blockedWorkers) ? blockedWorkers : [];
  const due = new Date(referenceDate.getTime() + 3 * 24 * 60 * 60 * 1000);
  const summaryNames = list
    .slice(0, 10)
    .map((w) => `${w.workerName} (${w.contractorName})`)
    .join(', ');

  return {
    id: `capa-cont-${Date.now()}`,
    title: `Regularización Documental Contratistas — ${list.length} Operario(s) Bloqueado(s)`,
    description: `Se detectaron ${list.length} operario(s) contratistas con acceso bloqueado en garita por documentación legal vencida o faltante (ART, F.931, Apto Médico Res. 37/10, EPP Res. 299/11): ${summaryNames}${list.length > 10 ? ` y ${list.length - 10} más` : ''}.`,
    origin: 'Matriz de Contratistas (Control de Acceso)',
    sourceModule: 'contractor_matrix',
    sourceId: String(list[0]?.id || 'contractors'),
    companyName: companyName || list[0]?.contractorName || '',
    sector: 'Garita / Control de Contratistas',
    priority: 'alta',
    severity: 'critica',
    status: 'abierta',
    responsible: 'Responsable de Higiene y Seguridad / Contratistas',
    createdAt: referenceDate.toISOString(),
    dueDate: due.toISOString().split('T')[0],
  };
}
