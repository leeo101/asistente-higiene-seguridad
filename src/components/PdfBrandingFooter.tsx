import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface PdfBrandingFooterProps {
  documentId?: string;
  documentType?: string;
  legalVariant?: 'default' | 'audit' | 'medical' | 'forklift' | 'psa' | 'inspection' | 'extinguishers';
  compact?: boolean;
  signedByLabel?: string;
  verificationUrl?: string;
  signedBy?: string;
  timestamp?: string;
  hash?: string;
  pageNumber?: string | number;
  totalPages?: string | number;
}

/**
 * PdfBrandingFooter – Pie de página legal y de marca con código QR de trazabilidad y Hash SHA-256.
 */
export default function PdfBrandingFooter({
  documentId,
  legalVariant = 'default',
  compact = false,
  signedByLabel,
  verificationUrl,
  signedBy,
  timestamp,
  hash,
  pageNumber,
  totalPages
}: PdfBrandingFooterProps) {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://asistentehs.com';

  const finalVerificationUrl =
    verificationUrl ||
    (documentId ? `${baseUrl}/verify?id=${encodeURIComponent(documentId)}` : `${baseUrl}/verify`);

  const formattedDate =
    timestamp ||
    new Date().toLocaleDateString('es-AR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

  return (
    <div
      className="pdf-brand-container avoid-break avoid-break-strictly"
      style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
    >
      <style>{`
        .pdf-brand-container {
          display: block !important;
          margin-top: 0.35rem;
          padding-top: 0.35rem;
          padding-bottom: 0.1rem;
          margin-bottom: 0.1rem;
          border-top: 1.5px solid #0f172a;
          page-break-inside: avoid !important;
          break-inside: avoid !important;
          background-color: #ffffff;
        }
        .pdf-legal-box {
          border: 1px solid #e2e8f0;
          border-left: 4px solid #0f172a;
          background-color: #f8fafc;
          padding: 0.45rem 0.65rem;
          border-radius: 5px;
          display: flex;
          gap: 0.65rem;
          align-items: center;
        }
        .pdf-legal-text {
          font-size: 0.58rem !important;
          color: #334155 !important;
          line-height: 1.38 !important;
          text-align: justify !important;
          font-family: 'Times New Roman', Times, serif;
          font-style: italic;
          flex: 1;
        }
        .pdf-legal-text strong {
          color: #0f172a !important;
          font-style: normal;
          font-family: 'Inter', sans-serif;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          font-size: 0.65rem !important;
          display: block;
          margin-bottom: 0.2rem;
          border-bottom: 1px solid #e2e8f0;
          padding-bottom: 0.15rem;
        }
        .pdf-qr-section {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          border: 1px solid #cbd5e1;
          background: #ffffff;
          padding: 0.4rem;
          border-radius: 6px;
          width: 85px;
          flex-shrink: 0;
          text-align: center;
        }
        .pdf-qr-label {
          font-size: 0.45rem !important;
          font-weight: 800 !important;
          color: #0f172a;
          margin-top: 0.25rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          font-family: 'Inter', sans-serif;
        }
        .pdf-verified-badge {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          border: 1.5px solid #10b981;
          background: #f0fdf4;
          color: #15803d;
          padding: 0.5rem;
          border-radius: 6px;
          width: 75px;
          font-family: 'Inter', sans-serif;
          text-align: center;
          flex-shrink: 0;
        }
        .pdf-verified-badge svg {
          color: #10b981;
          margin-bottom: 0.2rem;
        }
        .pdf-verified-title {
          font-size: 0.45rem !important;
          font-weight: 900 !important;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          line-height: 1.1;
        }
        .pdf-verified-subtitle {
          font-size: 0.35rem !important;
          font-weight: 500 !important;
          color: #166534;
          margin-top: 1px;
        }
        .pdf-brand {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          font-size: 0.62rem !important;
          color: #64748b !important;
          font-weight: 600 !important;
          letter-spacing: 0.02em;
          margin-top: 0.4rem;
          font-family: 'Inter', sans-serif;
        }
        .pdf-brand img {
          height: 20px !important;
          width: auto !important;
          max-width: 72px !important;
          object-fit: contain !important;
          opacity: 0.98 !important;
        }
        .pdf-brand a {
          color: #0f172a !important;
          font-weight: 800 !important;
          text-decoration: none;
        }
        .pdf-doc-meta {
          font-size: 0.55rem !important;
          color: #475569 !important;
          font-family: monospace;
        }
      `}</style>

      <div
        className="pdf-legal-box"
        style={compact ? { padding: '0.3rem 0.5rem', gap: '0.5rem' } : undefined}
      >
        <div
          className="pdf-legal-text"
          style={compact ? { fontSize: '0.52rem', lineHeight: 1.25 } : undefined}
        >
          <strong style={compact ? { fontSize: '0.56rem', marginBottom: '0.1rem', paddingBottom: '0.08rem' } : undefined}>
            {legalVariant === 'audit'
              ? 'Aviso Legal y Alcance del Informe'
              : legalVariant === 'medical'
              ? 'Aviso Legal y Confidencialidad Médico-Laboral'
              : legalVariant === 'forklift'
              ? 'Declaración Jurada Pre-operacional — Res. S.R.T. N° 960/15'
              : legalVariant === 'psa'
              ? 'Confidencialidad y Marco Legal — Programa P.S.A.'
              : legalVariant === 'inspection'
              ? 'Aviso Legal y Alcance de la Inspección Ocular'
              : legalVariant === 'extinguishers'
              ? 'Aviso Legal y Alcance — Control de Extintores (IRAM 3517-II)'
              : 'Aviso Legal y Declaración Jurada'}
          </strong>
          {legalVariant === 'audit'
            ? 'El presente informe refleja las condiciones observadas y la documentación exhibida en el establecimiento a la fecha del relevamiento. El cumplimiento sostenido de la normativa vigente y la ejecución de las medidas preventivas o correctivas son responsabilidad exclusiva del empleador. Documento elaborado conforme a la Ley N° 19.587 (Dec. 351/79), Ley N° 24.557 y directrices ISO 19011 / ISO 45001. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'medical'
            ? 'El presente documento constituye un registro administrativo del dictamen emitido por el Servicio de Medicina del Trabajo conforme a la Res. S.R.T. N° 37/2010 y Ley N° 19.587. Los datos de salud aquí consignados revisten carácter confidencial y se encuentran protegidos por el secreto médico y la Ley N° 25.326 de Protección de Datos Personales.'
            : legalVariant === 'forklift'
            ? 'El operador habilitado declara haber realizado la verificación pre-operacional del equipo previo al inicio del turno conforme al Art. 6° de la Res. S.R.T. N° 960/15, comprometiéndose a operar bajo normas de seguridad y a detener inmediatamente la marcha ante cualquier falla crítica detectada. Registro obligatorio con conservación mínima de 12 meses. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'psa'
            ? 'Registro de carácter estrictamente confidencial y uso interno exclusivo del Servicio de Higiene y Seguridad y Medicina del Trabajo, conforme a la Ley N° 19.587, Ley N° 27.714 (Alcohol Cero), Ley N° 26.529 de Derechos del Paciente y Ley N° 25.326 de Protección de Datos Personales. Queda prohibida su divulgación a terceros no autorizados.'
            : legalVariant === 'inspection'
            ? 'El presente informe refleja las condiciones visibles en el sector y encuadre relevado a la fecha y hora indicadas, conforme a la Ley N° 19.587 y Decreto 351/79. La implementación de las medidas preventivas o correctivas y el mantenimiento de las condiciones seguras son responsabilidad del empleador. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'extinguishers'
            ? 'El presente relevamiento refleja el estado visual y documental del parque de extintores verificado a la fecha indicada, conforme a la Ley N° 19.587 (Dec. 351/79 Cap. 18) y Norma IRAM 3517-II. La recarga, mantenimiento, prueba hidráulica y reposición de los equipos vencidos o fuera de servicio son responsabilidad exclusiva del empleador. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : 'Quienes suscriben el presente documento declaran haber sido notificados e instruidos exhaustivamente sobre los riesgos inherentes a las tareas a realizar, comprendiendo plenamente los procedimientos de trabajo seguro y comprometiéndose irrevocablemente a utilizar los EPP y salvaguardas correspondientes. Todo el personal involucrado retiene el derecho y obligación de detener cualquier tarea (Stop Work Authority) ante condiciones de riesgo inaceptables. Documento elaborado conforme a la Ley N° 19.587 de Higiene y Seguridad en el Trabajo (Dec. 351/79, 911/96) y Ley N° 24.557 de Riesgos del Trabajo. Protección de Datos Personales resguardada bajo Ley N° 25.326.'}
        </div>

        <div
          className="pdf-qr-section"
          style={compact ? { padding: '0.25rem', width: '68px' } : undefined}
        >
          <QRCodeSVG value={finalVerificationUrl} size={compact ? 40 : 50} level="M" includeMargin={false} />
          <span className="pdf-qr-label" style={compact ? { fontSize: '0.4rem', marginTop: '0.15rem' } : undefined}>
            Trazabilidad QR
          </span>
        </div>
      </div>

      <div className="pdf-brand" style={compact ? { marginTop: '0.25rem' } : undefined}>
        <div style={{ fontSize: compact ? '0.52rem' : '0.58rem', color: '#64748b', fontWeight: 600 }}>
          {legalVariant === 'medical'
            ? 'Registro en Legajo Técnico HyS · Res. SRT N° 37/2010'
            : legalVariant === 'forklift'
            ? 'Registro Oficial Obligatorio · Res. S.R.T. N° 960/15 Art. 6°'
            : legalVariant === 'psa'
            ? 'Programa P.S.A. · Uso Interno Confidencial (Ley 26.529 / Ley 25.326)'
            : legalVariant === 'inspection'
            ? 'Informe Técnico de Inspección Ocular · Ley N° 19.587 / Dec. 351/79'
            : legalVariant === 'extinguishers'
            ? 'Control de Extintores · IRAM 3517-II · Dec. 351/79 Cap. 18'
            : 'Elaborado bajo lineamientos ISO 45001 · Validación Digital'}
        </div>
        <div className="pdf-doc-meta">
          {documentId && <span>ID: {documentId} | </span>}
          {hash && <span title={hash}>SHA-256: {hash.substring(0, 16).toUpperCase()}... | </span>}
          {signedBy && (
            <span>
              {signedByLabel || (legalVariant === 'medical' ? 'Registrado por' : 'Emitido por')}: {signedBy} |{' '}
            </span>
          )}
          <span>Emisión: {formattedDate}</span>
          {pageNumber && (
            <span>
              {' '}
              | Pág. {pageNumber}
              {totalPages ? ' de ' + totalPages : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
