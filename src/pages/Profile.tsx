import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Settings,
  PenTool,
  Shield,
  LogOut,
  ChevronRight,
  Trash2,
  Share2,
  Copy,
  Check,
  CreditCard,
  CheckCircle2,
  Image as ImageIcon,
  Mail,
  Phone,
  MapPin,
  Download,
  Edit3,
  FileCheck,
  Building2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import { useCompany } from '../contexts/CompanyContext';
import toast from 'react-hot-toast';
import { safeGetLocalStorage } from '../utils/storageHelper';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getCountryNormativa } from '../data/legislationData';
import { useLanguage } from '../contexts/LanguageContext';
import ModuleHeader from '../components/ModuleHeader';

interface PersonalProfileData {
  name: string;
  email: string;
  dni: string;
  license: string;
  phone: string;
  address: string;
  country: string;
  photo: string | null;
  profession: string;
  college?: string;
  specialty?: string;
}

export default function Profile(): React.ReactElement | null {
  const navigate = useNavigate();
  const { isPro, daysRemaining } = usePaywall();
  const { currentUser, logout, deleteAccount } = useAuth();
  const { syncPulse } = useSync();
  const { activeCompany } = useCompany();
  const { selectedFramework } = useLanguage();
  useDocumentTitle('Mi Perfil Profesional');

  const [linkCopied, setLinkCopied] = useState(false);
  const [signatureCopied, setSignatureCopied] = useState(false);
  const linkTimerRef = useRef<number | null>(null);
  const sigTimerRef = useRef<number | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    return () => {
      if (linkTimerRef.current) window.clearTimeout(linkTimerRef.current);
      if (sigTimerRef.current) window.clearTimeout(sigTimerRef.current);
    };
  }, []);

  const [userData, setUserData] = useState<PersonalProfileData>({
    name: currentUser?.displayName || 'Profesional H&S',
    email: currentUser?.email || '',
    dni: '',
    license: '',
    phone: '',
    address: '',
    country: selectedFramework || 'argentina',
    photo: null,
    profession: 'Licenciado en Higiene y Seguridad en el Trabajo',
    college: '',
    specialty: 'Seguridad Industrial y Prevención de Riesgos'
  });

  const [signatureData, setSignatureData] = useState<{ signature: string | null; stamp: string | null }>({
    signature: null,
    stamp: null
  });
  const [hasCompanyLogo, setHasCompanyLogo] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const loadProfileState = () => {
      const parsed = safeGetLocalStorage<any>('personalData', null);
      if (parsed) {
        setUserData((prev) => ({
          ...prev,
          ...parsed,
          name: parsed.name || currentUser?.displayName || 'Profesional H&S',
          email: parsed.email || currentUser?.email || '',
          country: selectedFramework || parsed.country || 'argentina'
        }));
      } else if (currentUser) {
        setUserData((prev) => ({
          ...prev,
          name: currentUser.displayName || prev.name,
          email: currentUser.email || prev.email,
          country: selectedFramework || prev.country
        }));
      }

      // Check signature & stamp
      try {
        const rawSig = localStorage.getItem('signatureStampData');
        if (rawSig) {
          const trimmed = rawSig.trim();
          if (trimmed.startsWith('data:')) {
            setSignatureData({ signature: trimmed, stamp: null });
          } else {
            const parsedSig = JSON.parse(trimmed);
            setSignatureData({
              signature: parsedSig?.signature || null,
              stamp: parsedSig?.stamp || null
            });
          }
        } else {
          setSignatureData({ signature: null, stamp: null });
        }
      } catch {
        // ignore
      }

      // Check company logo (localStorage or activeCompany)
      const rawLogo = localStorage.getItem('companyLogo');
      const hasLocalLogo = Boolean(
        rawLogo && rawLogo.trim() !== '' && rawLogo !== 'null' && rawLogo !== 'undefined'
      );
      setHasCompanyLogo(hasLocalLogo || Boolean(activeCompany?.logo));
    };

    loadProfileState();
    window.addEventListener('storage', loadProfileState);
    window.addEventListener('signatureStampUpdated', loadProfileState);
    return () => {
      window.removeEventListener('storage', loadProfileState);
      window.removeEventListener('signatureStampUpdated', loadProfileState);
    };
  }, [currentUser, selectedFramework, syncPulse, activeCompany?.logo]);

  const countryNorms = getCountryNormativa(userData.country || 'argentina');

  // Calculate profile completeness percentage
  const normalizedName = (userData.name || '').trim();
  const completenessFields = [
    Boolean(normalizedName && normalizedName !== 'Usuario' && normalizedName !== 'Profesional H&S'),
    Boolean(userData.profession),
    Boolean(userData.license && userData.license !== '---'),
    Boolean(userData.dni),
    Boolean(userData.email),
    Boolean(userData.phone),
    Boolean(userData.photo),
    Boolean(signatureData.signature || signatureData.stamp)
  ];
  const completenessPct = Math.round(
    (completenessFields.filter(Boolean).length / completenessFields.length) * 100
  );

  const menuItems = [
    {
      id: 'data',
      label: 'Datos Personales y Matrícula',
      desc: 'Nombre, título habilitante, matrícula profesional, DNI y contacto',
      badge: userData.license ? `Mat. ${userData.license}` : 'Completar ficha',
      badgeColor: userData.license ? '#10b981' : '#f59e0b',
      icon: <User className="w-6 h-6" />,
      accent: '#2563eb',
      path: '/personal-data'
    },
    {
      id: 'signature',
      label: 'Firma y Sello Digital',
      desc: 'Pizarra táctil, generador automático de sello profesional y carga PNG',
      badge:
        signatureData.signature && signatureData.stamp
          ? 'Firma y Sello Activos'
          : signatureData.signature || signatureData.stamp
          ? 'Parcialmente cargado'
          : 'Sin configurar',
      badgeColor:
        signatureData.signature && signatureData.stamp
          ? '#10b981'
          : signatureData.signature || signatureData.stamp
          ? '#3b82f6'
          : '#f59e0b',
      icon: <PenTool className="w-6 h-6" />,
      accent: '#7c3aed',
      path: '/signature-stamp'
    },
    {
      id: 'logo',
      label: 'Logo e Identidad Corporativa',
      desc: 'Logotipo de empresa, escudo H&S, paleta de colores y membrete A4',
      badge: hasCompanyLogo ? 'Logo Configurado' : 'Personalizar PDF',
      badgeColor: hasCompanyLogo ? '#10b981' : '#0284c7',
      icon: <ImageIcon className="w-6 h-6" />,
      accent: '#0284c7',
      path: '/logo-settings'
    },
    {
      id: 'subscription',
      label: 'Suscripción y Membresía PRO',
      desc: 'Estado de tu licencia, facturación y desbloqueo de herramientas IA',
      badge: isPro ? 'Plan PRO Activo' : 'Plan Básico',
      badgeColor: isPro ? '#10b981' : '#d97706',
      icon: <CreditCard className="w-6 h-6" />,
      accent: '#d97706',
      path: '/subscribe'
    },
    {
      id: 'settings',
      label: 'Configuración del Sistema',
      desc: 'Modo claro/oscuro/alto contraste, idioma, legislación y backups JSON',
      badge: `${countryNorms.flag} ${countryNorms.name}`,
      badgeColor: '#059669',
      icon: <Settings className="w-6 h-6" />,
      accent: '#059669',
      path: '/settings'
    },
    {
      id: 'security',
      label: 'Seguridad y Privacidad',
      desc: 'Cambio de contraseña, sesiones activas, 2FA y auditoría de accesos',
      badge: 'Cuenta Protegida',
      badgeColor: '#4f46e5',
      icon: <Shield className="w-6 h-6" />,
      accent: '#4f46e5',
      path: '/security'
    }
  ];

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Sesión cerrada correctamente');
      navigate('/login');
    } catch {
      navigate('/login');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR') {
      toast.error('Escribí ELIMINAR para confirmar la baja definitiva');
      return;
    }
    try {
      await deleteAccount();
      localStorage.clear();
      toast.success('Cuenta eliminada permanentemente.');
      navigate('/login');
    } catch (error) {
      console.error('Error al eliminar cuenta:', error);
      toast.error('Por seguridad, volvé a iniciar sesión antes de eliminar la cuenta.');
    }
  };

  const downloadVCard = () => {
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${userData.name || 'Profesional H&S'}`,
      `TITLE:${userData.profession || 'Especialista en Higiene y Seguridad'}`,
      `ORG:${activeCompany?.name || 'Consultora de Higiene y Seguridad'}`,
      userData.phone ? `TEL;TYPE=CELL:${userData.phone}` : '',
      userData.email ? `EMAIL;TYPE=INTERNET:${userData.email}` : '',
      userData.address ? `ADR;TYPE=WORK:;;${userData.address};;;;` : '',
      `NOTE:Matrícula Profesional: ${userData.license || 'S/D'} | DNI: ${userData.dni || 'S/D'}`,
      'END:VCARD'
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credencial-${(userData.name || 'profesional').toLowerCase().replace(/\s+/g, '-')}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Tarjeta de contacto (.VCF) descargada');
  };

  const copyEmailSignature = async () => {
    const sigText = `${userData.name || 'Profesional H&S'}\n${
      userData.profession || 'Especialista en Higiene y Seguridad'
    }\nMatrícula: ${userData.license || '---'}${
      userData.college ? ` (${userData.college})` : ''
    }\nTel: ${userData.phone || '---'} | Email: ${userData.email || '---'}`;
    if (!navigator.clipboard?.writeText) {
      toast.error('Tu navegador no permite copiar al portapapeles automáticamente');
      return;
    }
    try {
      await navigator.clipboard.writeText(sigText);
      setSignatureCopied(true);
      toast.success('Pie de firma copiado al portapapeles');
      if (sigTimerRef.current) window.clearTimeout(sigTimerRef.current);
      sigTimerRef.current = window.setTimeout(() => setSignatureCopied(false), 2500);
    } catch {
      toast.error('No se pudo copiar al portapapeles');
    }
  };

  return (
    <div
      className="container max-w-6xl mx-auto px-3 sm:px-6 animate-fade-in"
      style={{ paddingTop: '6rem', paddingBottom: '6rem' }}
    >
      {/* Encabezado plano y técnico */}
      <ModuleHeader
        breadcrumbs={[{ label: 'Inicio', to: '/' }, { label: 'Mi Perfil' }]}
        title="Mi Perfil Profesional"
        subtitle="Administrá tus datos personales, matrícula habilitante, firma y sello digital, suscripción y seguridad de cuenta."
        action={
          <button
            type="button"
            onClick={() => navigate('/personal-data')}
            style={{
              backgroundColor: '#F59E0B',
              color: '#0B0D10',
              border: 'none',
              padding: '0.55rem 1rem',
              borderRadius: '6px',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              cursor: 'pointer',
              boxShadow: 'none',
              marginBottom: 0
            }}
          >
            <Edit3 className="w-4 h-4 shrink-0" />
            <span>Editar Datos</span>
          </button>
        }
      />

      {/* 4 Tarjetas KPI uniformes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {/* KPI 1: Profile Completeness */}
        <div
          onClick={() => navigate('/personal-data')}
          className="rounded-lg p-3.5 sm:p-4 cursor-pointer text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: completenessPct >= 75 ? '#16A34A' : '#F59E0B' }}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Ficha Profesional
            </span>
          </div>
          <p
            className="text-sm sm:text-base font-bold mt-0.5 truncate m-0"
            style={{ color: completenessPct >= 75 ? '#16A34A' : 'var(--color-text)' }}
          >
            {completenessPct}% Completa
          </p>
          <span
            className="text-[11px] font-mono block truncate mt-0.5"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {userData.license ? `Mat: ${userData.license}` : 'Falta matrícula'}
          </span>
        </div>

        {/* KPI 2: Signature & Stamp */}
        <div
          onClick={() => navigate('/signature-stamp')}
          className="rounded-lg p-3.5 sm:p-4 cursor-pointer text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor:
                  signatureData.signature && signatureData.stamp
                    ? '#16A34A'
                    : signatureData.signature || signatureData.stamp
                    ? '#F59E0B'
                    : '#64748B'
              }}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Firma y Sello
            </span>
          </div>
          <p
            className="text-sm sm:text-base font-bold mt-0.5 truncate m-0"
            style={{
              color:
                signatureData.signature && signatureData.stamp
                  ? '#16A34A'
                  : 'var(--color-text)'
            }}
          >
            {signatureData.signature && signatureData.stamp
              ? 'Ambos Activos'
              : signatureData.signature
              ? 'Solo Firma'
              : signatureData.stamp
              ? 'Solo Sello'
              : 'Sin Configurar'}
          </p>
          <span
            className="text-[11px] block truncate mt-0.5"
            style={{ color: 'var(--color-text-muted)' }}
          >
            Estampado en PDFs
          </span>
        </div>

        {/* KPI 3: Plan Status */}
        <div
          onClick={() => navigate('/subscribe')}
          className="rounded-lg p-3.5 sm:p-4 cursor-pointer text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: isPro ? '#16A34A' : '#F59E0B' }}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Membresía
            </span>
          </div>
          <p
            className="text-sm sm:text-base font-bold mt-0.5 truncate m-0"
            style={{ color: isPro ? '#16A34A' : '#D97706' }}
          >
            {isPro ? 'Versión PRO' : 'Plan Básico'}
          </p>
          <span
            className="text-[11px] block truncate mt-0.5"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {isPro
              ? daysRemaining === Infinity
                ? 'Licencia vitalicia'
                : `${daysRemaining} días activos`
              : 'Tocá para mejorar'}
          </span>
        </div>

        {/* KPI 4: Jurisdiction */}
        <div
          onClick={() => navigate('/settings')}
          className="rounded-lg p-3.5 sm:p-4 cursor-pointer text-left"
          style={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-border)'
          }}
        >
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: '#64748B' }}
            />
            <span
              className="text-[10px] font-mono font-bold uppercase tracking-wider truncate"
              style={{ color: 'var(--color-text-muted)' }}
            >
              Marco Legal
            </span>
          </div>
          <p
            className="text-sm sm:text-base font-bold mt-0.5 truncate m-0"
            style={{ color: 'var(--color-text)' }}
          >
            {countryNorms.name}
          </p>
          <span
            className="text-[11px] font-mono block truncate mt-0.5"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {countryNorms.general}
          </span>
        </div>
      </div>

      {/* Main Responsive Grid: Left (Digital ID Card) + Right (6 Profile Selections) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* LEFT COLUMN (5 cols on desktop): Digital Professional ID Card */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div
            className="rounded-lg overflow-hidden"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            {/* Top Technical Header Strip of ID Card */}
            <div
              style={{
                backgroundColor: '#0F172A',
                borderBottom: '2px solid #F59E0B',
                padding: '1rem 1.25rem 3rem 1.25rem',
                position: 'relative'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  style={{
                    color: '#94A3B8',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    fontFamily: 'var(--font-mono, monospace)'
                  }}
                >
                  CREDENCIAL H&S
                </span>
                <span
                  style={{
                    backgroundColor: isPro ? 'rgba(22, 163, 74, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                    color: isPro ? '#4ADE80' : '#FBBF24',
                    border: `1px solid ${isPro ? 'rgba(22, 163, 74, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '4px',
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono, monospace)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    textTransform: 'uppercase'
                  }}
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {isPro ? 'PRO Verificado' : 'Activo'}
                </span>
              </div>
            </div>

            {/* Avatar & Identity Info */}
            <div className="px-4 sm:px-5 pb-5 -mt-11 relative z-10 text-center">
              <div
                onClick={() => navigate('/personal-data')}
                className="w-22 h-22 rounded-full mx-auto mb-3 flex items-center justify-center overflow-hidden cursor-pointer relative"
                style={{
                  width: '84px',
                  height: '84px',
                  backgroundColor: userData.photo ? '#ffffff' : '#1E293B',
                  border: '3px solid var(--color-surface)',
                  color: '#F8FAFC',
                  fontSize: '1.9rem',
                  fontWeight: 800
                }}
                title="Hacé clic para cambiar tu foto"
              >
                {userData.photo ? (
                  <img
                    src={userData.photo}
                    alt="Foto de Perfil"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  (userData.name || 'P').charAt(0).toUpperCase()
                )}
              </div>

              <h2 className="text-lg font-bold m-0" style={{ color: 'var(--color-text)' }}>
                {userData.name || 'Profesional H&S'}
              </h2>
              <p className="text-xs sm:text-sm font-medium mt-1 mb-2.5" style={{ color: 'var(--color-text-muted)' }}>
                {userData.profession || 'Especialista en Higiene y Seguridad'}
              </p>

              {/* License & DNI Tags */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
                <span
                  className="text-[11px] font-mono font-bold px-2.5 py-1 rounded"
                  style={{
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)'
                  }}
                >
                  MAT: {userData.license || 'SIN CARGAR'}
                </span>
                {userData.dni && (
                  <span
                    className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded"
                    style={{
                      backgroundColor: 'var(--color-background)',
                      color: 'var(--color-text-muted)',
                      border: '1px solid var(--color-border)'
                    }}
                  >
                    DNI: {userData.dni}
                  </span>
                )}
              </div>

              {/* Contact Info List */}
              <div
                className="rounded-md p-3 text-left space-y-2 mb-4"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <div className="flex items-center gap-2.5 text-xs">
                  <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                  <span className="truncate font-medium" style={{ color: 'var(--color-text)' }}>
                    {userData.email || currentUser?.email || 'Sin correo configurado'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                  <span className="truncate font-medium" style={{ color: 'var(--color-text)' }}>
                    {userData.phone || 'Sin teléfono registrado'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                  <span className="truncate font-medium" style={{ color: 'var(--color-text)' }}>
                    {userData.address || `${countryNorms.name} (${countryNorms.general})`}
                  </span>
                </div>
                {activeCompany && (
                  <div className="flex items-center gap-2.5 text-xs">
                    <Building2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--color-text-muted)' }} />
                    <span className="truncate font-medium" style={{ color: 'var(--color-text)' }}>
                      Empresa activa: {activeCompany.name}
                    </span>
                  </div>
                )}
              </div>

              {/* Mini Preview of Signature & Stamp on Card */}
              <div
                onClick={() => navigate('/signature-stamp')}
                className="rounded-md p-3 mb-4 cursor-pointer text-left"
                style={{
                  backgroundColor: 'var(--color-background)',
                  border: '1px dashed var(--color-border)'
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-wider"
                    style={{ color: 'var(--color-text-muted)' }}
                  >
                    Firma y Sello Digital
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: '#D97706' }}>
                    Editar →
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div
                    className="h-14 rounded flex items-center justify-center p-1.5 border"
                    style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0' }}
                  >
                    {signatureData.signature ? (
                      <img
                        src={signatureData.signature}
                        alt="Firma"
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span className="text-[10px] font-mono font-semibold text-slate-400">Sin Firma</span>
                    )}
                  </div>
                  <div
                    className="h-14 rounded flex items-center justify-center p-1.5 border"
                    style={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0' }}
                  >
                    {signatureData.stamp ? (
                      <img
                        src={signatureData.stamp}
                        alt="Sello"
                        style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span className="text-[10px] font-mono font-semibold text-slate-400">Sin Sello</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons on Credential Card */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/personal-data')}
                  className="col-span-2"
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.62rem 1rem',
                    borderRadius: '6px',
                    backgroundColor: '#F59E0B',
                    color: '#0B0D10',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Edit3 className="w-4 h-4" />
                  Editar Datos Personales
                </button>

                <button
                  type="button"
                  onClick={downloadVCard}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-background)',
                    color: 'var(--color-text)',
                    border: '1px solid var(--color-border)',
                    fontWeight: 600,
                    fontSize: '0.76rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Guardar vCard
                </button>

                <button
                  type="button"
                  onClick={copyEmailSignature}
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    backgroundColor: 'var(--color-background)',
                    color: signatureCopied ? '#16A34A' : 'var(--color-text)',
                    border: `1px solid ${signatureCopied ? '#16A34A' : 'var(--color-border)'}`,
                    fontWeight: 600,
                    fontSize: '0.76rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  {signatureCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <FileCheck className="w-3.5 h-3.5" />
                      Copiar Firma
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* PRO Upgrade Banner if not PRO */}
          {!isPro && (
            <div
              className="rounded-lg p-4 sm:p-5 text-left"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderLeft: '3px solid #F59E0B'
              }}
            >
              <div className="mb-2">
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wider block mb-0.5"
                  style={{ color: '#D97706' }}
                >
                  PLAN PROFESIONAL
                </span>
                <h3 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Pasá tu cuenta a Versión PRO
                </h3>
              </div>
              <p className="text-xs leading-relaxed mb-3.5" style={{ color: 'var(--color-text-muted)' }}>
                Desbloqueá la exportación de PDFs oficiales con tu matrícula, firma digital, sello y logo corporativo sin restricciones.
              </p>
              <button
                type="button"
                onClick={() => navigate('/subscribe')}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.62rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: '#F59E0B',
                  color: '#0B0D10',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <CreditCard className="w-4 h-4" />
                Activar Versión PRO
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (7 cols on desktop): 6 Profile Selections + Share & Account Actions */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* 6 Selections Grid */}
          <div
            className="rounded-lg p-4 sm:p-5"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="text-left">
                <h2 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Secciones y Ajustes de tu Perfil
                </h2>
                <p className="text-xs m-0" style={{ color: 'var(--color-text-muted)' }}>
                  Seleccioná cualquier módulo para configurar tus credenciales y preferencias.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {menuItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="group text-left hover:border-[#F59E0B] transition-colors"
                  style={{
                    marginBottom: 0,
                    width: '100%',
                    padding: '0.9rem',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                    cursor: 'pointer',
                    boxShadow: 'none'
                  }}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      {item.icon}
                    </div>

                    <span
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded truncate max-w-[145px]"
                      style={{
                        backgroundColor: 'var(--color-surface)',
                        color: 'var(--color-text-muted)',
                        border: '1px solid var(--color-border)'
                      }}
                    >
                      {item.badge}
                    </span>
                  </div>

                  <div className="w-full">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="font-bold text-sm truncate"
                        style={{ color: 'var(--color-text)' }}
                      >
                        {item.label}
                      </span>
                      <ChevronRight
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--color-text-muted)' }}
                      />
                    </div>
                    <p
                      className="text-xs m-0 mt-1 line-clamp-2 leading-relaxed font-normal"
                      style={{ color: 'var(--color-text-muted)' }}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Share with a Colleague Card */}
          <div
            className="rounded-lg p-4 sm:p-5 text-left"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="flex items-center gap-2.5 mb-3">
              <div
                className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)'
                }}
              >
                <Share2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold m-0" style={{ color: 'var(--color-text)' }}>
                  Recomendar a un Colega H&S
                </h3>
                <p className="text-xs m-0" style={{ color: 'var(--color-text-muted)' }}>
                  Compartí Asistente HYS con otros prevencionistas o integrantes de tu equipo.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Hola, te comparto Asistente HYS para profesionales de Higiene y Seguridad:\n- Carga de Fuego (${countryNorms.fire})\n- Estudios de Iluminación y Ruido\n- Matrices IPER, ATS y Checklists con QR\n- Consultor normativo SRT\n\nhttps://asistentehs.com`
                )}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  padding: '0.62rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: '#16A34A',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  textDecoration: 'none',
                  boxShadow: 'none'
                }}
              >
                <Share2 className="w-4 h-4 shrink-0" />
                Compartir por WhatsApp
              </a>

              <button
                type="button"
                onClick={async () => {
                  if (!navigator.clipboard?.writeText) {
                    toast.error('Tu navegador no permite copiar al portapapeles automáticamente');
                    return;
                  }
                  try {
                    await navigator.clipboard.writeText('https://asistentehs.com');
                    setLinkCopied(true);
                    toast.success('Enlace copiado al portapapeles');
                    if (linkTimerRef.current) window.clearTimeout(linkTimerRef.current);
                    linkTimerRef.current = window.setTimeout(() => setLinkCopied(false), 2500);
                  } catch {
                    toast.error('No se pudo copiar el enlace');
                  }
                }}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.62rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: linkCopied ? '#16A34A' : 'var(--color-text)',
                  border: `1px solid ${linkCopied ? '#16A34A' : 'var(--color-border)'}`,
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                {linkCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {linkCopied ? 'Enlace Copiado' : 'Copiar Link de Invitación'}
              </button>
            </div>
          </div>

          {/* Session & Account Management Card */}
          <div
            className="rounded-lg p-4 sm:p-5"
            style={{
              backgroundColor: 'var(--color-surface)',
              border: '1px solid var(--color-border)'
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleLogout}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.65rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: '#dc2626',
                  border: '1px solid rgba(220, 38, 38, 0.35)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <LogOut className="w-4 h-4" />
                Cerrar Sesión Actual
              </button>

              <button
                type="button"
                onClick={() => setShowDeleteModal((prev) => !prev)}
                style={{
                  marginBottom: 0,
                  width: '100%',
                  padding: '0.65rem 1rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--color-background)',
                  color: 'var(--color-text-muted)',
                  border: '1px solid var(--color-border)',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: 'none'
                }}
              >
                <Trash2 className="w-4 h-4 text-red-500" />
                Eliminar Cuenta Permanentemente
              </button>
            </div>

            {showDeleteModal && (
              <div
                className="mt-4 p-4 rounded-md text-left"
                style={{
                  backgroundColor: 'rgba(220, 38, 38, 0.06)',
                  border: '1px solid rgba(220, 38, 38, 0.3)'
                }}
              >
                <p className="text-xs sm:text-sm font-bold text-red-600 m-0 mb-2">
                  Atención: Esta acción borrará permanentemente tu cuenta y todos tus datos locales.
                </p>
                <p className="text-xs m-0 mb-3" style={{ color: 'var(--color-text)' }}>
                  Para confirmar, escribí <strong>ELIMINAR</strong> en el siguiente campo:
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Escribí ELIMINAR"
                    style={{
                      marginBottom: 0,
                      flex: 1,
                      minWidth: '160px',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      backgroundColor: 'var(--color-surface)',
                      color: 'var(--color-text)',
                      border: '1px solid rgba(220, 38, 38, 0.4)',
                      fontSize: '0.84rem'
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    style={{
                      marginBottom: 0,
                      width: 'auto',
                      padding: '0.5rem 1rem',
                      borderRadius: '6px',
                      backgroundColor: '#dc2626',
                      color: '#ffffff',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      boxShadow: 'none'
                    }}
                  >
                    Confirmar Baja
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
