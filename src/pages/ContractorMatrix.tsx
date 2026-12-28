import React, { useState, useEffect, useMemo } from 'react';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import { getLocalTodayIso } from '../utils/dateHelper';
import {
  evaluateMatrixDocStatus,
  evaluateWorkerAccess,
  filterContractorsByClient,
  buildContractorsCapaPayload,
} from '../utils/contractorMatrixHelpers';
import { useNavigate } from 'react-router-dom';
import {
  Building2, Users, ShieldCheck, ShieldAlert, AlertTriangle,
  Search, Plus, Edit, Trash2, Download, Printer, Calendar,
  X, PenTool, ClipboardList
} from 'lucide-react';
import AnimatedPage from '../components/AnimatedPage';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import CompanyLogo from '../components/CompanyLogo';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import toast from 'react-hot-toast';
import ConfirmModal from '../components/ConfirmModal';
import ContractorAccessControlModal from '../components/ContractorAccessControlModal';

export interface ContractorDoc {
  id: string;
  name: string;
  required: boolean;
  expiresAt?: string;
  status: 'valid' | 'expiring' | 'expired' | 'missing' | 'na';
}

export interface WorkerItem {
  id: string;
  contractorId: string;
  contractorName: string;
  workerName: string;
  dni: string;
  position: string;
  altaAfipDate?: string;
  aptoMedicoDate?: string; // Res 37/10
  entregaEppDate?: string; // Res 299/11
  induccionDate?: string;
  certEspecialDate?: string; // Altura / Confinado / LOTO
  updatedAt?: string;
  docs?: ContractorDoc[];
}

export interface ContractorCompany {
  id: string;
  name: string;
  cuit: string;
  clientCompanyId?: string;
  clientCompanyName?: string;
  contactEmail?: string;
  contactPhone?: string;
  cuitDocDate?: string;
  artDocDate?: string;
  seguroVidaDate?: string; // Dec 1567/79
  programaSeguridadDate?: string; // Res 51/97
  f931Date?: string;
  updatedAt?: string;
  docs?: ContractorDoc[];
}

export default function ContractorMatrix() {
  useDocumentTitle('Matriz de Legajo de Contratistas');
  const navigate = useNavigate();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  const [contractors, setContractors] = useState<ContractorCompany[]>([]);
  const [workers, setWorkers] = useState<WorkerItem[]>([]);

  const [activeTab, setActiveTab] = useState<'matrix' | 'contractors' | 'workers'>('matrix');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContractorId, setSelectedContractorId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'apto' | 'expiring' | 'blocked'>('all');

  // Modals
  const [isContractorModalOpen, setIsContractorModalOpen] = useState(false);
  const [isWorkerModalOpen, setIsWorkerModalOpen] = useState(false);
  const [isDocUpdateModalOpen, setIsDocUpdateModalOpen] = useState(false);
  const [isGaritaAccessModalOpen, setIsGaritaAccessModalOpen] = useState(false);
  const [isSignatureModalOpen, setIsSignatureModalOpen] = useState(false);
  const [garitaSignature, setGaritaSignature] = useState<string | null>(null);
  const [hysSignature, setHysSignature] = useState<string | null>(null);

  const [editingContractor, setEditingContractor] = useState<Partial<ContractorCompany>>({});
  const [editingWorker, setEditingWorker] = useState<Partial<WorkerItem>>({});
  const [editingDocTarget, setEditingDocTarget] = useState<{
    type: 'company' | 'worker';
    targetId: string;
    docKey: string;
    docLabel: string;
    currentValue?: string;
  } | null>(null);

  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    isOpen: boolean;
    type: 'company' | 'worker';
    id: string | null;
  }>({ isOpen: false, type: 'company', id: null });

  // Cargar datos iniciales con migración automática del módulo anterior
  useEffect(() => {
    const loadMatrixData = () => {
      try {
        let companyList: ContractorCompany[] = [];
        const savedC = localStorage.getItem('contractors_matrix_companies');
        if (savedC !== null) {
          companyList = safeJsonParse<ContractorCompany[]>(savedC, []);
        } else {
          const legacyC = localStorage.getItem('contractors_data');
          if (legacyC) {
            const parsedLegacy = safeJsonParse<any[]>(legacyC, []);
            if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
              companyList = parsedLegacy.map((item: any) => ({
                id: item.id || 'c_' + Math.random().toString(36).substring(2, 9),
                name: item.name || 'Empresa',
                cuit: item.cuit || 'Sin CUIT',
                contactEmail: item.contactEmail || '',
                contactPhone: item.contactPhone || '',
                artDocDate: item.documentExpiresAt || ''
              }));
            }
          }

          if (companyList.length === 0) {
            companyList = [
              {
                id: 'c1',
                name: 'Construcciones Norte S.A.',
                cuit: '30-71123456-8',
                contactEmail: 'obras@norte.com',
                contactPhone: '011-4555-1234',
                cuitDocDate: '2027-12-31',
                artDocDate: '2026-08-30',
                seguroVidaDate: '2026-09-15',
                programaSeguridadDate: '2026-11-01',
                f931Date: '2026-08-15'
              },
              {
                id: 'c2',
                name: 'Electromecánica Sur SRL',
                cuit: '30-68987654-2',
                contactEmail: 'contacto@electrosur.com',
                contactPhone: '011-4888-9900',
                cuitDocDate: '2027-12-31',
                artDocDate: '2026-07-01',
                seguroVidaDate: '2026-08-10',
                programaSeguridadDate: '2026-10-20',
                f931Date: '2026-07-31'
              }
            ];
          }
          localStorage.setItem('contractors_matrix_companies', JSON.stringify(companyList));
        }

        setContractors(companyList);

        let workerList: WorkerItem[] = [];
        const savedW = localStorage.getItem('contractors_matrix_workers');
        if (savedW !== null) {
          workerList = safeJsonParse<WorkerItem[]>(savedW, []);
        } else {
          const legacyW = localStorage.getItem('workers_data');
          if (legacyW) {
            const parsedLegacyW = safeJsonParse<any[]>(legacyW, []);
            if (Array.isArray(parsedLegacyW) && parsedLegacyW.length > 0) {
              workerList = parsedLegacyW.map((w: any) => {
                const comp = companyList.find(c => c.id === w.contractorId);
                return {
                  id: w.id || 'w_' + Math.random().toString(36).substring(2, 9),
                  contractorId: w.contractorId || companyList[0]?.id || 'c1',
                  contractorName: comp?.name || w.contractorName || 'Contratista',
                  workerName: w.name || w.workerName || 'Trabajador',
                  dni: w.dni || '-',
                  position: w.position || 'Operario',
                  aptoMedicoDate: w.artExpiresAt || '',
                  entregaEppDate: w.lifeInsuranceExpiresAt || '',
                  induccionDate: w.inductionExpiresAt || ''
                };
              });
            }
          }

          if (workerList.length === 0) {
            workerList = [
              {
                id: 'w1',
                contractorId: 'c1',
                contractorName: 'Construcciones Norte S.A.',
                workerName: 'Juan Carlos Gómez',
                dni: '32.456.789',
                position: 'Oficial Armador',
                altaAfipDate: '2027-01-01',
                aptoMedicoDate: '2026-12-10',
                entregaEppDate: '2026-10-05',
                induccionDate: '2026-06-01',
                certEspecialDate: '2026-09-30'
              },
              {
                id: 'w2',
                contractorId: 'c1',
                contractorName: 'Construcciones Norte S.A.',
                workerName: 'Roberto Martínez',
                dni: '28.912.345',
                position: 'Soldador Especializado',
                altaAfipDate: '2027-01-01',
                aptoMedicoDate: '2026-07-15',
                entregaEppDate: '2026-11-20',
                induccionDate: '2026-06-01',
                certEspecialDate: '2026-08-10'
              },
              {
                id: 'w3',
                contractorId: 'c2',
                contractorName: 'Electromecánica Sur SRL',
                workerName: 'Esteban Paredes',
                dni: '35.678.901',
                position: 'Electricista Industrial',
                altaAfipDate: '2027-01-01',
                aptoMedicoDate: '2026-11-30',
                entregaEppDate: '2026-09-01',
                induccionDate: '2026-07-01',
                certEspecialDate: '2026-08-05'
              }
            ];
          }
          localStorage.setItem('contractors_matrix_workers', JSON.stringify(workerList));
        }

        setWorkers(workerList);
      } catch (e) {
        console.error('Error al inicializar la matriz de contratistas', e);
      }
    };

    loadMatrixData();
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'contractors_matrix_companies' || ev.key === 'contractors_matrix_workers') {
        loadMatrixData();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  const saveContractorsData = (data: ContractorCompany[]) => {
    setContractors(data);
    localStorage.setItem('contractors_matrix_companies', JSON.stringify(data));
    syncCollection('contractors_matrix_companies', data);
  };

  const saveWorkersData = (data: WorkerItem[]) => {
    setWorkers(data);
    localStorage.setItem('contractors_matrix_workers', JSON.stringify(data));
    syncCollection('contractors_matrix_workers', data);
  };

  const companyContractors = useMemo(
    () => filterContractorsByClient(contractors, activeCompany),
    [contractors, activeCompany]
  );

  const companyWorkers = useMemo(() => {
    const allowedIds = new Set(companyContractors.map(c => c.id));
    return workers.filter(w => allowedIds.has(w.contractorId));
  }, [workers, companyContractors]);

  const getDocStatus = (dateStr?: string) => evaluateMatrixDocStatus(dateStr);

  const getWorkerAccessStatus = (w: WorkerItem) => {
    const company = contractors.find(c => c.id === w.contractorId);
    const evaluated = evaluateWorkerAccess(w, company);

    if (evaluated.access === 'blocked') {
      return {
        ...evaluated,
        badgeClass: 'bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/30',
        icon: ShieldAlert
      };
    }
    if (evaluated.access === 'expiring') {
      return {
        ...evaluated,
        badgeClass: 'bg-[#D97706]/10 text-[#D97706] border border-[#D97706]/30',
        icon: AlertTriangle
      };
    }
    return {
      ...evaluated,
      badgeClass: 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30',
      icon: ShieldCheck
    };
  };

  const filteredWorkers = useMemo(() => {
    return companyWorkers.filter(w => {
      if (selectedContractorId !== 'all' && w.contractorId !== selectedContractorId) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = w.workerName.toLowerCase().includes(q);
        const matchDni = w.dni.toLowerCase().includes(q);
        const matchCompany = w.contractorName.toLowerCase().includes(q);
        if (!matchName && !matchDni && !matchCompany) return false;
      }

      if (statusFilter !== 'all') {
        const acc = getWorkerAccessStatus(w).access;
        if (statusFilter === 'apto' && acc !== 'apto') return false;
        if (statusFilter === 'blocked' && acc !== 'blocked') return false;
        if (statusFilter === 'expiring' && acc !== 'expiring') return false;
      }

      return true;
    });
  }, [companyWorkers, contractors, selectedContractorId, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    let aptos = 0;
    let blocked = 0;
    let expiring = 0;

    companyWorkers.forEach(w => {
      const st = getWorkerAccessStatus(w).access;
      if (st === 'apto') aptos++;
      else if (st === 'blocked') blocked++;
      else if (st === 'expiring') expiring++;
    });

    return {
      totalContractors: companyContractors.length,
      totalWorkers: companyWorkers.length,
      aptos,
      blocked,
      expiring
    };
  }, [companyContractors, companyWorkers, contractors]);

  const handleSaveContractor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContractor.name || !editingContractor.cuit) {
      toast.error('Nombre y CUIT son obligatorios');
      return;
    }

    if (editingContractor.id) {
      const prev = contractors.find(c => c.id === editingContractor.id);
      const updated = contractors.map(c => c.id === editingContractor.id ? { ...c, ...editingContractor } as ContractorCompany : c);
      saveContractorsData(updated);
      if (prev && prev.name !== editingContractor.name) {
        const updatedWorkers = workers.map(w =>
          w.contractorId === editingContractor.id
            ? { ...w, contractorName: editingContractor.name! }
            : w
        );
        saveWorkersData(updatedWorkers);
      }
      toast.success('Contratista actualizado');
    } else {
      const newC: ContractorCompany = {
        id: 'c_' + Date.now(),
        name: editingContractor.name,
        cuit: editingContractor.cuit,
        clientCompanyId: activeCompany?.id,
        clientCompanyName: activeCompany?.name,
        contactEmail: editingContractor.contactEmail || '',
        contactPhone: editingContractor.contactPhone || '',
        cuitDocDate: editingContractor.cuitDocDate || '',
        artDocDate: editingContractor.artDocDate || '',
        seguroVidaDate: editingContractor.seguroVidaDate || '',
        programaSeguridadDate: editingContractor.programaSeguridadDate || '',
        f931Date: editingContractor.f931Date || ''
      };
      saveContractorsData([...contractors, newC]);
      toast.success('Contratista registrado');
    }

    setIsContractorModalOpen(false);
    setEditingContractor({});
  };

  const handleCreateCapaForBlocked = () => {
    const blockedList = companyWorkers.filter(w => getWorkerAccessStatus(w).access === 'blocked');
    if (blockedList.length === 0) {
      toast('No hay operarios con acceso bloqueado');
      return;
    }
    const payload = buildContractorsCapaPayload(blockedList, activeCompany?.name);
    const existing = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const updated = [payload, ...existing];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updated));
    syncCollection('ehs_capa_db', updated);
    toast.success(`Acción Correctiva (CAPA) creada para ${blockedList.length} operario(s) bloqueado(s)`);
  };

  const handleSaveWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorker.workerName || !editingWorker.dni || !editingWorker.contractorId) {
      toast.error('Nombre, DNI y Contratista son obligatorios');
      return;
    }

    const company = contractors.find(c => c.id === editingWorker.contractorId);

    if (editingWorker.id) {
      const updated = workers.map(w => w.id === editingWorker.id ? {
        ...w,
        ...editingWorker,
        contractorName: company?.name || w.contractorName
      } as WorkerItem : w);
      saveWorkersData(updated);
      toast.success('Trabajador actualizado');
    } else {
      const newW: WorkerItem = {
        id: 'w_' + Date.now(),
        contractorId: editingWorker.contractorId,
        contractorName: company?.name || 'Contratista',
        workerName: editingWorker.workerName,
        dni: editingWorker.dni,
        position: editingWorker.position || 'Operario',
        altaAfipDate: editingWorker.altaAfipDate || '',
        aptoMedicoDate: editingWorker.aptoMedicoDate || '',
        entregaEppDate: editingWorker.entregaEppDate || '',
        induccionDate: editingWorker.induccionDate || '',
        certEspecialDate: editingWorker.certEspecialDate || ''
      };
      saveWorkersData([...workers, newW]);
      toast.success('Trabajador registrado');
    }

    setIsWorkerModalOpen(false);
    setEditingWorker({});
  };

  const handleUpdateDocDate = (dateVal: string) => {
    if (!editingDocTarget) return;

    const { type, targetId, docKey } = editingDocTarget;

    if (type === 'company') {
      const updated = contractors.map(c => {
        if (c.id === targetId) {
          return { ...c, [docKey]: dateVal };
        }
        return c;
      });
      saveContractorsData(updated);
      toast.success('Fecha de documento actualizada');
    } else {
      const updated = workers.map(w => {
        if (w.id === targetId) {
          return { ...w, [docKey]: dateVal };
        }
        return w;
      });
      saveWorkersData(updated);
      toast.success('Fecha de documento de trabajador actualizada');
    }

    setIsDocUpdateModalOpen(false);
    setEditingDocTarget(null);
  };

  const handleDeleteConfirm = () => {
    if (!confirmDeleteModal.id) return;
    if (confirmDeleteModal.type === 'company') {
      const newC = contractors.filter(c => c.id !== confirmDeleteModal.id);
      const newW = workers.filter(w => w.contractorId !== confirmDeleteModal.id);
      saveContractorsData(newC);
      saveWorkersData(newW);
      toast.success('Contratista y sus operarios eliminados');
    } else {
      const newW = workers.filter(w => w.id !== confirmDeleteModal.id);
      saveWorkersData(newW);
      toast.success('Trabajador eliminado');
    }
    setConfirmDeleteModal({ isOpen: false, type: 'company', id: null });
  };

  const handleExportExcel = async () => {
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Matriz de Contratistas');

      sheet.columns = [
        { header: 'Contratista', key: 'contractor', width: 25 },
        { header: 'Trabajador', key: 'worker', width: 25 },
        { header: 'DNI', key: 'dni', width: 15 },
        { header: 'Puesto', key: 'position', width: 20 },
        { header: 'Estado Acceso', key: 'status', width: 22 },
        { header: 'ART Empresa', key: 'art', width: 15 },
        { header: 'Seguro Vida', key: 'seguro', width: 15 },
        { header: 'F.931 AFIP', key: 'f931', width: 15 },
        { header: 'Programa Seg.', key: 'programa', width: 15 },
        { header: 'Apto Médico', key: 'apto', width: 15 },
        { header: 'EPPs (Res 299)', key: 'epp', width: 15 },
        { header: 'Inducción', key: 'induc', width: 15 },
        { header: 'Cert. Especiales', key: 'especial', width: 15 }
      ];

      filteredWorkers.forEach(w => {
        const c = contractors.find(item => item.id === w.contractorId);
        const acc = getWorkerAccessStatus(w);
        sheet.addRow({
          contractor: w.contractorName,
          worker: w.workerName,
          dni: w.dni,
          position: w.position,
          status: acc.label,
          art: c?.artDocDate || 'Sin Cargar',
          seguro: c?.seguroVidaDate || 'Sin Cargar',
          f931: c?.f931Date || 'Sin Cargar',
          programa: c?.programaSeguridadDate || 'Sin Cargar',
          apto: w.aptoMedicoDate || 'Sin Cargar',
          epp: w.entregaEppDate || 'Sin Cargar',
          induc: w.induccionDate || 'Sin Cargar',
          especial: w.certEspecialDate || 'Sin Cargar'
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Matriz_Contratistas_${getLocalTodayIso()}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Matriz exportada a Excel');
    } catch (e) {
      console.error(e);
      toast.error('Error al exportar a Excel');
    }
  };

  const renderDocPill = (st: ReturnType<typeof evaluateMatrixDocStatus>) => {
    const cls =
      st.status === 'valid'
        ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
        : st.status === 'expiring'
        ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30'
        : st.status === 'expired'
        ? 'bg-[#DC2626]/10 text-[#DC2626] border-[#DC2626]/30'
        : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]';
    return (
      <span className={`inline-block px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${cls}`}>
        {st.label}
      </span>
    );
  };

  return (
    <AnimatedPage>
      {/* Estilos forzados de impresión limpios para Garita */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .garita-print-sheet, .garita-print-sheet * {
            visibility: visible !important;
          }
          .garita-print-sheet {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 8mm 10mm !important;
            display: block !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-sizing: border-box !important;
          }
          .garita-print-sheet table {
            width: 100% !important;
            border-collapse: collapse !important;
            background: #ffffff !important;
          }
          .garita-print-sheet th {
            background-color: #0f172a !important;
            color: #ffffff !important;
            border: 1px solid #0f172a !important;
            font-weight: 800 !important;
          }
          .garita-print-sheet td {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border: 1px solid #e2e8f0 !important;
          }
        }
      `}</style>

      {/* VISTA IMPRESA EXCLUSIVA PARA LA GARITA DE CONTROL */}
      <div className="garita-print-sheet print-area hidden print:block bg-white text-slate-900 p-4">
        <div style={{ backgroundColor: '#0f172a', color: '#ffffff', borderBottom: '3px solid #f59e0b', padding: '12px 16px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '8px', fontFamily: 'monospace', color: '#f59e0b', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              CONTROL DOCUMENTAL DE CONTRATISTAS · LEY 19.587 · RES. SRT 51/97 · 299/11 · 37/10
            </div>
            <h1 style={{ fontSize: '15px', fontWeight: 900, color: '#ffffff', margin: '2px 0 0 0', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
              LISTADO DE CONTROL DE ACCESO A GARITA / PLANTA
            </h1>
            {activeCompany?.name && (
              <div style={{ fontSize: '9px', color: '#cbd5e1', marginTop: '2px', fontWeight: 600 }}>
                Establecimiento / Cliente: {activeCompany.name}
              </div>
            )}
          </div>
          <CompanyLogo style={{ maxHeight: '34px', maxWidth: '120px', objectFit: 'contain' }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: '#334155', marginBottom: '12px', fontWeight: 700, padding: '6px 10px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', fontFamily: 'monospace' }}>
          <span>EMISIÓN: {new Date().toLocaleDateString('es-AR')}</span>
          <span>OPERARIOS LISTADOS: {filteredWorkers.length}</span>
          <span>APTOS: {stats.aptos} · POR VENCER: {stats.expiring} · BLOQUEADOS: {stats.blocked}</span>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.5px', marginBottom: '16px' }}>
          <thead>
            <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
              <th style={{ padding: '6px 7px', border: '1px solid #0f172a', textAlign: 'left', fontWeight: 800 }}>OPERARIO / DNI</th>
              <th style={{ padding: '6px 7px', border: '1px solid #0f172a', textAlign: 'left', fontWeight: 800 }}>CONTRATISTA</th>
              <th style={{ padding: '6px 6px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>ESTADO ACCESO</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>ART</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>SEG. VIDA</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>F.931</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>APTO MÉD.</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>EPP 299</th>
              <th style={{ padding: '6px 5px', border: '1px solid #0f172a', textAlign: 'center', fontWeight: 800 }}>INDUCCIÓN</th>
            </tr>
          </thead>
          <tbody>
            {filteredWorkers.map(w => {
              const company = contractors.find(c => c.id === w.contractorId);
              const access = getWorkerAccessStatus(w);
              const artSt = getDocStatus(company?.artDocDate);
              const seguroSt = getDocStatus(company?.seguroVidaDate);
              const f931St = getDocStatus(company?.f931Date);
              const aptoSt = getDocStatus(w.aptoMedicoDate);
              const eppSt = getDocStatus(w.entregaEppDate);
              const inducSt = getDocStatus(w.induccionDate);

              return (
                <tr key={'p_' + w.id} style={{ backgroundColor: '#ffffff', breakInside: 'avoid' }}>
                  <td style={{ padding: '5px 7px', border: '1px solid #e2e8f0', fontWeight: 700, color: '#0f172a' }}>
                    {w.workerName}<br />
                    <span style={{ fontSize: '7.5px', color: '#64748b', fontFamily: 'monospace', fontWeight: 500 }}>DNI: {w.dni}</span>
                  </td>
                  <td style={{ padding: '5px 7px', border: '1px solid #e2e8f0', fontWeight: 600, color: '#334155' }}>
                    {w.contractorName}
                    <div style={{ fontSize: '7.5px', color: '#64748b', fontFamily: 'monospace' }}>{company?.cuit || '-'}</div>
                  </td>
                  <td style={{ padding: '5px 6px', border: '1px solid #e2e8f0', textAlign: 'center', fontWeight: 900 }}>
                    <span style={{
                      color: access.access === 'apto' ? '#15803d' : access.access === 'expiring' ? '#b45309' : '#b91c1c',
                      backgroundColor: access.access === 'apto' ? '#dcfce7' : access.access === 'expiring' ? '#fef3c7' : '#fee2e2',
                      border: `1px solid ${access.access === 'apto' ? '#86efac' : access.access === 'expiring' ? '#fde68a' : '#fca5a5'}`,
                      padding: '2px 5px',
                      borderRadius: '3px',
                      fontSize: '7.5px',
                      display: 'inline-block',
                      fontWeight: 900
                    }}>
                      {access.label}
                    </span>
                  </td>
                  {[artSt, seguroSt, f931St, aptoSt, eppSt, inducSt].map((st, idx) => (
                    <td
                      key={idx}
                      style={{
                        padding: '5px 5px',
                        border: '1px solid #e2e8f0',
                        textAlign: 'center',
                        fontSize: '7.5px',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: st.status === 'valid' ? '#15803d' : st.status === 'expiring' ? '#b45309' : '#b91c1c'
                      }}
                    >
                      {st.label}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ breakInside: 'avoid' }}>
          <PdfSignatures
            data={{}}
            box1={{
              title: 'CONTROL DE GARITA / VIGILANCIA',
              subtitle: 'VERIFICACIÓN DE ACCESO',
              signatureUrl: garitaSignature,
              isProfessional: false
            }}
            box2={{
              title: 'RESPONSABLE HIGIENE Y SEGURIDAD',
              isProfessional: true,
              signatureUrl: hysSignature
            }}
          />

          <PdfBrandingFooter
            documentType="MATRIZ DE LEGAJO DE CONTRATISTAS"
            documentId="GARITA-MATRIX-CONTROL"
            signedBy="Asistente de Higiene y Seguridad (H&S Digital System)"
          />
        </div>
      </div>

      {/* INTERFAZ PRINCIPAL */}
      <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-20 min-h-screen flex flex-col no-print">
        <ModuleHeader
          title="Matriz de Legajo de Contratistas"
          subtitle="Control documental legal (ART, F.931, Res. 51/97, Res. 37/10, Res. 299/11) y semáforo de ingreso a planta"
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Matriz Contratistas' },
          ]}
          onBack={() => navigate('/')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setIsSignatureModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <PenTool size={14} /> Firmas
              </button>
              <button
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
              >
                <Download size={14} /> Excel
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[#11151B] hover:bg-[#1E242E] text-white border border-[#2A313D] transition-colors cursor-pointer"
              >
                <Printer size={14} /> Imprimir Garita
              </button>
              <button
                onClick={() => setIsGaritaAccessModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
              >
                <ShieldCheck size={15} /> Control Garita
              </button>
            </div>
          }
        />

        {/* KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-5">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3.5">
            <span className="text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider block">Empresas</span>
            <span className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1 block">{stats.totalContractors}</span>
          </div>
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3.5">
            <span className="text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider block">Trabajadores</span>
            <span className="text-2xl font-bold font-mono text-[var(--color-text)] mt-1 block">{stats.totalWorkers}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'apto' ? 'all' : 'apto')}
            className={`text-left bg-[var(--color-surface)] border rounded-lg p-3.5 transition-colors cursor-pointer ${
              statusFilter === 'apto' ? 'border-[#16A34A] ring-1 ring-[#16A34A]/30' : 'border-[var(--color-border)] hover:border-[#16A34A]/50'
            }`}
          >
            <span className="text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider block">Aptos Ingreso</span>
            <span className="text-2xl font-bold font-mono text-[#16A34A] mt-1 block">{stats.aptos}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'expiring' ? 'all' : 'expiring')}
            className={`text-left bg-[var(--color-surface)] border rounded-lg p-3.5 transition-colors cursor-pointer ${
              statusFilter === 'expiring' ? 'border-[#D97706] ring-1 ring-[#D97706]/30' : 'border-[var(--color-border)] hover:border-[#D97706]/50'
            }`}
          >
            <span className="text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider block">Por Vencer</span>
            <span className="text-2xl font-bold font-mono text-[#D97706] mt-1 block">{stats.expiring}</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'blocked' ? 'all' : 'blocked')}
            className={`text-left bg-[var(--color-surface)] border rounded-lg p-3.5 col-span-2 sm:col-span-1 transition-colors cursor-pointer ${
              statusFilter === 'blocked' ? 'border-[#DC2626] ring-1 ring-[#DC2626]/30' : 'border-[var(--color-border)] hover:border-[#DC2626]/50'
            }`}
          >
            <span className="text-[var(--color-text-muted)] text-[10px] font-bold uppercase tracking-wider block">Bloqueados</span>
            <span className="text-2xl font-bold font-mono text-[#DC2626] mt-1 block">{stats.blocked}</span>
          </button>
        </div>

        {/* Alerta CAPA si hay bloqueados */}
        {stats.blocked > 0 && (
          <div className="mb-5 p-3.5 rounded-lg bg-[#DC2626]/10 border border-[#DC2626]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-[var(--color-text)]">
              <ShieldAlert size={18} className="text-[#DC2626] shrink-0" />
              <span>
                Hay <strong className="font-mono text-[#DC2626]">{stats.blocked}</strong> operario(s) con documentación vencida o faltante bloqueados para ingreso.
              </span>
            </div>
            <button
              onClick={handleCreateCapaForBlocked}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold bg-[#DC2626] hover:bg-[#B91C1C] text-white border-none cursor-pointer transition-colors"
            >
              <ClipboardList size={14} /> Generar CAPA ({stats.blocked})
            </button>
          </div>
        )}

        {/* Tabs y Botones de Alta */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-1.5 bg-[var(--color-surface)] p-1 rounded-lg border border-[var(--color-border)]">
            <button
              onClick={() => setActiveTab('matrix')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer border-none transition-colors ${
                activeTab === 'matrix'
                  ? 'bg-[#F59E0B] text-[#0B0D10] font-bold'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <ShieldCheck size={14} /> Matriz General
            </button>
            <button
              onClick={() => setActiveTab('contractors')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer border-none transition-colors ${
                activeTab === 'contractors'
                  ? 'bg-[#F59E0B] text-[#0B0D10] font-bold'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Building2 size={14} /> Empresas ({companyContractors.length})
            </button>
            <button
              onClick={() => setActiveTab('workers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer border-none transition-colors ${
                activeTab === 'workers'
                  ? 'bg-[#F59E0B] text-[#0B0D10] font-bold'
                  : 'bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <Users size={14} /> Operarios ({companyWorkers.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => { setEditingContractor({}); setIsContractorModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[#F59E0B] transition-colors cursor-pointer"
            >
              <Plus size={14} /> Registrar Empresa
            </button>
            <button
              onClick={() => { setEditingWorker({}); setIsWorkerModalOpen(true); }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-bold bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none transition-colors cursor-pointer"
            >
              <Plus size={14} /> Registrar Operario
            </button>
          </div>
        </div>

        {/* Filtros de la Matriz */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-3.5 mb-5 flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por operario, DNI o empresa..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-md text-xs font-medium bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B] transition-colors"
            />
          </div>

          <div className="flex flex-wrap gap-2 w-full md:w-auto">
            <select
              value={selectedContractorId}
              onChange={e => setSelectedContractorId(e.target.value)}
              className="h-9 bg-[var(--color-background)] border border-[var(--color-border)] text-xs text-[var(--color-text)] font-medium rounded-md px-3 focus:outline-none focus:border-[#F59E0B]"
            >
              <option value="all">Todas las Empresas</option>
              {companyContractors.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="h-9 bg-[var(--color-background)] border border-[var(--color-border)] text-xs text-[var(--color-text)] font-medium rounded-md px-3 focus:outline-none focus:border-[#F59E0B]"
            >
              <option value="all">Todos los Estados</option>
              <option value="apto">Aptos para Ingreso</option>
              <option value="expiring">Por Vencer (&lt;15 días)</option>
              <option value="blocked">Bloqueados / Vencidos</option>
            </select>
          </div>
        </div>

        {/* TAB 1: MATRIZ GENERAL */}
        {activeTab === 'matrix' && (
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[var(--color-text)]">
                <thead className="bg-[#0B0D10] text-slate-200 uppercase font-bold tracking-wider border-b border-[#232830] text-[10px]">
                  <tr>
                    <th className="py-3 px-4 min-w-[180px]">Operario / DNI</th>
                    <th className="py-3 px-3 min-w-[155px]">Empresa</th>
                    <th className="py-3 px-3 text-center min-w-[130px]">Estado Acceso</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">ART</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">Seg. Vida</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">F.931 AFIP</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">Apto Méd.</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">EPP 299</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">Inducción</th>
                    <th className="py-3 px-2.5 text-center min-w-[95px]">Especial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {filteredWorkers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-12 text-[var(--color-text-muted)]">
                        No se encontraron registros de contratistas para el filtro seleccionado.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkers.map(w => {
                      const company = contractors.find(c => c.id === w.contractorId);
                      const access = getWorkerAccessStatus(w);
                      const AccessIcon = access.icon;

                      const artSt = getDocStatus(company?.artDocDate);
                      const seguroSt = getDocStatus(company?.seguroVidaDate);
                      const f931St = getDocStatus(company?.f931Date);
                      const aptoSt = getDocStatus(w.aptoMedicoDate);
                      const eppSt = getDocStatus(w.entregaEppDate);
                      const inducSt = getDocStatus(w.induccionDate);
                      const espSt = getDocStatus(w.certEspecialDate);

                      return (
                        <tr key={w.id} className="hover:bg-[var(--color-background)]/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[var(--color-text)] text-xs sm:text-sm">{w.workerName}</div>
                            <div className="text-[11px] font-mono text-[var(--color-text-muted)]">DNI: {w.dni} · {w.position}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-[var(--color-text)]">{w.contractorName}</div>
                            <div className="text-[10px] font-mono text-[var(--color-text-muted)]">{company?.cuit || '-'}</div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${access.badgeClass}`}>
                              <AccessIcon size={12} /> {access.label}
                            </span>
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar vencimiento de ART"
                            onClick={() => {
                              if (company) {
                                setEditingDocTarget({ type: 'company', targetId: company.id, docKey: 'artDocDate', docLabel: 'Constancia de ART', currentValue: company.artDocDate });
                                setIsDocUpdateModalOpen(true);
                              }
                            }}
                          >
                            {renderDocPill(artSt)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar vencimiento de Seguro de Vida"
                            onClick={() => {
                              if (company) {
                                setEditingDocTarget({ type: 'company', targetId: company.id, docKey: 'seguroVidaDate', docLabel: 'Seguro de Vida (Dec. 1567/79)', currentValue: company.seguroVidaDate });
                                setIsDocUpdateModalOpen(true);
                              }
                            }}
                          >
                            {renderDocPill(seguroSt)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar vencimiento de F.931 AFIP"
                            onClick={() => {
                              if (company) {
                                setEditingDocTarget({ type: 'company', targetId: company.id, docKey: 'f931Date', docLabel: 'Formulario AFIP F.931', currentValue: company.f931Date });
                                setIsDocUpdateModalOpen(true);
                              }
                            }}
                          >
                            {renderDocPill(f931St)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar Apto Médico"
                            onClick={() => {
                              setEditingDocTarget({ type: 'worker', targetId: w.id, docKey: 'aptoMedicoDate', docLabel: 'Apto Médico Laboral (Res. 37/10)', currentValue: w.aptoMedicoDate });
                              setIsDocUpdateModalOpen(true);
                            }}
                          >
                            {renderDocPill(aptoSt)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar Constancia EPP"
                            onClick={() => {
                              setEditingDocTarget({ type: 'worker', targetId: w.id, docKey: 'entregaEppDate', docLabel: 'Constancia EPP (Res. 299/11)', currentValue: w.entregaEppDate });
                              setIsDocUpdateModalOpen(true);
                            }}
                          >
                            {renderDocPill(eppSt)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar Inducción"
                            onClick={() => {
                              setEditingDocTarget({ type: 'worker', targetId: w.id, docKey: 'induccionDate', docLabel: 'Inducción de Seguridad', currentValue: w.induccionDate });
                              setIsDocUpdateModalOpen(true);
                            }}
                          >
                            {renderDocPill(inducSt)}
                          </td>

                          <td
                            className="py-3 px-2.5 text-center cursor-pointer hover:bg-[#F59E0B]/10 transition-colors"
                            title="Clic para actualizar Certificación Especial"
                            onClick={() => {
                              setEditingDocTarget({ type: 'worker', targetId: w.id, docKey: 'certEspecialDate', docLabel: 'Permiso / Cert. Trabajo Especial', currentValue: w.certEspecialDate });
                              setIsDocUpdateModalOpen(true);
                            }}
                          >
                            {renderDocPill(espSt)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 bg-[var(--color-background)] border-t border-[var(--color-border)] text-[11px] text-[var(--color-text-muted)]">
              Tip: Hacé clic sobre cualquier celda de vencimiento para actualizar la fecha de vigencia en 1 clic.
            </div>
          </div>
        )}

        {/* TAB 2: EMPRESAS CONTRATISTAS */}
        {activeTab === 'contractors' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {companyContractors.map(c => (
              <div key={c.id} className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 border-l-[3px] border-l-[#F59E0B]">
                <div className="flex justify-between items-start gap-3 mb-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-[var(--color-text)] text-sm sm:text-base flex items-center gap-2 m-0 truncate">
                      <Building2 className="text-[#F59E0B] shrink-0" size={17} /> {c.name}
                    </h3>
                    <p className="text-xs font-mono text-[var(--color-text-muted)] mt-0.5 mb-0">CUIT: {c.cuit}</p>
                  </div>
                  <TableActions
                    actions={[
                      { id: 'edit', label: 'Editar contratista', icon: <Edit size={14} />, onClick: () => { setEditingContractor(c); setIsContractorModalOpen(true); } },
                      { id: 'delete', label: 'Eliminar contratista', icon: <Trash2 size={14} />, onClick: () => setConfirmDeleteModal({ isOpen: true, type: 'company', id: c.id }), danger: true },
                    ]}
                  />
                </div>

                <div className="bg-[var(--color-background)] rounded-md p-3 space-y-2 text-xs border border-[var(--color-border)]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-text-muted)]">Contacto:</span>
                    <span className="font-medium text-[var(--color-text)] truncate">{c.contactEmail || '-'}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--color-text-muted)]">Teléfono:</span>
                    <span className="font-mono text-[var(--color-text)]">{c.contactPhone || '-'}</span>
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--color-text-muted)]">ART:</span>
                    {renderDocPill(getDocStatus(c.artDocDate))}
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--color-text-muted)]">Seguro de Vida:</span>
                    {renderDocPill(getDocStatus(c.seguroVidaDate))}
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--color-text-muted)]">F.931 AFIP:</span>
                    {renderDocPill(getDocStatus(c.f931Date))}
                  </div>
                  <div className="flex justify-between items-center gap-2">
                    <span className="text-[var(--color-text-muted)]">Programa Seg. (Res. 51/97):</span>
                    {renderDocPill(getDocStatus(c.programaSeguridadDate))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: OPERARIOS */}
        {activeTab === 'workers' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {companyWorkers.map(w => {
              const access = getWorkerAccessStatus(w);
              return (
                <div
                  key={w.id}
                  className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4"
                  style={{ borderLeft: `3px solid ${access.access === 'apto' ? '#16A34A' : access.access === 'expiring' ? '#D97706' : '#DC2626'}` }}
                >
                  <div className="flex justify-between items-start gap-3 mb-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-[var(--color-text)] text-sm sm:text-base flex items-center gap-2 m-0 truncate">
                        <Users className="text-[#F59E0B] shrink-0" size={17} /> {w.workerName}
                      </h3>
                      <p className="text-xs font-mono text-[var(--color-text-muted)] mt-0.5 mb-0">DNI: {w.dni} · {w.position}</p>
                      <p className="text-xs text-[var(--color-text)] font-semibold mt-0.5 mb-0">{w.contractorName}</p>
                    </div>
                    <TableActions
                      actions={[
                        { id: 'edit', label: 'Editar operario', icon: <Edit size={14} />, onClick: () => { setEditingWorker(w); setIsWorkerModalOpen(true); } },
                        { id: 'delete', label: 'Eliminar operario', icon: <Trash2 size={14} />, onClick: () => setConfirmDeleteModal({ isOpen: true, type: 'worker', id: w.id }), danger: true },
                      ]}
                    />
                  </div>

                  <div className="bg-[var(--color-background)] rounded-md p-3 space-y-2 text-xs border border-[var(--color-border)]">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[var(--color-text-muted)]">Apto Médico (Res. 37/10):</span>
                      {renderDocPill(getDocStatus(w.aptoMedicoDate))}
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[var(--color-text-muted)]">Constancia EPP (Res. 299/11):</span>
                      {renderDocPill(getDocStatus(w.entregaEppDate))}
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[var(--color-text-muted)]">Inducción de Seguridad:</span>
                      {renderDocPill(getDocStatus(w.induccionDate))}
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[var(--color-text-muted)]">Cert. Especial (Altura/LOTO):</span>
                      {renderDocPill(getDocStatus(w.certEspecialDate))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MODAL CONTRATISTA */}
        {isContractorModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg max-w-md w-full p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
              <div className="flex justify-between items-center mb-4 border-b border-[var(--color-border)] pb-3">
                <h3 className="text-base font-bold text-[var(--color-text)] m-0">
                  {editingContractor.id ? 'Editar Empresa Contratista' : 'Registrar Empresa Contratista'}
                </h3>
                <button onClick={() => setIsContractorModalOpen(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveContractor} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-[var(--color-text)] font-semibold mb-1">Razón Social / Empresa *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Construcciones del Sur S.A."
                    value={editingContractor.name || ''}
                    onChange={e => setEditingContractor({ ...editingContractor, name: e.target.value })}
                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div>
                  <label className="block text-[var(--color-text)] font-semibold mb-1">CUIT *</label>
                  <input
                    type="text"
                    required
                    placeholder="30-12345678-9"
                    value={editingContractor.cuit || ''}
                    onChange={e => setEditingContractor({ ...editingContractor, cuit: e.target.value })}
                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--color-text)] font-semibold mb-1">Email Contacto</label>
                    <input
                      type="email"
                      value={editingContractor.contactEmail || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, contactEmail: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text)] font-semibold mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={editingContractor.contactPhone || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, contactPhone: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border)] pt-3">
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Vto. ART</label>
                    <input
                      type="date"
                      value={editingContractor.artDocDate || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, artDocDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Vto. Seguro Vida</label>
                    <input
                      type="date"
                      value={editingContractor.seguroVidaDate || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, seguroVidaDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Vto. F.931 AFIP</label>
                    <input
                      type="date"
                      value={editingContractor.f931Date || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, f931Date: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Programa Seg. (51/97)</label>
                    <input
                      type="date"
                      value={editingContractor.programaSeguridadDate || ''}
                      onChange={e => setEditingContractor({ ...editingContractor, programaSeguridadDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsContractorModalOpen(false)}
                    className="w-1/2 py-2 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-md hover:border-[var(--color-text-muted)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold rounded-md border-none cursor-pointer transition-colors"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL OPERARIO */}
        {isWorkerModalOpen && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg max-w-md w-full p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
              <div className="flex justify-between items-center mb-4 border-b border-[var(--color-border)] pb-3">
                <h3 className="text-base font-bold text-[var(--color-text)] m-0">
                  {editingWorker.id ? 'Editar Operario' : 'Registrar Operario'}
                </h3>
                <button onClick={() => setIsWorkerModalOpen(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveWorker} className="space-y-3.5 text-xs">
                <div>
                  <label className="block text-[var(--color-text)] font-semibold mb-1">Empresa Contratista *</label>
                  <select
                    required
                    value={editingWorker.contractorId || ''}
                    onChange={e => setEditingWorker({ ...editingWorker, contractorId: e.target.value })}
                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  >
                    <option value="">-- Seleccionar Empresa --</option>
                    {companyContractors.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[var(--color-text)] font-semibold mb-1">Nombre y Apellido *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Carlos Alberto Rossi"
                    value={editingWorker.workerName || ''}
                    onChange={e => setEditingWorker({ ...editingWorker, workerName: e.target.value })}
                    className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[var(--color-text)] font-semibold mb-1">DNI *</label>
                    <input
                      type="text"
                      required
                      placeholder="12.345.678"
                      value={editingWorker.dni || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, dni: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text)] font-semibold mb-1">Puesto / Función</label>
                    <input
                      type="text"
                      placeholder="Ej. Electricista"
                      value={editingWorker.position || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, position: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border)] pt-3">
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Apto Médico (37/10)</label>
                    <input
                      type="date"
                      value={editingWorker.aptoMedicoDate || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, aptoMedicoDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Constancia EPP (299/11)</label>
                    <input
                      type="date"
                      value={editingWorker.entregaEppDate || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, entregaEppDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Inducción Seguridad</label>
                    <input
                      type="date"
                      value={editingWorker.induccionDate || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, induccionDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Alta AFIP</label>
                    <input
                      type="date"
                      value={editingWorker.altaAfipDate || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, altaAfipDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-[var(--color-text-muted)] font-semibold mb-1">Certificación Especial (Altura / Confinado / LOTO)</label>
                    <input
                      type="date"
                      value={editingWorker.certEspecialDate || ''}
                      onChange={e => setEditingWorker({ ...editingWorker, certEspecialDate: e.target.value })}
                      className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2 text-[var(--color-text)] font-mono focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsWorkerModalOpen(false)}
                    className="w-1/2 py-2 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-md hover:border-[var(--color-text-muted)] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold rounded-md border-none cursor-pointer transition-colors"
                  >
                    Guardar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL ACTUALIZACIÓN RÁPIDA DOCUMENTO DESDE MATRIZ */}
        {isDocUpdateModalOpen && editingDocTarget && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg max-w-sm w-full p-5 shadow-2xl">
              <div className="flex justify-between items-center mb-3 border-b border-[var(--color-border)] pb-2.5">
                <h4 className="text-sm font-bold text-[var(--color-text)] flex items-center gap-2 m-0">
                  <Calendar size={15} className="text-[#F59E0B]" /> Actualizar Vencimiento
                </h4>
                <button onClick={() => setIsDocUpdateModalOpen(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X size={17} />
                </button>
              </div>

              <p className="text-xs text-[var(--color-text-muted)] mb-3">
                Documento: <strong className="text-[var(--color-text)]">{editingDocTarget.docLabel}</strong>
              </p>

              <input
                type="date"
                defaultValue={editingDocTarget.currentValue || ''}
                id="quick-doc-date-input"
                className="w-full bg-[var(--color-background)] border border-[var(--color-border)] rounded-md p-2.5 text-[var(--color-text)] font-mono text-xs mb-4 focus:outline-none focus:border-[#F59E0B]"
              />

              <div className="flex gap-2">
                <button
                  onClick={() => setIsDocUpdateModalOpen(false)}
                  className="w-1/2 py-2 bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-md text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={() => {
                    const val = (document.getElementById('quick-doc-date-input') as HTMLInputElement)?.value;
                    handleUpdateDocDate(val);
                  }}
                  className="w-1/2 py-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold rounded-md text-xs border-none cursor-pointer transition-colors"
                >
                  Actualizar
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmModal
          isOpen={confirmDeleteModal.isOpen}
          title="¿Confirmar eliminación?"
          message="Esta acción no se puede deshacer y borrará el registro seleccionado."
          onConfirm={handleDeleteConfirm}
          onClose={() => setConfirmDeleteModal({ isOpen: false, type: 'company', id: null })}
        />

        <ContractorAccessControlModal
          isOpen={isGaritaAccessModalOpen}
          onClose={() => setIsGaritaAccessModalOpen(false)}
          companies={companyContractors}
          workers={companyWorkers}
        />

        {/* MODAL DE FIRMAS DIGITALES O CONVENCIONALES */}
        {isSignatureModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] shadow-2xl max-w-2xl w-full p-5 text-xs space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--color-border)]">
                <h3 className="font-bold text-sm text-[var(--color-text)] flex items-center gap-2 m-0">
                  <PenTool className="w-4 h-4 text-[#F59E0B]" />
                  Firmas para la Planilla de Garita de Contratistas
                </h3>
                <button onClick={() => setIsSignatureModalOpen(false)} className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] bg-transparent border-none cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-[var(--color-text-muted)] text-[11px] m-0">
                Capturá las firmas en pantalla para incluirlas en el PDF de garita. Si preferís firma manuscrita, dejá los recuadros vacíos para imprimir los espacios oficiales.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[var(--color-background)] p-3 rounded-lg border border-[var(--color-border)]">
                  <SignatureCanvas
                    label="Firma Vigilancia / Garita"
                    initialImage={garitaSignature}
                    onSave={(sig) => setGaritaSignature(sig)}
                    height={130}
                  />
                </div>
                <div className="bg-[var(--color-background)] p-3 rounded-lg border border-[var(--color-border)]">
                  <SignatureCanvas
                    label="Firma Responsable HyS / Planta"
                    initialImage={hysSignature}
                    onSave={(sig) => setHysSignature(sig)}
                    height={130}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setIsSignatureModalOpen(false)}
                  className="px-5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold border-none cursor-pointer transition-colors"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatedPage>
  );
}
