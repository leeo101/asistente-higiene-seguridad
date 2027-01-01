import React, { useEffect, useState } from 'react';
import DualPdfHeader from './DualPdfHeader';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';
import { safeGetLocalStorage } from '../utils/storageHelper';

const GENERIC_COMPANY_PLACEHOLDERS = new Set([
  'empresa local',
  'establecimiento / empresa local',
  'establecimiento industrial',
  'empresa / establecimiento',
  'establecimiento'
]);

const GENERIC_LOCATION_PLACEHOLDERS = new Set([
  'planta principal',
  'ubicación',
  'ubicacion',
  'sector / ubicación',
  'sector / ubicacion'
]);

export function formatArgDateTime(dateInput?: string | number | Date | null): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min} hs`;
}

export function computeCoherentPpeRiskLevel(
  ppeCompliancePct: number,
  hasFindings: boolean,
  manualRisk?: string
): 'Bajo' | 'Medio' | 'Alto' | 'Crítico' {
  const raw = String(manualRisk || '').trim().toLowerCase();
  if (ppeCompliancePct < 50) {
    return raw.includes('crít') || raw.includes('crit') || ppeCompliancePct === 0 ? 'Crítico' : 'Alto';
  }
  if (ppeCompliancePct < 100) {
    if (raw.includes('crít') || raw.includes('crit')) return 'Crítico';
    if (raw.includes('alt')) return 'Alto';
    return 'Medio';
  }
  if (hasFindings) {
    if (raw.includes('crít') || raw.includes('crit')) return 'Crítico';
    if (raw.includes('alt')) return 'Alto';
    return 'Medio';
  }
  return 'Bajo';
}

export function buildEppPdfFileName(data?: any): string {
  const isGeneral = data?.type === 'general_risks';
  const shortId = String(data?.id || Date.now()).slice(-6);
  const d = data?.date ? new Date(data.date) : new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const dateStr = `${dd}-${mm}-${yyyy}`;
  return isGeneral
    ? `Informe_Inspeccion_Ocular_${shortId}_${dateStr}.pdf`
    : `Acta_Verificacion_EPP_${shortId}_${dateStr}.pdf`;
}

const GENERIC_WORKER_PLACEHOLDERS = new Set([
  'responsable del sector',
  'responsable de sector',
  'operario auditado',
  'operario en puesto',
  'trabajador / operador'
]);

function stripGenericPlaceholder(value: string | undefined | null, blocked: Set<string>): string {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (blocked.has(clean.toLowerCase())) return '';
  return clean;
}

interface AiReportPdfGeneratorProps {
  data?: any;
  item?: any;
  showSignatures?: {
    operator?: boolean;
    supervisor?: boolean;
    professional?: boolean;
  };
}

function getDeadlineForSeverity(sevLower: string): string {
  if (sevLower.includes('crít') || sevLower.includes('crit')) return 'Inmediato (< 24 hs)';
  if (sevLower.includes('alt')) return 'Urgente (48–72 hs)';
  if (sevLower.includes('med')) return 'Corto plazo (7 días)';
  return 'Programado (15 días)';
}

function normalizeBoxPercent(box: number[]): { top: number; left: number; width: number; height: number } | null {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const [y1, x1, y2, x2] = box.map(Number);
  if ([y1, x1, y2, x2].some((v) => Number.isNaN(v))) return null;
  const maxVal = Math.max(y1, x1, y2, x2);
  const scale = maxVal > 100 ? 10 : maxVal <= 1 ? 0.01 : 1;
  const top = Math.max(0, Math.min(98, y1 / scale));
  const left = Math.max(0, Math.min(98, x1 / scale));
  const bottom = Math.max(top + 2, Math.min(100, y2 / scale));
  const right = Math.max(left + 2, Math.min(100, x2 / scale));
  return { top, left, width: right - left, height: bottom - top };
}

export default function AiReportPdfGenerator({
  data: propData,
  item: propItem,
  showSignatures = { operator: true, supervisor: true, professional: true }
}: AiReportPdfGeneratorProps): React.ReactElement | null {
  const data = propData || propItem;
  if (!data) return null;

  const profile = safeGetLocalStorage<any>('personalData', null);
  const signature = safeGetLocalStorage<any>('signatureStampData', null);
  const profName = profile?.fullName || profile?.name || data.professionalName || 'Servicio de Higiene y Seguridad';
  const profLicense = profile?.license || profile?.matricula || data.professionalLicense || '';

  const isGeneralRisks = data.type === 'general_risks';
  const cleanCompany = stripGenericPlaceholder(data.company, GENERIC_COMPANY_PLACEHOLDERS);
  const company = cleanCompany || '____________________________';
  const cleanLocation = stripGenericPlaceholder(data.location, GENERIC_LOCATION_PLACEHOLDERS);
  const location = cleanLocation || '____________________________';
  const cleanWorkerName = stripGenericPlaceholder(
    data.workerName || data.operator,
    GENERIC_WORKER_PLACEHOLDERS
  );
  const workerDisplay = cleanWorkerName || '____________________________';
  const taskDescription =
    data.taskDescription ||
    (isGeneralRisks
      ? 'Inspección ocular general de condiciones y medio ambiente de trabajo (CyMAT)'
      : 'Verificación en puesto de uso obligatorio de Elementos de Protección Personal');

  // Hidratación de imagen real: prioriza Base64 local -> prop -> cache local completo -> campos alternativos
  const fullCachedReport = data.id
    ? safeGetLocalStorage<any>(`ai_report_full_${data.id}`, null)
    : null;
  const rawImageSrc: string =
    data.localImage ||
    fullCachedReport?.localImage ||
    data.image ||
    data.photo ||
    data.imageUrl ||
    data.capturedImage ||
    fullCachedReport?.image ||
    fullCachedReport?.photo ||
    '';

  const [resolvedImageSrc, setResolvedImageSrc] = useState<string>(rawImageSrc);

  useEffect(() => {
    setResolvedImageSrc(rawImageSrc);
    if (!rawImageSrc || rawImageSrc.startsWith('data:') || !rawImageSrc.startsWith('http')) {
      return;
    }
    let cancelled = false;
    fetch(rawImageSrc, { mode: 'cors' })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!cancelled && typeof reader.result === 'string') {
            setResolvedImageSrc(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        // Fallback via Image + canvas si CORS permite anonymous
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (cancelled) return;
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
              if (dataUrl && dataUrl.startsWith('data:image')) {
                setResolvedImageSrc(dataUrl);
              }
            }
          } catch {
            // Si CORS bloquea canvas, conservamos la URL directa en <img>
          }
        };
        img.src = rawImageSrc;
      });
    return () => {
      cancelled = true;
    };
  }, [rawImageSrc]);
  const formattedDate = formatArgDateTime(data.date);

  const detections: any[] = Array.isArray(data.analysis?.detections) ? data.analysis.detections : [];
  const foundRisks: string[] = Array.isArray(data.analysis?.foundRisks) ? data.analysis.foundRisks : [];

  const ppeItems = [
    {
      code: 'EPP-01',
      label: 'Casco de Seguridad Industrial',
      norm: 'IRAM 3620 / ANSI Z89.1',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11',
      pass: Boolean(data.analysis?.helmetUsed),
      required: true,
      actionOk: 'Uso correcto verificado en escena.',
      actionFail: 'Proveer y exigir colocación inmediata de casco industrial/dieléctrico con barbijo según tarea.'
    },
    {
      code: 'EPP-02',
      label: 'Calzado de Seguridad con Puntera',
      norm: 'IRAM 3610 / ISO 20345',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11',
      pass: Boolean(data.analysis?.shoesUsed),
      required: true,
      actionOk: 'Calzado de protección detectado correctamente.',
      actionFail: 'Exigir calzado de seguridad certificado con puntera de protección y suela antideslizante.'
    },
    {
      code: 'EPP-03',
      label: 'Guantes de Protección Laboral',
      norm: 'IRAM 3607 / EN 388',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11',
      pass: Boolean(data.analysis?.glovesUsed),
      required: true,
      actionOk: 'Protección de extremidades superiores verificada.',
      actionFail: 'Suministrar guantes acordes al riesgo mecánico, químico o eléctrico del puesto.'
    },
    {
      code: 'EPP-04',
      label: 'Ropa de Trabajo / Chaleco Alta Visibilidad',
      norm: 'IRAM 3859 / EN ISO 20471',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11',
      pass: Boolean(data.analysis?.clothingUsed),
      required: true,
      actionOk: 'Indumentaria laboral y/o reflectiva verificada.',
      actionFail: 'Exigir ropa de trabajo reglamentaria y chaleco reflectivo en zonas de circulación.'
    },
    {
      code: 'EPP-05',
      label: 'Protección Ocular y/o Facial',
      norm: 'IRAM 3630 / ANSI Z87.1',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11 · Res. SIyC 18/25',
      pass:
        data.analysis?.glassesUsed !== undefined
          ? Boolean(data.analysis.glassesUsed)
          : Boolean(data.analysis?.ppeComplete),
      required: false,
      actionOk: 'Conforme / Sin proyección activa sin protección.',
      actionFail: 'Verificar uso obligatorio de gafas de seguridad ante proyección de partículas o salpicaduras.'
    },
    {
      code: 'EPP-06',
      label: 'Protección Auditiva / Respiratoria (según puesto)',
      norm: 'IRAM 4126 / IRAM 3648',
      legal: 'Dec. 351/79 Cap. 19 · Res. SRT 299/11',
      pass:
        data.analysis?.hearingUsed !== undefined
          ? Boolean(data.analysis.hearingUsed)
          : Boolean(data.analysis?.ppeComplete),
      required: false,
      actionOk: 'Conforme a condiciones observadas.',
      actionFail: 'Controlar uso de protector auditivo (>85 dBA) o semimáscara si existe material particulado.'
    }
  ];

  const corePpeChecked = ppeItems.filter((i) => i.required);
  const corePpePassed = corePpeChecked.filter((i) => i.pass).length;
  const ppeCompliancePct = Math.round((corePpePassed / corePpeChecked.length) * 100);
  const totalFindings = detections.length || foundRisks.length;
  const generalCompliancePct = totalFindings === 0 ? 100 : Math.max(15, 100 - totalFindings * 20);
  const scorePct = isGeneralRisks ? generalCompliancePct : ppeCompliancePct;
  const scoreBarColor = scorePct >= 85 ? '#16a34a' : scorePct >= 50 ? '#d97706' : '#dc2626';

  const isCompliant = isGeneralRisks
    ? detections.length === 0 && foundRisks.length === 0
    : corePpePassed === corePpeChecked.length;

  const coherentRisk = isGeneralRisks
    ? (
        data.analysis?.riskLevel ||
        (totalFindings > 0 ? 'Alto' : 'Bajo')
      ).toString()
    : computeCoherentPpeRiskLevel(ppeCompliancePct, foundRisks.length > 0, data.analysis?.riskLevel);

  const riskLower = coherentRisk.toLowerCase();

  const riskBadgeStyle =
    riskLower.includes('crít') || riskLower.includes('crit')
      ? { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca', solid: '#dc2626', label: 'ALTO / CRÍTICO' }
      : riskLower.includes('alt')
      ? { bg: '#fff7ed', text: '#c2410c', border: '#fed7aa', solid: '#ea580c', label: 'ALTO / CRÍTICO' }
      : riskLower.includes('med')
      ? { bg: '#fefce8', text: '#a16207', border: '#fde047', solid: '#ca8a04', label: 'MEDIO / MODERADO' }
      : { bg: '#f0fdf4', text: '#15803d', border: '#bbf7d0', solid: '#16a34a', label: 'BAJO / CONTROLADO' };

  const annotatedBoxes = detections
    .map((det: any, idx: number) => ({
      index: idx + 1,
      label: det.label || `Hallazgo #${idx + 1}`,
      coords: normalizeBoxPercent(det.box_2d || det.box)
    }))
    .filter((b) => b.coords !== null);

  const applicableLegislation: string[] =
    Array.isArray(data.analysis?.applicableLegislation) && data.analysis.applicableLegislation.length > 0
      ? data.analysis.applicableLegislation
      : isGeneralRisks
      ? [
          'Ley Nacional Nº 19.587 de Higiene y Seguridad en el Trabajo (Arts. 4, 8 y 9)',
          'Decreto Reglamentario Nº 351/79 (Anexo I — Condiciones de Higiene y Seguridad)',
          'Resolución SRT Nº 905/15 (Funciones del Servicio de Higiene y Seguridad)',
          'Norma ISO 45001:2018 (Sistema de Gestión de Seguridad y Salud en el Trabajo)'
        ]
      : [
          'Ley Nacional Nº 19.587 de Higiene y Seguridad en el Trabajo (Arts. 8 inc. c y 10 inc. a)',
          'Decreto Nº 351/79 — Capítulo 19 (Equipos y Elementos de Protección Personal, Arts. 188 a 203)',
          'Resolución SRT Nº 299/11 (Provisión de EPP Certificados y Registro)',
          'Resolución SIyC Nº 18/25 (Reglamento Técnico de Elementos de Protección Personal)'
        ];

  const immediateActionText =
    data.analysis?.immediateAction ||
    (isGeneralRisks
      ? totalFindings > 0
        ? 'Delimitar el sector afectado, implementar las medidas correctivas detalladas en la matriz de hallazgos y verificar condiciones seguras antes de reanudar tareas.'
        : 'Mantener las condiciones de orden, limpieza y señalización preventiva observadas en el sector.'
      : isCompliant
      ? 'Mantener el uso permanente de los Elementos de Protección Personal (EPP) durante toda la jornada y registrar entrega en planilla Res. SRT 299/11.'
      : 'Suspender momentáneamente la tarea del operario hasta completar la colocación de la totalidad de los EPP obligatorios certificados (Res. SRT 299/11).');

  const generalAssessmentText =
    data.analysis?.generalAssessment ||
    (isGeneralRisks
      ? totalFindings > 0
        ? `La inspección ocular identificó ${totalFindings} desvío(s) / condición(es) insegura(s) en el sector relevado que requieren intervención preventiva bajo el marco de la Ley 19.587 y Dec. 351/79.`
        : 'Inspección ocular sin detección de condiciones inseguras críticas evidentes en el sector relevado.'
      : isCompliant
      ? `Verificación positiva de Elementos de Protección Personal (EPP). Se constata un cumplimiento del ${ppeCompliancePct}% sobre los equipos primarios exigidos para el puesto.`
      : `Se detecta incumplimiento parcial o falta de Elementos de Protección Personal obligatorios (${corePpePassed}/${corePpeChecked.length} elementos básicos verificados). Requiere regularización inmediata antes de continuar la exposición al riesgo.`);

  return (
    <div
      id="pdf-content"
      className="card report-print pdf-container print-area ai-camera-pdf-root bg-white text-slate-900 box-border"
      style={{
        width: '100%',
        maxWidth: '210mm',
        margin: '0 auto',
        padding: '5mm 8mm',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        fontFamily: "'Inter', 'Segoe UI', Arial, sans-serif",
        boxShadow: 'none',
        border: 'none'
      }}
    >
      <style type="text/css">{`
        .ai-table-scroll {
          width: 100%;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
        }
        @media screen and (max-width: 640px) {
          .ai-camera-pdf-root {
            padding: 12px !important;
          }
          .ai-camera-pdf-root .ai-evidence-grid {
            grid-template-columns: 1fr !important;
            gap: 10px !important;
            padding: 8px !important;
          }
          .ai-camera-pdf-root .ai-photo-box {
            min-height: 0 !important;
          }
          .ai-camera-pdf-root .ai-meta-table,
          .ai-camera-pdf-root .ai-meta-table tbody {
            display: block !important;
            width: 100% !important;
          }
          .ai-camera-pdf-root .ai-meta-table tr {
            display: grid !important;
            grid-template-columns: 38% 62% !important;
            width: 100% !important;
          }
          .ai-camera-pdf-root .ai-meta-table td {
            width: auto !important;
            display: block !important;
            word-break: break-word !important;
            overflow-wrap: anywhere !important;
          }
          .ai-camera-pdf-root .ai-matrix-table {
            min-width: 540px !important;
          }
          .ai-camera-pdf-root .ai-leg-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
      <style type="text/css" media="print">{`
        @page { size: A4 portrait; margin: 0; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        #pdf-content.pdf-container.print-area.ai-camera-pdf-root {
          width: 100% !important;
          max-width: 210mm !important;
          margin: 0 auto !important;
          padding: 8mm 10mm !important;
          box-sizing: border-box !important;
        }
        .ai-camera-pdf-root, .ai-camera-pdf-root * {
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          box-sizing: border-box !important;
        }
        .ai-camera-pdf-root table {
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          table-layout: fixed !important;
          border-collapse: collapse !important;
        }
        .ai-camera-pdf-root th,
        .ai-camera-pdf-root td {
          word-wrap: break-word !important;
          overflow-wrap: break-word !important;
          word-break: break-word !important;
          white-space: normal !important;
        }
        .no-break, .pdf-signatures-wrapper, .pdf-brand-container {
          page-break-inside: avoid !important;
          break-inside: avoid !important;
        }
      `}</style>

      {/* 1. ENCABEZADO INSTITUCIONAL */}
      <DualPdfHeader
        title={
          isGeneralRisks
            ? 'INFORME TÉCNICO DE INSPECCIÓN OCULAR Y RELEVAMIENTO DE RIESGOS'
            : 'ACTA E INFORME TÉCNICO DE VERIFICACIÓN DE EPP'
        }
        subtitle={
          isGeneralRisks
            ? 'RELEVAMIENTO DE CONDICIONES Y MEDIO AMBIENTE DE TRABAJO (CYMAT) · LEY 19.587 · DEC. 351/79'
            : 'LEY 19.587 · DEC. 351/79 CAP. 19 · RES. SRT 299/11 · RES. SIyC 18/25'
        }
        establishmentName={cleanCompany || undefined}
        showClientLogo={Boolean(cleanCompany)}
        className="mb-1"
      />

      {/* 2. DICTAMEN EJECUTIVO, KPI Y BARRA DE CUMPLIMIENTO */}
      <div
        className="no-break"
        style={{
          padding: '7px 11px',
          marginBottom: '6px',
          borderRadius: '6px',
          backgroundColor: isCompliant ? '#f0fdf4' : '#fef2f2',
          border: `1.5px solid ${isCompliant ? '#86efac' : '#fca5a5'}`,
          borderLeft: `5px solid ${isCompliant ? '#16a34a' : '#dc2626'}`,
          pageBreakInside: 'avoid',
          breakInside: 'avoid'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px'
          }}
        >
          <div style={{ flex: '1 1 250px' }}>
            <div
              style={{
                fontSize: '0.56rem',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: isCompliant ? '#15803d' : '#b91c1c',
                marginBottom: '1px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                flexWrap: 'wrap'
              }}
            >
              <span>DICTAMEN TÉCNICO DE INSPECCIÓN OCULAR · ACTA #{String(data.id || Date.now()).slice(-6)}</span>
            </div>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 900,
                color: isCompliant ? '#14532d' : '#7f1d1d',
                letterSpacing: '-0.01em',
                lineHeight: 1.2
              }}
            >
              {isGeneralRisks
                ? isCompliant
                  ? 'ENTORNO OPERATIVO CONFORME — SIN DESVÍOS CRÍTICOS EVIDENTES'
                  : `CONDICIÓN INSEGURA DETECTADA (${totalFindings} HALLAZGO/S)`
                : isCompliant
                ? 'CUMPLIMIENTO DE EPP CONFORME A NORMATIVA VIGENTE'
                : 'INCUMPLIMIENTO DE EPP — REQUIERE REGULARIZACIÓN INMEDIATA'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <div
              style={{
                padding: '3.5px 8px',
                borderRadius: '5px',
                backgroundColor: '#ffffff',
                border: `1px solid ${riskBadgeStyle.border}`,
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '0.5rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                Nivel de Riesgo
              </div>
              <div style={{ fontSize: '0.68rem', fontWeight: 900, color: riskBadgeStyle.text }}>
                {riskBadgeStyle.label}
              </div>
            </div>

            <div
              style={{
                padding: '3.5px 8px',
                borderRadius: '5px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                textAlign: 'center'
              }}
            >
              <div style={{ fontSize: '0.5rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                {isGeneralRisks ? 'Desvíos Detectados' : 'Índice EPP'}
              </div>
              <div style={{ fontSize: '0.68rem', fontWeight: 900, color: '#0f172a' }}>
                {isGeneralRisks
                  ? `${totalFindings} Hallazgos`
                  : `${ppeCompliancePct}% (${corePpePassed}/${corePpeChecked.length})`}
              </div>
            </div>
          </div>
        </div>

        {/* Barra visual de cumplimiento */}
        <div style={{ marginTop: '5px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.54rem',
              fontWeight: 800,
              color: '#475569',
              marginBottom: '2px'
            }}
          >
            <span>ÍNDICE DE CONFORMIDAD DEL RELEVAMIENTO</span>
            <span style={{ color: scoreBarColor }}>{scorePct}%</span>
          </div>
          <div style={{ width: '100%', height: '5px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ width: `${scorePct}%`, height: '100%', backgroundColor: scoreBarColor, borderRadius: '999px' }} />
          </div>
        </div>
      </div>

      {/* 3. SECCIÓN I: DATOS TÉCNICOS DEL RELEVAMIENTO */}
      <div className="no-break" style={{ marginBottom: '6px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '0.62rem',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            borderTopLeftRadius: '5px',
            borderTopRightRadius: '5px'
          }}
        >
          I. IDENTIFICACIÓN DEL ESTABLECIMIENTO Y DATOS DEL RELEVAMIENTO
        </div>
        <table className="ai-meta-table" style={{ width: '100%', minWidth: 0, maxWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '0.65rem', border: '1px solid #cbd5e1' }}>
          <tbody>
            <tr>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569', width: '18%' }}>
                EMPRESA / CLIENTE:
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0f172a', width: '32%' }}>
                {company}
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569', width: '18%' }}>
                FECHA Y HORA:
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a', width: '32%' }}>
                {formattedDate}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                SECTOR / UBICACIÓN:
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {location}
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                {isGeneralRisks ? 'RESPONSABLE SECTOR:' : 'OPERARIO AUDITADO:'}
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {workerDisplay}
              </td>
            </tr>
            <tr>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                ALCANCE / TAREA:
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', color: '#1e293b' }}>
                {taskDescription}
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', fontWeight: 800, color: '#475569' }}>
                PROFESIONAL ACTUANTE:
              </td>
              <td style={{ padding: '3.5px 6px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                {profName} {profLicense ? `(Mat. ${profLicense})` : ''}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* 4. SECCIÓN II: EVIDENCIA FOTOGRÁFICA Y DIAGNÓSTICO TÉCNICO */}
      <div className="no-break" style={{ marginBottom: '6px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '0.62rem',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            borderTopLeftRadius: '5px',
            borderTopRightRadius: '5px'
          }}
        >
          II. EVIDENCIA FOTOGRÁFICA Y DIAGNÓSTICO TÉCNICO
        </div>

        <div
          className="ai-evidence-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: '220px 1fr',
            gap: '10px',
            padding: '7px',
            border: '1px solid #cbd5e1',
            borderTop: 'none',
            backgroundColor: '#ffffff'
          }}
        >
          {/* Fotografía con overlays numerados si existen box_2d */}
          <div
            className="ai-photo-box"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#f8fafc',
              borderRadius: '5px',
              overflow: 'hidden',
              border: '1px solid #cbd5e1',
              minHeight: '105px'
            }}
          >
            <div style={{ position: 'relative', width: '100%', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f9' }}>
              {resolvedImageSrc ? (
                <div style={{ position: 'relative', display: 'inline-block', width: '100%' }}>
                  <img
                    src={resolvedImageSrc}
                    alt="Evidencia fotográfica del relevamiento"
                    style={{
                      maxHeight: '132px',
                      width: '100%',
                      objectFit: 'contain',
                      display: 'block'
                    }}
                  />
                  {annotatedBoxes.map((b) => (
                    <div
                      key={b.index}
                      style={{
                        position: 'absolute',
                        top: `${b.coords!.top}%`,
                        left: `${b.coords!.left}%`,
                        width: `${b.coords!.width}%`,
                        height: `${b.coords!.height}%`,
                        border: '2px solid #dc2626',
                        borderRadius: '3px',
                        boxSizing: 'border-box',
                        pointerEvents: 'none'
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: '-1px',
                          left: '-1px',
                          backgroundColor: '#dc2626',
                          color: '#ffffff',
                          fontSize: '0.5rem',
                          fontWeight: 900,
                          padding: '1px 3.5px',
                          lineHeight: 1.1,
                          borderBottomRightRadius: '3px'
                        }}
                      >
                        #{b.index}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '14px', color: '#64748b', fontSize: '0.64rem', textAlign: 'center' }}>
                  Sin fotografía adjunta en este registro
                </div>
              )}
            </div>
            <div
              style={{
                width: '100%',
                backgroundColor: '#e2e8f0',
                color: '#1e293b',
                fontSize: '0.52rem',
                fontWeight: 800,
                padding: '3px 5px',
                textAlign: 'center',
                borderTop: '1px solid #cbd5e1'
              }}
            >
              EVIDENCIA FOTOGRÁFICA
              {resolvedImageSrc && annotatedBoxes.length > 0
                ? ` · ${annotatedBoxes.length} ${annotatedBoxes.length === 1 ? 'ZONA MARCADA' : 'ZONAS MARCADAS'}`
                : ''}
              {' · '}
              {formattedDate}
            </div>
          </div>

          {/* Diagnóstico y Acción Inmediata */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '6px' }}>
            <div
              style={{
                padding: '6px 8px',
                borderRadius: '5px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0'
              }}
            >
              <div style={{ fontSize: '0.58rem', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', marginBottom: '2px' }}>
                DIAGNÓSTICO TÉCNICO
              </div>
              <p style={{ margin: 0, fontSize: '0.67rem', color: '#1e293b', lineHeight: 1.35 }}>
                {generalAssessmentText}
              </p>
            </div>

            <div
              style={{
                padding: '6px 8px',
                borderRadius: '5px',
                backgroundColor: isCompliant ? '#f0fdf4' : '#fff1f2',
                border: `1px solid ${isCompliant ? '#bbf7d0' : '#fecdd3'}`,
                borderLeft: `4px solid ${isCompliant ? '#16a34a' : '#e11d48'}`
              }}
            >
              <div
                style={{
                  fontSize: '0.58rem',
                  fontWeight: 900,
                  color: isCompliant ? '#166534' : '#be123c',
                  textTransform: 'uppercase',
                  marginBottom: '2px'
                }}
              >
                {isCompliant
                  ? 'MEDIDA DE MANTENIMIENTO PREVENTIVO'
                  : 'ACCIÓN CORRECTIVA INMEDIATA (PLAZO: INMEDIATO / < 24 HS)'}
              </div>
              <p style={{ margin: 0, fontSize: '0.67rem', fontWeight: 700, color: isCompliant ? '#14532d' : '#881337', lineHeight: 1.32 }}>
                {immediateActionText}
              </p>
            </div>

            {(data.notes || data.observations) && (
              <div
                style={{
                  padding: '5px 8px',
                  borderRadius: '5px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a'
                }}
              >
                <div style={{ fontSize: '0.56rem', fontWeight: 900, color: '#92400e', textTransform: 'uppercase', marginBottom: '1px' }}>
                  OBSERVACIONES DEL PROFESIONAL ACTUANTE
                </div>
                <p style={{ margin: 0, fontSize: '0.65rem', color: '#78350f', lineHeight: 1.3 }}>
                  {data.notes || data.observations}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. SECCIÓN III: MATRIZ TÉCNICA DE EVALUACIÓN (EPP O RIESGOS GENERALES) */}
      <div className="no-break" style={{ marginBottom: '6px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '0.62rem',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            borderTopLeftRadius: '5px',
            borderTopRightRadius: '5px'
          }}
        >
          {isGeneralRisks
            ? 'III. MATRIZ DE PELIGROS, CONDICIONES INSEGURAS Y MEDIDAS CORRECTIVAS'
            : 'III. MATRIZ DE VERIFICACIÓN NORMATIVA DE ELEMENTOS DE PROTECCIÓN PERSONAL (RES. SRT 299/11)'}
        </div>

        <div className="ai-table-scroll">
        {!isGeneralRisks ? (
          <table className="ai-matrix-table" style={{ width: '100%', minWidth: 0, maxWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '0.63rem', border: '1px solid #cbd5e1' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9', color: '#1e293b', textAlign: 'left' }}>
                <th style={{ padding: '3.5px 5px', border: '1px solid #cbd5e1', width: '9%', fontWeight: 900 }}>CÓD.</th>
                <th style={{ padding: '3.5px 5px', border: '1px solid #cbd5e1', width: '25%', fontWeight: 900 }}>ELEMENTO DE PROTECCIÓN (EPP)</th>
                <th style={{ padding: '3.5px 5px', border: '1px solid #cbd5e1', width: '18%', fontWeight: 900 }}>CERTIFICACIÓN / IRAM</th>
                <th style={{ padding: '3.5px 5px', border: '1px solid #cbd5e1', width: '14%', fontWeight: 900, textAlign: 'center' }}>ESTADO</th>
                <th style={{ padding: '3.5px 5px', border: '1px solid #cbd5e1', width: '34%', fontWeight: 900 }}>PRESCRIPCIÓN TÉCNICA / ACCIÓN</th>
              </tr>
            </thead>
            <tbody>
              {ppeItems.map((item, idx) => (
                <tr key={item.code} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                  <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#475569' }}>
                    {item.code}
                  </td>
                  <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0f172a', lineHeight: 1.2 }}>
                    {item.label}
                    <div style={{ fontSize: '0.53rem', fontWeight: 600, color: '#64748b' }}>{item.legal}</div>
                  </td>
                  <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#334155' }}>
                    {item.norm}
                  </td>
                  <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '1.5px 6px',
                        borderRadius: '999px',
                        fontSize: '0.56rem',
                        fontWeight: 900,
                        backgroundColor: item.pass ? '#dcfce7' : item.required ? '#fee2e2' : '#fef3c7',
                        color: item.pass ? '#166534' : item.required ? '#991b1b' : '#92400e',
                        border: `1px solid ${item.pass ? '#86efac' : item.required ? '#fca5a5' : '#fde68a'}`
                      }}
                    >
                      {item.pass ? 'CUMPLE' : item.required ? 'FALTA EPP' : 'VERIFICAR'}
                    </span>
                  </td>
                  <td style={{ padding: '3px 5px', border: '1px solid #cbd5e1', color: '#1e293b', lineHeight: 1.25 }}>
                    {item.pass ? item.actionOk : item.actionFail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="ai-matrix-table" style={{ width: '100%', minWidth: 0, maxWidth: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '0.67rem', border: '1px solid #cbd5e1' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9', color: '#1e293b', textAlign: 'left' }}>
                <th style={{ padding: '5px 6px', border: '1px solid #cbd5e1', width: '6%', textAlign: 'center', fontWeight: 900 }}>N°</th>
                <th style={{ padding: '5px 7px', border: '1px solid #cbd5e1', width: '25%', fontWeight: 900 }}>PELIGRO / DESVÍO DETECTADO</th>
                <th style={{ padding: '5px 6px', border: '1px solid #cbd5e1', width: '12%', textAlign: 'center', fontWeight: 900 }}>SEVERIDAD</th>
                <th style={{ padding: '5px 6px', border: '1px solid #cbd5e1', width: '15%', textAlign: 'center', fontWeight: 900 }}>PLAZO SUGERIDO</th>
                <th style={{ padding: '5px 7px', border: '1px solid #cbd5e1', width: '42%', fontWeight: 900 }}>MEDIDA CORRECTIVA / PREVENTIVA</th>
              </tr>
            </thead>
            <tbody>
              {detections.length > 0 ? (
                detections.map((det: any, i: number) => {
                  const sev = (det.severity || 'Alto').toString();
                  const sevLower = sev.toLowerCase();
                  const sevColor =
                    sevLower.includes('crít') || sevLower.includes('crit')
                      ? { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' }
                      : sevLower.includes('alt')
                      ? { bg: '#ffedd5', text: '#9a3412', border: '#fdba74' }
                      : sevLower.includes('med')
                      ? { bg: '#fef9c3', text: '#854d0e', border: '#fde047' }
                      : { bg: '#dcfce7', text: '#166534', border: '#86efac' };

                  return (
                    <tr key={i} style={{ backgroundColor: i % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                      <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 900, color: '#dc2626' }}>
                        #{i + 1}
                      </td>
                      <td style={{ padding: '5px 7px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0f172a' }}>
                        {det.label || 'Condición insegura detectada'}
                      </td>
                      <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            fontSize: '0.58rem',
                            fontWeight: 900,
                            textTransform: 'uppercase',
                            backgroundColor: sevColor.bg,
                            color: sevColor.text,
                            border: `1px solid ${sevColor.border}`
                          }}
                        >
                          {sev}
                        </span>
                      </td>
                      <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700, color: '#334155', fontSize: '0.62rem' }}>
                        {getDeadlineForSeverity(sevLower)}
                      </td>
                      <td style={{ padding: '5px 7px', border: '1px solid #cbd5e1', color: '#1e293b', lineHeight: 1.35 }}>
                        {det.recommendation || 'Implementar control de ingeniería/administrativo y señalizar el área conforme Ley 19.587 / Dec. 351/79.'}
                      </td>
                    </tr>
                  );
                })
              ) : foundRisks.length > 0 ? (
                foundRisks.map((riskText: string, i: number) => (
                  <tr key={i} style={{ backgroundColor: i % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 900, color: '#dc2626' }}>
                      #{i + 1}
                    </td>
                    <td style={{ padding: '5px 7px', border: '1px solid #cbd5e1', fontWeight: 800, color: '#0f172a' }}>
                      {riskText}
                    </td>
                    <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 800, color: '#c2410c' }}>
                      ALTO / MEDIO
                    </td>
                    <td style={{ padding: '5px 6px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 700, color: '#334155', fontSize: '0.62rem' }}>
                      Urgente (48–72 hs)
                    </td>
                    <td style={{ padding: '5px 7px', border: '1px solid #cbd5e1', color: '#1e293b' }}>
                      Regularizar condición observada y verificar cumplimiento conforme Decreto 351/79.
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ padding: '10px', border: '1px solid #cbd5e1', textAlign: 'center', color: '#15803d', fontWeight: 700 }}>
                    ✓ No se registraron desvíos ni condiciones inseguras críticas en la escena relevada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        </div>

        {/* Riesgos adicionales en modo EPP si existen */}
        {!isGeneralRisks && (foundRisks.length > 0 || detections.some((d: any) => d.recommendation)) && (
          <div
            style={{
              padding: '4.5px 8px',
              border: '1px solid #cbd5e1',
              borderTop: 'none',
              backgroundColor: '#fffbeb',
              fontSize: '0.6rem'
            }}
          >
            <div style={{ fontWeight: 900, color: '#92400e', textTransform: 'uppercase', marginBottom: '2px' }}>
              HALLAZGOS ADICIONALES Y RECOMENDACIONES ESPECÍFICAS EN ESCENA:
            </div>
            <ul style={{ margin: 0, paddingLeft: '14px', color: '#78350f', lineHeight: 1.28 }}>
              {foundRisks.map((r, idx) => (
                <li key={`fr-${idx}`}>{r}</li>
              ))}
              {detections
                .filter((d: any) => d.recommendation)
                .map((d: any, idx: number) => (
                  <li key={`dr-${idx}`}>
                    <strong>{d.label}:</strong> {d.recommendation}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>

      {/* 6. SECCIÓN IV: ENCUADRE LEGAL Y NORMATIVO APLICABLE */}
      <div className="no-break" style={{ marginBottom: '6px', pageBreakInside: 'avoid', breakInside: 'avoid' }}>
        <div
          style={{
            backgroundColor: '#1e293b',
            color: '#ffffff',
            padding: '3.5px 8px',
            fontSize: '0.6rem',
            fontWeight: 900,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            borderTopLeftRadius: '5px',
            borderTopRightRadius: '5px'
          }}
        >
          IV. MARCO NORMATIVO Y REGLAMENTARIO DE REFERENCIA (REPÚBLICA ARGENTINA)
        </div>
        <div
          style={{
            padding: '5px 8px',
            border: '1px solid #cbd5e1',
            borderTop: 'none',
            backgroundColor: '#f8fafc',
            fontSize: '0.62rem',
            color: '#334155'
          }}
        >
          <ul className="ai-leg-grid" style={{ margin: 0, paddingLeft: '14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 12px' }}>
            {applicableLegislation.map((leg, i) => (
              <li key={i} style={{ fontWeight: 600 }}>
                {leg}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 7. FIRMAS Y AVISO LEGAL (agrupados para no partirse entre páginas) */}
      <div className="no-break avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
        {(showSignatures.operator !== false ||
          showSignatures.supervisor !== false ||
          showSignatures.professional !== false) && (
          <PdfSignatures
            hideFooter={true}
            hideQr={true}
            compact={true}
            data={{
              ...data,
              operatorSignature: data.operatorSignature || null,
              supervisorSignature: data.supervisorSignature || data.capatazSignature || null,
              professionalSignature: signature?.signature || data.professionalSignature,
              professionalStamp: signature?.stamp || data.professionalStamp,
              professionalName: profName,
              professionalLicense: profLicense
            }}
            box1={
              showSignatures.operator !== false
                ? {
                    title: isGeneralRisks ? 'RESPONSABLE DEL SECTOR' : 'TRABAJADOR / OPERADOR',
                    subtitle: cleanWorkerName ? cleanWorkerName.toUpperCase() : 'FIRMA Y ACLARACIÓN',
                    signatureUrl: data.operatorSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box2={
              showSignatures.supervisor !== false
                ? {
                    title: 'SUPERVISOR / EMPLEADOR',
                    subtitle: (data.supervisorName || '').trim()
                      ? String(data.supervisorName).trim().toUpperCase()
                      : 'FIRMA Y ACLARACIÓN',
                    signatureUrl: data.supervisorSignature || data.capatazSignature || null,
                    isProfessional: false
                  }
                : null
            }
            box3={
              showSignatures.professional !== false
                ? {
                    title: 'PROFESIONAL ACTUANTE',
                    subtitle: (profName || 'Servicio de Higiene y Seguridad').toUpperCase(),
                    signatureUrl: signature?.signature || data.professionalSignature || null,
                    stampUrl: signature?.stamp || data.professionalStamp || null,
                    isProfessional: true,
                    license: profLicense
                  }
                : null
            }
          />
        )}

        <PdfBrandingFooter
          legalVariant="inspection"
          compact={true}
          documentId={`INS-${String(data.id || Date.now()).slice(-6)}`}
          timestamp={new Date().toLocaleDateString('es-AR')}
        />
      </div>
    </div>
  );
}
