import React from 'react';
import { Building2, AlertTriangle, Flame, ShieldCheck, Wind, PenTool, Wrench, PackageSearch } from 'lucide-react';
import CompanyLogo from './CompanyLogo';
import PdfBrandingFooter from './PdfBrandingFooter';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';

export default function LegajoPdf({ data, customId }: { data: any; customId?: string }): React.ReactElement | null {
  if (!data) return null;

  let actName = data.empresa?.responsableSeguridad || data.professionalName || 'Profesional H&S';
  let actLicense = data.empresa?.matriculaResponsable || data.professionalLicense || '';
  let actSignature = data.firmas?.profesional || data.professionalSignature || null;
  let actStamp = data.professionalStamp || null;

  try {
    const lsPersonal = localStorage.getItem('personalData');
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      if (!data.empresa?.responsableSeguridad && (pd.fullName || pd.name)) actName = pd.fullName || pd.name;
      if (!actLicense && (pd.matricula || pd.license)) actLicense = pd.matricula || pd.license;
    }
    const lsSig = localStorage.getItem('signatureStampData');
    if (lsSig) {
      const parsed = JSON.parse(lsSig);
      actSignature = actSignature || parsed.signature || null;
      actStamp = actStamp || parsed.stamp || null;
    }
  } catch {}

  const ChapterDivider = ({ title, subtitle, icon: Icon, chapterNum }: any) => (
    <div
      style={{
        minHeight: '165mm',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#ffffff',
        border: '1px solid #cbd5e1',
        borderTop: '6px solid #0f172a',
        boxSizing: 'border-box',
        padding: '3rem',
        textAlign: 'center'
      }}
      className="chapter-cover-page rounded-md"
    >
      <div className="font-mono font-bold text-xs tracking-[0.2em] uppercase mb-5 px-3 py-1 rounded bg-slate-900 text-amber-400">
        CAPÍTULO 0{chapterNum}
      </div>
      <div
        style={{ backgroundColor: '#0f172a', border: '2px solid #f59e0b', color: '#f59e0b' }}
        className="w-[68px] h-[68px] rounded-lg flex items-center justify-center mb-6"
      >
        <Icon size={32} />
      </div>
      <h2 className="m-0 text-[2rem] font-black text-slate-900 tracking-tight leading-tight max-w-[85%] uppercase">
        {title}
      </h2>
      {subtitle && (
        <p className="text-sm text-slate-600 mt-3 font-medium max-w-[68%] leading-relaxed">
          {subtitle}
        </p>
      )}
      <div className="w-[64px] h-[4px] mt-8 rounded-full" style={{ backgroundColor: '#f59e0b' }} />
    </div>
  );

  const SectionHeader = ({ title, icon: Icon }: any) => (
    <div
      style={{ backgroundColor: '#0f172a', borderLeft: '4px solid #f59e0b' }}
      className="flex items-center gap-2 px-3 py-1.5 rounded-t-md mb-3 mt-3 text-white"
    >
      <Icon size={14} style={{ color: '#f59e0b' }} className="shrink-0" />
      <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-white">
        {title}
      </h3>
    </div>
  );

  const FieldBox = ({ label, value, fullWidth = false }: { label: string; value: string | undefined; fullWidth?: boolean; }) => (
    <div
      style={{ gridColumn: fullWidth ? '1 / -1' : 'auto' }}
      className="bg-slate-50 border border-slate-200 rounded-md p-2.5"
    >
      <span className="font-mono text-[9.5px] font-bold text-slate-500 block mb-1 uppercase tracking-wider">
        {label}
      </span>
      <div className="text-xs font-semibold text-slate-900">
        <ReportContentRenderer content={value || '—'} />
      </div>
    </div>
  );

  const Tag = ({ label, active }: { label: string; active: boolean; }) => (
    <span
      style={{
        backgroundColor: active ? '#f0fdf4' : '#f8fafc',
        color: active ? '#166534' : '#64748b',
        border: `1px solid ${active ? '#86efac' : '#cbd5e1'}`
      }}
      className="font-mono px-2.5 py-1 rounded text-[11px] font-bold inline-block"
    >
      {active ? '✓' : '—'} {label}
    </span>
  );

  const AmbienteRow = ({ label, apto, fecha, valor, limite, empresa, protocolo, unit }: any) => (
    <tr className="avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
      <td className="p-2 border-b border-slate-200 text-[11px] font-semibold text-slate-900">{label}</td>
      <td className="p-2 border-b border-slate-200 font-mono text-[10.5px] text-center text-slate-700">
        {fecha ? new Date(fecha + 'T12:00:00Z').toLocaleDateString('es-AR') : '—'}
      </td>
      <td className="p-2 border-b border-slate-200 font-mono text-[11px] text-center font-bold text-slate-900">
        {valor ? `${valor} ${unit}` : '—'}
      </td>
      <td className="p-2 border-b border-slate-200 font-mono text-[10.5px] text-center text-slate-500">
        {limite ? `${limite} ${unit}` : '—'}
      </td>
      <td className="p-2 border-b border-slate-200 font-mono text-[10px] text-center text-slate-600">{protocolo || '—'}</td>
      <td className="p-2 border-b border-slate-200 text-[10px] text-center text-slate-600">{empresa || '—'}</td>
      <td className="p-2 border-b border-slate-200 font-bold text-center">
        <span
          style={{
            backgroundColor: apto ? '#dcfce7' : '#fee2e2',
            color: apto ? '#166534' : '#991b1b',
            border: `1px solid ${apto ? '#86efac' : '#fca5a5'}`
          }}
          className="font-mono px-2 py-0.5 rounded text-[9.5px] uppercase inline-block"
        >
          {apto ? 'CUMPLE' : 'NO CUMPLE'}
        </span>
      </td>
    </tr>
  );

  const renderAdjuntos = (adjuntos: any[]) => {
    if (!adjuntos || adjuntos.length === 0) return null;
    return (
      <div className="mt-4 avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
        <span className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
          Registro Fotográfico / Adjuntos ({adjuntos.length})
        </span>
        <div className="grid grid-cols-3 gap-2.5">
          {adjuntos.map((img: string, i: number) => (
            <div key={i} className="rounded-md overflow-hidden border border-slate-200 bg-slate-50 p-1 flex flex-col items-center">
              <img src={img} alt={`Adjunto ${i + 1}`} className="w-full h-[110px] object-cover rounded-sm" />
              <span className="font-mono text-[9px] text-slate-500 mt-1">FIG. {i + 1}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div id={customId || 'pdf-content'} className="pdf-document premium-legajo bg-white w-full max-w-full text-slate-900" style={{ padding: '0px' }}>
      <style type="text/css" media="print">{`
        @page { size: A4 portrait; margin: 12mm; }
        body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        .no-print { display: none !important; }
        .premium-legajo { max-width: 210mm; margin: 0 auto; }
        .avoid-break { break-inside: avoid !important; page-break-inside: avoid !important; }
        .chapter-cover-page {
          page-break-before: always !important;
          break-before: page !important;
          page-break-after: always !important;
          break-after: page !important;
        }
        .chapter-content-page {
          page-break-before: avoid !important;
          break-before: avoid !important;
          page-break-after: always !important;
          break-after: page !important;
        }
        .chapter-content-page-last {
          page-break-before: avoid !important;
          break-before: avoid !important;
          page-break-after: avoid !important;
          break-after: avoid !important;
        }
      `}</style>

      {/* CARÁTULA PRINCIPAL (COVER PAGE) */}
      <div
        style={{
          minHeight: '185mm',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '1.5rem',
          boxSizing: 'border-box',
          pageBreakAfter: 'always',
          breakAfter: 'page',
          border: '1px solid #cbd5e1',
          borderTop: '8px solid #0f172a'
        }}
        className="rounded-md"
      >
        <div className="flex justify-between items-center pb-4 border-b border-slate-200">
          <div className="bg-white">
            <CompanyLogo style={{ maxHeight: '42px', maxWidth: '140px', objectFit: 'contain' }} />
          </div>
          <div className="text-right font-mono">
            <span className="text-[10px] font-bold uppercase text-amber-600 block">DOCUMENTO TÉCNICO OFICIAL</span>
            <span className="text-[10px] text-slate-500">LEY 19.587 · DEC. 351/79 · ISO 45001</span>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-center items-center text-center py-6">
          <div className="w-[80px] h-[4px] mb-5 rounded-full" style={{ backgroundColor: '#f59e0b' }} />

          <h1 className="text-[2.6rem] font-black text-slate-900 m-0 tracking-tight leading-none uppercase">
            Legajo Técnico
          </h1>
          <p className="text-base text-slate-600 mt-2 mb-1 font-bold tracking-wide uppercase">
            Higiene y Seguridad en el Trabajo
          </p>
          <p className="font-mono text-xs text-slate-500 m-0 font-semibold">
            Decreto Reglamentario 351/79 · Res. SRT 905/15 · Ley 24.557
          </p>

          <div
            style={{ borderLeft: '5px solid #f59e0b' }}
            className="bg-slate-50 border border-slate-300 rounded-md p-6 mt-8 w-full max-w-[90%] text-left"
          >
            <p className="font-mono text-[10px] font-bold text-slate-500 uppercase tracking-widest m-0 mb-1">
              Establecimiento / Razón Social
            </p>
            <h2 className="text-xl font-black text-slate-900 m-0 leading-tight">
              {data.empresa?.razonSocial || 'Razón Social No Definida'}
            </h2>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-slate-200 text-xs">
              <div><span className="text-slate-500 font-semibold">CUIT:</span> <strong className="font-mono text-slate-900">{data.empresa?.cuit || '—'}</strong></div>
              <div><span className="text-slate-500 font-semibold">CIIU / SRT:</span> <strong className="font-mono text-slate-900">{data.empresa?.ciiu || '—'}{data.empresa?.srt ? ` · Est. ${data.empresa.srt}` : ''}</strong></div>
              <div><span className="text-slate-500 font-semibold">ART:</span> <strong className="text-slate-900">{data.empresa?.art || '—'}</strong></div>
              <div><span className="text-slate-500 font-semibold">Dotación / Sup.:</span> <strong className="font-mono text-slate-900">{data.empresa?.cantidadEmpleados || '—'} pers. · {data.empresa?.superficie ? `${data.empresa.superficie} m²` : '—'}</strong></div>
            </div>
          </div>

          {/* Índice de 8 Capítulos */}
          <div className="mt-6 w-full max-w-[90%] text-left bg-white border border-slate-200 rounded-md p-4">
            <div className="font-mono text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-2">
              Índice de Contenido (8 Capítulos Reglamentarios)
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-700">
              <div><span className="font-mono text-amber-600 font-bold">01.</span> Datos del Establecimiento</div>
              <div><span className="font-mono text-amber-600 font-bold">05.</span> Medio Ambiente Laboral (Res. 905/15)</div>
              <div><span className="font-mono text-amber-600 font-bold">02.</span> Identificación y Matriz de Riesgos</div>
              <div><span className="font-mono text-amber-600 font-bold">06.</span> Instalaciones y Máquinas (Caps. 14-16)</div>
              <div><span className="font-mono text-amber-600 font-bold">03.</span> Protección Contra Incendios</div>
              <div><span className="font-mono text-amber-600 font-bold">07.</span> Orden, Limpieza y Señalización</div>
              <div><span className="font-mono text-amber-600 font-bold">04.</span> EPP y Capacitaciones</div>
              <div><span className="font-mono text-amber-600 font-bold">08.</span> Declaración Jurada y Firmas</div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-300 pt-4 flex justify-between items-end">
          <div>
            <p className="m-0 font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider">Profesional Interviniente</p>
            <p className="m-0 mt-0.5 text-sm font-bold text-slate-900">{actName}</p>
            {actLicense && <p className="m-0 font-mono text-[11px] text-slate-600">Matrícula: {actLicense}</p>}
          </div>
          <div className="text-right">
            <p className="m-0 font-mono text-[10px] font-bold text-slate-500 uppercase tracking-wider">Fecha de Emisión</p>
            <p className="m-0 mt-0.5 font-mono text-sm font-bold text-slate-900">{new Date().toLocaleDateString('es-AR')}</p>
          </div>
        </div>
      </div>

      {/* CAPÍTULO 1: EMPRESA */}
      <ChapterDivider title="Datos del Establecimiento" subtitle="Información general, administrativa y de cobertura laboral" icon={Building2} chapterNum={1} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="1.1 Información General del Establecimiento" icon={Building2} />
        <div className="grid grid-cols-2 gap-3 mb-5">
          <FieldBox fullWidth label="Razón Social" value={data.empresa?.razonSocial} />
          <FieldBox label="CUIT" value={data.empresa?.cuit} />
          <FieldBox label="Actividad Principal" value={data.empresa?.actividad} />
          <FieldBox fullWidth label="Domicilio Completo" value={`${data.empresa?.domicilio || ''} ${data.empresa?.localidad ? '- ' + data.empresa.localidad : ''} ${data.empresa?.provincia ? '(' + data.empresa.provincia + ')' : ''}`} />
          <FieldBox label="Código Postal" value={data.empresa?.codigoPostal} />
          <FieldBox label="Teléfono" value={data.empresa?.telefono} />
          <FieldBox label="Email de Contacto" value={data.empresa?.email} />
          <FieldBox label="CIIU / N° Establecimiento SRT" value={`${data.empresa?.ciiu || '—'}${data.empresa?.srt ? ` · SRT ${data.empresa.srt}` : ''}`} />
        </div>

        <SectionHeader title="1.2 Datos Laborales, Seguros y Responsables" icon={ShieldCheck} />
        <div className="grid grid-cols-2 gap-3">
          <FieldBox label="Aseguradora (ART)" value={data.empresa?.art} />
          <FieldBox label="Nº Póliza ART" value={data.empresa?.polizaArt} />
          <FieldBox label="Cantidad de Empleados" value={data.empresa?.cantidadEmpleados} />
          <FieldBox label="Superficie (m²)" value={data.empresa?.superficie} />
          <FieldBox label="Horarios de Trabajo" value={data.empresa?.horariosTrabajo} />
          <FieldBox label="Inicio de Actividad" value={data.empresa?.fechaInicioActividad} />
          <FieldBox label="Representante Legal" value={data.empresa?.representanteLegal} />
          <FieldBox label="Responsable de Seguridad" value={data.empresa?.responsableSeguridad} />
          <FieldBox fullWidth label="Matrícula Profesional" value={actLicense || '—'} />
        </div>
      </div>

      {/* CAPÍTULO 2: RIESGOS */}
      <ChapterDivider title="Identificación de Riesgos" subtitle="Matriz de evaluación de peligros y medidas preventivas" icon={AlertTriangle} chapterNum={2} />
      <div className="chapter-content-page p-2">
        {data.riesgos?.nivelRiesgo && (
          <div
            style={{
              backgroundColor: data.riesgos.nivelRiesgo === 'Crítico' || data.riesgos.nivelRiesgo === 'Alto' ? '#fef2f2' : data.riesgos.nivelRiesgo === 'Medio' ? '#fffbeb' : '#f0fdf4',
              borderColor: data.riesgos.nivelRiesgo === 'Crítico' || data.riesgos.nivelRiesgo === 'Alto' ? '#fca5a5' : data.riesgos.nivelRiesgo === 'Medio' ? '#fde68a' : '#86efac',
              borderLeft: `5px solid ${data.riesgos.nivelRiesgo === 'Crítico' || data.riesgos.nivelRiesgo === 'Alto' ? '#dc2626' : data.riesgos.nivelRiesgo === 'Medio' ? '#d97706' : '#16a34a'}`
            }}
            className="rounded-md border p-3.5 text-center mb-4 avoid-break"
          >
            <span className="font-mono text-[10px] font-bold text-slate-600 uppercase tracking-wider block mb-0.5">
              Nivel de Riesgo General de Planta
            </span>
            <span
              style={{
                color: data.riesgos.nivelRiesgo === 'Crítico' || data.riesgos.nivelRiesgo === 'Alto' ? '#991b1b' : data.riesgos.nivelRiesgo === 'Medio' ? '#92400e' : '#166534'
              }}
              className="font-mono text-xl font-black uppercase"
            >
              {data.riesgos.nivelRiesgo}
            </span>
          </div>
        )}

        <SectionHeader title="2.1 Matriz de Evaluación de Riesgos" icon={AlertTriangle} />

        {data.riesgos?.matriz && data.riesgos.matriz.length > 0 ? (
          <div className="bg-white rounded-md border border-slate-300 overflow-hidden mb-5">
            <table className="w-full border-collapse table-fixed">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300">
                  <th className="text-left p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[16%]">Tipo / Puesto</th>
                  <th className="text-left p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[24%]">Peligro</th>
                  <th className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[8%]">Exp.</th>
                  <th className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[9%]">PxC</th>
                  <th className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[11%]">Nivel</th>
                  <th className="text-left p-2 font-mono text-[10px] font-bold text-slate-700 uppercase w-[32%]">Medida de Control</th>
                </tr>
              </thead>
              <tbody>
                {data.riesgos.matriz.map((r: any, idx: number) => (
                  <tr key={idx} className="avoid-break border-b border-slate-200" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                    <td className="p-2">
                      <div className="text-[11px] font-bold text-slate-900">{r.tipo || '-'}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{r.puesto || '-'}</div>
                    </td>
                    <td className="p-2 text-[11px] text-slate-800">{r.descripcion || '-'}</td>
                    <td className="p-2 font-mono text-[11px] text-center font-bold text-slate-700">{r.expuestos || '-'}</td>
                    <td className="p-2 font-mono text-[9.5px] text-center text-slate-500">
                      P:{r.probabilidad ? r.probabilidad[0] : '-'}<br />C:{r.consecuencia ? r.consecuencia[0] : '-'}
                    </td>
                    <td className="p-2 text-center">
                      <span
                        style={{
                          backgroundColor: r.nivel === 'Crítico' || r.nivel === 'Alto' ? '#fee2e2' : r.nivel === 'Medio' ? '#fef3c7' : r.nivel === 'Bajo' ? '#dcfce7' : '#f1f5f9',
                          color: r.nivel === 'Crítico' || r.nivel === 'Alto' ? '#991b1b' : r.nivel === 'Medio' ? '#92400e' : r.nivel === 'Bajo' ? '#166534' : '#475569'
                        }}
                        className="font-mono px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase inline-block"
                      >
                        {r.nivel || '-'}
                      </span>
                    </td>
                    <td className="p-2">
                      <div className="text-[11px] font-semibold text-slate-900">{r.medida || '-'}</div>
                      <div className="flex flex-col gap-0.5 mt-1 text-[9.5px] text-slate-500">
                        {r.responsable && <div><strong>Resp:</strong> {r.responsable}</div>}
                        {r.plazo && <div><strong>Plazo:</strong> {new Date(r.plazo + 'T12:00:00Z').toLocaleDateString('es-AR')}</div>}
                        {r.estado && <div className="font-mono uppercase font-bold text-slate-700">{r.estado}</div>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 mb-5">
            <FieldBox fullWidth label="Riesgos Físicos Presentes" value={data.riesgos?.fisicos} />
            <FieldBox fullWidth label="Riesgos Químicos / Ambiental" value={data.riesgos?.quimicos} />
            <FieldBox fullWidth label="Riesgos Biológicos" value={data.riesgos?.biologicos} />
            <FieldBox fullWidth label="Riesgos Ergonómicos" value={data.riesgos?.ergonomicos} />
            <FieldBox fullWidth label="Riesgos Eléctricos" value={data.riesgos?.electricos} />
            <FieldBox fullWidth label="Riesgos de Trabajo en Altura" value={data.riesgos?.trabajoAltura} />
          </div>
        )}

        <SectionHeader title="2.2 Medidas Preventivas Generales" icon={ShieldCheck} />
        <div className="grid grid-cols-1 gap-2.5">
          <FieldBox fullWidth label="Medidas Generales y Procedimientos" value={data.riesgos?.medidasPreventivas} />
          <FieldBox fullWidth label="Observaciones / Recomendaciones" value={data.riesgos?.observaciones} />
        </div>
        {renderAdjuntos(data.riesgos?.adjuntos)}
      </div>

      {/* CAPÍTULO 3: PROTECCIÓN CONTRA INCENDIOS */}
      <ChapterDivider title="Protección Contra Incendios" subtitle="Carga de fuego, medios de extinción, detección y evacuación" icon={Flame} chapterNum={3} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="3.1 Análisis de Carga de Fuego (Dec. 351/79 Anexo VII)" icon={Flame} />
        <div className="grid grid-cols-2 gap-3 mb-4">
          <FieldBox label="Carga de Fuego (Kg/m² madera eq.)" value={data.incendio?.cargaFuego} />
          <FieldBox label="Riesgo de Incendio" value={data.incendio?.riesgoIncendio} />
        </div>

        <SectionHeader title="3.2 Medios de Extinción" icon={Flame} />
        <div className="grid grid-cols-2 gap-3 mb-4">
          <FieldBox label="Cantidad Total de Extintores" value={data.incendio?.cantidadExtintores} />
          <FieldBox label="Tipo de Extintores" value={data.incendio?.tipoExtintores} />
        </div>

        <SectionHeader title="3.3 Instalaciones Fijas y Evacuación" icon={Building2} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Plan de Evacuación" active={!!data.incendio?.planEvacuacion} />
            <Tag label="Sistema Detección/Alarma" active={!!data.incendio?.sistemaDeteccion} />
            <Tag label="Red Hidrantes" active={!!data.incendio?.redHidrantes} />
            <Tag label="Brigada de Emergencia" active={!!data.incendio?.brigadaEmergencia} />
            <Tag label="Plano de Evacuación" active={!!data.incendio?.planoEvacuacion} />
            <Tag label="Luces de Emergencia" active={!!data.incendio?.lucesEmergencia} />
            <Tag label="Rociadores Automáticos" active={!!data.incendio?.rociadores} />
            <Tag label="Pulsadores Alarma" active={!!data.incendio?.alarmaManual} />
          </div>
          <FieldBox fullWidth label="Fecha Último Simulacro" value={data.incendio?.fechaSimulacro} />
        </div>
        {renderAdjuntos(data.incendio?.adjuntos)}
      </div>

      {/* CAPÍTULO 4: ELEMENTOS DE PROTECCIÓN PERSONAL */}
      <ChapterDivider title="EPP y Capacitaciones" subtitle="Elementos de protección personal (Res. 299/11) y plan de formación" icon={ShieldCheck} chapterNum={4} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="4.1 Elementos de Protección Entregados" icon={ShieldCheck} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Ropa de Trabajo" active={!!data.epp?.ropaTrabajo} />
            <Tag label="Calzado de Seguridad" active={!!data.epp?.calzadoSeguridad} />
            <Tag label="Protección Ocular" active={!!data.epp?.proteccionOcular} />
            <Tag label="Protección Auditiva" active={!!data.epp?.proteccionAuditiva} />
            <Tag label="Protección Respiratoria" active={!!data.epp?.proteccionRespiratoria} />
            <Tag label="Casco de Seguridad" active={!!data.epp?.cascoSeguridad} />
            <Tag label="Guantes de Seguridad" active={!!data.epp?.guantesSeguridad} />
            <Tag label="Arnés de Seguridad" active={!!data.epp?.arnesSeguridad} />
            <Tag label="Protección Facial" active={!!data.epp?.proteccionFacial} />
            <Tag label="Chaleco Reflectivo" active={!!data.epp?.chalecoReflectivo} />
          </div>
        </div>

        <SectionHeader title="4.2 Cronograma de Capacitaciones" icon={Building2} />
        <div className="grid grid-cols-1 gap-2.5">
          <FieldBox fullWidth label="Última Capacitación General" value={data.epp?.capacitacionRealizada} />
          <FieldBox fullWidth label="Próxima Capacitación Programada" value={data.epp?.proximaCapacitacion} />
          <FieldBox fullWidth label="Plan Anual de Capacitación" value={data.epp?.planAnualCapacitacion} />
        </div>
        {renderAdjuntos(data.epp?.adjuntos)}
      </div>

      {/* CAPÍTULO 5: MEDIO AMBIENTE LABORAL */}
      <ChapterDivider title="Medio Ambiente Laboral" subtitle="Estudios y protocolos de higiene ocupacional (Res. SRT 905/15)" icon={Wind} chapterNum={5} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="5.1 Estudios y Mediciones Reglamentarias" icon={Wind} />
        <div className="bg-white rounded-md border border-slate-300 overflow-hidden mb-4">
          <table className="w-full border-collapse table-fixed">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300">
                <th style={{ width: '25%' }} className="text-left p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Estudio</th>
                <th style={{ width: '11%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Fecha</th>
                <th style={{ width: '13%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Medido</th>
                <th style={{ width: '11%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Límite</th>
                <th style={{ width: '13%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Protocolo</th>
                <th style={{ width: '15%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Ejecutor</th>
                <th style={{ width: '12%' }} className="text-center p-2 font-mono text-[10px] font-bold text-slate-700 uppercase">Estado</th>
              </tr>
            </thead>
            <tbody>
              {(data.ambiente?.estudios && data.ambiente.estudios.length > 0) ? (
                data.ambiente.estudios.map((est: any, idx: number) => (
                  <AmbienteRow
                    key={idx}
                    label={est.nombre}
                    apto={est.apto !== false}
                    fecha={est.fecha}
                    valor={est.valor}
                    limite={est.limite}
                    protocolo={est.protocolo}
                    empresa={est.empresa}
                    unit={est.unidad || ''}
                  />
                ))
              ) : (
                <>
                  <AmbienteRow label="Iluminación en Puestos (Res. 84/12)" apto={data.ambiente?.iluminacionApto !== false} fecha={data.ambiente?.iluminacionFecha} valor={data.ambiente?.iluminacionValor} limite={data.ambiente?.iluminacionLimite} protocolo={data.ambiente?.iluminacionProtocolo} empresa={data.ambiente?.iluminacionEmpresa} unit="lux" />
                  <AmbienteRow label="Nivel de Ruido (Res. 85/12)" apto={data.ambiente?.ruidoApto !== false} fecha={data.ambiente?.ruidoFecha} valor={data.ambiente?.ruidoValor} limite={data.ambiente?.ruidoLimite} protocolo={data.ambiente?.ruidoProtocolo} empresa={data.ambiente?.ruidoEmpresa} unit="dB(A)" />
                  <AmbienteRow label="Puesta a Tierra (Res. 900/15)" apto={data.ambiente?.puestaTierraApto !== false} fecha={data.ambiente?.puestaTierraFecha} valor={data.ambiente?.puestaTierraValor} limite={data.ambiente?.puestaTierraLimite} protocolo={data.ambiente?.puestaTierraProtocolo} empresa={data.ambiente?.puestaTierraEmpresa} unit="Ohms" />
                  <AmbienteRow label="Estrés Térmico (Res. 295/03)" apto={data.ambiente?.estresTermicoApto !== false} fecha={data.ambiente?.estresTermicoFecha} valor={data.ambiente?.estresTermicoValor} limite={data.ambiente?.estresTermicoLimite} protocolo={data.ambiente?.estresTermicoProtocolo} empresa={data.ambiente?.estresTermicoEmpresa} unit="°TGBH" />
                  <AmbienteRow label="Ventilación (Dec. 351/79)" apto={data.ambiente?.ventilacionApto !== false} fecha={data.ambiente?.ventilacionFecha} valor={data.ambiente?.ventilacionValor} limite={data.ambiente?.ventilacionLimite} protocolo={data.ambiente?.ventilacionProtocolo} empresa={data.ambiente?.ventilacionEmpresa} unit="Ren/h" />
                  <AmbienteRow label="Contaminantes Químicos (Res. 295/03)" apto={data.ambiente?.contaminantesApto !== false} fecha={data.ambiente?.contaminantesFecha} valor={data.ambiente?.contaminantesValor} limite={data.ambiente?.contaminantesLimite} protocolo={data.ambiente?.contaminantesProtocolo} empresa={data.ambiente?.contaminantesEmpresa} unit="mg/m³" />
                </>
              )}
            </tbody>
          </table>
        </div>
        {renderAdjuntos(data.ambiente?.adjuntos)}
      </div>

      {/* CAPÍTULO 6: INSTALACIONES Y MÁQUINAS */}
      <ChapterDivider title="Instalaciones y Máquinas" subtitle="Condiciones de seguridad según Dec. 351/79 (Caps. 14 al 16)" icon={Wrench} chapterNum={6} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="6.1 Instalaciones Eléctricas (Cap. 14)" icon={AlertTriangle} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Tableros frentes muertos" active={!!data.instalaciones?.tablerosElectricos} />
            <Tag label="Protecciones (Dif/Termo)" active={!!data.instalaciones?.proteccionDiferencial} />
            <Tag label="Puesta a Tierra Conectada" active={!!data.instalaciones?.patVerificada} />
            <Tag label="Certificado Electricista" active={!!data.instalaciones?.certificadoElectricista} />
          </div>
          <FieldBox fullWidth label="Estado General del Cableado" value={data.instalaciones?.estadoCableado} />
        </div>

        <SectionHeader title="6.2 Máquinas y Herramientas (Caps. 15-16)" icon={Wrench} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Guardas de Protección" active={!!data.instalaciones?.guardasProteccion} />
            <Tag label="Paros de Emergencia" active={!!data.instalaciones?.parosEmergencia} />
            <Tag label="Mantenimiento Preventivo" active={!!data.instalaciones?.mantenimientoPreventivo} />
            <Tag label="Instructivos / Hojas Seg." active={!!data.instalaciones?.hojasSeguridad} />
          </div>
        </div>

        <SectionHeader title="6.3 Gas y Aparatos Sometidos a Presión" icon={Flame} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Instalación Aprobada" active={!!data.instalaciones?.gasHabilitacion} />
            <Tag label="Válvulas Corte Rápido" active={!!data.instalaciones?.gasValvulas} />
            <Tag label="Detector Fugas/CO" active={!!data.instalaciones?.gasDetector} />
            <Tag label="Compresores s/Norma" active={!!data.instalaciones?.gasEnargas} />
          </div>
        </div>
        {renderAdjuntos(data.instalaciones?.adjuntos)}
      </div>

      {/* CAPÍTULO 7: ORDEN, LIMPIEZA Y SEÑALIZACIÓN */}
      <ChapterDivider title="Orden, Limpieza y Señalización" subtitle="Condiciones generales de seguridad, servicios y primeros auxilios" icon={PackageSearch} chapterNum={7} />
      <div className="chapter-content-page p-2">
        <SectionHeader title="7.1 Orden y Circulación" icon={PackageSearch} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Pasajes Libres (70cm+)" active={!!data.orden?.pasajesLibres} />
            <Tag label="Almacenamiento Delimitado" active={!!data.orden?.almacenamientoDelimitado} />
            <Tag label="Gestión Residuos" active={!!data.orden?.gestionResiduos} />
          </div>
        </div>

        <SectionHeader title="7.2 Señalización Reglamentaria (IRAM 10005)" icon={AlertTriangle} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Cumple Colores/Señales" active={!!data.orden?.iram10005} />
            <Tag label="Vías Escape Señalizadas" active={!!data.orden?.senalizacionEscape} />
            <Tag label="Zonas Peligrosas Demarcadas" active={!!data.orden?.zonasPeligrosas} />
          </div>
        </div>

        <SectionHeader title="7.3 Servicios Sanitarios y Primeros Auxilios" icon={ShieldCheck} />
        <div className="bg-slate-50 p-4 rounded-md border border-slate-200 mb-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            <Tag label="Vestuarios Separados" active={!!data.orden?.vestuarios} />
            <Tag label="Comedor Aislado" active={!!data.orden?.comedor} />
            <Tag label="Botiquín Completo" active={!!data.orden?.botiquinCompleto} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FieldBox label="Cantidad Sanitarios/Duchas" value={data.orden?.sanitariosCantidad} />
            <FieldBox label="Responsable Primeros Aux." value={data.orden?.responsablePrimerosAuxilios} />
            <FieldBox fullWidth label="Distancia a Centro Asistencial (km)" value={data.orden?.distanciaCentroAsistencial} />
          </div>
        </div>
        {renderAdjuntos(data.orden?.adjuntos)}
      </div>

      {/* CAPÍTULO 8: FIRMAS Y CIERRE */}
      <ChapterDivider title="Declaración y Cierre" subtitle="Declaración jurada profesional y conformidades legales" icon={PenTool} chapterNum={8} />
      <div className="chapter-content-page-last p-2">
        <SectionHeader title="8.1 Declaración Jurada de Cierre" icon={PenTool} />
        <div className="bg-slate-50 p-5 rounded-md border border-slate-300 border-l-4 border-l-amber-500 mb-8">
          <p className="m-0 text-xs text-slate-700 leading-relaxed">
            El presente <strong>Legajo Técnico de Higiene y Seguridad en el Trabajo</strong> ha sido elaborado conforme a las disposiciones de la Ley Nacional N° 19.587, su Decreto Reglamentario 351/79, Ley N° 24.557 (L.R.T.) y Res. S.R.T. N° 905/15. Toda la información contenida en este documento reviste carácter de declaración técnica respecto a las condiciones relevadas en la fecha de emisión.
          </p>
        </div>

        <div className="mt-6 avoid-break" style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
          <PdfSignatures
            data={{
              professionalSignature: actSignature,
              professionalName: actName,
              professionalLicense: actLicense,
              professionalStamp: actStamp,
              companyName: data.empresa?.razonSocial || 'Empresa'
            }}
            box1={{
              title: 'REPRESENTANTE EMPRESA',
              subtitle: (data.empresa?.representanteLegal || data.empresa?.razonSocial || 'Firma Representante').toUpperCase(),
              signatureUrl: data.firmas?.representante || null,
              isProfessional: false
            }}
            box2={{
              title: 'PROFESIONAL H&S',
              subtitle: String(actName).toUpperCase(),
              signatureUrl: actSignature || null,
              stampUrl: actStamp || null,
              isProfessional: true,
              license: actLicense || undefined
            }}
            box3={null}
          />
        </div>

        <PdfBrandingFooter />
      </div>
    </div>
  );
}
