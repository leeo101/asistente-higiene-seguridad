import React, { useState, useEffect, useMemo } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Plus, Download, Search, AlertTriangle, FileText, ChevronRight, X, User, Briefcase, Activity, Calendar, FileQuestion, Users, FileSignature, CheckCircle2, Shield, Save, Building2, TreeDeciduous, ShieldAlert, Zap, Box, Wind, Droplets, ArrowUpCircle, Truck, Pencil, Share2, Trash2, QrCode, Camera, MapPin, Sparkles, UserPlus, ListPlus, ChevronLeft, Printer, Mic, MicOff, XCircle, Eye } from 'lucide-react';
import ModuleHeader from '../components/ModuleHeader';
import TableActions, { TableActionItem } from '../components/TableActions';
import AnimatedPage from '../components/AnimatedPage';
import { usePaywall } from '../hooks/usePaywall';
import ShareModal from '../components/ShareModal';
import QRModal from '../components/QRModal';
import AccidentPdfGenerator from '../components/AccidentPdfGenerator';
import { printElementAsDocument, generatePdfBlob } from '../utils/pdfHelper';
import PdfSignatures from '../components/PdfSignatures';
import SignatureCanvas from '../components/SignatureCanvas';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { useCompany } from '../contexts/CompanyContext';
import { getLocalTodayIso, formatDisplayDate } from '../utils/dateHelper';
import {
  filterAccidentsByCompany,
  summarizeAccidents,
  buildAccidentCapaPayload,
  buildAccidentCsvRows,
} from '../utils/accidentHelpers';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { downloadCSV } from '../services/exportCsv';
import { DataTable } from '../components/DataTable';
import {
  ModuleFormLayout,
  ModuleFormToolbar,
  ModuleFormSection,
  ModuleActionBar,
} from '../components/module';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import PdfBrandingFooter from '../components/PdfBrandingFooter';
import RootCauseAnalyzer from '../components/RootCauseAnalyzer';
import {
  AccidentInvestigationProtocol,
  AccidentSeverity,
  AccidentType,
  ControlHierarchy,
  CorrectiveActionCAPA
} from '../types/accident';
import {
  OFFICIAL_ACCIDENT_REGULATORY_CRITERIA,
  calculateSiniestralityRates,
  evaluateAccidentInvestigationCompliance
} from '../utils/srtProtocols';

const SECTIONS = ['Datos Generales', 'Accidentado', 'Descripción y Testigos', 'Análisis Causal', 'Medidas Preventivas', 'Firmas'];

const severityConfig: Record<string, {color: string;bg: string;}> = {
  'Leve': { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
  'Moderado': { color: '#fbbf24', bg: 'rgba(251,191,36,0.12)' },
  'Grave': { color: '#f97316', bg: 'rgba(249,115,22,0.12)' },
  'Mortal': { color: '#dc2626', bg: 'rgba(220,38,38,0.14)' }
};





function DeleteConfirm({ onConfirm, onCancel }: any) {
  return (
    <ConfirmModal
      isOpen={true}
      onClose={onCancel}
      onConfirm={onConfirm}
      title="¿Eliminar registro?"
      message="Esta acción no se puede deshacer."
      iconEmoji="🗑️" />);


}

function AdjuntosSection({
  adjuntos,
  onAdd,
  onRemove,
  accentColor = '#F59E0B'
}: {adjuntos: string[];onAdd: (base64: string) => void;onRemove: (index: number) => void;accentColor?: string;}) {
  const fileRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          onAdd(reader.result);
        }
      };
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="mt-4">
      <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-2">
        Registro Fotográfico / Evidencia
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles} className="hidden" />

      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        style={{ boxShadow: 'none', margin: 0 }}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] cursor-pointer font-semibold text-xs transition-colors"
      >
        <Camera size={15} style={{ color: accentColor }} /> Adjuntar Foto
      </button>
      {adjuntos.length > 0 &&
      <div className="flex flex-wrap gap-3 mt-3">
          {adjuntos.map((src, idx) =>
        <div key={idx} className="relative w-[92px] h-[92px]">
              <img
                src={src}
                alt={`adjunto-${idx}`}
                className="w-[92px] h-[92px] object-cover rounded-md border border-[var(--color-border)]"
              />
              <button
                type="button"
                onClick={() => onRemove(idx)}
                style={{ top: -6, right: -6, boxShadow: 'none', margin: 0 }}
                className="absolute w-[22px] h-[22px] rounded-full bg-[#DC2626] text-white border-none cursor-pointer flex items-center justify-center p-0"
              >
                <X size={12} />
              </button>
            </div>
        )}
        </div>
      }
    </div>);

}

const ACCIDENT_PRESETS = [
  {
    id: 'corte',
    label: '🔨 Corte por Amoladora / Herramienta',
    tipoAccidente: 'accidente_trabajo',
    empresa: 'Planta Industrial SRL',
    cuitEmpresa: '30-71234567-8',
    ubicacion: 'Taller de Mecanizado',
    gravedad: 'Moderado',
    victimaNombre: 'Carlos Gómez',
    victimaDni: '34567890',
    victimaPuesto: 'Oficial Metalúrgico',
    victimaAntiguedad: '3 años',
    aptoMedicoVigente: true,
    capacitadoEnRiesgo: true,
    formaAccidente: 'Atrapamiento / contacto con elementos cortantes o punzantes',
    agenteMaterial: 'Herramientas de mano motrices o eléctricas',
    lesion: 'Herida cortante incisa en palma de mano',
    parteCuerpo: 'Mano / Dedos',
    mecanismoAccidente: 'Contacto con objeto cortante en movimiento',
    parteCuerpoEspecifica: 'Mano / Dedos',
    artNombre: 'Provincia ART',
    numeroSiniestro: 'SIN-884920',
    centroMedico: 'Sanatorio Central',
    diasIltEstimados: '14',
    dotacionExpuesta: '35',
    hhtTotal: '70000',
    descripcionHecho: 'Al manipular la amoladora angular sin la guarda fijada correctamente, se produjo el trabamiento del disco provocando un contragolpe (kickback) que hizo contacto con la mano del trabajador.',
    problemaCentral: 'Contragolpe de amoladora provocando corte en mano derecha',
    porques: [
      'Traba del disco en la pieza metálica.',
      'Inexistencia de guarda de protección instalada en la herramienta.',
      'Retiro intencional de la guarda para mayor velocidad de corte.',
      'Falta de supervisión efectiva en el taller y falta de procedimiento de trabajo seguro.'
    ],
    medidas: [
      { accion: 'Instalar guarda de protección fija con bloqueo mecánico en todas las amoladoras', jerarquia: 'ingenieria', responsable: 'Jefe de Mantenimiento', fechaLimite: '2026-10-15' },
      { accion: 'Reinducción obligatoria en POE de corte y uso de guantes anticorte nivel 5', jerarquia: 'administrativo', responsable: 'Servicio HyS', fechaLimite: '2026-10-05' }
    ]
  },
  {
    id: 'lumbago',
    label: '📦 Lumbalgia por Carga Física (Res. 886/15)',
    tipoAccidente: 'accidente_trabajo',
    empresa: 'Logística & Depósito SA',
    cuitEmpresa: '30-68901234-9',
    ubicacion: 'Sector Expedición',
    gravedad: 'Moderado',
    victimaNombre: 'Marcos Juárez',
    victimaDni: '38123456',
    victimaPuesto: 'Operario de Depósito',
    victimaAntiguedad: '1 año 6 meses',
    aptoMedicoVigente: true,
    capacitadoEnRiesgo: true,
    formaAccidente: 'Esfuerzo físico excesivo o falso movimiento',
    agenteMaterial: 'Cajas, bultos y embalajes manuales',
    lesion: 'Lumbalgia aguda por esfuerzo biomecánico',
    parteCuerpo: 'Columna Lumbar / Espalda',
    mecanismoAccidente: 'Sobreesfuerzo ergonómico / Levantamiento manual',
    parteCuerpoEspecifica: 'Columna Lumbar / Espalda',
    artNombre: 'Experta ART',
    numeroSiniestro: 'SIN-991204',
    centroMedico: 'Clínica de Traumatología',
    diasIltEstimados: '10',
    dotacionExpuesta: '20',
    hhtTotal: '40000',
    descripcionHecho: 'El operario levantó manualmente una caja de 32 kg desde el nivel del suelo girando el tronco sin ayuda mecánica ni apoyo de un compañero.',
    problemaCentral: 'Sobreesfuerzo muscular en levantamiento de carga pesada',
    porques: [
      'Levantamiento individual de bulto superior a 25 kg.',
      'Rotación del tronco durante el levantamiento.',
      'Indisponibilidad momentánea de la apiladora eléctrica.',
      'Incumplimiento de la Res. 886/15 y falta de pausas activas.'
    ],
    medidas: [
      { accion: 'Incorporar transpaleta eléctrica adicional y límite de bulto individual a 20 kg', jerarquia: 'ingenieria', responsable: 'Gerente de Operaciones', fechaLimite: '2026-10-20' },
      { accion: 'Capacitación ergonómica en levantamiento seguro según Res. SRT 886/15', jerarquia: 'administrativo', responsable: 'Ergónomo HyS', fechaLimite: '2026-10-10' }
    ]
  },
  {
    id: 'altura',
    label: '🪜 Caída a Distinto Nivel (>1.5m)',
    tipoAccidente: 'accidente_trabajo',
    empresa: 'Constructora del Plata',
    cuitEmpresa: '33-54321098-9',
    ubicacion: 'Frente de Obra - Piso 2',
    gravedad: 'Grave',
    victimaNombre: 'Roberto Rossi',
    victimaDni: '31987654',
    victimaPuesto: 'Montador de Estructuras',
    victimaAntiguedad: '4 años',
    aptoMedicoVigente: true,
    capacitadoEnRiesgo: true,
    formaAccidente: 'Caída de personas con desnivelación (a distinto nivel)',
    agenteMaterial: 'Andamios, pasarelas y plataformas de trabajo',
    lesion: 'Politraumatismo y fractura de tobillo',
    parteCuerpo: 'Miembro Inferior Izquierdo / Tobillo',
    mecanismoAccidente: 'Caída a distinto nivel',
    parteCuerpoEspecifica: 'Miembro Inferior Izquierdo',
    artNombre: 'Prevención ART',
    numeroSiniestro: 'SIN-440192',
    centroMedico: 'Hospital de Urgencias',
    diasIltEstimados: '45',
    dotacionExpuesta: '50',
    hhtTotal: '100000',
    descripcionHecho: 'Durante el armado del andamio tubular a 2.80m de altura, el trabajador tropezó con un tablón suelto y cayó al vacío sin haber amarrado su arnés a la línea de vida.',
    problemaCentral: 'Caída desde andamio a 2.80 metros de altura',
    porques: [
      'Pérdida de equilibrio al pisar un tablón no fijado.',
      'Ausencia de rodapiés y barandas perimetrales completas en el andamio.',
      'Falta de enganche del cabo de vida al punto de anclaje.',
      'Supervisión deficiente del permiso de trabajo en altura.'
    ],
    medidas: [
      { accion: 'Instalar sistema de línea de vida fija certificada y barandas perimetrales rígidas a 1.00m', jerarquia: 'ingenieria', responsable: 'Jefe de Obra', fechaLimite: '2026-10-02' },
      { accion: 'Procedimiento de Permiso de Trabajo Seguro en Altura estricto con verificación previa de anclaje', jerarquia: 'administrativo', responsable: 'Servicio HyS', fechaLimite: '2026-10-01' }
    ]
  },
  {
    id: 'electrico',
    label: '⚡ Descarga Eléctrica en Tablero',
    tipoAccidente: 'accidente_trabajo',
    empresa: 'Servicios Industriales SA',
    cuitEmpresa: '30-70891234-5',
    ubicacion: 'Sala de Máquinas Principal',
    gravedad: 'Grave',
    victimaNombre: 'Gonzalo Fernández',
    victimaDni: '36543210',
    victimaPuesto: 'Electricista de Mantenimiento',
    victimaAntiguedad: '5 años',
    aptoMedicoVigente: true,
    capacitadoEnRiesgo: true,
    formaAccidente: 'Contacto con corriente eléctrica directa o indirecta',
    agenteMaterial: 'Tableros e instalaciones de distribución eléctrica',
    lesion: 'Quemadura de 2do grado en mano e inflamación',
    parteCuerpo: 'Mano / Dedos',
    mecanismoAccidente: 'Contacto eléctrico directo / Arco eléctrico',
    parteCuerpoEspecifica: 'Mano / Dedos',
    artNombre: 'Galeno ART',
    numeroSiniestro: 'SIN-776512',
    centroMedico: 'Instituto del Quemado',
    diasIltEstimados: '21',
    dotacionExpuesta: '40',
    hhtTotal: '80000',
    descripcionHecho: 'Al intervenir en el tablero eléctrico secundario para reemplazar un térmico sin haber realizado el bloqueo LOTO previo, se generó un arco eléctrico al rozar la barra energizada con el destornillador.',
    problemaCentral: 'Descarga y arco eléctrico en tablero con tensión',
    porques: [
      'Contacto accidental con barra energizada.',
      'Intervención con tensión sin aplicar procedimiento de bloqueo LOTO.',
      'No utilización de guantes dieléctricos ni máscara de protección facial.',
      'Falta de verificación con multímetro del estado de tensión cero.'
    ],
    medidas: [
      { accion: 'Adquirir e implementar candados y aldabas LOTO con enclavamiento en interruptor principal', jerarquia: 'ingenieria', responsable: 'Jefe de Planta', fechaLimite: '2026-10-03' },
      { accion: 'Regla de las 5 de Oro de Seguridad Eléctrica con auditoría semanal en sitio', jerarquia: 'administrativo', responsable: 'Responsable Eléctrico / HyS', fechaLimite: '2026-10-02' }
    ]
  }
];

export default function AccidentInvestigation(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { syncCollection, syncPulse } = useSync();
  const { activeCompany } = useCompany();

  useDocumentTitle('Investigación de Accidentes');

  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);

  // List vs Form state
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [qrTarget, setQrTarget] = useState<any>(null);
  const [shareItem, setShareItem] = useState<any>(null);
  const [printItem, setPrintItem] = useState<any>(null);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Leve' | 'Moderado' | 'GraveMortal'>('all');
  const [previewAccident, setPreviewAccident] = useState<any | null>(null);
  const [printAccident, setPrintAccident] = useState<any | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handleDownloadPreviewPdf = async (accidentItem: any) => {
    setIsDownloadingPdf(true);
    const toastId = toast.loading('Generando archivo PDF...');
    try {
      const blob = await generatePdfBlob('pdf-modal-preview-accident', false);
      if (!blob) throw new Error('No se pudo generar el PDF.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = String(accidentItem?.victimaNombre || 'Siniestro').replace(/[^a-zA-Z0-9_-]+/g, '_');
      a.download = `Investigacion_Accidente_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('PDF descargado correctamente', { id: toastId });
    } catch (err) {
      console.error('[AccidentInvestigation] Error descargando PDF:', err);
      toast.error('No se pudo descargar el PDF.', { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCreateCapaFromRow = (accidentItem: any) => {
    const currentCapas = safeGetLocalStorage<any[]>('ehs_capa_db', []);
    const newCapa = buildAccidentCapaPayload(accidentItem, activeCompany?.name, professional?.name);
    const updatedCapas = [newCapa, ...currentCapas];
    localStorage.setItem('ehs_capa_db', JSON.stringify(updatedCapas));
    syncCollection('ehs_capa_db', updatedCapas);
    toast.success('Acción CAPA generada con causa raíz y medidas.');
  };

  const handleDirectPrintAccident = async (accidentItem: any) => {
    setPrintAccident(accidentItem);
    setIsPrinting(true);
    const toastId = toast.loading('Preparando impresión del informe de investigación...');
    try {
      await new Promise((r) => setTimeout(r, 400));
      const element = document.getElementById('pdf-direct-accident-print');
      if (!element) throw new Error('Elemento de impresión no encontrado');
      await printElementAsDocument('pdf-direct-accident-print', `Investigacion_Accidente_${accidentItem.victimaNombre || 'Siniestro'}`, false);
      toast.dismiss(toastId);
    } catch (err) {
      console.error('[AccidentInvestigation] Error al imprimir:', err);
      toast.dismiss(toastId);
      window.print();
    } finally {
      setIsPrinting(false);
      setTimeout(() => setPrintAccident(null), 1500);
    }
  };

  const renderCommonModals = () => (
    <>
      {qrTarget && (
        <QRModal
          text={qrTarget.text}
          title={qrTarget.title}
          onClose={() => setQrTarget(null)}
        />
      )}

      {shareItem && (
        <ShareModal
          isOpen={!!shareItem}
          open={!!shareItem}
          onClose={() => setShareItem(null)}
          title={`Investigación de Accidente - ${shareItem?.victimaNombre || ''}`}
          text={`⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem?.victimaNombre}\n🏢 Empresa: ${shareItem?.empresa}\n📅 Fecha: ${shareItem?.fecha}\n⚠️ Gravedad: ${shareItem?.gravedad}`}
          rawMessage={`⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem?.victimaNombre}\n🏢 Empresa: ${shareItem?.empresa}`}
          elementIdToPrint="pdf-direct-accident-print"
          fileName={`Accidente_${shareItem?.victimaNombre || 'Reporte'}.pdf`}
        />
      )}

      {previewAccident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 animate-fade-in no-print">
          <div className="relative w-full max-w-[960px] h-[92vh] flex flex-col bg-[#0B0D10] border border-[#232830] rounded-lg shadow-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-[#232830] bg-[#11151B] select-none">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-[#1A2029] border border-[#232830] text-[#F59E0B] rounded-md shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#F3F4F6] leading-tight m-0 truncate">
                    Vista Previa de Impresión A4
                  </h2>
                  <p className="font-mono text-[11px] text-[#9CA3AF] m-0 truncate">
                    Investigación de Accidente · {previewAccident.victimaNombre || 'Siniestro'} (Res. SRT 475/06)
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadPreviewPdf(previewAccident)}
                  disabled={isDownloadingPdf}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F3F4F6] bg-[#1A2029] hover:bg-[#232830] border border-[#2D3440] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <Download size={14} /> {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleDirectPrintAccident(previewAccident)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B0D10] bg-[#F59E0B] hover:bg-[#D97706] border-none rounded-md transition-colors cursor-pointer"
                >
                  <Printer size={14} /> Imprimir / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAccident(null)}
                  style={{ boxShadow: 'none', margin: 0 }}
                  className="p-2 text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer"
                  title="Cerrar vista previa"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-[#0B0D10] flex justify-center">
              <div className="w-full max-w-[210mm] bg-white rounded shadow-2xl overflow-hidden border border-[#232830]">
                <AccidentPdfGenerator
                  report={previewAccident}
                  isHeadless={true}
                  customId="pdf-modal-preview-accident"
                />
              </div>
            </div>

            <div className="px-5 py-2.5 border-t border-[#232830] bg-[#11151B] flex items-center justify-between text-xs text-[#9CA3AF]">
              <span className="font-mono text-[11px]">Formato A4 vertical · Ley 19.587 · Res. SRT 475/06 · Res. SRT 503/14</span>
              <button
                type="button"
                onClick={() => setPreviewAccident(null)}
                style={{ boxShadow: 'none', margin: 0 }}
                className="px-3 py-1.5 text-[#D1D5DB] hover:text-white hover:bg-[#1A2029] rounded-md transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {(printAccident || shareItem) && (
        <div className="ats-pdf-offscreen">
          <AccidentPdfGenerator
            report={printAccident || shareItem}
            isHeadless={true}
            customId="pdf-direct-accident-print"
          />
        </div>
      )}
    </>
  );

  const companyHistory = useMemo(
    () => filterAccidentsByCompany(history, activeCompany),
    [history, activeCompany]
  );

  const metrics = useMemo(() => summarizeAccidents(companyHistory), [companyHistory]);

  const filteredHistory = useMemo(() => {
    return companyHistory.filter((item: any) => {
      if (statusFilter === 'Leve') return item.gravedad === 'Leve';
      if (statusFilter === 'Moderado') return item.gravedad === 'Moderado';
      if (statusFilter === 'GraveMortal') return item.gravedad === 'Grave' || item.gravedad === 'Mortal';
      return true;
    });
  }, [companyHistory, statusFilter]);

  // Form state
  const [currentStep, setCurrentStep] = useState(0);
  const [isEdit, setIsEdit] = useState(false);
  const [formData, setFormData] = useState<any>({
    fecha: getLocalTodayIso(),
    hora: '',
    tipoAccidente: 'accidente_trabajo',
    empresa: '',
    cuitEmpresa: '',
    ubicacion: '',
    gravedad: 'Leve',
    artNombre: '',
    numeroSiniestro: '',
    centroMedico: '',
    diasIltEstimados: '',
    dotacionExpuesta: '25',
    victimaNombre: '',
    victimaDni: '',
    victimaPuesto: '',
    victimaAntiguedad: '',
    aptoMedicoVigente: true,
    capacitadoEnRiesgo: true,
    formaAccidente: '',
    agenteMaterial: '',
    lesion: '',
    parteCuerpo: '',
    mecanismoAccidente: '',
    parteCuerpoEspecifica: '',
    condicionesAmbientales: {
      iluminacionDeficiente: false,
      ordenLimpiezaDeficiente: false,
      pisoResbaladizo: false,
      ruidoElevado: false,
      eppAusenteOInadecuado: false,
      ventilacionInsuficiente: false,
      faltaGuardaProteccion: false
    },
    hhtTotal: '100000',
    descripcionHecho: '',
    testigos: [{ nombre: '', declaracion: '' }],
    problemaCentral: '',
    porques: [''],
    medidas: [{ accion: '', jerarquia: 'ingenieria', responsable: '', fechaLimite: '' }],
    fotos: [],
    operatorSignature: '',
    supervisorSignature: '',
    signature: '',
    showSignatures: { operator: true, professional: true, supervisor: true }
  });

  const [professional, setProfessional] = useState<any>({ name: '', license: '', signature: null, stamp: null });
  
  const [isListeningVoice, setIsListeningVoice] = useState(false);

  const handleVoiceDictation = () => {
    requirePro(() => {
      // @ts-ignore
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        toast.error('Tu navegador no soporta reconocimiento de voz.');
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.lang = 'es-AR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListeningVoice(true);
        toast('Escuchando dictado... (Hablá ahora)', { icon: '🎙️' });
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setIsListeningVoice(false);
        setFormData((prev: any) => ({
          ...prev,
          descripcionHecho: prev.descripcionHecho ? prev.descripcionHecho + ' ' + transcript : transcript
        }));
        toast.success('Dictado completado');
      };

      recognition.onerror = () => {
        setIsListeningVoice(false);
        toast.error('Error al escuchar. Intentá de nuevo.');
      };

      recognition.onend = () => {
        setIsListeningVoice(false);
      };

      recognition.start();
    });
  };

  const loadHistory = () => {
    const h = safeGetLocalStorage<any[]>('accident_history', []);
    setHistory(h.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()));
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    loadHistory();

    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);

    const savedData = localStorage.getItem('personalData');
    const savedSigData = localStorage.getItem('signatureStampData');
    const legacySignature = localStorage.getItem('capturedSignature');

    let signature = legacySignature || null;
    let stamp = null;
    if (savedSigData) {
      try {
        const parsed = JSON.parse(savedSigData);
        signature = parsed?.signature || signature;
        stamp = parsed?.stamp || null;
      } catch {
        if (savedSigData.startsWith('data:')) signature = savedSigData;
      }
    }

    if (savedData) {
      try {
        const data = JSON.parse(savedData);
        setProfessional({
          name: data?.fullName || data?.name || '',
          license: data?.matricula || data?.license || '',
          signature: signature,
          stamp: stamp
        });
      } catch {}
    } else {
      setProfessional((prev: any) => ({ ...prev, signature, stamp }));
    }

    if (location.state?.editData) {
      const editData = location.state.editData;
      setFormData({
        ...editData,
        operatorSignature: editData.operatorSignature || '',
        supervisorSignature: editData.supervisorSignature || editData.signature || '',
        signature: editData.signature || editData.supervisorSignature || '',
        showSignatures: editData.showSignatures || { operator: true, professional: true, supervisor: true }
      });
      setIsEdit(true);
      setCurrentStep(0);
      setIsFormVisible(true);
    }

    return () => window.removeEventListener('resize', handleResize);
  }, [location.state]);

  useEffect(() => {
    loadHistory();
  }, [syncPulse]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === 'accident_history') loadHistory();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (isFormVisible) window.scrollTo(0, 0);
  }, [currentStep, isFormVisible]);

  const setShowSignatures = (updater: any) => {
    setFormData((prev: any) => {
      const updated = typeof updater === 'function' ? updater(prev.showSignatures) : updater;
      return { ...prev, showSignatures: updated };
    });
  };
  const showSignatures = formData.showSignatures || { operator: true, professional: true, supervisor: true };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [field]: value }));
  };

  const handleArrayChange = (arrayName: string, index: number, field: string | null, value: string) => {
    setFormData((prev: any) => {
      const newArray = [...prev[arrayName]];
      if (field === null) {
        newArray[index] = value;
      } else {
        newArray[index] = { ...newArray[index], [field]: value };
      }
      return { ...prev, [arrayName]: newArray };
    });
  };

  const addArrayItem = (arrayName: string, defaultItem: any) => {
    setFormData((prev: any) => ({ ...prev, [arrayName]: [...prev[arrayName], defaultItem] }));
  };

  const removeArrayItem = (arrayName: string, index: number) => {
    setFormData((prev: any) => ({
      ...prev,
      [arrayName]: prev[arrayName].filter((_: any, i: number) => i !== index)
    }));
  };

  const handleNext = () => {if (currentStep < SECTIONS.length - 1) setCurrentStep((s) => s + 1);};
  const handlePrev = () => {if (currentStep > 0) setCurrentStep((s) => s - 1);};

  const handleSave = () => {
    if (!String(formData.empresa || '').trim() || !String(formData.victimaNombre || '').trim()) {
      toast.error('La empresa y el nombre del accidentado son obligatorios.');
      return;
    }

    const report = {
      id: isEdit ? formData.id : Date.now(),
      companyId: formData.companyId || activeCompany?.id || undefined,
      date: formData.fecha || getLocalTodayIso(),
      ...formData,
      empresa: String(formData.empresa || '').trim(),
      victimaNombre: String(formData.victimaNombre || '').trim(),
      professionalSignature: formData.professionalSignature || professional.signature,
      professionalName: formData.professionalName || professional.name,
      professionalLicense: formData.professionalLicense || professional.license,
      professionalStamp: formData.professionalStamp || professional.stamp
    };

    const currentHistory = safeGetLocalStorage<any[]>('accident_history', []);
    let updated;
    if (isEdit) {
      updated = currentHistory.map((item: any) => item.id === formData.id ? report : item);
    } else {
      updated = [report, ...currentHistory];
    }

    localStorage.setItem('accident_history', JSON.stringify(updated));
    syncCollection('accident_history', updated);

    // Integración CAPA Automático con causa raíz, medidas y SLA
    if (!isEdit) {
      const currentCapas = safeGetLocalStorage<any[]>('ehs_capa_db', []);
      const newCapa = buildAccidentCapaPayload(report, activeCompany?.name, professional?.name);
      const updatedCapas = [newCapa, ...currentCapas];
      localStorage.setItem('ehs_capa_db', JSON.stringify(updatedCapas));
      syncCollection('ehs_capa_db', updatedCapas);
      toast.success('CAPA creado automáticamente con causa raíz y SLA.');
    }

    toast.success(isEdit ? 'Investigación actualizada correctamente.' : 'Investigación guardada correctamente.');

    // Reset and close form
    setFormData({
      fecha: getLocalTodayIso(),
      hora: '',
      tipoAccidente: 'accidente_trabajo',
      empresa: activeCompany?.name || '',
      cuitEmpresa: activeCompany?.cuit || '',
      ubicacion: activeCompany?.address || '',
      companyId: activeCompany?.id || undefined,
      gravedad: 'Leve',
      artNombre: '',
      numeroSiniestro: '',
      centroMedico: '',
      diasIltEstimados: '',
      dotacionExpuesta: '25',
      victimaNombre: '',
      victimaDni: '',
      victimaPuesto: '',
      victimaAntiguedad: '',
      aptoMedicoVigente: true,
      capacitadoEnRiesgo: true,
      formaAccidente: '',
      agenteMaterial: '',
      lesion: '',
      parteCuerpo: '',
      mecanismoAccidente: '',
      parteCuerpoEspecifica: '',
      condicionesAmbientales: {
        iluminacionDeficiente: false,
        ordenLimpiezaDeficiente: false,
        pisoResbaladizo: false,
        ruidoElevado: false,
        eppAusenteOInadecuado: false,
        ventilacionInsuficiente: false,
        faltaGuardaProteccion: false
      },
      hhtTotal: '100000',
      descripcionHecho: '',
      testigos: [{ nombre: '', declaracion: '' }],
      problemaCentral: '',
      porques: [''],
      medidas: [{ accion: '', jerarquia: 'ingenieria', responsable: '', fechaLimite: '' }],
      fotos: [],
      operatorSignature: '',
      supervisorSignature: '',
      signature: '',
      showSignatures: { operator: true, professional: true, supervisor: true }
    });
    setIsEdit(false);
    setIsFormVisible(false);
    setCurrentStep(0);
    loadHistory();
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const currentHistory = safeGetLocalStorage<any[]>('accident_history', []);
    const updated = currentHistory.filter((item: any) => String(item.id) !== String(deleteTarget));
    localStorage.setItem('accident_history', JSON.stringify(updated));
    syncCollection('accident_history', updated);
    setHistory(updated);
    setDeleteTarget(null);
    toast.success('Investigación eliminada.');
  };

  const handleExportCSV = () => {
    requirePro(() => downloadCSV(buildAccidentCsvRows(companyHistory), 'registro_siniestros_srt475', {
      fecha: 'Fecha Siniestro',
      empresa: 'Razón Social',
      cuit: 'CUIT Empleador',
      tipo: 'Tipo de Evento',
      victima: 'Trabajador Afectado',
      dni: 'DNI / CUIL',
      puesto: 'Puesto / Tarea',
      aptoMedico: 'Apto Res. 37/10',
      capacitado: 'Capacitado en Riesgo',
      sector: 'Sector / Establecimiento',
      gravedad: 'Gravedad (Res. 475/06)',
      art: 'Aseguradora ART',
      siniestro: 'N° Denuncia ART',
      formaAccidente: 'Forma del Accidente (SRT)',
      agenteMaterial: 'Agente Material (SRT)',
      lesion: 'Naturaleza Lesión',
      zonaAnatomica: 'Ubicación Anatómica',
      diasIlt: 'Días Baja ILT',
      indiceFrecuencia: 'IF (Frecuencia)',
      indiceGravedad: 'IG (Gravedad)',
      indiceIncidencia: 'II (Incidencia ‰)',
      causaRaiz: 'Causa Raíz Árbol Causas'
    }));
  };

  if (selectedReport) {
    return (
      <div className="print-only-wrapper">
        <AccidentPdfGenerator report={{ ...selectedReport, id: selectedReport.id || Date.now() }} onBack={() => setSelectedReport(null)} />
      </div>);

  }

  if (!isFormVisible) {
    const columns = [
      {
        header: 'Fecha',
        accessor: 'date',
        sortable: true,
        render: (item: any) => (
          <span className="font-mono text-[var(--color-text)] font-bold text-xs block whitespace-nowrap">
            {formatDisplayDate(item.fecha || item.date)}
          </span>
        )
      },
      {
        header: 'Accidentado / Víctima',
        accessor: 'victimaNombre',
        sortable: true,
        render: (item: any) => (
          <div>
            <div className="text-[var(--color-text)] font-bold text-sm leading-tight">{item.victimaNombre || 'Sin nombre'}</div>
            <div className="text-[var(--color-text-muted)] text-xs mt-0.5">
              {item.empresa ? `${item.empresa}` : ''}{item.victimaDni ? ` · DNI ${item.victimaDni}` : ''}
            </div>
          </div>
        )
      },
      {
        header: 'Sector / Lesión',
        accessor: 'ubicacion',
        sortable: true,
        render: (item: any) => (
          <div>
            <span className="text-[var(--color-text)] font-semibold text-xs block">
              {item.ubicacion || '—'}
            </span>
            <span className="text-[var(--color-text-muted)] text-[11px]">
              {item.lesion || 'Sin especificar'}
            </span>
          </div>
        )
      },
      {
        header: 'Gravedad',
        accessor: 'gravedad',
        sortable: true,
        render: (item: any) => {
          const g = item.gravedad;
          if (g === 'Leve') {
            return (
              <span
                style={{ backgroundColor: 'rgba(22,163,74,0.12)', color: '#16A34A', border: '1px solid rgba(22,163,74,0.3)' }}
                className="font-mono px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 uppercase whitespace-nowrap"
              >
                <CheckCircle2 size={12} /> Leve
              </span>
            );
          }
          if (g === 'Moderado') {
            return (
              <span
                style={{ backgroundColor: 'rgba(217,119,6,0.12)', color: '#D97706', border: '1px solid rgba(217,119,6,0.35)' }}
                className="font-mono px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 uppercase whitespace-nowrap"
              >
                <AlertTriangle size={12} /> Moderado
              </span>
            );
          }
          if (g === 'Grave' || g === 'Mortal') {
            return (
              <span
                style={{ backgroundColor: 'rgba(220,38,38,0.12)', color: '#DC2626', border: '1px solid rgba(220,38,38,0.35)' }}
                className="font-mono px-2 py-0.5 rounded text-[11px] font-bold inline-flex items-center gap-1 uppercase whitespace-nowrap"
              >
                <XCircle size={12} /> {g}
              </span>
            );
          }
          return (
            <span className="font-mono px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
              {g || '—'}
            </span>
          );
        }
      },
      {
        header: 'Acciones',
        accessor: 'id',
        render: (item: any) => {
          const actions: TableActionItem[] = [
            {
              id: 'preview',
              label: 'Vista Previa A4 / PDF',
              icon: <Eye size={14} />,
              onClick: () => setPreviewAccident(item)
            },
            {
              id: 'print',
              label: 'Imprimir PDF Directo',
              icon: <Printer size={14} />,
              onClick: () => handleDirectPrintAccident(item)
            },
            {
              id: 'edit',
              label: 'Editar Investigación',
              icon: <Pencil size={14} />,
              onClick: () => {
                setFormData({
                  ...item,
                  operatorSignature: item.operatorSignature || '',
                  supervisorSignature: item.supervisorSignature || item.signature || '',
                  signature: item.signature || item.supervisorSignature || '',
                  showSignatures: item.showSignatures || { operator: true, professional: true, supervisor: true }
                });
                setIsEdit(true);
                setCurrentStep(0);
                setIsFormVisible(true);
              }
            },
            {
              id: 'capa',
              label: 'Generar Acción CAPA',
              icon: <ShieldAlert size={14} />,
              onClick: () => handleCreateCapaFromRow(item),
              highlight: true
            },
            {
              id: 'qr',
              label: 'Código QR',
              icon: <QrCode size={14} />,
              onClick: () => requirePro(() => {
                const url = `${window.location.origin}/v/${currentUser?.uid}/accident/${item.id}?print=true`;
                setQrTarget({ text: url, title: `Accidente — ${item.victimaNombre}` });
              })
            },
            {
              id: 'share',
              label: 'Compartir',
              icon: <Share2 size={14} />,
              onClick: () => requirePro(() => setShareItem(item))
            },
            {
              id: 'delete',
              label: 'Eliminar Registro',
              icon: <Trash2 size={14} />,
              onClick: () => setDeleteTarget(item.id),
              danger: true
            }
          ];
          return <TableActions actions={actions} />;
        }
      }
    ];

    const handleStartNew = () => {
      setIsEdit(false);
      setCurrentStep(0);
      setFormData((prev: any) => ({
        ...prev,
        id: undefined,
        companyId: activeCompany?.id || undefined,
        fecha: getLocalTodayIso(),
        empresa: activeCompany?.name || prev.empresa || '',
        cuitEmpresa: activeCompany?.cuit || prev.cuitEmpresa || '',
        ubicacion: activeCompany?.address || prev.ubicacion || '',
      }));
      setIsFormVisible(true);
    };

    return (
      <AnimatedPage>
        <div className="container max-w-7xl mx-auto px-4 sm:px-6 pb-24 flex flex-col">
          <div className="no-print">
            <ModuleHeader
              breadcrumbs={[
                { label: 'Inicio', to: '/' },
                { label: 'Investigación de Accidentes' }
              ]}
              title="Investigación de Accidentes"
              subtitle="Ley 24.557 · Res. SRT 475/06 · Res. SRT 503/14 · Metodología Árbol de Causas e Ishikawa"
              action={
                <div className="flex items-center gap-2 flex-wrap">
                  {companyHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      style={{ boxShadow: 'none', margin: 0 }}
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] text-xs font-semibold cursor-pointer transition-colors"
                    >
                      <Download size={14} /> CSV
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleStartNew}
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Plus size={15} strokeWidth={2.5} /> Nueva Investigación
                  </button>
                </div>
              }
            />
          </div>

          {/* 4 Tarjetas KPI uniformes Industrial Técnico */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-2">
            {[
              { id: 'all' as const, label: 'Total Registrados', value: metrics.total, sub: 'Investigaciones cargadas', dot: '#64748b', color: undefined },
              { id: 'Leve' as const, label: 'Siniestros Leves', value: metrics.leve, sub: 'Sin baja laboral (ILT)', dot: '#16a34a', color: metrics.leve > 0 ? '#16a34a' : undefined },
              { id: 'Moderado' as const, label: 'Con Baja (Moderados)', value: metrics.moderado, sub: 'Con días de baja médica', dot: '#d97706', color: metrics.moderado > 0 ? '#d97706' : undefined },
              { id: 'GraveMortal' as const, label: 'Graves / Mortales', value: metrics.graveMortal, sub: 'Denuncia ART / SRT 48 hs', dot: '#dc2626', color: metrics.graveMortal > 0 ? '#dc2626' : undefined }
            ].map((kpi) => {
              const active = statusFilter === kpi.id;
              return (
                <button
                  key={kpi.id}
                  type="button"
                  onClick={() => setStatusFilter(kpi.id)}
                  style={{
                    boxShadow: 'none',
                    margin: 0,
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
                  <div className="font-mono text-2xl font-bold text-[var(--color-text)]" style={kpi.color ? { color: kpi.color } : undefined}>
                    {kpi.value}
                  </div>
                  <div className="text-xs text-[var(--color-text-muted)] mt-1 truncate">{kpi.sub}</div>
                </button>
              );
            })}
          </div>

          {deleteTarget && <DeleteConfirm onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}

          <main className="w-full pb-8 mt-5">
            <DataTable
              data={filteredHistory}
              columns={columns}
              searchPlaceholder="Buscar por empleado, DNI, empresa, sector o lesión..."
              searchFields={['victimaNombre', 'victimaDni', 'empresa', 'ubicacion', 'gravedad', 'lesion']}
              emptyMessage="No hay investigaciones registradas."
              emptyIcon={<FileText size={48} />}
              onEmptyAction={handleStartNew}
              emptyActionLabel="Nueva Investigación"
            />
          </main>
          {renderCommonModals()}
        </div>
      </AnimatedPage>
    );
  }

  return (
    <ModuleFormLayout>
        <ShareModal isOpen={!!shareItem} open={!!shareItem} onClose={() => setShareItem(null)} title={`Investigación de Accidente - ${shareItem?.victimaNombre || ''}`} text={shareItem ? `⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem.victimaNombre}\n🏢 Empresa: ${shareItem.empresa}\n📅 Fecha: ${shareItem.fecha}\n⚠️ Gravedad: ${shareItem.gravedad}` : ''} rawMessage={shareItem ? `⚠️ Informe de Investigación\n👤 Accidentado: ${shareItem.victimaNombre}\n🏢 Empresa: ${shareItem.empresa}` : ''} elementIdToPrint="pdf-content" fileName={`Accidente_${shareItem?.victimaNombre || 'Reporte'}.pdf`} />
        
        <div className="absolute left-[0] opacity-[0.01] top-[-9999px] pointer-events-none">
            {(shareItem || printItem) && <AccidentPdfGenerator report={{ ...(shareItem || printItem), id: (shareItem || printItem).id || Date.now() }} isHeadless={true} />}
        </div>
        <div className="pt-24 sm:pt-28">
            <ModuleFormToolbar
      title={isEdit ? 'Editar Investigación' : 'Investigación de Accidente'}
      subtitle="Metodología Árbol de Causas"
      icon={<AlertTriangle />}
      onBack={isFormVisible ? () => {setIsFormVisible(false);} : undefined} />
      

            <main className="w-full max-w-[1000px] mx-auto px-4 sm:px-6 pb-8 pt-0">
                {/* Actualización Normativa */}
                <div className="mb-6 mt-2 p-4 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] border-l-4 border-l-[#F59E0B] flex gap-3 items-start">
                    <div className="flex-1">
                        <h4 className="m-0 mb-1 text-[var(--color-text)] text-xs font-mono font-bold uppercase tracking-wider">
                            Marco Normativo · Ley 24.557 · Res. SRT 475/06 · Res. SRT 503/14 · Res. SRT 7/2026
                        </h4>
                        <p className="m-0 text-[var(--color-text-muted)] text-xs leading-relaxed">
                            El análisis causal (Árbol de Causas + Ishikawa) y la recolección testimonial conforman respaldo técnico frente a Comisiones Médicas, ART y SRT.
                        </p>
                    </div>
                </div>

                {/* Stepper */}
                <div className="flex justify-between mb-6 relative">
                    <div className="absolute top-4 left-0 right-0 h-0.5 bg-[var(--color-border)] z-0" />
                    {SECTIONS.map((section, index) =>
          <div key={index} className="flex flex-col items-center z-10 gap-1.5 cursor-pointer" onClick={() => setCurrentStep(index)}>
                            <div
                              className="w-8 h-8 rounded-md font-mono flex items-center justify-center font-bold text-xs transition-colors border"
                              style={{
                                backgroundColor: currentStep > index ? '#16A34A' : currentStep === index ? '#F59E0B' : 'var(--color-surface)',
                                borderColor: currentStep > index ? '#16A34A' : currentStep === index ? '#F59E0B' : 'var(--color-border)',
                                color: currentStep > index ? '#ffffff' : currentStep === index ? '#0B0D10' : 'var(--color-text-muted)'
                              }}
                            >
                                {currentStep > index ? <CheckCircle2 size={15} /> : index + 1}
                            </div>
                            <span
                              className="text-[11px] text-center max-w-[84px] hidden sm:inline leading-tight"
                              style={{
                                fontWeight: currentStep === index ? 700 : 500,
                                color: currentStep === index ? '#F59E0B' : 'var(--color-text-muted)'
                              }}
                            >
                              {section}
                            </span>
                        </div>
          )}
                </div>

                {currentStep !== 5 && (
                <div className="flex-1 p-4 md:p-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg">
                    <ModuleFormSection title={SECTIONS[currentStep] || ''} icon={<FileText />}>
                        <div className="mb-4" />

                    {currentStep === 0 && (
                      <div className="space-y-6">
                        {/* 🚨 Banner de Cumplimiento Normativo Res. S.R.T. N° 475/2006 y Siniestralidad Res. 503/14 */}
                        {(() => {
                          const evalRes = evaluateAccidentInvestigationCompliance(formData);
                          const isGraveOrMortal = formData.gravedad === 'Grave' || formData.gravedad === 'Mortal';
                          return (
                            <div className="space-y-3">
                              {isGraveOrMortal && (
                                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 shadow-sm flex gap-3 items-start">
                                  <AlertTriangle size={22} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                                  <div>
                                    <h4 className="m-0 text-xs font-black text-rose-900 dark:text-rose-200 uppercase tracking-wider">
                                      🚨 NOTIFICACIÓN OBLIGATORIA INMEDIATA (Res. S.R.T. N° 475/2006)
                                    </h4>
                                    <p className="m-0 mt-1 text-xs font-medium text-rose-950 dark:text-rose-100 leading-relaxed">
                                      Accidente clasificado como <strong>{formData.gravedad.toUpperCase()}</strong>. Debe formalizarse la denuncia ante la Aseguradora de Riesgos del Trabajo (A.R.T.) dentro de las <strong>48 horas</strong> hábiles y remitirse informe circunstanciado a la S.R.T.
                                    </p>
                                  </div>
                                </div>
                              )}

                              {evalRes.alerts.length > 0 && !isGraveOrMortal && (
                                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex gap-2.5 items-start text-xs">
                                  <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                  <div className="text-amber-950 dark:text-amber-200">
                                    <span className="font-extrabold block mb-0.5">Control de Auditoría S.R.T.:</span>
                                    <ul className="m-0 pl-4 list-disc space-y-0.5 font-semibold">
                                      {evalRes.alerts.map((al, idx) => (
                                        <li key={idx}>{al}</li>
                                      ))}
                                    </ul>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* Plantillas Rápidas de Accidentes Frecuentes */}
                        <div className="bg-[var(--color-background)] p-4 rounded-lg border border-[var(--color-border)]">
                          <p className="m-0 mb-2.5 font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">
                            Carga Rápida de Siniestros Frecuentes (Plantillas Base):
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {ACCIDENT_PRESETS.map((preset) => (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setFormData((prev: any) => ({
                                    ...prev,
                                    ...preset
                                  }));
                                  toast.success(`Cargada plantilla: ${preset.label}`);
                                }}
                                style={{ boxShadow: 'none', margin: 0 }}
                                className="px-3 py-1.5 bg-[var(--color-surface)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] rounded-md text-xs font-semibold transition-colors cursor-pointer"
                              >
                                + {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Fecha del Suceso *</label>
                            <input type="date" value={formData.fecha} onChange={(e) => handleInputChange('fecha', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Hora Aprox. *</label>
                            <input type="time" value={formData.hora} onChange={(e) => handleInputChange('hora', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                          </div>
                          
                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Tipo de Suceso (Ley 24.557)</label>
                            <select
                              value={formData.tipoAccidente || 'accidente_trabajo'}
                              onChange={(e) => handleInputChange('tipoAccidente', e.target.value)}
                              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                            >
                              <option value="accidente_trabajo">Accidente de Trabajo (Típico / En Ocasión del Trabajo)</option>
                              <option value="in_itinere">Accidente In Itinere (Trayecto Casa-Trabajo)</option>
                              <option value="incidente_sin_lesion">Incidente sin Lesión / Cuasi-accidente (HIPPO)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Gravedad Estimada (Res. SRT 475/06) *</label>
                            <select value={formData.gravedad} onChange={(e) => handleInputChange('gravedad', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-bold">
                              <option value="Leve">Leve (Primeros auxilios / Sin baja médica ILT)</option>
                              <option value="Moderado">Moderado (Con baja médica corta &lt; 20 días)</option>
                              <option value="Grave">Grave (Internación &gt; 24hs, fracturas, secuelas)</option>
                              <option value="Mortal">Mortal (Fallecimiento en ocasión de trabajo)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Razón Social / Empresa *</label>
                            <input type="text" placeholder="Ej. Constructora del Plata SRL" value={formData.empresa} onChange={(e) => handleInputChange('empresa', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">C.U.I.T. Empresa</label>
                            <input type="text" placeholder="30-XXXXXXXX-X" value={formData.cuitEmpresa} onChange={(e) => handleInputChange('cuitEmpresa', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Ubicación / Sector / Obra *</label>
                            <input type="text" placeholder="Ej. Taller de Mantenimiento, Planta Zárate" value={formData.ubicacion} onChange={(e) => handleInputChange('ubicacion', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                          </div>
                        </div>

                        {/* 🏥 Registro ART y Denuncia de Siniestro (Res. SRT 1552/12) */}
                        <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                          <h4 className="m-0 text-xs font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                            🏥 Registro de ART y Denuncia de Siniestro (Ley 24.557 / Res. 1552/12)
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <div>
                              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Aseguradora ART</label>
                              <select
                                value={formData.artNombre}
                                onChange={(e) => handleInputChange('artNombre', e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                              >
                                <option value="">Seleccionar ART...</option>
                                <option value="Provincia ART">Provincia ART</option>
                                <option value="Experta ART">Experta ART</option>
                                <option value="La Segunda ART">La Segunda ART</option>
                                <option value="Galeno ART">Galeno ART</option>
                                <option value="Prevención ART">Prevención ART</option>
                                <option value="SMG ART">SMG ART</option>
                                <option value="Berkley ART">Berkley ART</option>
                                <option value="Otra / OSECAC">Otra / OSECAC</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">N° de Siniestro ART</label>
                              <input
                                type="text"
                                placeholder="Ej. SIN-88912"
                                value={formData.numeroSiniestro}
                                onChange={(e) => handleInputChange('numeroSiniestro', e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                              />
                            </div>

                            <div>
                              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">Centro Médico de Derivación</label>
                              <input
                                type="text"
                                placeholder="Ej. Sanatorio Central"
                                value={formData.centroMedico}
                                onChange={(e) => handleInputChange('centroMedico', e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Calculador de Índices de Siniestralidad SRT (Res. 503/14) */}
                        <div className="bg-[var(--color-background)] p-4 rounded-lg border border-[var(--color-border)] space-y-4">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <h4 className="m-0 font-mono text-[11px] font-bold text-[var(--color-text)] uppercase tracking-wider">
                              Calculador de Índices de Siniestralidad SRT (Res. 503/14)
                            </h4>
                            <span className="font-mono text-[10px] font-bold bg-[var(--color-surface)] text-[#F59E0B] border border-[var(--color-border)] px-2 py-0.5 rounded uppercase">
                              Estadística Anual
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                            <div>
                              <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1">Horas Hombre (HHT)</label>
                              <input
                                type="number"
                                value={formData.hhtTotal || '100000'}
                                onChange={(e) => handleInputChange('hhtTotal', e.target.value)}
                                className="w-full px-3 py-2 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                              />
                            </div>

                            <div>
                              <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1">Días ILT (Baja)</label>
                              <input
                                type="number"
                                value={formData.diasIltEstimados || '0'}
                                onChange={(e) => handleInputChange('diasIltEstimados', e.target.value)}
                                className="w-full px-3 py-2 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                              />
                            </div>

                            <div>
                              <label className="block font-mono text-[11px] font-bold text-[var(--color-text-muted)] uppercase mb-1">Dotación Expuesta</label>
                              <input
                                type="number"
                                value={formData.dotacionExpuesta || '25'}
                                onChange={(e) => handleInputChange('dotacionExpuesta', e.target.value)}
                                className="w-full px-3 py-2 rounded-md font-mono border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] font-semibold outline-none focus:border-[#F59E0B]"
                              />
                            </div>

                            <div className="bg-[var(--color-surface)] p-3 rounded-md border border-[var(--color-border)] flex flex-col justify-center text-xs">
                              {(() => {
                                const hht = parseFloat(formData.hhtTotal) || 100000;
                                const ilt = parseFloat(formData.diasIltEstimados) || 0;
                                const dot = parseFloat(formData.dotacionExpuesta) || 25;
                                const accCount = (formData.gravedad === 'Leve' && ilt === 0) ? 0 : 1;
                                const rates = calculateSiniestralityRates(accCount, ilt, hht, dot);
                                return (
                                  <div className="space-y-1 font-mono">
                                    <div className="flex justify-between">
                                      <span className="text-[var(--color-text-muted)] font-semibold">IF (Frecuencia):</span>
                                      <span className="font-bold text-[var(--color-text)]">{rates.indiceFrecuencia}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-[var(--color-text-muted)] font-semibold">IG (Gravedad):</span>
                                      <span className="font-bold text-[var(--color-text)]">{rates.indiceGravedad}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-[var(--color-text-muted)] font-semibold">II (Incidencia):</span>
                                      <span className="font-bold text-[#F59E0B]">{rates.indiceIncidencia} ‰</span>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {currentStep === 1 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Nombre del Accidentado *</label>
                          <input type="text" placeholder="Nombre completo" value={formData.victimaNombre} onChange={(e) => handleInputChange('victimaNombre', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">DNI / CUIL *</label>
                          <input type="text" placeholder="Sin guiones" value={formData.victimaDni} onChange={(e) => handleInputChange('victimaDni', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Puesto / Tarea *</label>
                          <input type="text" placeholder="Ej. Oficial Albañil" value={formData.victimaPuesto} onChange={(e) => handleInputChange('victimaPuesto', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Antigüedad en el puesto</label>
                          <input type="text" placeholder="Ej. 2 años" value={formData.victimaAntiguedad} onChange={(e) => handleInputChange('victimaAntiguedad', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Forma del Accidente (SRT / OIT)</label>
                          <select 
                            value={formData.formaAccidente || formData.mecanismoAccidente || ''} 
                            onChange={(e) => {
                              handleInputChange('formaAccidente', e.target.value);
                              handleInputChange('mecanismoAccidente', e.target.value);
                            }} 
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                          >
                            <option value="">Seleccionar forma según tabla SRT...</option>
                            {OFFICIAL_ACCIDENT_REGULATORY_CRITERIA.formasAccidenteSRT.map((fa, idx) => (
                              <option key={idx} value={fa}>{fa}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Agente Material Causante (SRT / OIT)</label>
                          <select 
                            value={formData.agenteMaterial || ''} 
                            onChange={(e) => handleInputChange('agenteMaterial', e.target.value)} 
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                          >
                            <option value="">Seleccionar agente material SRT...</option>
                            {OFFICIAL_ACCIDENT_REGULATORY_CRITERIA.agentesMaterialesSRT.map((am, idx) => (
                              <option key={idx} value={am}>{am}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Parte Anatómica Afectada (Normalizada SRT)</label>
                          <select 
                            value={formData.parteCuerpoEspecifica || formData.parteCuerpo || ''} 
                            onChange={(e) => {
                              handleInputChange('parteCuerpoEspecifica', e.target.value);
                              handleInputChange('parteCuerpo', e.target.value);
                            }} 
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                          >
                            <option value="">Seleccionar región corporal...</option>
                            {OFFICIAL_ACCIDENT_REGULATORY_CRITERIA.partesCuerpoSRT.map((ua, idx) => (
                              <option key={idx} value={ua}>{ua}</option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Naturaleza de la Lesión Clínica (SRT)</label>
                          <select 
                            value={formData.lesion || ''} 
                            onChange={(e) => handleInputChange('lesion', e.target.value)} 
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                          >
                            <option value="">Seleccionar naturaleza diagnóstica...</option>
                            {OFFICIAL_ACCIDENT_REGULATORY_CRITERIA.naturalezaLesionesSRT.map((nl, idx) => (
                              <option key={idx} value={nl}>{nl}</option>
                            ))}
                          </select>
                        </div>

                        {/* Verificaciones Médico-Laborales Legales */}
                        <div className="md:col-span-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-4">
                          <label className="flex items-center gap-3 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.aptoMedicoVigente !== false}
                              onChange={(e) => handleInputChange('aptoMedicoVigente', e.target.checked)}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                            />
                            <div>
                              <span className="block text-xs font-black text-slate-800 dark:text-slate-200">Apto Médico Ocupacional Vigente</span>
                              <span className="text-[11px] text-slate-500">Exámenes periódicos según Res. SRT 37/10</span>
                            </div>
                          </label>

                          <label className="flex items-center gap-3 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.capacitadoEnRiesgo !== false}
                              onChange={(e) => handleInputChange('capacitadoEnRiesgo', e.target.checked)}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                            />
                            <div>
                              <span className="block text-xs font-black text-slate-800 dark:text-slate-200">Capacitado en el Riesgo Específico</span>
                              <span className="text-[11px] text-slate-500">Constancia firmada de inducción / POE</span>
                            </div>
                          </label>
                        </div>
                      </div>
                    )}

                    {currentStep === 2 && (
                      <div className="flex flex-col gap-6">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Descripción detallada del Hecho (¿Qué pasó?)</label>
                          <div className="relative flex items-center w-full">
                            <textarea
                              className="w-full px-4 py-3 pr-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm min-h-[120px] resize-y"
                              placeholder="Relato detallado de cómo ocurrió el accidente, basado en los testimonios y evidencias iniciales..."
                              value={formData.descripcionHecho}
                              onChange={(e) => handleInputChange('descripcionHecho', e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={handleVoiceDictation}
                              className={`absolute right-3 bottom-3 p-2.5 rounded-lg border-none cursor-pointer transition-all ${
                                isListeningVoice 
                                  ? 'bg-red-500 text-white animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]' 
                                  : 'bg-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-200/50'
                              }`}
                              title="Dictar con Voz"
                            >
                              {isListeningVoice ? <MicOff size={16} /> : <Mic size={16} />}
                            </button>
                          </div>
                        </div>

                        {/* Factores Ambientales y del Entorno de Trabajo */}
                        <div className="p-4 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] space-y-3">
                          <h4 className="m-0 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--color-text)]">
                            Factores Contribuyentes del Entorno (Checklist de Seguridad)
                          </h4>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {[
                              { id: 'iluminacionDeficiente', emoji: '💡', label: 'Iluminación insuficiente o encandilamiento' },
                              { id: 'ordenLimpiezaDeficiente', emoji: '🧹', label: 'Orden y limpieza deficiente (Housekeeping)' },
                              { id: 'pisoResbaladizo', emoji: '💧', label: 'Piso húmedo, resbaladizo o irregular' },
                              { id: 'ruidoElevado', emoji: '🎧', label: 'Ruido ambiente elevado (dificultó comunicación)' },
                              { id: 'eppAusenteOInadecuado', emoji: '🛡️', label: 'EPP ausente, en mal estado o no utilizado' },
                              { id: 'ventilacionInsuficiente', emoji: '💨', label: 'Ventilación insuficiente o gases/polvos' },
                              { id: 'faltaGuardaProteccion', emoji: '⚙️', label: 'Ausencia o anulación de guardas / LOTO' }
                            ].map((item) => {
                              const isChecked = !!formData.condicionesAmbientales?.[item.id];
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setFormData((prev: any) => ({
                                      ...prev,
                                      condicionesAmbientales: {
                                        ...(prev.condicionesAmbientales || {}),
                                        [item.id]: !isChecked
                                      }
                                    }));
                                  }}
                                  style={{
                                    backgroundColor: isChecked ? 'rgba(245, 158, 11, 0.12)' : 'var(--color-surface)',
                                    borderColor: isChecked ? '#F59E0B' : 'var(--color-border)',
                                    color: 'var(--color-text)',
                                    boxShadow: 'none',
                                    margin: 0
                                  }}
                                  className="flex items-center gap-3 p-3 rounded-md border transition-colors cursor-pointer text-left"
                                >
                                  <div
                                    style={{
                                      backgroundColor: isChecked ? '#F59E0B' : 'var(--color-background)',
                                      borderColor: isChecked ? '#D97706' : 'var(--color-border)',
                                      color: isChecked ? '#0B0D10' : 'var(--color-text-muted)'
                                    }}
                                    className="w-6 h-6 rounded border flex items-center justify-center font-bold text-xs shrink-0"
                                  >
                                    {isChecked ? '✓' : item.emoji}
                                  </div>

                                  <span className="font-semibold text-xs leading-snug break-words">
                                    {item.label}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <AdjuntosSection
                          adjuntos={formData.fotos || []}
                          onAdd={(b64) => setFormData((prev: any) => ({ ...prev, fotos: [...(prev.fotos || []), b64] }))}
                          onRemove={(idx) => setFormData((prev: any) => ({ ...prev, fotos: (prev.fotos || []).filter((_: any, i: number) => i !== idx) }))}
                          accentColor="#F59E0B"
                        />

                            <div className="flex justify-between items-center mt-4 pb-3 border-b border-[var(--color-border)]">
                                <h3 className="text-sm m-0 font-mono uppercase tracking-wider text-[var(--color-text)] font-bold">Testigos del Hecho</h3>
                                <button
                                  type="button"
                                  style={{ boxShadow: 'none', margin: 0 }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] rounded-md text-xs font-semibold transition-colors cursor-pointer"
                                  onClick={() => addArrayItem('testigos', { nombre: '', declaracion: '' })}
                                >
                                    <UserPlus size={14} className="text-[#F59E0B]" /> Añadir Testigo
                                </button>
                            </div>

                            {formData.testigos.map((t: any, i: number) =>
            <div key={i} className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 relative">
                                    <div className="flex justify-between items-center mb-2">
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider m-0">Nombre del Testigo {i + 1}</label>
                                        {formData.testigos.length > 1 &&
                                            <button
                                                onClick={() => removeArrayItem('testigos', i)}
                                                className="flex items-center justify-center border-none p-2 rounded-lg cursor-pointer transition-colors shadow-sm hover:opacity-80"
                                                style={{ backgroundColor: '#fee2e2', color: '#ef4444' }}
                                                title="Eliminar Testigo">
                                                <Trash2 size={16} />
                                            </button>
                                        }
                                    </div>
                                    <input type="text" placeholder="Nombre completo o cargo" value={t.nombre} onChange={(e) => handleArrayChange('testigos', i, 'nombre', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm mb-4" />
                                    
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Declaración Breve</label>
                                    <textarea placeholder="Lo que presenció..." value={t.declaracion} onChange={(e) => handleArrayChange('testigos', i, 'declaracion', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm min-h-[80px] resize-y" />
                                </div>
            )}
                        </div>
          )}

                    {currentStep === 3 && (
                      <div className="flex flex-col gap-6">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                            El Problema / Incidente (Efecto Final)
                          </label>
                          <input
                            type="text"
                            placeholder="Ej. El trabajador sufrió un corte con la amoladora en mano derecha"
                            value={formData.problemaCentral}
                            onChange={(e) => handleInputChange('problemaCentral', e.target.value)}
                            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-bold"
                          />
                        </div>

                        <RootCauseAnalyzer
                          problemStatement={formData.problemaCentral || formData.descripcionHecho}
                          initialData={{
                            method: 'both',
                            whys: formData.porques || ['', '', '', '', ''],
                            ishikawa: formData.ishikawa || {
                              manpower: [],
                              methodology: [],
                              machinery: [],
                              materials: [],
                              measurement: [],
                              environment: []
                            },
                            rootCauseSummary: formData.causaRaizFinal || ''
                          }}
                          onChange={(rca) => {
                            setFormData((prev: any) => ({
                              ...prev,
                              porques: rca.whys,
                              ishikawa: rca.ishikawa,
                              causaRaizFinal: rca.rootCauseSummary
                            }));
                          }}
                        />
                        {/* Diagrama de Árbol de Causas (Metodología SRT) */}
                        <div className="mt-4 p-5 rounded-lg bg-[#0B0D10] text-[#F3F4F6] border border-[#232830]">
                          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                            <div className="flex items-center gap-2 text-[#F59E0B] font-mono font-bold text-xs uppercase tracking-wider">
                              <TreeDeciduous size={16} /> Diagrama de Árbol de Causas (Metodología SRT)
                            </div>
                            <span className="font-mono px-2 py-0.5 rounded text-[10px] font-bold bg-[#1A2029] text-[#F59E0B] border border-[#2D3440] uppercase">
                              Tiempo Real
                            </span>
                          </div>

                          <div className="flex flex-col items-center gap-2.5">
                            {/* Accident Node */}
                            <div className="w-full max-w-md p-3 rounded-md bg-red-950/40 border border-red-500/50 text-[#F3F4F6] text-center font-semibold text-xs">
                              <span className="block font-mono text-[10px] uppercase font-bold text-[#DC2626] mb-1">1. Hecho Principal / Efecto</span>
                              {formData.problemaCentral || 'Descripción del Accidente'}
                            </div>

                            {/* Flow Arrows & Intermediate Causes */}
                            {(formData.porques || []).filter((p: string) => p && p.trim()).map((pq: string, idx: number) => {
                              const cleanPorques = (formData.porques || []).filter((p: string) => p && p.trim());
                              const isLast = idx === cleanPorques.length - 1;
                              return (
                                <React.Fragment key={idx}>
                                  <div className="font-mono text-[#9CA3AF] font-bold text-[11px]">↓ por qué ↓</div>
                                  <div
                                    className="w-full max-w-md p-3 rounded-md border text-center font-semibold text-xs"
                                    style={{
                                      backgroundColor: isLast ? 'rgba(245, 158, 11, 0.14)' : '#11151B',
                                      borderColor: isLast ? '#F59E0B' : '#232830',
                                      color: '#F3F4F6'
                                    }}
                                  >
                                    <span className="block font-mono text-[10px] uppercase font-bold mb-1" style={{ color: isLast ? '#F59E0B' : '#9CA3AF' }}>
                                      {isLast ? 'Causa Raíz Sistémica' : `Causa Intermedia N° ${idx + 1}`}
                                    </span>
                                    {pq}
                                  </div>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {currentStep === 4 &&
          <div className="flex flex-col gap-6">
                            <p className="m-0 text-slate-500 dark:text-slate-400 text-[0.95rem]">
                                En base a la causa raíz detectada, defina el Plan de Acción Correctivo/Preventivo para asegurar que no vuelva a ocurrir.
                            </p>

                            {formData.medidas.map((m: any, i: number) =>
            <div key={i} className="bg-slate-50 dark:bg-slate-800/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 relative">
                                    {formData.medidas.length > 1 &&
              <button
                onClick={() => removeArrayItem('medidas', i)}
                className="absolute top-4 right-4 bg-red-500/10 text-red-500 border-none p-2 rounded-lg cursor-pointer hover:bg-red-500/20 transition-colors"
                title="Eliminar Medida">
                
                                            <Trash2 size={16} />
                                        </button>
              }
                                    
                                    <div className="mb-[1rem]">
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Acción Correctiva / Preventiva</label>
                                        <input type="text" placeholder="Ej. Instalar guardas fijas, dar capacitación" value={m.accion} onChange={(e) => handleArrayChange('medidas', i, 'accion', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Jerarquía de Control (SRT)</label>
                                            <select
                                                value={m.jerarquia || 'ingenieria'}
                                                onChange={(e) => handleArrayChange('medidas', i, 'jerarquia', e.target.value)}
                                                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm font-semibold"
                                            >
                                                <option value="eliminacion">1. Eliminación del Peligro</option>
                                                <option value="sustitucion">2. Sustitución</option>
                                                <option value="ingenieria">3. Controles de Ingeniería / Guardas</option>
                                                <option value="administrativo">4. Procedimiento / Administrativo</option>
                                                <option value="epp">5. EPP Certificado (Res. 299/11)</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Responsable</label>
                                            <input type="text" placeholder="Ej. Jefe de Mantenimiento" value={m.responsable} onChange={(e) => handleArrayChange('medidas', i, 'responsable', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Fecha Límite</label>
                                            <input type="date" value={m.fechaLimite} onChange={(e) => handleArrayChange('medidas', i, 'fechaLimite', e.target.value)} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none transition-all text-slate-900 dark:text-white text-sm" />
                                        </div>
                                    </div>
                                </div>
            )}

                            <div className="flex flex-col sm:flex-row gap-3 mt-2">
                                <button
                                  type="button"
                                  style={{ boxShadow: 'none', margin: 0 }}
                                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] hover:border-[#F59E0B] text-[var(--color-text)] cursor-pointer transition-colors"
                                  onClick={() => addArrayItem('medidas', { accion: '', jerarquia: 'ingenieria', responsable: '', fechaLimite: '' })}
                                >
                                    <Plus size={15} /> Añadir otra Medida
                                </button>
                                <button
                                  type="button"
                                  style={{ boxShadow: 'none', margin: 0 }}
                                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer transition-colors"
                                  onClick={() => {
                                    const validMedidas = (formData.medidas || []).filter((m: any) => m.accion && m.accion.trim());
                                    if (validMedidas.length === 0) {
                                        toast.error('Ingrese al menos una medida correctiva con descripción.');
                                        return;
                                    }
                                    const existingCapas = safeGetLocalStorage<any[]>('ehs_capa_db', []);
                                    const newCapas = validMedidas.map((m: any, idx: number) => ({
                                        id: `CAPA-ACC-${Date.now()}-${idx}`,
                                        createdAt: new Date().toISOString(),
                                        title: `[Accidente] ${m.accion}`,
                                        capaType: 'preventive',
                                        origin: 'Investigación de Accidente',
                                        description: `Medida preventiva por accidente de ${formData.victimaNombre || 'trabajador'} el ${formData.fecha || 'N/D'}. Empresa: ${formData.empresa || 'N/D'}.`,
                                        rootCause: (formData.porques || []).filter(Boolean).pop() || formData.problemaCentral || 'Investigación de Siniestro',
                                        actionPlan: m.accion,
                                        assignedTo: m.responsable || 'Seguridad e Higiene',
                                        targetDate: m.fechaLimite || '',
                                        priority: formData.gravedad === 'Mortal' || formData.gravedad === 'Grave' ? 'critical' : 'high',
                                        status: 'open'
                                    }));
                                    localStorage.setItem('ehs_capa_db', JSON.stringify([...newCapas, ...existingCapas]));
                                    toast.success(`${newCapas.length} acción(es) exportada(s) al Módulo CAPA`);
                                }}>
                                    <ShieldAlert size={15} /> Exportar Acciones al Módulo CAPA
                                </button>
                            </div>
                        </div>
          }
                    </ModuleFormSection>
                </div>
                )}

                {/* Navegación Inferior Responsive */}
                <div className="flex justify-center mt-6 gap-3 pb-6">
                    {currentStep > 0 && currentStep < 5 &&
                    <button
                      type="button"
                      className="px-4 py-2.5 border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] rounded-md font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      onClick={handlePrev}
                      style={{ boxShadow: 'none', margin: 0 }}
                    >
                        <ChevronLeft size={15} /> Atrás
                    </button>
                    }

                    {currentStep < SECTIONS.length - 1 &&
                    <button
                      type="button"
                      className="px-5 py-2.5 border-none rounded-md font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10]"
                      style={{ boxShadow: 'none', margin: 0 }}
                      onClick={handleNext}
                    >
                        Siguiente <ChevronRight size={15} />
                    </button>
                    }
                </div>

                {/* Firmas y Autorizaciones */}
                {currentStep === 5 && (
                <ModuleFormSection title="Firmas y Autorizaciones" icon={<Pencil />}>
                    <div className="no-print mb-8 p-6 bg-[rgba(30,_41,_59,_0.2)] border-[1px_solid_var(--glass-border)] rounded-[var(--radius-xl)] w-[100%] flex flex-col gap-[1.25rem] justify-center items-center">
                        <div className="text-[var(--color-text)] font-[800] text-[0.85rem] uppercase tracking-wider">INCLUIR FIRMAS EN EL DOCUMENTO:</div>
                        <div className="flex gap-[1rem] flex-wrap justify-center">
                            {[
              { id: 'operator', label: 'Accidentado / Testigo' },
              { id: 'professional', label: 'Profesional HYS' },
              { id: 'supervisor', label: 'Supervisor / Empleador' }].
              map((sig) => {
                const isChecked = showSignatures[sig.id as keyof typeof showSignatures];
                return (
                  <label
                    key={sig.id}
                    className="flex items-center gap-2 cursor-pointer select-none p-[0.55rem_1.1rem] rounded-[var(--radius-full)] font-[750] text-[0.8rem] transition-[all_0.2s_ease] whitespace-nowrap"
                    style={{


                      border: isChecked ? '1px solid var(--color-primary)' : '1px solid var(--color-border)',
                      background: isChecked ? 'rgba(var(--color-primary-rgb), 0.15)' : 'transparent',
                      color: isChecked ? 'var(--color-primary)' : 'var(--color-text-light)',



                      boxShadow: isChecked ? '0 0 10px rgba(var(--color-primary-rgb), 0.15)' : 'none'
                    }}>
                    
                                        <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => setShowSignatures((s: any) => ({ ...s, [sig.id]: e.target.checked }))} className="hidden" />

                    
                                        <div style={{



                      border: isChecked ? '2px solid var(--color-primary)' : '2px solid var(--color-text-light)',
                      background: isChecked ? 'var(--color-primary)' : 'transparent'




                    }} className="w-[16px] h-[16px] rounded-[4px] flex items-center justify-center transition-[all_0.2s_ease]">
                                            {isChecked && <CheckCircle2 size={12} color="white" />}
                                        </div>
                                        {sig.label}
                                    </label>);

              })}
                        </div>
                    </div>

                    <div className="mb-[2.5rem]">
                        <PdfSignatures
              data={{
                ...formData,
                professionalSignature: professional.signature,
                professionalName: professional.name,
                professionalLicense: professional.license,
                professionalStamp: professional.stamp
              }}
              box1={showSignatures.operator ? {
                title: 'ACCIDENTADO / TESTIGO',
                subtitle: 'Declaración y firma',
                signatureUrl: formData.operatorSignature || null,
                isProfessional: false
              } : null}
              box2={showSignatures.professional ? {
                title: 'PROFESIONAL H&S',
                subtitle: (professional.name || 'Profesional').toUpperCase(),
                signatureUrl: formData.professionalSignature || professional.signature || null,
                stampUrl: formData.professionalStamp || professional.stamp || null,
                isProfessional: true,
                license: professional.license
              } : null}
              box3={showSignatures.supervisor ? {
                title: 'SUPERVISOR / EMPLEADOR',
                subtitle: 'Validación del informe',
                signatureUrl: formData.supervisorSignature || formData.signature || null,
                isProfessional: false
              } : null} />
            
            <PdfBrandingFooter />
                    </div>

                    <div className="no-print mt-8 pt-8 border-t border-[var(--color-border)] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {showSignatures.operator &&
            <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                <SignatureCanvas
                onSave={(sig) => setFormData((prev: any) => ({ ...prev, operatorSignature: sig || '' }))}
                initialImage={formData.operatorSignature}
                title="Firma del Accidentado / Testigo" />
              
                            </div>
            }
                        
                        {showSignatures.professional &&
            <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                <SignatureCanvas
                onSave={(sig) => setFormData((prev: any) => ({ ...prev, professionalSignature: sig || '' }))}
                initialImage={formData.professionalSignature || professional.signature}
                title="Firma de Profesional Actuante" />
              
                            </div>
            }

                        {showSignatures.supervisor &&
            <div className="p-6 bg-slate-50/5 dark:bg-slate-900/10 border border-[var(--color-border)] rounded-2xl shadow-sm hover:shadow-md transition-all duration-300">
                                <SignatureCanvas
                onSave={(sig) => setFormData((prev: any) => ({ ...prev, supervisorSignature: sig || '', signature: sig || '' }))}
                initialImage={formData.supervisorSignature || formData.signature}
                title="Firma de Supervisor / Empleador" />
              
                            </div>
            }
                    </div>
                </ModuleFormSection>
                )}
            </main>

            {currentStep === 5 && (
            <div className="flex flex-wrap justify-center gap-2.5 mt-4 pb-10 w-full px-4">
                <button
                    type="button"
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="px-4 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    onClick={handlePrev}>
                    <ChevronLeft size={15} /> Atrás
                </button>
                <button
                    type="button"
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="px-4 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    onClick={() => setPreviewAccident(formData)}>
                    <Eye size={15} /> Previsualizar A4
                </button>
                <button
                    type="button"
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="px-4 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    onClick={() => requirePro(() => setShareItem(formData))}>
                    <Share2 size={15} /> Compartir
                </button>
                <button
                    type="button"
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="px-4 py-2.5 bg-[var(--color-surface)] hover:border-[#F59E0B] text-[var(--color-text)] border border-[var(--color-border)] rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    onClick={() => requirePro(() => handleDirectPrintAccident(formData))}>
                    <Printer size={15} /> Imprimir PDF
                </button>
                <button
                    type="button"
                    style={{ boxShadow: 'none', margin: 0 }}
                    className="px-5 py-2.5 bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none rounded-md text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    onClick={() => requirePro(handleSave)}>
                    <Save size={15} /> Guardar Investigación
                </button>
            </div>
            )}
            {renderCommonModals()}
        </div>
        </ModuleFormLayout>);

}