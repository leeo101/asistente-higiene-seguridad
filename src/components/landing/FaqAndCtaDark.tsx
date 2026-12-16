import React, { useState } from 'react';
import { ChevronDown, ArrowRight } from 'lucide-react';

interface FaqAndCtaDarkProps {
  onStart: () => void;
  isDark?: boolean;
}

const FAQS = [
  {
    q: '¿Los protocolos respetan los anexos vigentes de la SRT?',
    a: 'Sí. Las planillas de Puesta a Tierra (Res. 900/15), Iluminación (Res. 84/12), Ruido (Res. 85/12), EPP (Res. 299/11), Autoelevadores (Res. 960/15) y Carga de Fuego (Dec. 351/79 Anexo VII) siguen la estructura técnica exigida en inspecciones y auditorías.',
  },
  {
    q: '¿Puedo probar la app antes de pagar?',
    a: 'Sí. Tenés 4 módulos abiertos (ATS, Control de EPP, Extintores y Checklists) para recorrer, cargar datos reales y ver cómo funciona sin publicidad. Solo activás el plan PRO cuando querés imprimir o descargar el PDF final.',
  },
  {
    q: '¿Funciona en planta o en obra si tengo poca señal?',
    a: 'Sí. Podés cargar formularios y sacar fotos desde el celular en modo obra; los datos se guardan en el dispositivo y se sincronizan con la nube apenas vuelve la conexión.',
  },
  {
    q: '¿Puedo poner mi propio logo y mi número de matrícula en los PDF?',
    a: 'Sí. Cargás tu firma, sello, matrícula profesional y el logo de tu cliente una sola vez, y salen automáticamente en todos los protocolos e informes mensuales.',
  },
  {
    q: '¿Cómo se paga y se puede cancelar?',
    a: 'En Argentina se abona en pesos por Mercado Pago (al equivalente de 2 USD/mes) o por PayPal desde el exterior. No tiene permanencia: podés darlo de baja en cualquier momento.',
  },
];

export default function FaqAndCtaDark({ onStart, isDark = true }: FaqAndCtaDarkProps): React.ReactElement {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const surface = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';

  return (
    <section id="faq" className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
      <div className="max-w-4xl mx-auto">
        <div className="mb-10">
          <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
            PREGUNTAS FRECUENTES
          </span>
          <h2 className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight ${textPrimary}`}>
            Dudas comunes antes de empezar
          </h2>
        </div>

        <div className={`rounded-lg border divide-y ${surface} ${divider}`}>
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className={`w-full px-5 py-4 text-left flex items-center justify-between gap-4 bg-transparent border-0 cursor-pointer ${textPrimary}`}
                >
                  <span className="text-sm sm:text-base font-bold">{item.q}</span>
                  <ChevronDown
                    size={18}
                    className={`shrink-0 transition-transform ${textSecondary} ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className={`px-5 pb-4 text-sm leading-relaxed ${textSecondary}`}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Cierre directo */}
        <div className={`mt-10 rounded-lg border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 ${surface}`}>
          <div className="max-w-xl">
            <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#F59E0B]">
              EMPEZÁ EN 2 MINUTOS
            </span>
            <h3 className={`mt-1 text-xl sm:text-2xl font-extrabold m-0 ${textPrimary}`}>
              Dejá de pelear con Excel cada vez que tenés que entregar un protocolo
            </h3>
            <p className={`mt-2 text-sm m-0 ${textSecondary}`}>
              Entrá gratis, cargá tu primer ATS o planilla de EPP y mirá cómo queda el documento terminado.
            </p>
          </div>

          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-sm font-bold cursor-pointer transition-colors shrink-0"
          >
            <span>Probar gratis</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
