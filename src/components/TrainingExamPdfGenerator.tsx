import React from 'react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import PdfBrandingFooter from './PdfBrandingFooter';

export interface NormalizedExamQuestion {
  question: string;
  options: string[];
  correctAnswerIndex?: number;
  justification?: string;
}

export interface TrainingExamPdfProps {
  data: any;
  id?: string;
  showAnswerKey?: boolean;
}

function normalizeQuestions(data: any): NormalizedExamQuestion[] {
  const raw = Array.isArray(data?.questions) && data.questions.length > 0
    ? data.questions
    : Array.isArray(data?.preguntas)
    ? data.preguntas
    : [];

  return raw
    .map((q: any) => {
      if (typeof q === 'string') {
        return { question: q, options: [] };
      }
      return {
        question: q?.question || q?.texto || '',
        options: Array.isArray(q?.options)
          ? q.options.filter((o: any) => String(o || '').trim() !== '')
          : Array.isArray(q?.opciones)
          ? q.opciones.filter((o: any) => String(o || '').trim() !== '')
          : [],
        correctAnswerIndex:
          typeof q?.correctAnswerIndex === 'number'
            ? q.correctAnswerIndex
            : typeof q?.respuestaCorrecta === 'number'
            ? q.respuestaCorrecta
            : undefined,
        justification: q?.justification || q?.justificacion || ''
      };
    })
    .filter((q: NormalizedExamQuestion) => q.question.trim() !== '');
}

function formatDateLocal(raw?: string): string {
  if (!raw) return '';
  const str = String(raw).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return raw;
}

export default function TrainingExamPdfGenerator({
  data,
  id = 'pdf-content',
  showAnswerKey = false
}: TrainingExamPdfProps): React.ReactElement | null {
  const questions = normalizeQuestions(data);
  const difficultyMap: Record<string, string> = {
    basico: 'Básico (Operarios)',
    intermedio: 'Intermedio (Técnicos / Supervisores)',
    avanzado: 'Avanzado (Especialistas SySO)'
  };
  const difficultyLabel = data?.difficulty ? difficultyMap[data.difficulty] || data.difficulty : 'Estándar';

  return (
    <div
      id={id}
      className="pdf-container print-area bg-[#ffffff] text-[#0f172a] box-border mx-auto"
      style={{
        width: '210mm',
        minHeight: '297mm',
        padding: '12mm 14mm',
        fontFamily: 'Inter, Helvetica, Arial, sans-serif',
        fontSize: '9.5pt',
        color: '#0f172a',
        backgroundColor: '#ffffff'
      }}
    >
      <style type="text/css" media="print">
        {`
          @page { size: A4 portrait; margin: 10mm; }
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .print-area { box-shadow: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important; max-width: none !important; }
        `}
      </style>

      {/* Cabecera Oficial Industrial Técnico */}
      <div
        data-pdf-preserve="true"
        style={{
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          borderRadius: '6px',
          overflow: 'hidden',
          marginBottom: '12px'
        }}
      >
        <div style={{ height: '4px', backgroundColor: '#F59E0B', width: '100%' }} />
        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <div>
            <div
              style={{
                fontSize: '7.5pt',
                fontWeight: 800,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#F59E0B',
                marginBottom: '4px'
              }}
            >
              LEY 19.587 · DEC. 351/79 CAP. 21 · RES. SRT 905/15
            </div>
            <h1
              style={{
                margin: 0,
                fontSize: '15pt',
                fontWeight: 900,
                textTransform: 'uppercase',
                letterSpacing: '0.03em',
                lineHeight: 1.15,
                color: '#FFFFFF'
              }}
            >
              {showAnswerKey
                ? 'Clave de Corrección — Evaluación'
                : 'Evaluación de Capacitación en Higiene y Seguridad'}
            </h1>
            {showAnswerKey && (
              <div style={{ fontSize: '8.5pt', color: '#CBD5E1', marginTop: '3px' }}>
                Hoja exclusiva para el Instructor con respuestas correctas y respaldo normativo
              </div>
            )}
          </div>
          {typeof window !== 'undefined' && Boolean(localStorage.getItem('companyLogo')) && (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '6px',
                padding: '5px 8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <CompanyLogo className="h-[34px] max-w-[110px] object-contain" />
            </div>
          )}
        </div>
      </div>

      {/* Datos de la Capacitación */}
      <div
        data-pdf-preserve="true"
        style={{
          border: '1px solid #CBD5E1',
          borderRadius: '6px',
          padding: '10px 12px',
          marginBottom: '10px',
          backgroundColor: '#F8FAFC'
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px 16px' }}>
          <div>
            <div style={{ fontSize: '7.5pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Tema Evaluado
            </div>
            <div style={{ fontSize: '10pt', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
              {data?.tema || data?.topic || '________________________________________'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '7.5pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Fecha
            </div>
            <div style={{ fontSize: '9.5pt', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
              {formatDateLocal(data?.fecha) || '____ / ____ / ________'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '7.5pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Empresa / Establecimiento
            </div>
            <div style={{ fontSize: '9.5pt', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
              {data?.empresa || '____________________________________'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '7.5pt', fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Nivel / Instructor
            </div>
            <div style={{ fontSize: '9pt', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
              {data?.expositor ? `${data.expositor} · ${difficultyLabel}` : difficultyLabel}
            </div>
          </div>
        </div>
      </div>

      {/* Datos del Trabajador Evaluado (siempre en blanco para llenar a mano) */}
      {!showAnswerKey && (
        <div
          data-pdf-preserve="true"
          style={{
            border: '1.5px solid #0F172A',
            borderRadius: '6px',
            padding: '10px 12px',
            marginBottom: '14px',
            backgroundColor: '#FFFFFF'
          }}
        >
          <div style={{ fontSize: '7.5pt', fontWeight: 900, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
            Datos del Trabajador Evaluado (Completar con letra imprenta)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '10px 16px', fontSize: '8.5pt' }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
              <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>APELLIDO Y NOMBRE:</span>
              <span style={{ flex: 1, borderBottom: '1px solid #475569', height: '14px' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
              <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>DNI:</span>
              <span style={{ flex: 1, borderBottom: '1px solid #475569', height: '14px' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
              <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>PUESTO / SECTOR:</span>
              <span style={{ flex: 1, borderBottom: '1px solid #475569', height: '14px' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
              <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>LEGAJO:</span>
              <span style={{ flex: 1, borderBottom: '1px solid #475569', height: '14px' }} />
            </div>
          </div>
        </div>
      )}

      {/* Desarrollo del Examen */}
      <div data-pdf-preserve="true" style={{ marginBottom: '14px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1.5px solid #0F172A',
            paddingBottom: '4px',
            marginBottom: '10px'
          }}
        >
          <span style={{ fontSize: '9.5pt', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#0F172A' }}>
            Desarrollo del Cuestionario ({questions.length} {questions.length === 1 ? 'pregunta' : 'preguntas'})
          </span>
          {!showAnswerKey && (
            <span style={{ fontSize: '8pt', color: '#475569', fontWeight: 600 }}>
              Marque con una cruz (X) la opción correcta
            </span>
          )}
        </div>

        {questions.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
            {questions.map((q, i) => (
              <div
                key={i}
                style={{
                  padding: '9px 11px',
                  border: '1px solid #CBD5E1',
                  borderRadius: '6px',
                  backgroundColor: '#FFFFFF',
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid'
                }}
              >
                <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '9.2pt', marginBottom: '6px', lineHeight: 1.35 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      backgroundColor: '#0F172A',
                      color: '#F59E0B',
                      fontWeight: 900,
                      fontSize: '8pt',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      marginRight: '6px'
                    }}
                  >
                    {i + 1}
                  </span>
                  {q.question}
                </div>

                {q.options.length > 0 ? (
                  <div style={{ paddingLeft: '14px', display: 'flex', flexDirection: 'column', gap: '4.5px' }}>
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = showAnswerKey && q.correctAnswerIndex === optIdx;
                      return (
                        <div
                          key={optIdx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '8px',
                            fontSize: '8.8pt',
                            lineHeight: 1.3,
                            padding: isCorrect ? '3px 6px' : '1px 0',
                            borderRadius: '4px',
                            backgroundColor: isCorrect ? '#DCFCE7' : 'transparent',
                            fontWeight: isCorrect ? 800 : 500,
                            color: isCorrect ? '#166534' : '#1E293B'
                          }}
                        >
                          <span
                            style={{
                              width: '13px',
                              height: '13px',
                              minWidth: '13px',
                              border: `1.5px solid ${isCorrect ? '#16A34A' : '#334155'}`,
                              borderRadius: '2px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginTop: '1px',
                              fontSize: '9pt',
                              fontWeight: 900,
                              color: '#166534',
                              backgroundColor: '#FFFFFF'
                            }}
                          >
                            {isCorrect ? '✓' : ''}
                          </span>
                          <span>
                            <strong style={{ marginRight: '4px' }}>{String.fromCharCode(65 + optIdx)})</strong>
                            {opt}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Pregunta abierta: renglones limpios para responder a mano */
                  <div style={{ paddingLeft: '14px', marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ borderBottom: '1px dotted #64748B', height: '14px' }} />
                    <div style={{ borderBottom: '1px dotted #64748B', height: '14px' }} />
                    <div style={{ borderBottom: '1px dotted #64748B', height: '14px' }} />
                  </div>
                )}

                {showAnswerKey && q.justification && (
                  <div
                    style={{
                      marginTop: '6px',
                      marginLeft: '14px',
                      padding: '5px 8px',
                      backgroundColor: '#F8FAFC',
                      borderLeft: '3px solid #F59E0B',
                      fontSize: '8pt',
                      color: '#334155'
                    }}
                  >
                    <strong>Fundamento técnico/normativo:</strong> {q.justification}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* Planilla de examen abierta en blanco si no se cargaron preguntas */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {[1, 2, 3, 4, 5].map((num) => (
              <div key={num} style={{ border: '1px solid #CBD5E1', borderRadius: '6px', padding: '10px 12px' }}>
                <div style={{ fontWeight: 800, fontSize: '9pt', marginBottom: '8px' }}>
                  {num}. _____________________________________________________________________________
                </div>
                <div style={{ borderBottom: '1px dotted #94A3B8', height: '18px', marginBottom: '6px' }} />
                <div style={{ borderBottom: '1px dotted #94A3B8', height: '18px' }} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cuadro de Calificación (para completar a mano por el instructor) */}
      {!showAnswerKey && (
        <div
          data-pdf-preserve="true"
          style={{
            border: '1.5px solid #0F172A',
            borderRadius: '6px',
            padding: '10px 14px',
            marginBottom: '12px',
            backgroundColor: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            breakInside: 'avoid',
            pageBreakInside: 'avoid'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '9pt', fontWeight: 800 }}>
            <span>RESULTADO:</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '14px', height: '14px', border: '1.5px solid #0F172A', display: 'inline-block', backgroundColor: '#fff' }} /> APROBADO
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '14px', height: '14px', border: '1.5px solid #0F172A', display: 'inline-block', backgroundColor: '#fff' }} /> DESAPROBADO / RECAPACITAR
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', fontSize: '9pt', fontWeight: 800 }}>
            <span>CALIFICACIÓN:</span>
            <span style={{ display: 'inline-block', width: '58px', borderBottom: '1.5px solid #0F172A', height: '14px' }} />
            <span>/ 100%</span>
          </div>
        </div>
      )}

      {/* Firmas Oficiales (compatibles con opciones de firma en blanco / guardada / personalizada) */}
      <PdfSignatures
        data={data || {}}
        compact={true}
        box1={{
          title: 'TRABAJADOR EVALUADO',
          subtitle: 'Firma y Aclaración',
          signatureUrl: null,
          isProfessional: false
        }}
        box2={{
          title: 'INSTRUCTOR / PROFESIONAL H&S',
          subtitle: data?.expositor || 'Firma y Sello',
          signatureUrl: data?.signature || null,
          stampUrl: data?.professionalStamp || null,
          isProfessional: true
        }}
        box3={null}
      />

      <PdfBrandingFooter />
    </div>
  );
}
