import React from 'react';
import { X, Printer, AlertTriangle, Zap } from 'lucide-react';
import { printElementAsDocument } from '../utils/pdfHelper';
import {
  type ArcFlashPermitData,
  PPE_CATEGORY_DESCRIPTIONS,
  calculateShockBoundaries
} from '../data/arcFlashData';

export default function ArcFlashLabelModal({
  permit,
  onClose
}: {
  permit: ArcFlashPermitData | null;
  onClose: () => void;
}) {
  if (!permit) return null;

  const isDanger = permit.ppeCategory === 'prohibited' || permit.calculatedIncidentEnergyCalCm2 > 40 || permit.nominalVoltageV > 1000;
  const shock = calculateShockBoundaries(permit.nominalVoltageV);
  const lal = permit.limitedApproachMeters ?? shock.limitedApproachMeters;
  const lar = permit.restrictedApproachMeters ?? shock.restrictedApproachMeters;
  const ppeDesc = (PPE_CATEGORY_DESCRIPTIONS as any)[permit.ppeCategory];

  const formatDateAr = (iso?: string) => {
    if (!iso) return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return y && m && d ? `${d}/${m}/${y}` : iso;
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[10000] bg-[#0B0D10]/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-background)]">
          <div>
            <h3 className="m-0 text-sm font-black text-[var(--color-text)] uppercase tracking-wide flex items-center gap-2">
              <Zap size={16} className="text-[#F59E0B]" /> Etiqueta de Tablero NFPA 70E
            </h3>
            <p className="m-0 text-[11px] font-mono text-[var(--color-text-muted)]">
              Art. 130.5(H) · {permit.nominalVoltageV <= 1000 ? 'Res. SRT 3068/14' : 'Res. SRT 592/04'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => printElementAsDocument('arc-flash-sticker-print', `Etiqueta_ArcFlash_${permit.panelOrEquipmentTag}`)}
              className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-black text-xs border-none cursor-pointer inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer size={14} /> Imprimir Sticker
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="p-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 bg-[#0B0D10]">

        {/* Etiqueta imprimible conforme NFPA 70E Art. 130.5(H) */}
        <div
          id="arc-flash-sticker-print"
          style={{
            backgroundColor: '#ffffff',
            color: '#0f172a',
            border: `4px solid ${isDanger ? '#dc2626' : '#ea580c'}`,
            borderRadius: '10px',
            overflow: 'hidden',
            fontFamily: 'Inter, Arial, sans-serif'
          }}
        >
          {/* Franja superior PELIGRO / ADVERTENCIA */}
          <div
            style={{
              backgroundColor: isDanger ? '#dc2626' : '#f97316',
              color: '#ffffff',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              borderBottom: '3px solid #0f172a'
            }}
          >
            <AlertTriangle size={24} />
            <span style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '2px' }}>
              {isDanger ? 'PELIGRO' : 'ADVERTENCIA'}
            </span>
          </div>

          <div style={{ padding: '12px 14px', fontSize: '12px', lineHeight: 1.45 }}>
            <div style={{ textAlign: 'center', fontWeight: 900, fontSize: '13px', marginBottom: '10px', textTransform: 'uppercase' }}>
              Riesgo de Arco Eléctrico y Choque Eléctrico — Usar EPP Obligatorio
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '10px' }}>
              <div style={{ border: '1.5px solid #cbd5e1', borderRadius: '6px', padding: '6px 8px', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Energía Incidente</div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: isDanger ? '#dc2626' : '#ea580c' }}>
                  {permit.calculatedIncidentEnergyCalCm2} cal/cm²
                </div>
                <div style={{ fontSize: '10px', color: '#64748b' }}>a {permit.workingDistanceCm} cm de distancia</div>
              </div>

              <div style={{ border: '1.5px solid #cbd5e1', borderRadius: '6px', padding: '6px 8px', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Frontera de Arco</div>
                <div style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a' }}>
                  {permit.arcFlashBoundaryMeters} m
                </div>
                <div style={{ fontSize: '10px', color: '#64748b' }}>Categoría EPP: {permit.ppeCategory === 'prohibited' ? 'PROHIBIDO' : `CAT ${permit.ppeCategory}`}</div>
              </div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '8px' }}>
              <tbody>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '4px 0', fontWeight: 800 }}>Tensión Nominal del Sistema:</td>
                  <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 900 }}>{permit.nominalVoltageV} V</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '4px 0', fontWeight: 800 }}>Límite Aproximación Limitada (LAL):</td>
                  <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 900 }}>{lal} m</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '4px 0', fontWeight: 800 }}>Límite Aproximación Restringida (LAR):</td>
                  <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 900 }}>{lar} m</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '4px 0', fontWeight: 800 }}>Guantes Dieléctricos Mínimos:</td>
                  <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 900 }}>Clase {permit.gloveClass} (IRAM 3604)</td>
                </tr>
              </tbody>
            </table>

            <div style={{ padding: '6px 8px', backgroundColor: '#fef3c7', border: '1px solid #f59e0b', borderRadius: '6px', fontSize: '10.5px', fontWeight: 700, marginBottom: '8px' }}>
              EPP Requerido: {ppeDesc?.desc || 'Ropa ignífuga certificada AR'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9.5px', color: '#475569', fontWeight: 700, borderTop: '1px solid #cbd5e1', paddingTop: '6px' }}>
              <span>Equipo: {permit.panelOrEquipmentTag}</span>
              <span>Estudio: {formatDateAr(permit.date)}</span>
              <span>{permit.nominalVoltageV <= 1000 ? 'Res. SRT 3068/14' : 'Res. SRT 592/04'}</span>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
