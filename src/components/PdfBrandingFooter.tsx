import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface PdfBrandingFooterProps {
  documentId?: string;
  documentType?: string;
  legalVariant?: 'default' | 'audit' | 'medical' | 'forklift' | 'psa' | 'inspection' | 'extinguishers' | 'capa' | 'training' | 'fire-load' | 'toolbox' | 'checklist' | 'advisory' | 'environmental' | 'ergonomics' | 'confined-space' | 'thermal-stress' | 'excavation' | 'fleet' | 'operations-control';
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
              : legalVariant === 'capa'
              ? 'Aviso Legal y Alcance — Gestión CAPA (ISO 45001 Cláusula 10.2)'
              : legalVariant === 'training'
              ? 'Resguardo Documental y Protección de Datos'
              : legalVariant === 'fire-load'
              ? 'Alcance Técnico y Aviso Legal — Memoria de Carga de Fuego'
              : legalVariant === 'toolbox'
              ? 'Constancia de Capacitación Operativa Diaria'
              : legalVariant === 'checklist'
              ? 'Aviso Legal y Alcance — Verificación Técnica de Seguridad'
              : legalVariant === 'advisory'
              ? 'Alcance Técnico Orientativo y Protección de Datos'
              : legalVariant === 'environmental'
              ? 'Aviso Legal y Alcance — Monitoreo Ambiental Industrial'
              : legalVariant === 'ergonomics'
              ? 'Aviso Legal y Vigencia — Protocolo de Ergonomía (Res. S.R.T. N° 886/15)'
              : legalVariant === 'confined-space'
              ? 'Declaración Jurada y Validez — Permiso PTSEC (Res. S.R.T. N° 953/10)'
              : legalVariant === 'thermal-stress'
              ? 'Aviso Legal y Vigencia — Protocolo de Carga Térmica (Res. SRT N° 30/2023)'
              : legalVariant === 'excavation'
              ? 'Validez y Caducidad — Permiso Diario de Excavación (Dec. 911/96 Cap. 8)'
              : legalVariant === 'fleet'
              ? 'Alcance Técnico y Habilitación — Inspección Pre-Operacional de Flota'
              : legalVariant === 'operations-control'
              ? 'Alcance Técnico y Trazabilidad — Control de Hidrogrúas, Cisternas, Izaje y Calibraciones'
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
            : legalVariant === 'capa'
            ? 'El presente registro documenta la gestión de la no conformidad, análisis de causa raíz, acciones correctivas/preventivas y seguimiento de eficacia conforme a los lineamientos de ISO 45001 (Cláusula 10.2), Ley N° 19.587 y Decreto 351/79. La ejecución en plazo y el cierre efectivo de las acciones son responsabilidad de los sectores designados. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'training'
            ? 'Constancia oficial de capacitación con resguardo documental obligatorio en Legajo Técnico de Higiene y Seguridad (Res. S.R.T. N° 905/15). Los datos personales aquí consignados se encuentran protegidos conforme a la Ley N° 25.326 de Protección de Datos Personales.'
            : legalVariant === 'fire-load'
            ? 'La presente Memoria de Carga de Fuego ha sido calculada en base a la superficie, destino, características constructivas y materiales combustibles relevados/declarados a la fecha, conforme a la Ley N° 19.587, Decreto PEN N° 351/79 (Cap. 18 y Anexo VII) y Norma IRAM 3517-2. Cualquier modificación en el uso, disposición o volumen de acopio invalida los resultados y exige una nueva evaluación técnica. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'toolbox'
            ? 'Los trabajadores firmantes dejan constancia de haber recibido y comprendido los lineamientos preventivos de la presente charla operativa diaria, conforme a la Ley N° 19.587, Decreto 351/79 (Cap. 21) y Decreto 911/96. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'checklist'
            ? 'La presente verificación documenta el estado operativo y de seguridad del equipo/sector al momento de la inspección, conforme a la Ley N° 19.587, Decreto 351/79 y Decreto 911/96. Ante cualquier desvío crítico (No Conforme), el equipo debe quedar fuera de servicio hasta su reparación o reemplazo. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'advisory'
            ? 'El presente informe técnico constituye un lineamiento preventivo y normativo de carácter orientativo conforme a la Ley N° 19.587 y sus decretos reglamentarios. Su aplicación definitiva en obra o planta queda sujeta al relevamiento in situ y validación del profesional matriculado interviniente. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'environmental'
            ? 'El presente registro consolida el cotejo interno de los parámetros informados por el laboratorio analítico habilitado frente a los límites normativos de referencia vigentes (Ley N° 25.675 y normativa jurisdiccional aplicable). La validez analítica de los ensayos corresponde al protocolo original emitido por el laboratorio interviniente, el cual debe conservarse adjunto. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'ergonomics'
            ? 'El presente Protocolo de Ergonomía ha sido confeccionado conforme a la Resolución S.R.T. N° 886/15, Resolución MTESS N° 295/03 y Ley N° 19.587, reflejando las condiciones del puesto y ciclo de trabajo relevados a la fecha. Tiene vigencia anual o hasta que se modifiquen las condiciones operativas, cargas o métodos de trabajo. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'confined-space'
            ? 'Permiso PTSEC con carácter de declaración jurada (Res. S.R.T. N° 953/10, Res. MTESS N° 295/03 Anexo IV, IRAM 3625 y Ley N° 19.587), válido únicamente para el turno indicado (máx. 8 hs). Caduca automáticamente ante interrupción de la ventilación, alarma de gas, cambio de condiciones o ausencia del vigía exterior. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'thermal-stress'
            ? 'El presente protocolo documenta las condiciones térmicas ambientales y metabólicas relevadas en el puesto y fecha indicados conforme a la Ley N° 19.587, Decreto 351/79 (Cap. 8), Resolución MTEySS N° 295/03 (Anexo II) y Resolución S.R.T. N° 30/2023. Sus conclusiones pierden vigencia ante cambios en la época estacional, proceso térmico, ventilación o régimen de trabajo. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'excavation'
            ? 'Permiso diario de excavación conforme a Ley N° 19.587, Decreto 911/96 (Cap. 8), Res. SRT N° 550/11 y Res. SRT N° 503/14. Tiene validez exclusiva para la jornada y condiciones relevadas, caducando automáticamente ante lluvias, ingreso de agua/napas, vibraciones cercanas, grietas en el borde o cambios en el talud, debiendo evacuar y reinspeccionar antes de retomar tareas. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'fleet'
            ? 'La presente inspección pre-operacional documenta el estado documental, mecánico y de seguridad de la unidad y su carga al momento del relevamiento, conforme a la Ley N° 19.587, Ley Nacional de Tránsito N° 24.449, Decreto 779/95 (y Anexo S cuando aplique a mercancías peligrosas) e ISO 39001. Ante cualquier falla crítica detectada, la unidad queda inhabilitada para circular u operar hasta su regularización verificada. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
            : legalVariant === 'operations-control'
            ? 'El presente tablero consolida el estado documental, certificaciones de hidrogrúas, cisternas, elementos de izaje, calibraciones y habilitaciones de operadores a la fecha indicada, conforme a la Ley N° 19.587, Ley N° 24.449, Decreto 779/95 y normas ASME B30. Todo equipo, accesorio o credencial vencida o pendiente queda inhabilitado para operar hasta su regularización certificada. Protección de Datos Personales resguardada bajo Ley N° 25.326.'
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
            : legalVariant === 'capa'
            ? 'Elaborado bajo lineamientos ISO 45001 (Cláusula 10.2) · Validación Digital'
            : legalVariant === 'training'
            ? 'Constancia Oficial de Capacitación · Dec. 351/79 Cap. 21 · Res. SRT 905/15'
            : legalVariant === 'fire-load'
            ? 'Estudio de Carga de Fuego · Dec. PEN N° 351/79 Anexo VII · IRAM 3517-2'
            : legalVariant === 'toolbox'
            ? 'Elaborado bajo lineamientos ISO 45001 · Charla Operativa Diaria'
            : legalVariant === 'checklist'
            ? 'Registro de Verificación Técnica · Ley N° 19.587 · Dec. 351/79 · Dec. 911/96'
            : legalVariant === 'advisory'
            ? 'Informe Técnico de Asesoramiento H&S · Ley N° 19.587'
            : legalVariant === 'environmental'
            ? 'Monitoreo Ambiental Industrial · Ley N° 25.675 · Cotejo Interno H&S'
            : legalVariant === 'ergonomics'
            ? 'Protocolo de Ergonomía Laboral · Res. S.R.T. N° 886/15 · Vigencia Anual'
            : legalVariant === 'confined-space'
            ? 'Permiso PTSEC · Res. S.R.T. N° 953/10 · IRAM 3625 · Turno Máx. 8 hs'
            : legalVariant === 'thermal-stress'
            ? 'Protocolo Oficial de Carga Térmica · Res. MTEySS 295/03 Anexo II · Res. SRT 30/2023'
            : legalVariant === 'excavation'
            ? 'Permiso Diario de Excavación · Dec. 911/96 Cap. 8 · Res. SRT 550/11 · Res. SRT 503/14'
            : legalVariant === 'fleet'
            ? 'Control Pre-Operacional de Flota · Ley 24.449 · Dec. 779/95 · ISO 39001'
            : legalVariant === 'operations-control'
            ? 'Control Operativo de Flota, Izaje y Calibraciones · Ley 19.587 · Ley 24.449 · ASME B30'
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
