import { printElementAsDocument, generatePdfBlob, deliverPdfBlob } from '../utils/pdfHelper';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  Download,
  FileText,
  Trash2,
  Pencil,
  X,
  UserPlus,
  Eye,
  Printer,
  Share2,
  PenTool,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import ExcelJS from 'exceljs';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import SignatureCanvas from '../components/SignatureCanvas';
import ShareModal from '../components/ShareModal';
import AlcoholDrugPdfGenerator, {
  type AlcoholDrugSignatureConfig,
} from '../components/AlcoholDrugPdfGenerator';

export interface AlcoholDrugTest {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  type: 'alcoholemia' | 'drogas' | 'ambos';
  result: 'negativo' | 'positivo' | 'negativa';
  reason?: 'aleatorio' | 'pre_ingreso' | 'post_accidente' | 'sospecha' | 'seguimiento';
  reading?: string; // Ej: 0,00 g/L
  deviceId?: string; // Ej: ALC-01
  witnessName?: string;
  consentSigned?: boolean;
  workerSignature?: string;
  witnessSignature?: string;
  notes?: string;
}

export interface AlcoholDrugWorker {
  id: string;
  fullName: string;
  dni: string;
  sector?: string;
  tests: AlcoholDrugTest[];
}

const STORAGE_KEY = 'ehs_alcohol_drug_db';
const SGC_STORAGE_KEY = 'ehs_alcohol_drug_sgc_v1';
const SIGNATURES_STORAGE_KEY = 'ehs_alcohol_drug_signatures_v1';

const MONTHS = [
  { idx: 0, short: 'Ene', name: 'Enero', q: 1 },
  { idx: 1, short: 'Feb', name: 'Febrero', q: 1 },
  { idx: 2, short: 'Mar', name: 'Marzo', q: 1 },
  { idx: 3, short: 'Abr', name: 'Abril', q: 1 },
  { idx: 4, short: 'May', name: 'Mayo', q: 2 },
  { idx: 5, short: 'Jun', name: 'Junio', q: 2 },
  { idx: 6, short: 'Jul', name: 'Julio', q: 2 },
  { idx: 7, short: 'Ago', name: 'Agosto', q: 2 },
  { idx: 8, short: 'Sep', name: 'Septiembre', q: 3 },
  { idx: 9, short: 'Oct', name: 'Octubre', q: 3 },
  { idx: 10, short: 'Nov', name: 'Noviembre', q: 3 },
  { idx: 11, short: 'Dic', name: 'Diciembre', q: 3 }
];

const CURRENT_YEAR = new Date().getFullYear();

function getCurrentCuatrimestre(): 1 | 2 | 3 {
  const m = new Date().getMonth(); // 0..11
  if (m <= 3) return 1;
  if (m <= 7) return 2;
  return 3;
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const day = parseInt(parts[2], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const shortMonth = MONTHS[monthIdx]?.short.toLowerCase() || parts[1];
  return `${day}-${shortMonth}`;
}

function buildDefaultWorkers(year: number): AlcoholDrugWorker[] {
  return [
    {
      id: 'ad-w1',
      fullName: 'PÉREZ, JUAN CARLOS (EJEMPLO)',
      dni: '00.111.001',
      sector: 'Operaciones (Demo)',
      tests: [
        { id: 't1', date: `${year}-01-08`, type: 'ambos', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-01' },
        { id: 't2', date: `${year}-05-18`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-01' },
        { id: 't3', date: `${year}-08-17`, type: 'ambos', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-02' },
        { id: 't4', date: `${year}-10-13`, type: 'ambos', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-01' }
      ]
    },
    {
      id: 'ad-w2',
      fullName: 'GÓMEZ, LUCAS MATÍAS (EJEMPLO)',
      dni: '00.111.002',
      sector: 'Transporte (Demo)',
      tests: [
        { id: 't5', date: `${year}-01-08`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-01' },
        { id: 't6', date: `${year}-05-18`, type: 'ambos', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-01' },
        { id: 't7', date: `${year}-10-04`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L', deviceId: 'ALC-02' },
        { id: 't8', date: `${year}-10-13`, type: 'drogas', result: 'negativo', reading: 'Negativo 5 paneles' }
      ]
    },
    {
      id: 'ad-w3',
      fullName: 'LÓPEZ, DIEGO FERNANDO (EJEMPLO)',
      dni: '00.111.003',
      sector: 'Mantenimiento (Demo)',
      tests: [
        { id: 't9', date: `${year}-02-14`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L' },
        { id: 't10', date: `${year}-06-20`, type: 'ambos', result: 'negativo', reading: '0,00 g/L' }
      ]
    },
    {
      id: 'ad-w4',
      fullName: 'MARTÍNEZ, CARLOS DARÍO (EJEMPLO)',
      dni: '00.111.004',
      sector: 'Operaciones (Demo)',
      tests: [
        { id: 't11', date: `${year}-01-12`, type: 'ambos', result: 'negativo', reading: '0,00 g/L' },
        { id: 't12', date: `${year}-08-17`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L' },
        { id: 't13', date: `${year}-10-04`, type: 'ambos', result: 'negativo', reading: '0,00 g/L' }
      ]
    },
    {
      id: 'ad-w5',
      fullName: 'FERNÁNDEZ, JORGE LUIS (EJEMPLO)',
      dni: '00.111.005',
      sector: 'Logística (Demo)',
      tests: [
        { id: 't14', date: `${year}-03-10`, type: 'alcoholemia', result: 'negativo', reading: '0,00 g/L' }
      ]
    },
    {
      id: 'ad-w6',
      fullName: 'RODRÍGUEZ, FACUNDO (EJEMPLO)',
      dni: '00.111.006',
      sector: 'Operaciones (Demo)',
      tests: [
        { id: 't15', date: `${year}-01-08`, type: 'ambos', result: 'negativo', reading: '0,00 g/L' },
        { id: 't16', date: `${year}-07-11`, type: 'alcoholemia', result: 'positivo', reading: '0,18 g/L', notes: 'Dato ficticio de prueba. Derivado a protocolo interno.' },
        { id: 't17', date: `${year}-10-04`, type: 'ambos', result: 'negativo', reading: '0,00 g/L' }
      ]
    }
  ];
}

const DEMO_IDS = new Set(['ad-w1', 'ad-w2', 'ad-w3', 'ad-w4', 'ad-w5', 'ad-w6']);

function loadOrSeedWorkers(): AlcoholDrugWorker[] {
  const freshDemo = buildDefaultWorkers(CURRENT_YEAR);
  const freshDemoMap = new Map(freshDemo.map((w) => [w.id, w]));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Migrar registros demo viejos para que muestren claramente (EJEMPLO) y DNIs ficticios
        const migrated = parsed.map((w: AlcoholDrugWorker) => {
          if (DEMO_IDS.has(w.id) && !w.fullName.includes('(EJEMPLO)')) {
            return freshDemoMap.get(w.id) || w;
          }
          return w;
        });
        return migrated;
      }
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(freshDemo));
    return freshDemo;
  } catch {
    return freshDemo;
  }
}

export default function AlcoholDrugControl(): React.ReactElement {
  useDocumentTitle('Control de Alcoholemia y Drogas (P.S.A.)');
  const { activeCompany } = useCompany();
  const { syncCollection } = useSync();
  const companyName = activeCompany?.name || 'Empresa / Operaciones H&S';

  const [workers, setWorkers] = useState<AlcoholDrugWorker[]>(loadOrSeedWorkers);
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 768);
  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [quarterFilter, setQuarterFilter] = useState<0 | 1 | 2 | 3>(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyMissingCurrentQ, setOnlyMissingCurrentQ] = useState(false);

  const [sgcHeader, setSgcHeader] = useState(() => {
    const defaults = {
      code: 'PO-PSA-01',
      revision: '01',
      date: new Date().toISOString().slice(0, 10),
      deviceBrandModel: '',
      deviceSerial: '',
      deviceLastCalibration: '',
      deviceCalibrationExpiry: '',
    };
    try {
      const saved = localStorage.getItem(SGC_STORAGE_KEY);
      if (saved) return { ...defaults, ...JSON.parse(saved) };
    } catch {}
    return defaults;
  });

  const isCalibrationExpired = useMemo(() => {
    const exp = (sgcHeader.deviceCalibrationExpiry || '').slice(0, 10);
    const todayIso = new Date().toISOString().slice(0, 10);
    return Boolean(exp && exp < todayIso);
  }, [sgcHeader.deviceCalibrationExpiry]);

  useEffect(() => {
    try {
      localStorage.setItem(SGC_STORAGE_KEY, JSON.stringify(sgcHeader));
    } catch {}
  }, [sgcHeader]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workers));
      window.dispatchEvent(new Event('storage'));
      syncCollection(STORAGE_KEY, workers).catch(() => {});
    } catch {}
  }, [workers]);

  // Firmas digitales persistidas para la planilla y actas
  const [signatures, setSignatures] = useState<AlcoholDrugSignatureConfig>(() => {
    try {
      const saved = localStorage.getItem(SIGNATURES_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      showOperations: true,
      showWitness: false,
      showProfessional: true,
      operationsName: '',
      operationsSignature: '',
      witnessName: '',
      witnessSignature: '',
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIGNATURES_STORAGE_KEY, JSON.stringify(signatures));
    } catch {}
  }, [signatures]);

  // Vista previa A4 (Matriz anual o Acta individual)
  const [previewState, setPreviewState] = useState<
    | { mode: 'matrix' }
    | { mode: 'act'; workerId: string; testId: string }
    | null
  >(null);
  const [showSignPanel, setShowSignPanel] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showTestSignaturesInModal, setShowTestSignaturesInModal] = useState(false);

  // Modales
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [workerForm, setWorkerForm] = useState<{ id: string; fullName: string; dni: string; sector: string }>({
    id: '',
    fullName: '',
    dni: '',
    sector: ''
  });

  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testForm, setTestForm] = useState<{
    workerId: string;
    date: string;
    time: string;
    type: AlcoholDrugTest['type'];
    result: AlcoholDrugTest['result'];
    reason: NonNullable<AlcoholDrugTest['reason']>;
    reading: string;
    deviceId: string;
    witnessName: string;
    consentSigned: boolean;
    workerSignature: string;
    witnessSignature: string;
    notes: string;
  }>({
    workerId: '',
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toTimeString().slice(0, 5),
    type: 'ambos',
    result: 'negativo',
    reason: 'aleatorio',
    reading: '0,00 g/L',
    deviceId: '',
    witnessName: '',
    consentSigned: true,
    workerSignature: '',
    witnessSignature: '',
    notes: ''
  });

  const [detailWorkerId, setDetailWorkerId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; workerId?: string }>({ open: false });

  const currentQ = getCurrentCuatrimestre();

  const visibleMonths = useMemo(
    () => (quarterFilter === 0 ? MONTHS : MONTHS.filter((m) => m.q === quarterFilter)),
    [quarterFilter]
  );

  const visibleQuarters = useMemo(() => {
    const qs: Array<{ q: 1 | 2 | 3; label: string; months: typeof MONTHS }> = [
      { q: 1, label: '1° Cuatrimestre', months: MONTHS.filter((m) => m.q === 1) },
      { q: 2, label: '2° Cuatrimestre', months: MONTHS.filter((m) => m.q === 2) },
      { q: 3, label: '3° Cuatrimestre', months: MONTHS.filter((m) => m.q === 3) }
    ];
    return quarterFilter === 0 ? qs : qs.filter((item) => item.q === quarterFilter);
  }, [quarterFilter]);

  const metrics = useMemo(() => {
    let totalTests = 0;
    let totalPos = 0;
    let totalNeg = 0;
    let missingCurrentQ = 0;

    workers.forEach((w) => {
      const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
      totalTests += yearTests.length;
      totalPos += yearTests.filter((t) => t.result === 'positivo').length;
      totalNeg += yearTests.filter((t) => t.result === 'negativo').length;

      const hasInCurrentQ = yearTests.some((t) => {
        const mIdx = parseInt(t.date.split('-')[1], 10) - 1;
        const mObj = MONTHS[mIdx];
        return mObj && mObj.q === currentQ;
      });
      if (!hasInCurrentQ) missingCurrentQ += 1;
    });

    return {
      totalWorkers: workers.length,
      totalTests,
      totalPos,
      totalNeg,
      missingCurrentQ
    };
  }, [workers, selectedYear, currentQ]);

  const filteredWorkers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return workers
      .filter((w) => {
        if (q && !w.fullName.toLowerCase().includes(q) && !w.dni.toLowerCase().includes(q) && !(w.sector || '').toLowerCase().includes(q)) {
          return false;
        }
        if (onlyMissingCurrentQ) {
          const hasInQ = w.tests.some((t) => {
            if (!t.date.startsWith(`${selectedYear}-`)) return false;
            const mIdx = parseInt(t.date.split('-')[1], 10) - 1;
            return MONTHS[mIdx]?.q === currentQ;
          });
          return !hasInQ;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  }, [workers, searchTerm, onlyMissingCurrentQ, selectedYear, currentQ]);

  const detailWorker = useMemo(
    () => workers.find((w) => w.id === detailWorkerId) || null,
    [workers, detailWorkerId]
  );

  // ─── CRUD ───────────────────────────────────────────────────────────────────
  const saveWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerForm.fullName.trim() || !workerForm.dni.trim()) {
      toast.error('Completá Apellido y Nombre y DNI');
      return;
    }
    if (workerForm.id) {
      setWorkers((prev) =>
        prev.map((w) =>
          w.id === workerForm.id
            ? { ...w, fullName: workerForm.fullName.trim().toUpperCase(), dni: workerForm.dni.trim(), sector: workerForm.sector.trim() }
            : w
        )
      );
      toast.success('Trabajador actualizado');
    } else {
      setWorkers((prev) => [
        ...prev,
        {
          id: `ad-w-${Date.now()}`,
          fullName: workerForm.fullName.trim().toUpperCase(),
          dni: workerForm.dni.trim(),
          sector: workerForm.sector.trim(),
          tests: []
        }
      ]);
      toast.success('Trabajador agregado a la nómina');
    }
    setWorkerModalOpen(false);
  };

  const openNewTestModal = (workerId: string) => {
    setShowTestSignaturesInModal(false);
    setTestForm({
      workerId,
      date: new Date().toISOString().slice(0, 10),
      time: new Date().toTimeString().slice(0, 5),
      type: 'ambos',
      result: 'negativo',
      reason: 'aleatorio',
      reading: '0,00 g/L',
      deviceId: '',
      witnessName: '',
      consentSigned: true,
      workerSignature: '',
      witnessSignature: '',
      notes: ''
    });
    setTestModalOpen(true);
  };

  const saveTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testForm.workerId || !testForm.date) {
      toast.error('Seleccioná un trabajador y la fecha del control');
      return;
    }
    const newTest: AlcoholDrugTest = {
      id: `ad-t-${Date.now()}`,
      date: testForm.date,
      time: testForm.time || undefined,
      type: testForm.type,
      result: testForm.result,
      reason: testForm.reason,
      reading: testForm.reading.trim() || undefined,
      deviceId: testForm.deviceId.trim() || undefined,
      witnessName: testForm.witnessName.trim() || undefined,
      consentSigned: testForm.consentSigned,
      workerSignature: testForm.workerSignature || undefined,
      witnessSignature: testForm.witnessSignature || undefined,
      notes: testForm.notes.trim() || undefined
    };
    setWorkers((prev) =>
      prev.map((w) => (w.id === testForm.workerId ? { ...w, tests: [...w.tests, newTest] } : w))
    );
    const yr = parseInt(testForm.date.split('-')[0], 10);
    if (!isNaN(yr)) setSelectedYear(yr);
    toast.success(
      testForm.result === 'positivo'
        ? 'Control POSITIVO registrado — se activó alerta de seguimiento'
        : testForm.result === 'negativa'
          ? 'Negativa al control registrada'
          : 'Control NEGATIVO registrado correctamente'
    );
    setTestModalOpen(false);
  };

  const updateTestField = (
    workerId: string,
    testId: string,
    patch: Partial<AlcoholDrugTest>
  ) => {
    setWorkers((prev) =>
      prev.map((w) =>
        w.id === workerId
          ? {
              ...w,
              tests: w.tests.map((t) => (t.id === testId ? { ...t, ...patch } : t)),
            }
          : w
      )
    );
  };

  const deleteTest = (workerId: string, testId: string) => {
    setWorkers((prev) =>
      prev.map((w) => (w.id === workerId ? { ...w, tests: w.tests.filter((t) => t.id !== testId) } : w))
    );
    toast.success('Control eliminado');
  };

  const confirmDeleteWorker = () => {
    if (!confirmDelete.workerId) return;
    setWorkers((prev) => prev.filter((w) => w.id !== confirmDelete.workerId));
    setConfirmDelete({ open: false });
    toast.success('Trabajador eliminado de la planilla');
  };

  // ─── EXPORTAR EXCEL PROFESIONAL (2 HOJAS: MATRIZ ANUAL + REGISTRO DETALLADO) ─
  const handleExportExcel = async () => {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Asistente HYS';
      wb.created = new Date();

      const thinBorder: Partial<ExcelJS.Borders> = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };

      const darkHeaderBorder: Partial<ExcelJS.Borders> = {
        top: { style: 'thin', color: { argb: 'FF334155' } },
        bottom: { style: 'thin', color: { argb: 'FF334155' } },
        left: { style: 'thin', color: { argb: 'FF334155' } },
        right: { style: 'thin', color: { argb: 'FF334155' } },
      };

      // ═══ HOJA 1: MATRIZ ANUAL CUATRIMESTRAL ═══
      const ws = wb.addWorksheet(`Matriz_PSA_${selectedYear}`, {
        pageSetup: {
          paperSize: 9, // A4
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
        },
        views: [{ state: 'frozen', xSplit: 2, ySplit: 6 }],
      });

      const emittedStr = new Date().toLocaleDateString('es-AR');

      // Fila 1: Banner Principal Industrial Técnico (#0F172A + borde inferior ámbar #F59E0B)
      ws.mergeCells('A1:Q1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `PLANILLA ANUAL DE CONTROL DE ALCOHOLEMIA Y DROGAS (P.S.A.) — AÑO ${selectedYear}`;
      titleCell.font = { name: 'Calibri', bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      titleCell.border = { bottom: { style: 'thick', color: { argb: 'FFF59E0B' } } };
      ws.getRow(1).height = 28;

      // Fila 2: Subtítulo corporativo, normativa y SGC
      ws.mergeCells('A2:M2');
      const subCell = ws.getCell('A2');
      subCell.value = `Empresa: ${companyName.toUpperCase()}  |  Ley 19.587 · Ley 24.449 / Ley 27.714 (Alcohol Cero) · Confidencialidad Ley 26.529`;
      subCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF334155' } };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      subCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

      ws.mergeCells('N2:Q2');
      const sgcCell = ws.getCell('N2');
      sgcCell.value = `Cód: ${sgcHeader.code} · Rev. ${sgcHeader.revision} · Emisión: ${emittedStr}`;
      sgcCell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      sgcCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      sgcCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(2).height = 20;

      // Calcular KPIs del año
      let totalTestsYr = 0;
      let totalPosYr = 0;
      let totalNegYr = 0;
      let coveredWorkers = 0;
      filteredWorkers.forEach((w) => {
        const yt = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
        if (yt.length > 0) coveredWorkers += 1;
        totalTestsYr += yt.length;
        totalPosYr += yt.filter((t) => t.result === 'positivo').length;
        totalNegYr += yt.filter((t) => t.result === 'negativo').length;
      });
      const covPct = filteredWorkers.length > 0 ? Math.round((coveredWorkers / filteredWorkers.length) * 100) : 0;

      // Fila 3: Strip de KPIs
      const kpiBlocks = [
        { range: 'A3:C3', text: `PERSONAL EN NÓMINA: ${filteredWorkers.length}`, bg: 'FFF1F5F9', fg: 'FF0F172A' },
        { range: 'D3:F3', text: `CONTROLES (${selectedYear}): ${totalTestsYr}`, bg: 'FFEFF6FF', fg: 'FF1D4ED8' },
        { range: 'G3:J3', text: `NEGATIVOS (APTOS): ${totalNegYr}`, bg: 'FFDCFCE7', fg: 'FF166534' },
        { range: 'K3:M3', text: `POSITIVOS: ${totalPosYr}`, bg: totalPosYr > 0 ? 'FFFEE2E2' : 'FFF1F5F9', fg: totalPosYr > 0 ? 'FFB91C1C' : 'FF475569' },
        { range: 'N3:Q3', text: `COBERTURA ANUAL: ${covPct}%`, bg: 'FFFEF3C7', fg: 'FF92400E' },
      ];
      kpiBlocks.forEach((kb) => {
        ws.mergeCells(kb.range);
        const startRef = kb.range.split(':')[0];
        const c = ws.getCell(startRef);
        c.value = kb.text;
        c.font = { name: 'Calibri', bold: true, size: 9.5, color: { argb: kb.fg } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: kb.bg } };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
        c.border = thinBorder;
      });
      ws.getRow(3).height = 22;
      ws.getRow(4).height = 6; // Separador limpio

      // Filas 5 y 6: Encabezados combinados de la Matriz
      ws.mergeCells('A5:A6'); ws.getCell('A5').value = 'Apellido y Nombre';
      ws.mergeCells('B5:B6'); ws.getCell('B5').value = 'DNI';
      ws.mergeCells('C5:C6'); ws.getCell('C5').value = 'Sector';
      ws.mergeCells('D5:D6'); ws.getCell('D5').value = 'Resultado';
      ws.mergeCells('E5:E6'); ws.getCell('E5').value = 'Cant.';

      ws.mergeCells('F5:I5'); ws.getCell('F5').value = '1° Cuatrimestre';
      ws.mergeCells('J5:M5'); ws.getCell('J5').value = '2° Cuatrimestre';
      ws.mergeCells('N5:Q5'); ws.getCell('N5').value = '3° Cuatrimestre';

      MONTHS.forEach((m, i) => {
        ws.getCell(6, 6 + i).value = m.short.toUpperCase();
      });

      ws.getRow(5).height = 20;
      ws.getRow(6).height = 19;

      for (let col = 1; col <= 17; col++) {
        const c5 = ws.getCell(5, col);
        const c6 = ws.getCell(6, col);
        const isQuarter = col >= 6;
        c5.font = { name: 'Calibri', bold: true, size: 9.5, color: { argb: isQuarter ? 'FFF59E0B' : 'FFFFFFFF' } };
        c5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isQuarter ? 'FF1E293B' : 'FF0F172A' } };
        c5.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle' };
        c5.border = darkHeaderBorder;

        c6.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FFFFFFFF' } };
        c6.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col >= 6 ? 'FF334155' : 'FF0F172A' } };
        c6.alignment = { horizontal: 'center', vertical: 'middle' };
        c6.border = darkHeaderBorder;
      }

      // Filas de datos por trabajador
      filteredWorkers.forEach((w, idx) => {
        const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
        const posTests = yearTests.filter((t) => t.result === 'positivo');
        const negTests = yearTests.filter((t) => t.result === 'negativo');
        const baseBg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';

        const buildMonthCells = (arr: AlcoholDrugTest[]) =>
          MONTHS.map((m) =>
            arr
              .filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === m.idx)
              .map((t) => formatShortDate(t.date))
              .join(' · ')
          );

        const posMonths = buildMonthCells(posTests);
        const negMonths = buildMonthCells(negTests);

        const rPos = ws.addRow([w.fullName, w.dni, w.sector || '—', 'POSITIVO', posTests.length, ...posMonths]);
        const rNeg = ws.addRow(['', '', '', 'NEGATIVO', negTests.length, ...negMonths]);
        rPos.height = 18;
        rNeg.height = 18;

        ws.mergeCells(`A${rPos.number}:A${rNeg.number}`);
        ws.mergeCells(`B${rPos.number}:B${rNeg.number}`);
        ws.mergeCells(`C${rPos.number}:C${rNeg.number}`);

        for (let col = 1; col <= 17; col++) {
          const cp = rPos.getCell(col);
          const cn = rNeg.getCell(col);

          cp.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF0F172A' } };
          cn.font = { name: 'Calibri', size: 8.5, color: { argb: 'FF0F172A' } };
          cp.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
          cn.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
          cp.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle', wrapText: true };
          cn.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle', wrapText: true };
          cp.border = thinBorder;
          cn.border = {
            ...thinBorder,
            bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
          };
        }

        // Identificación del trabajador
        rPos.getCell(1).font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FF0F172A' } };
        rPos.getCell(2).font = { name: 'Consolas', bold: true, size: 8.5, color: { argb: 'FF334155' } };
        rPos.getCell(3).font = { name: 'Calibri', size: 8.5, color: { argb: 'FF475569' } };

        // Badges POSITIVO / NEGATIVO sobrios
        rPos.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
        rPos.getCell(4).font = { name: 'Calibri', bold: true, size: 8, color: { argb: 'FF92400E' } };
        rNeg.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
        rNeg.getCell(4).font = { name: 'Calibri', bold: true, size: 8, color: { argb: 'FF166534' } };

        // Totales por fila
        rPos.getCell(5).font = { name: 'Consolas', bold: true, size: 9, color: { argb: posTests.length > 0 ? 'FFDC2626' : 'FF94A3B8' } };
        rNeg.getCell(5).font = { name: 'Consolas', bold: true, size: 9, color: { argb: negTests.length > 0 ? 'FF15803D' : 'FF94A3B8' } };

        // Resaltado semántico de meses con controles
        posMonths.forEach((txt, i) => {
          if (txt) {
            const c = rPos.getCell(6 + i);
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
            c.font = { name: 'Consolas', bold: true, size: 8, color: { argb: 'FFB91C1C' } };
          }
        });
        negMonths.forEach((txt, i) => {
          if (txt) {
            const c = rNeg.getCell(6 + i);
            c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } };
            c.font = { name: 'Consolas', bold: true, size: 8, color: { argb: 'FF166534' } };
          }
        });
      });

      // Fila de Totales Generales al pie
      const totRow = ws.addRow([
        `TOTALES DEL PERÍODO (${filteredWorkers.length} trabajadores)`,
        '',
        '',
        `${totalTestsYr} controles`,
        totalTestsYr,
        ...MONTHS.map((m) =>
          filteredWorkers.reduce(
            (acc, w) =>
              acc +
              w.tests.filter(
                (t) => t.date.startsWith(`${selectedYear}-`) && parseInt(t.date.split('-')[1], 10) - 1 === m.idx
              ).length,
            0
          )
        ),
      ]);
      ws.mergeCells(`A${totRow.number}:C${totRow.number}`);
      totRow.height = 22;
      for (let col = 1; col <= 17; col++) {
        const c = totRow.getCell(col);
        c.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
        c.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle' };
        c.border = darkHeaderBorder;
      }

      // Bloque de firmas para impresión en papel
      const sigRowIdx = totRow.number + 2;
      ws.mergeCells(`A${sigRowIdx}:E${sigRowIdx}`);
      ws.getCell(`A${sigRowIdx}`).value = `______________________________\nResponsable Operaciones / RRHH${signatures.operationsName ? ` (${signatures.operationsName})` : ''}`;
      ws.mergeCells(`G${sigRowIdx}:K${sigRowIdx}`);
      ws.getCell(`G${sigRowIdx}`).value = `______________________________\nTestigo / Representante${signatures.witnessName ? ` (${signatures.witnessName})` : ''}`;
      ws.mergeCells(`M${sigRowIdx}:Q${sigRowIdx}`);
      ws.getCell(`M${sigRowIdx}`).value = '______________________________\nResponsable de Higiene y Seguridad';
      ws.getRow(sigRowIdx).height = 36;
      ['A', 'G', 'M'].forEach((colLetter) => {
        const c = ws.getCell(`${colLetter}${sigRowIdx}`);
        c.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF334155' } };
        c.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
      });

      ws.columns = [
        { width: 28 }, // A: Nombre
        { width: 13 }, // B: DNI
        { width: 17 }, // C: Sector
        { width: 11 }, // D: Resultado
        { width: 7 },  // E: Cant.
        ...MONTHS.map(() => ({ width: 11 })),
      ];

      // ═══ HOJA 2: REGISTRO DETALLADO DE CONTROLES (AUDITORÍA) ═══
      const wsDet = wb.addWorksheet(`Detalle_${selectedYear}`, {
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
        views: [{ state: 'frozen', ySplit: 2 }],
      });

      wsDet.mergeCells('A1:L1');
      const detTitle = wsDet.getCell('A1');
      detTitle.value = `REGISTRO DETALLADO DE CONTROLES P.S.A. — ${companyName.toUpperCase()} (${selectedYear})`;
      detTitle.font = { name: 'Calibri', bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
      detTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      detTitle.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
      detTitle.border = { bottom: { style: 'thick', color: { argb: 'FFF59E0B' } } };
      wsDet.getRow(1).height = 26;

      const detHeaders = [
        'Fecha', 'Hora', 'Trabajador', 'DNI', 'Sector', 'Tipo de Control',
        'Resultado', 'Lectura', 'Motivo', 'Equipo / Lote', 'Testigo', 'Observaciones'
      ];
      const detHdrRow = wsDet.addRow(detHeaders);
      detHdrRow.height = 21;
      detHdrRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = darkHeaderBorder;
      });

      const allYearRecords: Array<{ worker: (typeof filteredWorkers)[number]; test: AlcoholDrugTest }> = [];
      filteredWorkers.forEach((w) => {
        w.tests
          .filter((t) => t.date.startsWith(`${selectedYear}-`))
          .forEach((t) => allYearRecords.push({ worker: w, test: t }));
      });
      allYearRecords.sort((a, b) => b.test.date.localeCompare(a.test.date));

      const reasonMap: Record<string, string> = {
        aleatorio: 'Aleatorio',
        pre_ingreso: 'Pre-ingreso',
        post_accidente: 'Post-Accidente',
        sospecha: 'Sospecha',
        seguimiento: 'Seguimiento',
      };
      const typeMap: Record<string, string> = {
        ambos: 'Alcoholemia + Drogas',
        alcoholemia: 'Alcoholemia',
        drogas: 'Drogas / P.S.A.',
      };

      allYearRecords.forEach(({ worker: w, test: t }, i) => {
        const resLabel =
          t.result === 'positivo' ? 'POSITIVO' : t.result === 'negativa' ? 'REHUSADO' : 'NEGATIVO';
        const row = wsDet.addRow([
          t.date.split('-').reverse().join('/'),
          t.time || '—',
          w.fullName,
          w.dni,
          w.sector || '—',
          typeMap[t.type] || t.type,
          resLabel,
          t.reading || '—',
          reasonMap[t.reason || ''] || t.reason || '—',
          t.deviceId || '—',
          t.witnessName || '—',
          t.notes || '',
        ]);
        row.height = 19;
        const rowBg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
        row.eachCell((cell, colNumber) => {
          cell.font = { name: colNumber === 1 || colNumber === 4 ? 'Consolas' : 'Calibri', size: 8.5, color: { argb: 'FF0F172A' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
          cell.alignment = { horizontal: colNumber === 3 || colNumber === 12 ? 'left' : 'center', vertical: 'middle', wrapText: true };
          cell.border = thinBorder;
        });

        const resCell = row.getCell(7);
        if (resLabel === 'POSITIVO') {
          resCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          resCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FFB91C1C' } };
        } else if (resLabel === 'REHUSADO') {
          resCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          resCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF92400E' } };
        } else {
          resCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          resCell.font = { name: 'Calibri', bold: true, size: 8.5, color: { argb: 'FF166534' } };
        }
      });

      wsDet.autoFilter = { from: 'A2', to: 'L2' };
      wsDet.columns = [
        { width: 12 }, { width: 8 }, { width: 26 }, { width: 13 }, { width: 16 }, { width: 20 },
        { width: 12 }, { width: 13 }, { width: 15 }, { width: 16 }, { width: 18 }, { width: 28 },
      ];

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Control_Alcoholemia_PSA_${selectedYear}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Planilla Excel profesional descargada (2 hojas)');
    } catch (err) {
      console.error(err);
      toast.error('No se pudo exportar el Excel');
    }
  };

  // ─── VISTA PREVIA A4, DESCARGA PDF E IMPRESIÓN ─────────────────────────────
  const previewActTarget = useMemo(() => {
    if (!previewState || previewState.mode !== 'act') return null;
    const worker = workers.find((w) => w.id === previewState.workerId);
    const test = worker?.tests.find((t) => t.id === previewState.testId);
    return worker && test ? { worker, test } : null;
  }, [previewState, workers]);

  const handleOpenMatrixPreview = () => {
    setShowSignPanel(false);
    setPreviewState({ mode: 'matrix' });
  };

  const handleOpenActPreview = (workerId: string, testId: string) => {
    setDetailWorkerId(null);
    setShowSignPanel(false);
    setPreviewState({ mode: 'act', workerId, testId });
  };

  const handleDownloadPreviewPdf = async () => {
    if (!previewState || downloadingPdf) return;
    setDownloadingPdf(true);
    const isLandscape = previewState.mode === 'matrix';
    const elementId = isLandscape ? 'psa-matrix-preview-pdf' : 'psa-act-preview-pdf';
    const fileName = isLandscape
      ? `Planilla_Alcoholemia_PSA_${selectedYear}.pdf`
      : `Acta_PSA_${(previewActTarget?.worker.dni || 'Control').replace(/\D/g, '')}_${previewActTarget?.test.date || selectedYear}.pdf`;
    const toastId = toast.loading(isLandscape ? 'Generando Planilla PDF A4 apaisada...' : 'Generando Acta PDF A4...');
    try {
      const blob = await generatePdfBlob(elementId, isLandscape);
      await deliverPdfBlob(blob, fileName, {
        title: isLandscape
          ? `Control de Alcoholemia y P.S.A. (${selectedYear})`
          : `Acta Individual P.S.A. – ${previewActTarget?.worker.fullName || ''}`,
      });
      toast.success('PDF listo', { id: toastId });
    } catch (err) {
      console.error('[AlcoholDrugControl] Error generando PDF:', err);
      toast.error('No se pudo generar el PDF. Probá con Imprimir A4.', { id: toastId });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintPreview = () => {
    if (!previewState) return;
    const isLandscape = previewState.mode === 'matrix';
    const elementId = isLandscape ? 'psa-matrix-preview-pdf' : 'psa-act-preview-pdf';
    const docTitle = isLandscape
      ? `Planilla Alcoholemia y P.S.A. ${selectedYear}`
      : `Acta Individual P.S.A. - ${previewActTarget?.worker.fullName || ''}`;
    void printElementAsDocument(elementId, docTitle, isLandscape);
  };

  return (
    <AnimatedPage>
      <div
        className="min-h-screen bg-[var(--color-background)] pb-24 text-[var(--color-text)] transition-colors"
        style={{ paddingTop: '5.5rem' }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
          <ModuleHeader
            title="Control de Alcoholemia y Drogas (P.S.A.)"
            subtitle="Matriz anual cuatrimestral de controles al personal, cobertura y exportación oficial"
            action={
              <button
                type="button"
                onClick={() => openNewTestModal(workers[0]?.id || '')}
                style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
                className="px-4 py-2 rounded-md border text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 hover:brightness-95 transition-all"
              >
                <Plus size={15} />
                <span>Registrar Control</span>
              </button>
            }
          />

          {/* ── KPIs UNIFICADOS ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 mb-5">
            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-[#64748B] shrink-0" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                  Personal en Nómina
                </span>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[var(--color-text)] leading-none">
                {metrics.totalWorkers}
              </div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                Trabajadores activos
              </span>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] shrink-0" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                  Controles ({selectedYear})
                </span>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#16A34A] leading-none">
                {metrics.totalTests}
              </div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                {metrics.totalNeg} negativos registrados
              </span>
            </div>

            <div className="p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)]">
              <div className="flex items-center gap-2 mb-2">
                <span
                  style={{ backgroundColor: metrics.totalPos > 0 ? '#DC2626' : '#64748B' }}
                  className="w-2 h-2 rounded-full shrink-0"
                />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                  Positivos ({selectedYear})
                </span>
              </div>
              <div className={`font-mono text-2xl font-extrabold leading-none ${metrics.totalPos > 0 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[var(--color-text)]'}`}>
                {metrics.totalPos}
              </div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                {metrics.totalPos > 0 ? 'Requiere seguimiento' : 'Sin incidentes'}
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => setOnlyMissingCurrentQ((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setOnlyMissingCurrentQ((v) => !v);
                }
              }}
              className={`p-4 rounded-lg bg-[var(--color-surface)] border cursor-pointer transition-colors ${
                onlyMissingCurrentQ
                  ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/30'
                  : 'border-[var(--color-border)] hover:border-[var(--color-border-hover)]'
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2 h-2 rounded-full bg-[#D97706] shrink-0" />
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] truncate">
                  Sin Control ({currentQ}° Cuatr.)
                </span>
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#D97706] dark:text-[#F59E0B] leading-none">
                {metrics.missingCurrentQ}
              </div>
              <span className="text-[11px] text-[var(--color-text-muted)] mt-1.5 block">
                {onlyMissingCurrentQ ? 'Filtro activo · clic para quitar' : 'Clic para filtrar pendientes'}
              </span>
            </div>
          </div>

          {/* ── BARRA DE HERRAMIENTAS SOBRIA ── */}
          <div className="mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] pointer-events-none" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por apellido, nombre o DNI..."
                  style={{ paddingLeft: '2.2rem', marginBottom: 0 }}
                  className="w-full pr-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-xs font-medium text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] transition-colors"
                />
              </div>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                style={{ marginBottom: 0 }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-xs font-semibold text-[var(--color-text)] cursor-pointer"
              >
                {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((yr) => (
                  <option key={yr} value={yr}>
                    Año {yr}
                  </option>
                ))}
              </select>

              <select
                value={quarterFilter}
                onChange={(e) => setQuarterFilter(Number(e.target.value) as 0 | 1 | 2 | 3)}
                style={{ marginBottom: 0 }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-xs font-semibold text-[var(--color-text)] cursor-pointer"
              >
                <option value={0}>Todo el Año (3 Cuatrimestres)</option>
                <option value={1}>1° Cuatrimestre (Ene–Abr)</option>
                <option value={2}>2° Cuatrimestre (May–Ago)</option>
                <option value={3}>3° Cuatrimestre (Sep–Dic)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWorkerForm({ id: '', fullName: '', dni: '', sector: '' });
                  setWorkerModalOpen(true);
                }}
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <UserPlus size={14} className="text-[var(--color-text-muted)]" />
                <span>Agregar Trabajador</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewState({ mode: 'matrix' });
                  setShowSignPanel(true);
                }}
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <PenTool size={14} className="text-[#F59E0B]" />
                <span>Firmas y SGC</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Download size={14} className="text-[var(--color-text-muted)]" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={handleOpenMatrixPreview}
                style={{ background: '#0F172A', color: '#FFFFFF', borderColor: '#0F172A', boxShadow: 'none' }}
                className="px-3.5 py-2 rounded-md border font-bold text-xs cursor-pointer inline-flex items-center gap-1.5 hover:opacity-90 transition-all"
              >
                <Eye size={14} />
                <span>Vista Previa / PDF</span>
              </button>

              {workers.some((w) => DEMO_IDS.has(w.id)) && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkers((prev) => prev.filter((w) => !DEMO_IDS.has(w.id)));
                    toast.success('Datos de ejemplo eliminados');
                  }}
                  style={{ boxShadow: 'none' }}
                  className="px-3 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[#DC2626] hover:border-red-500/40 font-semibold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                  title="Eliminar los trabajadores de ejemplo"
                >
                  <Trash2 size={14} />
                  <span>Limpiar Ejemplos</span>
                </button>
              )}
            </div>
          </div>

          {/* ── VISTA MÓVIL EN TARJETAS (CELULAR) vs MATRIZ DESKTOP ── */}
          {isMobile ? (
          <div className="space-y-2.5">
            {filteredWorkers.length === 0 ? (
              <div className="p-8 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-center text-xs font-semibold text-[var(--color-text-muted)]">
                No hay trabajadores que coincidan con el filtro seleccionado.
              </div>
            ) : (
              filteredWorkers.map((w) => {
                const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
                const posTests = yearTests.filter((t) => t.result === 'positivo');
                const negTests = yearTests.filter((t) => t.result === 'negativo');

                const testsInQuarter = (qNum: 1 | 2 | 3) =>
                  yearTests.filter((t) => {
                    const mIdx = parseInt(t.date.split('-')[1], 10) - 1;
                    return MONTHS[mIdx]?.q === qNum;
                  });

                return (
                  <div
                    key={`mob-${w.id}`}
                    className="p-3.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="m-0 text-sm font-bold text-[var(--color-text)] leading-snug truncate">{w.fullName}</h3>
                        <p className="m-0 text-[11px] text-[var(--color-text-muted)]">
                          <span className="font-mono font-semibold">DNI {w.dni}</span>
                          {w.sector ? ` · ${w.sector}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${posTests.length > 0 ? 'bg-red-500/10 text-[#DC2626] border-red-500/30' : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'}`}>
                          POS: {posTests.length}
                        </span>
                        <span className="px-2 py-0.5 rounded border bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30 font-bold text-[10px]">
                          NEG: {negTests.length}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      {([1, 2, 3] as const).map((qNum) => {
                        const qTests = testsInQuarter(qNum);
                        return (
                          <div
                            key={qNum}
                            onClick={() => setDetailWorkerId(w.id)}
                            className="p-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] cursor-pointer"
                          >
                            <div className="font-mono text-[10px] font-bold uppercase text-[var(--color-text-muted)] mb-1">
                              {qNum}° Cuatr.
                            </div>
                            {qTests.length === 0 ? (
                              <span className="text-[10px] text-[var(--color-text-muted)] opacity-70">Sin control</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {qTests.map((t) => (
                                  <span
                                    key={t.id}
                                    className={`font-mono px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      t.result === 'positivo'
                                        ? 'bg-red-500/15 text-[#DC2626] dark:text-[#F87171]'
                                        : 'bg-[#16A34A]/15 text-[#16A34A]'
                                    }`}
                                  >
                                    {formatShortDate(t.date)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-end pt-2 border-t border-[var(--color-border)]">
                      <TableActions
                        actions={[
                          {
                            id: 'add-test',
                            label: 'Registrar control a este trabajador',
                            icon: <Plus size={15} />,
                            highlight: true,
                            onClick: () => openNewTestModal(w.id),
                          },
                          {
                            id: 'history',
                            label: 'Ver historial de controles',
                            icon: <Eye size={15} />,
                            onClick: () => setDetailWorkerId(w.id),
                          },
                          {
                            id: 'edit',
                            label: 'Editar trabajador',
                            icon: <Pencil size={15} />,
                            onClick: () => {
                              setWorkerForm({ id: w.id, fullName: w.fullName, dni: w.dni, sector: w.sector || '' });
                              setWorkerModalOpen(true);
                            },
                          },
                          {
                            id: 'delete',
                            label: 'Eliminar trabajador',
                            icon: <Trash2 size={15} />,
                            danger: true,
                            onClick: () => setConfirmDelete({ open: true, workerId: w.id }),
                          },
                        ]}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
          ) : (
          /* ── MATRIZ ANUAL POR CUATRIMESTRE (DESKTOP / TABLET) ── */
          <div className="rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-background)] text-[var(--color-text-muted)] font-mono text-[10px] font-bold uppercase tracking-wider border-b border-[var(--color-border)]">
                  <th rowSpan={2} className="py-2.5 px-3 border-r border-[var(--color-border)] min-w-[210px]">
                    Apellido y Nombre
                  </th>
                  <th rowSpan={2} className="py-2.5 px-2.5 border-r border-[var(--color-border)] whitespace-nowrap">
                    DNI
                  </th>
                  <th rowSpan={2} className="py-2.5 px-2 border-r border-[var(--color-border)] text-center">
                    Resultado
                  </th>
                  <th rowSpan={2} className="py-2.5 px-2 border-r border-[var(--color-border)] text-center">
                    Cant.
                  </th>
                  {visibleQuarters.map((vq) => (
                    <th
                      key={vq.q}
                      colSpan={vq.months.length}
                      className="py-2 px-2 text-center border-r border-[var(--color-border)] text-[var(--color-text)]"
                    >
                      {vq.label}
                    </th>
                  ))}
                  <th rowSpan={2} className="py-2.5 px-3 text-right">
                    Acciones
                  </th>
                </tr>
                <tr className="bg-[var(--color-background)] text-[var(--color-text-muted)] font-mono text-[10px] font-bold uppercase border-b border-[var(--color-border)]">
                  {visibleMonths.map((m) => (
                    <th
                      key={m.idx}
                      className="py-1.5 px-1.5 text-center border-r border-[var(--color-border)] min-w-[70px]"
                    >
                      {m.short}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredWorkers.length === 0 ? (
                  <tr>
                    <td colSpan={5 + visibleMonths.length} className="py-10 text-center text-[var(--color-text-muted)] font-medium">
                      No hay trabajadores que coincidan con el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  filteredWorkers.map((w) => {
                    const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
                    const posTests = yearTests.filter((t) => t.result === 'positivo');
                    const negTests = yearTests.filter((t) => t.result === 'negativo');

                    const testsForMonth = (arr: AlcoholDrugTest[], monthIdx: number) =>
                      arr.filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === monthIdx);

                    return (
                      <React.Fragment key={w.id}>
                        {/* Sub-fila 1: POSITIVO */}
                        <tr className="hover:bg-[var(--color-surface-hover)] transition-colors">
                          <td
                            rowSpan={2}
                            className="py-2.5 px-3 font-bold text-[var(--color-text)] border-r border-[var(--color-border)] align-middle"
                          >
                            <div className="text-[13px] leading-snug">{w.fullName}</div>
                            {w.sector && (
                              <div className="text-[11px] font-normal text-[var(--color-text-muted)] mt-0.5">
                                {w.sector}
                              </div>
                            )}
                          </td>
                          <td
                            rowSpan={2}
                            className="py-2.5 px-2.5 font-mono text-[11px] font-semibold text-[var(--color-text-muted)] border-r border-[var(--color-border)] align-middle whitespace-nowrap"
                          >
                            {w.dni}
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-[var(--color-border)] font-mono text-[10px] font-bold">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-red-500/10 text-[#DC2626] dark:text-[#F87171] border border-red-500/25">
                              POSITIVO
                            </span>
                          </td>
                          <td className={`py-1.5 px-2 text-center border-r border-[var(--color-border)] font-mono font-bold ${posTests.length > 0 ? 'text-[#DC2626] dark:text-[#F87171]' : 'text-[var(--color-text-muted)]'}`}>
                            {posTests.length}
                          </td>
                          {visibleMonths.map((m) => {
                            const hits = testsForMonth(posTests, m.idx);
                            return (
                              <td
                                key={`pos-${m.idx}`}
                                onClick={() => setDetailWorkerId(w.id)}
                                className={`py-1.5 px-1.5 text-center border-r border-[var(--color-border)] cursor-pointer whitespace-nowrap font-mono text-[11px] ${
                                  hits.length > 0
                                    ? 'bg-red-500/15 text-[#DC2626] dark:text-[#F87171] font-bold'
                                    : ''
                                }`}
                                title={hits.length > 0 ? 'Clic para ver detalle' : ''}
                              >
                                {hits.map((t) => formatShortDate(t.date)).join(' - ')}
                              </td>
                            );
                          })}
                          <td
                            rowSpan={2}
                            className="py-2 px-2.5 text-right align-middle whitespace-nowrap"
                          >
                            <TableActions
                              actions={[
                                {
                                  id: 'add-test',
                                  label: 'Registrar control a este trabajador',
                                  icon: <Plus size={15} />,
                                  highlight: true,
                                  onClick: () => openNewTestModal(w.id),
                                },
                                {
                                  id: 'history',
                                  label: 'Ver historial de controles',
                                  icon: <Eye size={15} />,
                                  onClick: () => setDetailWorkerId(w.id),
                                },
                                {
                                  id: 'edit',
                                  label: 'Editar trabajador',
                                  icon: <Pencil size={15} />,
                                  onClick: () => {
                                    setWorkerForm({
                                      id: w.id,
                                      fullName: w.fullName,
                                      dni: w.dni,
                                      sector: w.sector || ''
                                    });
                                    setWorkerModalOpen(true);
                                  },
                                },
                                {
                                  id: 'delete',
                                  label: 'Eliminar trabajador',
                                  icon: <Trash2 size={15} />,
                                  danger: true,
                                  onClick: () => setConfirmDelete({ open: true, workerId: w.id }),
                                },
                              ]}
                            />
                          </td>
                        </tr>

                        {/* Sub-fila 2: NEGATIVO */}
                        <tr className="border-b-2 border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] transition-colors">
                          <td className="py-1.5 px-2 text-center border-r border-[var(--color-border)] font-mono text-[10px] font-bold">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/25">
                              NEGATIVO
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-center border-r border-[var(--color-border)] font-mono font-bold text-[var(--color-text)]">
                            {negTests.length}
                          </td>
                          {visibleMonths.map((m) => {
                            const hits = testsForMonth(negTests, m.idx);
                            return (
                              <td
                                key={`neg-${m.idx}`}
                                onClick={() => setDetailWorkerId(w.id)}
                                className={`py-1.5 px-1.5 text-center border-r border-[var(--color-border)] cursor-pointer whitespace-nowrap font-mono text-[11px] ${
                                  hits.length > 0
                                    ? 'bg-[#16A34A]/10 text-[#16A34A] font-semibold'
                                    : ''
                                }`}
                                title={hits.length > 0 ? 'Clic para ver detalle' : ''}
                              >
                                {hits.map((t) => formatShortDate(t.date)).join(' - ')}
                              </td>
                            );
                          })}
                        </tr>
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      </div>

      {/* ── MODAL: REGISTRAR CONTROL (CON FIRMAS DIGITALES) ── */}
      {testModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-2.5 sm:p-4">
          <form
            onSubmit={saveTest}
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 sm:p-6 space-y-4 text-[var(--color-text)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <h3 className="m-0 text-base font-extrabold">Registrar Control de Alcoholemia / P.S.A.</h3>
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                style={{ padding: '4px', boxShadow: 'none' }}
                className="rounded-md bg-transparent border-none text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Trabajador *</label>
              <select
                required
                value={testForm.workerId}
                onChange={(e) => setTestForm({ ...testForm, workerId: e.target.value })}
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
              >
                <option value="">Seleccionar trabajador...</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.fullName} (DNI {w.dni})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-1 sm:col-span-2">
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Fecha *</label>
                <input
                  type="date"
                  required
                  value={testForm.date}
                  onChange={(e) => setTestForm({ ...testForm, date: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-base sm:text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Hora</label>
                <input
                  type="time"
                  value={testForm.time}
                  onChange={(e) => setTestForm({ ...testForm, time: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-base sm:text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Resultado *</label>
                <select
                  value={testForm.result}
                  onChange={(e) => setTestForm({ ...testForm, result: e.target.value as AlcoholDrugTest['result'] })}
                  style={{ color: testForm.result === 'negativo' ? '#16A34A' : '#DC2626' }}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm font-bold"
                >
                  <option value="negativo">NEGATIVO</option>
                  <option value="positivo">POSITIVO</option>
                  <option value="negativa">REHUSADO</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Tipo de Control</label>
                <select
                  value={testForm.type}
                  onChange={(e) => setTestForm({ ...testForm, type: e.target.value as AlcoholDrugTest['type'] })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
                >
                  <option value="ambos">Alcoholemia + Drogas (P.S.A.)</option>
                  <option value="alcoholemia">Alcoholemia</option>
                  <option value="drogas">Drogas / P.S.A.</option>
                </select>
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Motivo</label>
                <select
                  value={testForm.reason}
                  onChange={(e) => setTestForm({ ...testForm, reason: e.target.value as NonNullable<AlcoholDrugTest['reason']> })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
                >
                  <option value="aleatorio">Control Aleatorio (Sorteo)</option>
                  <option value="pre_ingreso">Pre-ingreso / Inicio de Turno</option>
                  <option value="post_accidente">Post-Accidente / Incidente</option>
                  <option value="sospecha">Sospecha Fundada</option>
                  <option value="seguimiento">Seguimiento / Reincorporación</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Lectura / Valor</label>
                <input
                  value={testForm.reading}
                  onChange={(e) => setTestForm({ ...testForm, reading: e.target.value })}
                  placeholder="Ej: 0,00 g/L"
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-base sm:text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">ID Equipo / Kit</label>
                <input
                  value={testForm.deviceId}
                  onChange={(e) => setTestForm({ ...testForm, deviceId: e.target.value })}
                  placeholder="Ej: ALC-01"
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-base sm:text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Testigo Presencial</label>
                <input
                  value={testForm.witnessName}
                  onChange={(e) => setTestForm({ ...testForm, witnessName: e.target.value })}
                  placeholder="Nombre y Apellido"
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer p-2.5 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)]">
              <input
                type="checkbox"
                checked={testForm.consentSigned}
                onChange={(e) => setTestForm({ ...testForm, consentSigned: e.target.checked })}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>Consentimiento informado aceptado por el trabajador (Ley 26.529)</span>
            </label>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Observaciones (Opc.)</label>
              <input
                value={testForm.notes}
                onChange={(e) => setTestForm({ ...testForm, notes: e.target.value })}
                placeholder="Ej: Control aleatorio ingreso a turno / Boquilla estéril verificada"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
              />
            </div>

            {/* Firmas digitales en el control individual */}
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTestSignaturesInModal((v) => !v)}
                style={{ boxShadow: 'none' }}
                className="w-full px-3.5 py-2.5 bg-transparent border-none flex items-center justify-between text-xs font-extrabold text-[var(--color-text)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <PenTool size={14} className="text-amber-500" />
                  <span>
                    Firmas Digitales del Acta (Trabajador / Testigo)
                    {(testForm.workerSignature || testForm.witnessSignature) ? ' · ✓ Firmado' : ''}
                  </span>
                </span>
                {showTestSignaturesInModal ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              {showTestSignaturesInModal && (
                <div className="p-3.5 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-[var(--color-border)]">
                  <SignatureCanvas
                    label="Firma del Trabajador"
                    initialImage={testForm.workerSignature}
                    onSave={(sig) => setTestForm((prev) => ({ ...prev, workerSignature: sig || '' }))}
                  />
                  <SignatureCanvas
                    label="Firma del Testigo / Supervisor"
                    initialImage={testForm.witnessSignature}
                    onSave={(sig) => setTestForm((prev) => ({ ...prev, witnessSignature: sig || '' }))}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                style={{ boxShadow: 'none' }}
                className="px-4 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] cursor-pointer hover:bg-[var(--color-surface-hover)] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
                className="px-5 py-2 rounded-md border text-xs font-extrabold cursor-pointer hover:brightness-95 transition-all"
              >
                Guardar Control
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: AGREGAR / EDITAR TRABAJADOR ── */}
      {workerModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={saveWorker}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 text-[var(--color-text)]"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <h3 className="m-0 text-base font-extrabold">
                {workerForm.id ? 'Editar Trabajador' : 'Agregar Trabajador'}
              </h3>
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                style={{ padding: '4px', boxShadow: 'none' }}
                className="rounded-md bg-transparent border-none text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">
                Apellido y Nombre *
              </label>
              <input
                required
                value={workerForm.fullName}
                onChange={(e) => setWorkerForm({ ...workerForm, fullName: e.target.value })}
                placeholder="Ej: GÓMEZ, CARLOS ALBERTO"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
              />
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">DNI *</label>
              <input
                required
                value={workerForm.dni}
                onChange={(e) => setWorkerForm({ ...workerForm, dni: e.target.value })}
                placeholder="Ej: 32.000.804"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-base sm:text-sm text-[var(--color-text)]"
              />
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Sector (Opcional)</label>
              <input
                value={workerForm.sector}
                onChange={(e) => setWorkerForm({ ...workerForm, sector: e.target.value })}
                placeholder="Ej: Operaciones / Transporte"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-base sm:text-sm text-[var(--color-text)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setWorkerModalOpen(false)}
                style={{ boxShadow: 'none' }}
                className="px-4 py-2 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text)] cursor-pointer hover:bg-[var(--color-surface-hover)] transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B', boxShadow: 'none' }}
                className="px-5 py-2 rounded-md border text-xs font-extrabold cursor-pointer hover:brightness-95 transition-all"
              >
                Guardar Trabajador
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL: HISTORIAL DE CONTROLES DEL TRABAJADOR ── */}
      {detailWorker && (
        <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-xl rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto text-[var(--color-text)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <div>
                <h3 className="m-0 text-base font-extrabold">{detailWorker.fullName}</h3>
                <p className="m-0 text-xs text-[var(--color-text-muted)] mt-0.5">
                  <span className="font-mono">DNI {detailWorker.dni}</span> · Controles registrados ({selectedYear})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailWorkerId(null)}
                style={{ padding: '4px', boxShadow: 'none' }}
                className="rounded-md bg-transparent border-none text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {detailWorker.tests.filter((t) => t.date.startsWith(`${selectedYear}-`)).length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)] text-center py-6">Sin controles registrados en {selectedYear}.</p>
            ) : (
              <div className="space-y-2">
                {detailWorker.tests
                  .filter((t) => t.date.startsWith(`${selectedYear}-`))
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((t) => (
                    <div
                      key={t.id}
                      className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 text-xs min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[var(--color-text)]">
                            {t.date}{t.time ? ` ${t.time}` : ''}
                          </span>
                          <span
                            className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              t.result === 'negativo'
                                ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                                : 'bg-red-500/10 text-[#DC2626] dark:text-[#F87171] border-red-500/30'
                            }`}
                          >
                            {t.result}
                          </span>
                          <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)]">
                            {t.type === 'ambos' ? 'Alcoholemia + Drogas' : t.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)] truncate">
                          {t.reading && `Lectura: ${t.reading}`}
                          {t.deviceId && ` · Equipo: ${t.deviceId}`}
                          {t.notes && ` · ${t.notes}`}
                        </div>
                      </div>
                      <TableActions
                        actions={[
                          {
                            id: 'preview-act',
                            label: 'Ver Acta PDF y Firmar',
                            icon: <FileText size={15} />,
                            highlight: true,
                            onClick: () => handleOpenActPreview(detailWorker.id, t.id),
                          },
                          {
                            id: 'del-test',
                            label: 'Eliminar control',
                            icon: <Trash2 size={15} />,
                            danger: true,
                            onClick: () => deleteTest(detailWorker.id, t.id),
                          },
                        ]}
                      />
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: VISTA PREVIA A4 Y FIRMAS DIGITALES (PLANILLA ANUAL O ACTA INDIVIDUAL) ── */}
      {previewState && (previewState.mode === 'matrix' || previewActTarget) && (
        <div className="fixed inset-0 z-[1150] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-[1160px] h-[92dvh] flex flex-col bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden">
            {/* Barra superior del modal */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-700/80 bg-slate-800/95">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-white leading-tight truncate m-0">
                    {previewState.mode === 'matrix'
                      ? `Vista Previa A4 · Planilla P.S.A. (${selectedYear})`
                      : `Vista Previa A4 · Acta P.S.A. — ${previewActTarget?.worker.fullName}`}
                  </h2>
                  <p className="text-[0.7rem] text-slate-400 truncate m-0">
                    {previewState.mode === 'matrix'
                      ? 'Formato Apaisado (Landscape) A4 · Firmas y SGC editables en vivo'
                      : 'Formato Vertical (Portrait) A4 · Acta Individual con Firmas Digitales'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setShowSignPanel((v) => !v)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-black rounded-md border cursor-pointer transition-colors ${
                    showSignPanel
                      ? 'bg-[#16A34A] text-white border-[#16A34A]'
                      : 'bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border-[#F59E0B]/50'
                  }`}
                >
                  <PenTool size={14} />
                  <span>{showSignPanel ? 'Ocultar Firmas' : 'Agregar / Editar Firmas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowShare(true)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-100 bg-slate-700/80 hover:bg-slate-700 border border-slate-600 rounded-lg cursor-pointer transition-colors"
                >
                  <Share2 size={14} />
                  <span className="hidden sm:inline">Compartir</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingPdf}
                  onClick={handleDownloadPreviewPdf}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg border-none cursor-pointer transition-colors disabled:opacity-60"
                >
                  <Download size={14} />
                  <span>{downloadingPdf ? 'Generando...' : 'Descargar PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintPreview}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="flex items-center gap-1.5 px-3 py-2 text-xs font-black text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] rounded-lg border-none cursor-pointer transition-colors"
                >
                  <Printer size={14} />
                  <span>Imprimir</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg border-none bg-transparent cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Panel colapsable de Firmas Digitales y SGC (actualiza el PDF en vivo) */}
            {showSignPanel && (
              <div className="px-4 sm:px-6 py-4 border-b border-slate-700/80 bg-slate-800/70 max-h-[46dvh] overflow-y-auto space-y-3 text-slate-100">
                {/* Toggles de firmas + Código SGC */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                      Incluir firmas:
                    </span>
                    {[
                      {
                        key: 'showOperations' as const,
                        label: previewState.mode === 'matrix' ? 'Operaciones / RRHH' : 'Trabajador',
                      },
                      {
                        key: 'showWitness' as const,
                        label: previewState.mode === 'matrix' ? 'Testigo / Gremio' : 'Testigo / Supervisor',
                      },
                      {
                        key: 'showProfessional' as const,
                        label: 'Profesional H&S',
                      },
                    ].map((item) => {
                      const active = signatures[item.key];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setSignatures((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                          }
                          style={{ boxShadow: 'none', margin: 0 }}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-bold border cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-slate-900 text-slate-400 border-slate-700'
                          }`}
                        >
                          <CheckCircle2 size={13} />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Edición rápida SGC */}
                  <div className="flex items-center gap-2">
                    <input
                      value={sgcHeader.code}
                      onChange={(e) => setSgcHeader((prev: any) => ({ ...prev, code: e.target.value }))}
                      placeholder="Código SGC"
                      className="w-28 px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs font-mono text-white outline-none"
                    />
                    <input
                      value={sgcHeader.revision}
                      onChange={(e) => setSgcHeader((prev: any) => ({ ...prev, revision: e.target.value }))}
                      placeholder="Rev."
                      className="w-16 px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs font-mono text-white text-center outline-none"
                    />
                  </div>
                </div>

                {/* Trazabilidad Metrológica del Alcoholímetro */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Trazabilidad del Alcoholímetro (Respaldo Legal):
                    </span>
                    {isCalibrationExpired && (
                      <span className="px-2 py-0.5 rounded bg-red-600/20 border border-red-500/50 text-red-300 text-[11px] font-bold">
                        Calibración vencida — Regularizar antes de emitir resultados positivos
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={sgcHeader.deviceBrandModel || ''}
                      onChange={(e) =>
                        setSgcHeader((prev: any) => ({ ...prev, deviceBrandModel: e.target.value }))
                      }
                      placeholder="Marca / Modelo (ej. Dräger Alcotest 5820)"
                      className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-white outline-none"
                    />
                    <input
                      type="text"
                      value={sgcHeader.deviceSerial || ''}
                      onChange={(e) =>
                        setSgcHeader((prev: any) => ({ ...prev, deviceSerial: e.target.value }))
                      }
                      placeholder="N° de Serie (ej. ARKM-0412)"
                      className="px-2.5 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs font-mono text-white outline-none"
                    />
                    <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-[11px] text-slate-400">
                      <span className="whitespace-nowrap">Últ. Cal.:</span>
                      <input
                        type="date"
                        value={sgcHeader.deviceLastCalibration || ''}
                        onChange={(e) =>
                          setSgcHeader((prev: any) => ({ ...prev, deviceLastCalibration: e.target.value }))
                        }
                        className="bg-transparent text-xs text-white outline-none w-full"
                      />
                    </label>
                    <label
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border text-[11px] ${
                        isCalibrationExpired
                          ? 'border-red-500 text-red-300'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      <span className="whitespace-nowrap">Venc. Cal.:</span>
                      <input
                        type="date"
                        value={sgcHeader.deviceCalibrationExpiry || ''}
                        onChange={(e) =>
                          setSgcHeader((prev: any) => ({ ...prev, deviceCalibrationExpiry: e.target.value }))
                        }
                        className="bg-transparent text-xs text-white outline-none w-full"
                      />
                    </label>
                  </div>
                </div>

                {/* Pads de Firma Digital */}
                {(signatures.showOperations || signatures.showWitness) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    {signatures.showOperations && (
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-700 space-y-2">
                        {previewState.mode === 'matrix' && (
                          <input
                            type="text"
                            value={signatures.operationsName}
                            onChange={(e) =>
                              setSignatures((prev) => ({ ...prev, operationsName: e.target.value }))
                            }
                            placeholder="Nombre Responsable Operaciones / RRHH (opcional)"
                            className="w-full px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-xs text-white outline-none"
                          />
                        )}
                        <SignatureCanvas
                          label={
                            previewState.mode === 'matrix'
                              ? 'Firma Digital — Responsable Operaciones / RRHH'
                              : `Firma Digital — ${previewActTarget?.worker.fullName || 'Trabajador'}`
                          }
                          initialImage={
                            previewState.mode === 'matrix'
                              ? signatures.operationsSignature
                              : previewActTarget?.test.workerSignature || ''
                          }
                          onSave={(sig) => {
                            if (previewState.mode === 'matrix') {
                              setSignatures((prev) => ({ ...prev, operationsSignature: sig || '' }));
                            } else if (previewActTarget) {
                              updateTestField(previewActTarget.worker.id, previewActTarget.test.id, {
                                workerSignature: sig || '',
                              });
                            }
                          }}
                        />
                      </div>
                    )}

                    {signatures.showWitness && (
                      <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-700 space-y-2">
                        <input
                          type="text"
                          value={
                            previewState.mode === 'matrix'
                              ? signatures.witnessName
                              : previewActTarget?.test.witnessName || signatures.witnessName
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (previewState.mode === 'matrix') {
                              setSignatures((prev) => ({ ...prev, witnessName: val }));
                            } else if (previewActTarget) {
                              updateTestField(previewActTarget.worker.id, previewActTarget.test.id, {
                                witnessName: val,
                              });
                            }
                          }}
                          placeholder="Nombre Testigo / Supervisor / Gremio (opcional)"
                          className="w-full px-2.5 py-1.5 rounded-md bg-slate-800 border border-slate-700 text-xs text-white outline-none"
                        />
                        <SignatureCanvas
                          label={
                            previewState.mode === 'matrix'
                              ? 'Firma Digital — Testigo / Representante Gremial'
                              : 'Firma Digital — Testigo / Supervisor'
                          }
                          initialImage={
                            previewState.mode === 'matrix'
                              ? signatures.witnessSignature
                              : previewActTarget?.test.witnessSignature || ''
                          }
                          onSave={(sig) => {
                            if (previewState.mode === 'matrix') {
                              setSignatures((prev) => ({ ...prev, witnessSignature: sig || '' }));
                            } else if (previewActTarget) {
                              updateTestField(previewActTarget.worker.id, previewActTarget.test.id, {
                                witnessSignature: sig || '',
                              });
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Lienzo de Vista Previa A4 */}
            <div className="flex-1 overflow-auto p-3 sm:p-6 bg-slate-950/75">
              <div
                className={`mx-auto w-full bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-300 ${
                  previewState.mode === 'matrix'
                    ? 'min-w-[820px] max-w-[297mm]'
                    : 'max-w-[210mm]'
                }`}
              >
                {previewState.mode === 'matrix' ? (
                  <AlcoholDrugPdfGenerator
                    mode="matrix"
                    customId="psa-matrix-preview-pdf"
                    companyName={companyName}
                    selectedYear={selectedYear}
                    quarterFilter={quarterFilter}
                    workers={filteredWorkers}
                    sgcHeader={sgcHeader}
                    signatures={signatures}
                  />
                ) : previewActTarget ? (
                  <AlcoholDrugPdfGenerator
                    mode="act"
                    customId="psa-act-preview-pdf"
                    companyName={companyName}
                    worker={previewActTarget.worker}
                    test={previewActTarget.test}
                    sgcHeader={sgcHeader}
                    signatures={signatures}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}

      <ShareModal
        isOpen={showShare}
        open={showShare}
        onClose={() => setShowShare(false)}
        title={
          previewState?.mode === 'act' && previewActTarget
            ? `Acta P.S.A. – ${previewActTarget.worker.fullName}`
            : `Planilla Control Alcoholemia y P.S.A. (${selectedYear})`
        }
        text={
          previewState?.mode === 'act' && previewActTarget
            ? `📋 Acta Individual de Control P.S.A.\n🏢 Empresa: ${companyName}\n👤 Trabajador: ${previewActTarget.worker.fullName} (DNI ${previewActTarget.worker.dni})\n📅 Fecha: ${previewActTarget.test.date}\n✅ Resultado: ${previewActTarget.test.result.toUpperCase()}\n\nGenerado con Asistente HYS`
            : `📋 Planilla Anual de Control de Alcoholemia y P.S.A. (${selectedYear})\n🏢 Empresa: ${companyName}\n👥 Personal: ${metrics.totalWorkers} · Controles: ${metrics.totalTests} (Positivos: ${metrics.totalPos})\n\nGenerado con Asistente HYS`
        }
        rawMessage={
          previewState?.mode === 'act' && previewActTarget
            ? `📋 Acta Individual de Control P.S.A.\n🏢 Empresa: ${companyName}\n👤 Trabajador: ${previewActTarget.worker.fullName} (DNI ${previewActTarget.worker.dni})\n📅 Fecha: ${previewActTarget.test.date}\n✅ Resultado: ${previewActTarget.test.result.toUpperCase()}\n\nGenerado con Asistente HYS`
            : `📋 Planilla Anual de Control de Alcoholemia y P.S.A. (${selectedYear})\n🏢 Empresa: ${companyName}\n👥 Personal: ${metrics.totalWorkers} · Controles: ${metrics.totalTests} (Positivos: ${metrics.totalPos})\n\nGenerado con Asistente HYS`
        }
        elementIdToPrint={
          previewState?.mode === 'act' ? 'psa-act-preview-pdf' : 'psa-matrix-preview-pdf'
        }
        fileName={
          previewState?.mode === 'act' && previewActTarget
            ? `Acta_PSA_${previewActTarget.worker.dni.replace(/\D/g, '')}_${previewActTarget.test.date}.pdf`
            : `Planilla_Alcoholemia_PSA_${selectedYear}.pdf`
        }
      />

      <ConfirmModal
        isOpen={confirmDelete.open}
        title="Eliminar trabajador"
        message="¿Confirmás que querés eliminar a este trabajador y su historial de controles de la planilla?"
        onConfirm={confirmDeleteWorker}
        onClose={() => setConfirmDelete({ open: false })}
      />
    </AnimatedPage>
  );
}
