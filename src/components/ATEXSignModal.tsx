import React from 'react';
import { X, Printer, Flame, Smartphone, Footprints, Wrench } from 'lucide-react';
import {
  ATEXZoneAssessment,
  ATEX_ZONES_GUIDE,
  getRequiredTempClass
} from '../data/atexData';
import { printElementAsDocument } from '../utils/pdfHelper';

interface ATEXSignModalProps {
  assessment: ATEXZoneAssessment;
  onClose: () => void;
}

export default function ATEXSignModal({ assessment, onClose }: ATEXSignModalProps): React.ReactElement {
  const zoneKey = String(assessment.assignedZone || '1');
  const zoneInfo = ATEX_ZONES_GUIDE[zoneKey] || ATEX_ZONES_GUIDE['1'];
  const minTempClass = getRequiredTempClass(assessment.ignitionTempC);
  const isCritical = zoneKey === '0' || zoneKey === '20';

  const handlePrint = async () => {
    await printElementAsDocument(
      'atex-ex-sign-print',
      `Cartel_EX_Zona_${zoneKey}_${(assessment.areaName || 'Sector').replace(/\s+/g, '_')}`,
      false
    );
  };

  const formatDateAr = (iso?: string) => {
    if (!iso) return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return y && m && d ? `${d}/${m}/${y}` : iso;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B0D10]/85 backdrop-blur-xs overflow-y-auto no-print"
      onClick={onClose}
    >
      <div
        className="bg-[var(--color-surface)] rounded-lg max-w-xl w-full shadow-2xl border border-[var(--color-border)] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-background)]">
          <div>
            <h3 className="m-0 text-sm font-black text-[var(--color-text)] uppercase tracking-wide">
              Cartel Normalizado EX — Atmósfera Explosiva
            </h3>
            <p className="m-0 text-[11px] font-mono text-[var(--color-text-muted)]">
              Directiva 1999/92/CE · IRAM 10005 · IEC 60079
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-md bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)] cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 bg-[#0B0D10] flex justify-center">
          <div
            id="atex-ex-sign-print"
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: '#ffffff',
              border: '4px solid #0f172a',
              borderRadius: '10px',
              overflow: 'hidden',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              color: '#0f172a'
            }}
          >
            {/* Cabecera Amarilla EX */}
            <div
              style={{
                backgroundColor: '#facc15',
                borderBottom: '4px solid #0f172a',
                padding: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '16px'
              }}
            >
              {/* Triángulo EX normalizado SVG */}
              <svg width="76" height="68" viewBox="0 0 100 88" aria-label="Señal EX">
                <polygon
                  points="50,4 96,84 4,84"
                  fill="#facc15"
                  stroke="#0f172a"
                  strokeWidth="7"
                  strokeLinejoin="round"
                />
                <text
                  x="50"
                  y="71"
                  textAnchor="middle"
                  fontSize="36"
                  fontWeight="900"
                  fill="#0f172a"
                  fontFamily="Arial Black, system-ui, sans-serif"
                >
                  EX
                </text>
              </svg>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 900,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#0f172a'
                  }}
                >
                  ATENCIÓN · ÁREA CLASIFICADA
                </div>
                <div
                  style={{
                    fontSize: '20px',
                    fontWeight: 900,
                    lineHeight: 1.1,
                    textTransform: 'uppercase',
                    color: '#0f172a',
                    marginTop: '2px'
                  }}
                >
                  ATMÓSFERA EXPLOSIVA
                </div>
                <div
                  style={{
                    display: 'inline-block',
                    marginTop: '6px',
                    backgroundColor: isCritical ? '#dc2626' : '#0f172a',
                    color: '#ffffff',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: 900,
                    letterSpacing: '0.05em'
                  }}
                >
                  ZONA {zoneKey} · {zoneInfo.epl} ({zoneInfo.category})
                </div>
              </div>
            </div>

            {/* Datos Técnicos del Sector */}
            <div style={{ padding: '14px 16px', backgroundColor: '#ffffff' }}>
              <div style={{ marginBottom: '10px', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '8px' }}>
                <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                  Sector / Instalación
                </div>
                <div style={{ fontSize: '15px', fontWeight: 900, color: '#0f172a' }}>
                  {assessment.areaName || 'Sector Clasificado ATEX'}
                </div>
                <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>
                  {assessment.facilityName} · Estudio N° {assessment.assessmentNumber}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                  marginBottom: '12px'
                }}
              >
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '8px' }}>
                  <div style={{ fontSize: '8.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    Sustancia Presente
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 900, color: '#0f172a', marginTop: '2px' }}>
                    {assessment.substanceName || 'Inflamable / Combustible'}
                  </div>
                </div>
                <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '8px' }}>
                  <div style={{ fontSize: '8.5px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    Clase Térmica / Autoignición
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 900, color: '#b45309', marginTop: '2px' }}>
                    Mín. {minTempClass} {assessment.ignitionTempC ? `(Autoign. ${assessment.ignitionTempC}°C)` : ''}
                  </div>
                </div>
              </div>

              {/* Prohibiciones y Obligaciones */}
              <div
                style={{
                  backgroundColor: '#fef2f2',
                  border: '1.5px solid #dc2626',
                  borderRadius: '6px',
                  padding: '10px',
                  marginBottom: '10px'
                }}
              >
                <div style={{ fontSize: '9.5px', fontWeight: 900, color: '#991b1b', textTransform: 'uppercase', marginBottom: '6px' }}>
                  PROHIBICIONES Y REQUISITOS OBLIGATORIOS DE INGRESO
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '10.5px', fontWeight: 700, color: '#0f172a' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Flame size={13} color="#dc2626" /> Prohibido fumar / llama abierta
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Smartphone size={13} color="#dc2626" /> Prohibido celulares / equipos no Ex
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Footprints size={13} color="#2563eb" /> Calzado antiestático obligatorio
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Wrench size={13} color="#2563eb" /> Herramientas antichispa / Permiso LEL
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '9px',
                  fontWeight: 700,
                  color: '#475569',
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '6px'
                }}
              >
                <span>IEC 60079-10 / Dec. 351/79 Cap. 18</span>
                <span>Auditor: {assessment.auditorName || 'H&S'} · {formatDateAr(assessment.date)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[var(--color-border)] bg-[var(--color-background)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-background)] text-[var(--color-text)] text-xs font-bold cursor-pointer transition-colors"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none text-xs font-black cursor-pointer inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer size={14} /> Imprimir Cartel EX
          </button>
        </div>
      </div>
    </div>
  );
}
