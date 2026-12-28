import { printOrDownloadJsPdf } from '../utils/pdfHelper';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  Download,
  FileText,
  Trash2,
  Pencil,
  X,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  Users,
  ClipboardCheck,
  Calendar,
  Eye
} from 'lucide-react';
import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import toast from 'react-hot-toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useCompany } from '../contexts/CompanyContext';
import { useSync } from '../contexts/SyncContext';
import ModuleHeader from '../components/ModuleHeader';
import TableActions from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import ConfirmModal from '../components/ConfirmModal';
import { drawJsPdfSignatures } from '../utils/jsPdfSignatureHelper';

export interface AlcoholDrugTest {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'alcoholemia' | 'drogas' | 'ambos';
  result: 'negativo' | 'positivo';
  reading?: string; // Ej: 0,00 g/L
  deviceId?: string; // Ej: ALC-01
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
    try {
      const saved = localStorage.getItem(SGC_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      code: 'PO-PSA-01',
      revision: '01',
      date: new Date().toISOString().slice(0, 10)
    };
  });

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
    type: AlcoholDrugTest['type'];
    result: AlcoholDrugTest['result'];
    reading: string;
    deviceId: string;
    notes: string;
  }>({
    workerId: '',
    date: new Date().toISOString().slice(0, 10),
    type: 'ambos',
    result: 'negativo',
    reading: '0,00 g/L',
    deviceId: '',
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

  const saveTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testForm.workerId || !testForm.date) {
      toast.error('Seleccioná un trabajador y la fecha del control');
      return;
    }
    const newTest: AlcoholDrugTest = {
      id: `ad-t-${Date.now()}`,
      date: testForm.date,
      type: testForm.type,
      result: testForm.result,
      reading: testForm.reading.trim() || undefined,
      deviceId: testForm.deviceId.trim() || undefined,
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
        : 'Control NEGATIVO registrado correctamente'
    );
    setTestModalOpen(false);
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

  // ─── EXPORTAR EXCEL (FORMATO CUATRIMESTRAL IDÉNTICO AL CLIENTE) ────────────
  const handleExportExcel = async () => {
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Asistente HYS';
      const ws = wb.addWorksheet(`Alcoholemia_PSA_${selectedYear}`);

      // Fila 1: Título
      ws.mergeCells('A1:P1');
      const titleCell = ws.getCell('A1');
      titleCell.value = `CONTROL DE ALCOHOLEMIA Y DROGA P.S.A — ${companyName.toUpperCase()} (${selectedYear}) | Cód: ${sgcHeader.code} Rev: ${sgcHeader.revision}`;
      titleCell.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 26;

      // Fila 2: Cuatrimestres
      ws.mergeCells('E2:H2');
      ws.getCell('E2').value = '1° Cuatrimestre';
      ws.mergeCells('I2:L2');
      ws.getCell('I2').value = '2° Cuatrimestre';
      ws.mergeCells('M2:P2');
      ws.getCell('M2').value = '3° Cuatrimestre';
      ['E2', 'I2', 'M2'].forEach((ref) => {
        const c = ws.getCell(ref);
        c.font = { bold: true, size: 10, color: { argb: 'FF0F172A' } };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      });

      // Fila 3: Encabezados de columnas
      const headers = ['Apellido y Nombre', 'DNI', 'Resultado', 'Cant.', ...MONTHS.map((m) => m.name)];
      const headerRow = ws.addRow(headers);
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      });

      filteredWorkers.forEach((w) => {
        const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
        const posTests = yearTests.filter((t) => t.result === 'positivo');
        const negTests = yearTests.filter((t) => t.result === 'negativo');

        const buildMonthCells = (arr: AlcoholDrugTest[]) =>
          MONTHS.map((m) =>
            arr
              .filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === m.idx)
              .map((t) => formatShortDate(t.date))
              .join(' - ')
          );

        const rPos = ws.addRow([w.fullName, w.dni, 'POSITIVO', posTests.length, ...buildMonthCells(posTests)]);
        const rNeg = ws.addRow(['', '', 'NEGATIVO', negTests.length, ...buildMonthCells(negTests)]);

        ws.mergeCells(`A${rPos.number}:A${rNeg.number}`);
        ws.mergeCells(`B${rPos.number}:B${rNeg.number}`);

        rPos.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } };
        rPos.getCell(3).font = { bold: true, size: 9 };
        rNeg.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF84CC16' } };
        rNeg.getCell(3).font = { bold: true, size: 9 };

        rPos.alignment = { vertical: 'middle' };
        rNeg.alignment = { vertical: 'middle' };
      });

      ws.columns = [
        { width: 30 },
        { width: 14 },
        { width: 12 },
        { width: 7 },
        ...MONTHS.map(() => ({ width: 13 }))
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
      toast.success('Planilla Excel descargada');
    } catch (err) {
      console.error(err);
      toast.error('No se pudo exportar el Excel');
    }
  };

  // ─── EXPORTAR PDF A4 HORIZONTAL ────────────────────────────────────────────
  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const today = new Date().toLocaleDateString('es-AR');

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 297, 22, 'F');
    doc.setFillColor(16, 185, 129);
    doc.rect(0, 21, 297, 1.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`CONTROL DE ALCOHOLEMIA Y DROGAS (P.S.A.) — AÑO ${selectedYear}`, 14, 9.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Empresa: ${companyName}  |  Código: ${sgcHeader.code}  |  Rev: ${sgcHeader.revision}  |  Emitido: ${today}`,
      14,
      16.5
    );

    const bodyRows: any[] = [];
    filteredWorkers.forEach((w) => {
      const yearTests = w.tests.filter((t) => t.date.startsWith(`${selectedYear}-`));
      const posTests = yearTests.filter((t) => t.result === 'positivo');
      const negTests = yearTests.filter((t) => t.result === 'negativo');

      const mapMonths = (arr: AlcoholDrugTest[]) =>
        visibleMonths.map((m) =>
          arr
            .filter((t) => parseInt(t.date.split('-')[1], 10) - 1 === m.idx)
            .map((t) => formatShortDate(t.date))
            .join(' - ')
        );

      bodyRows.push([w.fullName, w.dni, 'POSITIVO', String(posTests.length), ...mapMonths(posTests)]);
      bodyRows.push(['', '', 'NEGATIVO', String(negTests.length), ...mapMonths(negTests)]);
    });

    autoTable(doc, {
      startY: 27,
      head: [
        [
          { content: 'Apellido y Nombre', rowSpan: 2 },
          { content: 'DNI', rowSpan: 2 },
          { content: 'Res.', rowSpan: 2 },
          { content: 'Tot.', rowSpan: 2 },
          ...visibleQuarters.map((vq) => ({ content: vq.label, colSpan: vq.months.length, styles: { halign: 'center' as const } }))
        ],
        visibleMonths.map((m) => m.short)
      ],
      body: bodyRows,
      styles: { fontSize: 6.8, cellPadding: 1.5, valign: 'middle' },
      headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 2) {
          if (data.cell.raw === 'POSITIVO') {
            data.cell.styles.fillColor = [245, 158, 11];
            data.cell.styles.textColor = [15, 23, 42];
            data.cell.styles.fontStyle = 'bold';
          } else if (data.cell.raw === 'NEGATIVO') {
            data.cell.styles.fillColor = [132, 204, 22];
            data.cell.styles.textColor = [15, 23, 42];
            data.cell.styles.fontStyle = 'bold';
          }
        }
      }
    });

    const y = (doc as any).lastAutoTable.finalY + 10;
    drawJsPdfSignatures(doc, {
      startY: y,
      box1: { title: 'RESPONSABLE DE OPERACIONES / RRHH', subtitle: 'Firma y Aclaración' },
      box2: { title: 'RESPONSABLE DE HIGIENE Y SEGURIDAD', isProfessional: true }
    });

    void printOrDownloadJsPdf(doc, `Control_Alcoholemia_PSA_${selectedYear}.pdf`, true);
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
                onClick={() => {
                  setTestForm({
                    workerId: workers[0]?.id || '',
                    date: new Date().toISOString().slice(0, 10),
                    type: 'ambos',
                    result: 'negativo',
                    reading: '0,00 g/L',
                    deviceId: '',
                    notes: ''
                  });
                  setTestModalOpen(true);
                }}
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
                onClick={handleExportExcel}
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <Download size={14} className="text-[var(--color-text-muted)]" />
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                style={{ boxShadow: 'none' }}
                className="px-3 py-2 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <FileText size={14} className="text-[var(--color-text-muted)]" />
                <span>PDF</span>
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
                            onClick: () => {
                              setTestForm({
                                workerId: w.id,
                                date: new Date().toISOString().slice(0, 10),
                                type: 'ambos',
                                result: 'negativo',
                                reading: '0,00 g/L',
                                deviceId: '',
                                notes: ''
                              });
                              setTestModalOpen(true);
                            },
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
                                  onClick: () => {
                                    setTestForm({
                                      workerId: w.id,
                                      date: new Date().toISOString().slice(0, 10),
                                      type: 'ambos',
                                      result: 'negativo',
                                      reading: '0,00 g/L',
                                      deviceId: '',
                                      notes: ''
                                    });
                                    setTestModalOpen(true);
                                  },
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

      {/* ── MODAL: REGISTRAR CONTROL ── */}
      {testModalOpen && (
        <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={saveTest}
            className="w-full max-w-lg rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 text-[var(--color-text)]"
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
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm text-[var(--color-text)]"
              >
                <option value="">Seleccionar trabajador...</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.fullName} (DNI {w.dni})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Fecha *</label>
                <input
                  type="date"
                  required
                  value={testForm.date}
                  onChange={(e) => setTestForm({ ...testForm, date: e.target.value })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Tipo de Control</label>
                <select
                  value={testForm.type}
                  onChange={(e) => setTestForm({ ...testForm, type: e.target.value as AlcoholDrugTest['type'] })}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm text-[var(--color-text)]"
                >
                  <option value="ambos">Alcoholemia + Drogas</option>
                  <option value="alcoholemia">Alcoholemia</option>
                  <option value="drogas">Drogas / P.S.A.</option>
                </select>
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Resultado *</label>
                <select
                  value={testForm.result}
                  onChange={(e) => setTestForm({ ...testForm, result: e.target.value as AlcoholDrugTest['result'] })}
                  style={{ color: testForm.result === 'positivo' ? '#DC2626' : '#16A34A' }}
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm font-bold"
                >
                  <option value="negativo">NEGATIVO</option>
                  <option value="positivo">POSITIVO</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Lectura / Valor (Opc.)</label>
                <input
                  value={testForm.reading}
                  onChange={(e) => setTestForm({ ...testForm, reading: e.target.value })}
                  placeholder="Ej: 0,00 g/L"
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-sm text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">ID Alcoholímetro / Kit (Opc.)</label>
                <input
                  value={testForm.deviceId}
                  onChange={(e) => setTestForm({ ...testForm, deviceId: e.target.value })}
                  placeholder="Ej: ALC-01"
                  className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-sm text-[var(--color-text)]"
                />
              </div>
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Observaciones (Opc.)</label>
              <input
                value={testForm.notes}
                onChange={(e) => setTestForm({ ...testForm, notes: e.target.value })}
                placeholder="Ej: Control aleatorio ingreso a turno / Testigo presente"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm text-[var(--color-text)]"
              />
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
            className="w-full max-w-md rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 text-[var(--color-text)]"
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
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm text-[var(--color-text)]"
              />
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">DNI *</label>
              <input
                required
                value={workerForm.dni}
                onChange={(e) => setWorkerForm({ ...workerForm, dni: e.target.value })}
                placeholder="Ej: 32.000.804"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none font-mono text-sm text-[var(--color-text)]"
              />
            </div>

            <div>
              <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1.5">Sector (Opcional)</label>
              <input
                value={workerForm.sector}
                onChange={(e) => setWorkerForm({ ...workerForm, sector: e.target.value })}
                placeholder="Ej: Operaciones / Transporte"
                className="w-full p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] focus:border-[#F59E0B] outline-none text-sm text-[var(--color-text)]"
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
        <div className="fixed inset-0 z-[1100] bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-6 space-y-4 max-h-[85vh] overflow-y-auto text-[var(--color-text)]">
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
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[var(--color-text)]">{t.date}</span>
                          <span
                            className={`font-mono px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              t.result === 'positivo'
                                ? 'bg-red-500/10 text-[#DC2626] dark:text-[#F87171] border-red-500/30'
                                : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            }`}
                          >
                            {t.result}
                          </span>
                          <span className="font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)]">
                            {t.type === 'ambos' ? 'Alcoholemia + Drogas' : t.type}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted)]">
                          {t.reading && `Lectura: ${t.reading}`}
                          {t.deviceId && ` · Equipo: ${t.deviceId}`}
                          {t.notes && ` · ${t.notes}`}
                        </div>
                      </div>
                      <TableActions
                        actions={[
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
