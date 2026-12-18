import { Link } from 'react-router-dom';
import React from 'react';
import { ShieldCheck, Mail, Home, FileText, CheckCircle2, MessageCircle } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SUPPORT_EMAIL, getWhatsAppUrl } from '../config/contactConfig';

export default function Footer(): React.ReactElement {
  const currentYear = new Date().getFullYear();
  const { t, countryNorms, adaptText } = useLanguage();

  return (
    <footer className="mt-auto p-12 px-6 pb-8 bg-[#0B0D10] border-t border-[#232830] text-[#94A3B8] text-xs">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8 mb-10">
        {/* Brand & Mission */}
        <div className="flex flex-col gap-3 md:col-span-1">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png?v=3" alt="Logo Asistente HYS" className="h-9 w-auto object-contain shrink-0 drop-shadow-md" />
            <span className="font-black text-base text-white tracking-tight">{t('app.short_name')}</span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {t('footer.description')}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-[#16A34A] font-semibold pt-1">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>
              {t('footer.official_validity')} {countryNorms.name} ({countryNorms.general} &amp; {countryNorms.decree})
            </span>
          </div>
        </div>

        {/* Protocolos Oficiales */}
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-mono font-bold text-white uppercase tracking-wider m-0">
            {t('footer.protocols')} ({countryNorms.authority})
          </h4>
          <div className="flex flex-col gap-2">
            <Link to="/grounding" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Puesta a Tierra')} ({countryNorms.grounding})
            </Link>
            <Link to="/lighting" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Iluminación')} ({countryNorms.lighting})
            </Link>
            <Link to="/noise-assessment" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Ruido')} ({countryNorms.noise})
            </Link>
            <Link to="/forklifts" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Autoelevadores (SRT 960)')} ({countryNorms.forklifts})
            </Link>
            <Link to="/rgrl" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('RGRL Anual')} ({countryNorms.rgrl})
            </Link>
            <Link to="/working-at-height" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Trabajo en Altura')} ({countryNorms.height})
            </Link>
          </div>
        </div>

        {/* Herramientas de Gestión */}
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-mono font-bold text-white uppercase tracking-wider m-0">{t('footer.ehs_tools')}</h4>
          <div className="flex flex-col gap-2">
            <Link to="/ats" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">{t('nav.ats')}</Link>
            <Link to="/fire-load" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Carga de Fuego')} ({countryNorms.fire})
            </Link>
            <Link to="/risk-maps-history" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Mapas')}
            </Link>
            <Link to="/dossier" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Dossier ZIP')} ({countryNorms.authority})
            </Link>
            <Link to="/legal-matrix" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              {adaptText('Matriz Legal (ISO 45001)')} ({countryNorms.general})
            </Link>
            <Link to="/ai-advisor" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors no-underline">
              Asistente Técnico Normativo
            </Link>
          </div>
        </div>

        {/* Institucional & Contacto */}
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-mono font-bold text-white uppercase tracking-wider m-0">{t('footer.institutional')}</h4>
          <div className="flex flex-col gap-2">
            <Link to="/" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors flex items-center gap-1.5 no-underline">
              <Home size={13} /> {t('nav.home')}
            </Link>
            <Link to="/security-trust" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors flex items-center gap-1.5 no-underline">
              <ShieldCheck size={13} /> Seguridad y Protección de Datos
            </Link>
            <Link to="/privacy" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors flex items-center gap-1.5 no-underline">
              <FileText size={13} /> {t('nav.privacy')}
            </Link>
            <Link to="/terms" className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors flex items-center gap-1.5 no-underline">
              <FileText size={13} /> Términos y Condiciones
            </Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="!text-[#CBD5E1] hover:!text-[#F59E0B] transition-colors flex items-center gap-1.5 no-underline">
              <Mail size={13} /> {SUPPORT_EMAIL}
            </a>
            <a
              href={getWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#13161B] hover:bg-[#1B2028] border border-[#232830] !text-[#F8FAFC] font-semibold transition-colors w-fit no-underline"
            >
              <MessageCircle size={13} className="text-[#16A34A]" /> ¿Tenés dudas? Escribinos por WhatsApp
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="max-w-6xl mx-auto pt-6 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left text-[11px] text-slate-500">
        <p className="m-0">
          © {currentYear} {t('app.short_name')} — {t('footer.rights')}
        </p>
        <p className="m-0">
          {t('footer.compliance')} {countryNorms.name} · {countryNorms.general} · {countryNorms.decree} · {countryNorms.authority}
        </p>
      </div>
    </footer>
  );
}
