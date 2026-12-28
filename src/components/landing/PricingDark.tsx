import React from 'react';
import { Check, ArrowRight, ShieldCheck } from 'lucide-react';

interface PricingDarkProps {
  onStart: () => void;
  isDark?: boolean;
}

export default function PricingDark({ onStart, isDark = true }: PricingDarkProps): React.ReactElement {
  const surface = isDark ? 'bg-[#13161B] border-[#232830]' : 'bg-[#FFFFFF] border-[#E2E8F0]';
  const textPrimary = isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]';
  const textSecondary = isDark ? 'text-[#94A3B8]' : 'text-[#475569]';
  const divider = isDark ? 'border-[#232830]' : 'border-[#E2E8F0]';
  const btnSecondary = isDark
    ? 'bg-[#0B0D10] hover:bg-[#1A1F27] text-[#F8FAFC] border-[#232830]'
    : 'bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#0F172A] border-[#E2E8F0]';

  return (
    <section id="precios" className={`py-16 sm:py-20 px-4 sm:px-8 border-t ${divider}`}>
      <div className="max-w-5xl mx-auto">
        <div className="max-w-2xl mb-10">
          <span className={`font-mono text-[11px] uppercase tracking-wider font-semibold ${textSecondary}`}>
            PLANES CLAROS · SIN LETRA CHICA
          </span>
          <h2 className={`mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight ${textPrimary}`}>
            Probalo gratis en obra y activá PRO cuando necesites exportar
          </h2>
          <p className={`mt-2 text-sm sm:text-base ${textSecondary}`}>
            Sin publicidad. Podés entrar, recorrer la app y cargar datos reales antes de pagar un peso.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Plan Gratuito */}
          <div className={`rounded-lg border p-6 sm:p-8 flex flex-col justify-between ${surface}`}>
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className={`text-lg font-bold m-0 ${textPrimary}`}>Prueba Gratis</h3>
                <span className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${divider} ${textSecondary}`}>
                  SIN TARJETA
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 mb-2">
                <span className={`text-4xl font-extrabold tracking-tight ${textPrimary}`}>$0</span>
                <span className={`text-sm ${textSecondary}`}>/ para probar</span>
              </div>
              <p className={`text-sm mb-6 ${textSecondary}`}>
                Ideal para recorrer la plataforma sin publicidad y verificar cómo funcionan las planillas.
              </p>

              <ul className="space-y-3 mb-8 p-0 list-none">
                {[
                  '4 módulos habilitados: ATS, EPP 299/11, Extintores y Checklists',
                  '8 calculadoras técnicas públicas (Carga de Fuego, Lux, Ruido, DLC, TGBH)',
                  'Carga de formularios y vista previa en pantalla',
                  'Cero publicidad en toda la interfaz',
                ].map((item) => (
                  <li key={item} className={`flex items-start gap-2.5 text-sm ${textSecondary}`}>
                    <Check size={16} className="text-[#16A34A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={onStart}
              className={`w-full py-3 px-4 rounded-md border text-sm font-bold cursor-pointer transition-colors ${btnSecondary}`}
            >
              Probar gratis ahora
            </button>
          </div>

          {/* Plan Profesional PRO */}
          <div className={`rounded-lg border-2 border-[#F59E0B] p-6 sm:p-8 flex flex-col justify-between ${surface}`}>
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className={`text-lg font-bold m-0 ${textPrimary}`}>Profesional PRO</h3>
                <span className="font-mono text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-[#F59E0B] text-[#0B0D10]">
                  ACCESO COMPLETO
                </span>
              </div>

              <div className="flex items-baseline gap-1.5 mb-2">
                <span className={`text-4xl font-extrabold tracking-tight ${textPrimary}`}>$2</span>
                <span className={`text-sm ${textSecondary}`}>USD / mes (pesos con Mercado Pago o PayPal)</span>
              </div>
              <p className={`text-sm mb-6 ${textSecondary}`}>
                Para profesionales independientes y consultoras que entregan protocolos todos los meses.
              </p>

              <ul className="space-y-3 mb-8 p-0 list-none">
                {[
                  'Impresión y descarga ilimitada de PDFs con tu logo, firma digital y matrícula',
                  'Todos los protocolos SRT: 900/15, 84/12, 85/12, 886/15, 960/15, 463/09, 37/10',
                  'Matriz IPERC 5×5 (ISO 45001), Alcoholemia/Drogas (P.S.A.) y Dossier ZIP',
                  'Cámara IA (EPP, riesgos en planta y extintores) + Consultor normativo SRT',
                  'Modo Campo Offline para trabajar en obra sin señal y sincronizar al volver',
                  'Respaldo en la nube y gestión multi-empresa sin límite de clientes',
                ].map((item) => (
                  <li key={item} className={`flex items-start gap-2.5 text-sm ${textPrimary}`}>
                    <Check size={16} className="text-[#16A34A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <button
                type="button"
                onClick={onStart}
                className="w-full py-3 px-4 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>Activar Plan Profesional</span>
                <ArrowRight size={16} />
              </button>
              <div className={`mt-3 flex items-center justify-center gap-1.5 text-xs ${textSecondary}`}>
                <ShieldCheck size={14} className="text-[#16A34A]" />
                <span>Activación inmediata con Mercado Pago (ARS) o PayPal (USD) · Sin permanencia.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
