import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Printer, Share2, FileEdit } from 'lucide-react';
import ShareModal from '../components/ShareModal';
import ModuleHeader from '../components/ModuleHeader';
import { usePaywall } from '../hooks/usePaywall';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { printElementAsDocument } from '../utils/pdfHelper';
import { getSavedProfessionalData } from '../utils/jsPdfSignatureHelper';
import ErgonomicsPdfGenerator from '../components/ErgonomicsPdfGenerator';

export default function ErgonomicsReport(): React.ReactElement | null {
  const { requirePro } = usePaywall();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [signature, setSignature] = useState<any>(null);
  const [showShare, setShowShare] = useState(false);
  const [showSignatures, setShowSignatures] = useState({
    operator: true,
    supervisor: true,
    professional: true
  });

  useEffect(() => {
    window.scrollTo(0, 0);
    const id = searchParams.get('id');
    const history = safeGetLocalStorage<any[]>('ergonomics_history', []);
    const found = history.find((item: any) => String(item.id) === String(id));
    if (found) {
      setData(found);
    }

    const proData = getSavedProfessionalData();
    setProfile({
      name: proData.name,
      fullName: proData.name,
      license: proData.license,
      matricula: proData.license,
      profession: proData.profession
    });
    setSignature({
      signature: proData.signature,
      stamp: proData.stamp
    });
  }, [searchParams]);

  if (!data) {
    return (
      <div className="container max-w-[800px] mx-auto py-24 text-center">
        <h3 className="text-lg font-bold mb-4" style={{ color: 'var(--color-text)' }}>
          Estudio ergonómico no encontrado
        </h3>
        <button
          type="button"
          onClick={() => navigate('/ergonomics')}
          className="rounded-lg font-bold text-sm"
          style={{
            backgroundColor: '#F59E0B',
            color: '#0B0D10',
            border: '1px solid #D97706',
            padding: '0.6rem 1.1rem',
            cursor: 'pointer',
            boxShadow: 'none',
            marginBottom: 0
          }}
        >
          Volver a Ergonomía
        </button>
      </div>
    );
  }

  const handlePrint = () => {
    requirePro(() => {
      printElementAsDocument('pdf-content', `Protocolo_Ergonomico_${data.empresa || 'Empresa'}`);
    });
  };

  const shareMessage = `Protocolo de Ergonomía Laboral (Res. SRT 886/15)\nEmpresa: ${data.empresa}\nSector: ${data.sector}\nPuesto: ${data.puesto}\nNivel de Riesgo: ${data.nivelRiesgoGlobal || data.riesgo || 'N/A'}\n\nGenerado con Asistente HYS`;

  return (
    <div className="container pb-24 max-w-[1000px] mx-auto" style={{ paddingTop: '6.5rem' }}>
      <ShareModal
        isOpen={showShare}
        open={showShare}
        onClose={() => setShowShare(false)}
        title={`Protocolo Ergonómico Res. SRT 886/15 – ${data.empresa}`}
        text={shareMessage}
        rawMessage={shareMessage}
        elementIdToPrint="pdf-content"
        fileName={`Protocolo_Ergonomia_Res_SRT_886_15_${(data.empresa || 'empresa').replace(/\s+/g, '_')}.pdf`}
      />

      <div className="no-print">
        <ModuleHeader
          breadcrumbs={[
            { label: 'Inicio', to: '/' },
            { label: 'Ergonomía', to: '/ergonomics' },
            { label: data.puesto || 'Protocolo A4' }
          ]}
          title={`Protocolo A4 — ${data.empresa || 'Empresa'}`}
          subtitle={`Res. SRT 886/15 · ${data.sector || 'Sector'} · ${data.puesto || 'Puesto'}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/ergonomics-form', { state: { editData: data } })}
                className="rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  padding: '0.55rem 0.9rem',
                  cursor: 'pointer',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
              >
                <FileEdit size={14} /> Editar
              </button>
              <button
                type="button"
                onClick={() => requirePro(() => setShowShare(true))}
                className="rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                  padding: '0.55rem 0.9rem',
                  cursor: 'pointer',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
              >
                <Share2 size={14} /> Compartir
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: '1px solid #D97706',
                  padding: '0.58rem 1rem',
                  cursor: 'pointer',
                  boxShadow: 'none',
                  marginBottom: 0
                }}
              >
                <Printer size={15} /> Imprimir / PDF
              </button>
            </div>
          }
        />
      </div>

      {/* Selector de Firmas (no imprime) */}
      <div
        className="no-print mb-4 p-3.5 rounded-lg flex items-center gap-5 flex-wrap"
        style={{
          backgroundColor: 'var(--color-surface)',
          border: '1px solid var(--color-border)'
        }}
      >
        <span className="font-mono text-[10px] font-bold uppercase" style={{ color: 'var(--color-text-light)' }}>
          Firmas en el protocolo:
        </span>
        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
          <input
            type="checkbox"
            checked={showSignatures.operator}
            onChange={(e) => setShowSignatures((s) => ({ ...s, operator: e.target.checked }))}
            className="accent-amber-500"
          />
          Operador / Trabajador
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
          <input
            type="checkbox"
            checked={showSignatures.supervisor}
            onChange={(e) => setShowSignatures((s) => ({ ...s, supervisor: e.target.checked }))}
            className="accent-amber-500"
          />
          Supervisor / Empleador
        </label>
        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold" style={{ color: 'var(--color-text)' }}>
          <input
            type="checkbox"
            checked={showSignatures.professional}
            onChange={(e) => setShowSignatures((s) => ({ ...s, professional: e.target.checked }))}
            className="accent-amber-500"
          />
          Profesional Actuante
        </label>
      </div>

      {/* Protocolo Oficial Generado */}
      <div
        className="bg-white rounded-lg p-2 sm:p-4 overflow-x-auto"
        style={{ border: '1px solid var(--color-border)' }}
      >
        <ErgonomicsPdfGenerator
          data={data}
          profile={profile}
          signature={signature}
          showSignatures={showSignatures}
        />
      </div>
    </div>
  );
}
