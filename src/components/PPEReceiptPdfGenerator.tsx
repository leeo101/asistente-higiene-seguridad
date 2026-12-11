import React, { useState, useEffect } from 'react';
import CompanyLogo from './CompanyLogo';
import PdfSignatures from './PdfSignatures';
import ReportContentRenderer from './reports/ReportContentRenderer';
import { formatPPEDateAr, getPPEExpiryIso } from '../utils/ppeHelpers';

export interface PPEReceiptData {
  razonSocial?: string;
  cuit?: string;
  direccion?: string;
  localidad?: string;
  trabajadorNombre?: string;
  trabajadorDni?: string;
  puestoTrabajo?: string;
  observaciones?: string;
  workerSignature?: string | null;
  professionalSignature?: string | null;
  professionalName?: string | null;
  professionalLicense?: string | null;
  professionalTitle?: string | null;
}

interface PPEReceiptPdfGeneratorProps {
  items?: any[];
  receiptData?: PPEReceiptData;
  customId?: string;
  orientation?: 'portrait' | 'landscape';
}

export default function PPEReceiptPdfGenerator({
  items = [],
  receiptData,
  customId,
  orientation = 'portrait',
}: PPEReceiptPdfGeneratorProps): React.ReactElement | null {
  const [employerData, setEmployerData] = useState({
    razonSocial: '',
    cuit: '',
    direccion: '',
    localidad: '',
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('personalData');
      if (saved) {
        const pd = JSON.parse(saved);
        setEmployerData({
          razonSocial: pd.company || pd.name || '',
          cuit: pd.cuit || '',
          direccion: pd.address || '',
          localidad: pd.city || pd.province || '',
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const emp = {
    razonSocial: receiptData?.razonSocial || employerData.razonSocial || '-',
    cuit: receiptData?.cuit || employerData.cuit || '-',
    direccion: receiptData?.direccion || employerData.direccion || '-',
    localidad: receiptData?.localidad || employerData.localidad || '-',
  };

  const firstItem = items.length > 0 ? items[0] : null;
  const workerName = receiptData?.trabajadorNombre || firstItem?.responsible || '-';
  const workerDni = receiptData?.trabajadorDni || firstItem?.workerDni || '-';
  const workerPosition = receiptData?.puestoTrabajo || firstItem?.puesto || '-';
  const workerSignature =
    receiptData?.workerSignature || items.find((i) => i?.signature)?.signature || null;

  let actSignature = receiptData?.professionalSignature || null;
  let actName = receiptData?.professionalName || null;
  let actLic = receiptData?.professionalLicense || null;
  let actTitle = receiptData?.professionalTitle || null;

  try {
    const lsPersonal = typeof window !== 'undefined' ? localStorage.getItem('personalData') : null;
    const lsStamp = typeof window !== 'undefined' ? localStorage.getItem('signatureStampData') : null;
    const legacySig = typeof window !== 'undefined' ? localStorage.getItem('capturedSignature') : null;
    if (!actSignature) {
      if (lsStamp) {
        const parsed = JSON.parse(lsStamp);
        actSignature = parsed.signature || legacySig || null;
      } else if (legacySig) {
        actSignature = legacySig;
      }
    }
    if (lsPersonal) {
      const pd = JSON.parse(lsPersonal);
      actName = actName || pd.fullName || pd.name || null;
      actLic = actLic || pd.matricula || pd.license || null;
      actTitle = actTitle || pd.profession || null;
    }
  } catch {
    // ignore
  }

  const isLandscape = orientation === 'landscape';
  const totalRows = Math.max(items.length, isLandscape ? 9 : 11);
  const rows = Array.from({ length: totalRows }).map((_, idx) => items[idx] || null);

  return (
    <div className="w-full print:m-0 print:p-0">
      <div
        id={customId || 'ppe-receipt-pdf'}
        className={`pdf-container print-area w-full ${
          isLandscape ? 'max-w-[297mm]' : 'max-w-[210mm]'
        } p-[8mm_10mm] bg-[#ffffff] text-[#0f172a] box-border m-[0_auto] text-[8.5pt] font-sans`}
      >
        <style type="text/css" media="print">
          {`
            @page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 8mm; }
            body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; background: #ffffff !important; }
            .no-print { display: none !important; }
            .print-area { box-shadow: none !important; margin: 0 !important; padding: 0 !important; width: 100% !important; max-width: none !important; border: none !important; border-radius: 0 !important; min-height: auto !important; height: auto !important; position: static !important; }
            td, th { padding: 4px 5px; border: 1px solid #1e293b; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          `}
        </style>

        {/* Encabezado Oficial Res. SRT 299/11 */}
        <div className="flex justify-between items-center pb-2.5 mb-2.5 border-b-2 border-slate-900">
          <div className="w-[130px] shrink-0">
            <CompanyLogo style={{ maxHeight: '42px', maxWidth: '125px', objectFit: 'contain' }} />
          </div>
          <div className="text-center flex-1 px-2">
            <div className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[6.5pt] font-black uppercase tracking-wider mb-1">
              Resolución S.R.T. N° 299/11 — Anexo I · Res. SIyC 18/25 (Marcado AR)
            </div>
            <h2 className="m-0 text-[10.5pt] font-black uppercase tracking-tight text-slate-900 leading-tight">
              CONSTANCIA DE ENTREGA DE ROPA DE TRABAJO Y ELEMENTOS DE PROTECCIÓN PERSONAL
            </h2>
          </div>
          <div className="w-[110px] text-right text-[7.5pt] font-bold text-slate-600 shrink-0">
            <div>Hoja N°: 1 / 1</div>
            <div className="text-[6.5pt] font-mono text-slate-500 mt-0.5">
              {items.length} ítem(s)
            </div>
          </div>
        </div>

        {/* Datos del Empleador */}
        <table className="w-full border-collapse mb-2 text-[7.5pt]" style={{ tableLayout: 'fixed' }}>
          <tbody>
            <tr className="bg-slate-100">
              <td colSpan={2} className="font-black text-center text-[7.5pt] py-1 border border-slate-800 uppercase tracking-wide">
                1. Datos del Empleador / Establecimiento
              </td>
            </tr>
            <tr>
              <td className="w-1/2 px-2 py-1 border border-slate-800">
                <strong>Razón Social:</strong> {emp.razonSocial}
              </td>
              <td className="w-1/2 px-2 py-1 border border-slate-800">
                <strong>C.U.I.T. N°:</strong> {emp.cuit}
              </td>
            </tr>
            <tr>
              <td className="px-2 py-1 border border-slate-800">
                <strong>Dirección:</strong> {emp.direccion}
              </td>
              <td className="px-2 py-1 border border-slate-800">
                <strong>Localidad / Provincia:</strong> {emp.localidad}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Datos del Trabajador */}
        <table className="w-full border-collapse mb-2 text-[7.5pt]" style={{ tableLayout: 'fixed' }}>
          <tbody>
            <tr className="bg-slate-100">
              <td colSpan={3} className="font-black text-center text-[7.5pt] py-1 border border-slate-800 uppercase tracking-wide">
                2. Datos del Trabajador Receptor
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="w-[66%] px-2 py-1 border border-slate-800">
                <strong>Apellido y Nombre:</strong> {workerName}
              </td>
              <td className="w-[34%] px-2 py-1 border border-slate-800">
                <strong>D.N.I. / C.U.I.L.:</strong> {workerDni}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="px-2 py-1 border border-slate-800">
                <strong>Puesto de Trabajo / Sector:</strong> {workerPosition}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Declaración Legal Art. 3 Res. 299/11 */}
        <p className="text-[7pt] text-justify mb-2 leading-snug text-slate-700 bg-slate-50 p-1.5 rounded border border-slate-300">
          Con la firma del presente documento el trabajador declara conocer los riesgos a los que está expuesto en su puesto de trabajo y haber recibido información y capacitación práctica respecto del uso adecuado, conservación, mantenimiento y cuidado de los elementos de protección personal provistos (Ley 19.587 Art. 8-9, Dec. 351/79 Cap. 19 y Res. SRT 299/11 Art. 3°). El trabajador se compromete a utilizarlos durante toda la jornada laboral y a solicitar su reposición ante desgaste, rotura o vencimiento. Los EPP críticos entregados cumplen con el Marcado &quot;AR&quot; y trazabilidad vigentes (Res. SIyC 18/25).
        </p>

        {/* Tabla Oficial de EPPs Entregados */}
        <table className="w-full border-collapse mb-2 text-[7pt]" style={{ tableLayout: 'fixed' }}>
          <thead>
            <tr className="bg-slate-800 text-white text-center font-black uppercase">
              <th className="w-[20%] py-1.5 px-1 border border-slate-800">Producto / EPP (Talle)</th>
              <th className="w-[15%] py-1.5 px-1 border border-slate-800">Marca / Modelo</th>
              <th className="w-[18%] py-1.5 px-1 border border-slate-800">Certificación (SÍ/NO · IRAM/AR)</th>
              <th className="w-[6%] py-1.5 px-1 border border-slate-800">Cant.</th>
              <th className="w-[11%] py-1.5 px-1 border border-slate-800">Entrega</th>
              <th className="w-[11%] py-1.5 px-1 border border-slate-800">Vencimiento</th>
              <th className="w-[19%] py-1.5 px-1 border border-slate-800">Firma Trabajador</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, i) => {
              const expiryIso = item ? getPPEExpiryIso(item.purchaseDate, item.lifeMonths) : null;
              const hasCert = Boolean(
                item && ((item.certStandard && item.certNumber) || item.hasARMark)
              );
              const rowSig = item?.signature || workerSignature;
              return (
                <tr key={i} className={`h-[26px] ${i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                  <td className="px-1.5 py-0.5 border border-slate-700 font-semibold leading-tight">
                    {item ? (
                      <>
                        <span>{item.type}</span>
                        {item.size ? <span className="text-slate-600 font-normal"> (T: {item.size})</span> : null}
                        {item.batchNumber ? (
                          <div className="text-[6pt] text-slate-500 font-mono">Lote: {item.batchNumber}</div>
                        ) : null}
                      </>
                    ) : null}
                  </td>
                  <td className="px-1.5 py-0.5 border border-slate-700 text-center leading-tight">
                    {item ? [item.brand, item.model || item.custom].filter(Boolean).join(' · ') || '-' : ''}
                  </td>
                  <td className="px-1.5 py-0.5 border border-slate-700 text-center leading-tight">
                    {item ? (
                      <div>
                        <span className={`font-black ${hasCert ? 'text-emerald-800' : 'text-rose-700'}`}>
                          {hasCert ? 'SÍ' : 'NO'}
                        </span>
                        {item.hasARMark ? <span className="ml-1 font-bold text-blue-800">[AR]</span> : null}
                        <div className="text-[6.2pt] text-slate-700 truncate">
                          {[item.certStandard, item.certNumber].filter(Boolean).join(' ') || '-'}
                        </div>
                      </div>
                    ) : null}
                  </td>
                  <td className="px-1 py-0.5 border border-slate-700 text-center font-black">
                    {item ? item.quantity || '1' : ''}
                  </td>
                  <td className="px-1 py-0.5 border border-slate-700 text-center font-mono">
                    {item ? formatPPEDateAr(item.purchaseDate) : ''}
                  </td>
                  <td className="px-1 py-0.5 border border-slate-700 text-center font-mono">
                    {item && expiryIso ? formatPPEDateAr(expiryIso) : ''}
                  </td>
                  <td className="px-1 py-0.5 border border-slate-700 text-center align-middle">
                    {item && rowSig ? (
                      <img
                        src={rowSig}
                        alt="Firma"
                        style={{ maxHeight: '20px', maxWidth: '80px', margin: '0 auto', objectFit: 'contain' }}
                      />
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {receiptData?.observaciones && (
          <div className="mb-2 p-2 bg-slate-50 border border-slate-400 rounded text-[7.5pt]">
            <span className="font-black text-[6.8pt] text-slate-700 uppercase block mb-0.5">
              Observaciones / Condiciones Particulares de Entrega:
            </span>
            <ReportContentRenderer content={receiptData.observaciones} />
          </div>
        )}

        {/* Firmas Finales */}
        <div className="mt-2">
          <PdfSignatures
            compact={true}
            hideFooter={true}
            data={{
              ...receiptData,
              showSignatures: { operator: true, professional: true, supervisor: false },
            }}
            box1={{
              title: 'FIRMA Y ACLARACIÓN DEL TRABAJADOR',
              subtitle: (workerName || 'Trabajador Receptor').toUpperCase(),
              signatureUrl: workerSignature,
              isProfessional: false,
            }}
            box2={{
              title: (actTitle || 'PROFESIONAL DE HIGIENE Y SEGURIDAD').toUpperCase(),
              subtitle: (actName || 'Profesional').toUpperCase(),
              signatureUrl: actSignature,
              isProfessional: true,
              license: actLic,
            }}
            box3={null}
          />
        </div>

        <div className="text-center mt-2 pt-1.5 border-t border-slate-200 text-[6.5pt] text-slate-500">
          Constancia generada con Asistente de Higiene y Seguridad — Modelo Oficial Anexo I · Res. S.R.T. N° 299/11 &amp; Res. SIyC 18/25
        </div>
      </div>
    </div>
  );
}
