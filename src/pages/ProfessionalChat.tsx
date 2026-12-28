import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send, Paperclip, FileText, Search, ShieldCheck,
  CheckCheck, Download, Eye, ArrowLeft,
  X, UserPlus, Mail, ChevronLeft,
  AlertCircle, Lock, Check, Clock, Home, Trash2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSync } from '../contexts/SyncContext';
import { usePaywall } from '../hooks/usePaywall';
import ConfirmModal from '../components/ConfirmModal';
import { safeHref } from '../utils/safeUrl';
import { getLocalTodayIso } from '../utils/dateHelper';
import { safeGetLocalStorage, safeJsonParse } from '../utils/storageHelper';
import {
  isValidEmail,
  bumpContactToTop,
  collectAttachableDocuments,
  buildChatTranscript,
} from '../utils/professionalChatHelpers';
import toast from 'react-hot-toast';

interface Message {
  id: string;
  senderUid: string;
  senderName: string;
  senderRole?: string;
  text: string;
  timestamp: number;
  read?: boolean;
  delivered?: boolean;
  attachment?: {
    id: string;
    cat: string;
    title: string;
    subtitle?: string;
    typeLabel: string;
    date: string;
    publicUrl: string;
  };
}

interface Colleague {
  uid: string;
  name: string;
  profession: string;
  email: string;
  license?: string;
  isOnline: boolean;
  lastSeen?: string;
  avatarColor?: string;
  lastMsg?: string;
  lastTime?: string;
  unreadCount?: number;
}

const DEFAULT_REGISTERED_USERS: Colleague[] = [
  {
    uid: 'colleague_demo_1',
    name: 'Ing. Carlos Mendoza',
    profession: 'Especialista EHS & Ergonomía',
    email: 'carlos.mendoza@hys.com',
    license: 'MP-4821',
    isOnline: true,
    lastSeen: 'En línea ahora',
    avatarColor: 'from-[#00a884] to-[#008069]',
    lastMsg: 'Te compartí la evaluación de Carga de Fuego.',
    lastTime: '14:20',
    unreadCount: 1
  },
  {
    uid: 'colleague_demo_2',
    name: 'Lic. Mariana Gómez',
    profession: 'Inspectora de Obra & Asesora HyS',
    email: 'mariana.gomez@hys.com',
    license: 'MP-8910',
    isOnline: true,
    lastSeen: 'En línea ahora',
    avatarColor: 'from-teal-500 to-emerald-700',
    lastMsg: 'Perfecto, ya reviso el Programa de Seguridad.',
    lastTime: '12:15',
    unreadCount: 0
  },
  {
    uid: 'colleague_demo_3',
    name: 'Téc. Roberto Rossi',
    profession: 'Auditor ISO 45001',
    email: 'roberto.rossi@hys.com',
    license: 'MP-1244',
    isOnline: false,
    lastSeen: 'últ. vez hoy a las 11:45',
    avatarColor: 'from-slate-600 to-slate-800',
    lastMsg: 'Revisé la planilla de control de extintores.',
    lastTime: '11:45',
    unreadCount: 0
  },
  {
    uid: 'colleague_demo_4',
    name: 'Ing. Esteban Juárez',
    profession: 'Prevencionista de Riesgos en Obra',
    email: 'esteban.juarez@hys.com',
    license: 'MP-6723',
    isOnline: true,
    lastSeen: 'En línea ahora',
    avatarColor: 'from-emerald-600 to-green-800',
    lastMsg: '¿Tienen listo el ATS firmado para montaje?',
    lastTime: 'Ayer',
    unreadCount: 2
  },
  {
    uid: 'colleague_demo_5',
    name: 'Lic. Valeria Paz',
    profession: 'Especialista en Medio Ambiente y Residuos',
    email: 'valeria.paz@hys.com',
    license: 'MP-5512',
    isOnline: false,
    lastSeen: 'últ. vez ayer a las 19:20',
    avatarColor: 'from-slate-600 to-slate-800',
    lastMsg: 'Mañana cargo el manifiesto de residuos peligrosos.',
    lastTime: 'Ayer',
    unreadCount: 0
  },
  {
    uid: 'colleague_demo_6',
    name: 'Ing. Marcos Silva',
    profession: 'Consultor Eléctrico & LOTO (Res. 900/15)',
    email: 'marcos.silva@hys.com',
    license: 'MP-3190',
    isOnline: false,
    lastSeen: 'últ. vez hace 2 días',
    avatarColor: 'from-slate-600 to-slate-800',
    lastMsg: 'Protocolo de puesta a tierra finalizado.',
    lastTime: 'Lun',
    unreadCount: 0
  }
];

const QUICK_REPLIES = [
  '✅ Recibido, ya reviso el informe PDF.',
  '📋 ¿Me podés compartir el ATS firmado de hoy?',
  '👷‍♂️ Programa de Seguridad aprobado para presentar en ART.',
  '⚠️ Recordá adjuntar las fotos de evidencia del sector.'
];

export default function ProfessionalChat(): React.ReactElement {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { syncCollection, syncDocument, syncPulse } = useSync();
  const { isPro, loading } = usePaywall();
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!loading && !isPro) {
      window.dispatchEvent(new CustomEvent('show-paywall', { detail: { reason: 'module' } }));
      navigate('/');
    }
  }, [isPro, loading, navigate]);

  const [mobileView, setMobileView] = useState<'contacts' | 'chat'>('contacts');
  const [contactFilter, setContactFilter] = useState<'all' | 'online' | 'offline' | 'unread'>('all');
  const [typingColleagueId, setTypingColleagueId] = useState<string | null>(null);

  // Cargar contactos combinando defaults actualizados (con estados En línea y Desconectados reales)
  const [contacts, setContacts] = useState<Colleague[]>(() => {
    try {
      const saved = localStorage.getItem('hys_professional_contacts');
      if (saved) {
        const parsed: Colleague[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defaultMap = new Map(DEFAULT_REGISTERED_USERS.map(d => [d.uid, d]));
          const updatedExisting = parsed.map(c => {
            const def = defaultMap.get(c.uid);
            if (def) {
              return {
                ...c,
                isOnline: def.isOnline,
                lastSeen: def.lastSeen,
                avatarColor: def.avatarColor,
                license: c.license || def.license
              };
            }
            return c;
          });
          const existingUids = new Set(updatedExisting.map(c => c.uid));
          const missingDefaults = DEFAULT_REGISTERED_USERS.filter(d => !existingUids.has(d.uid));
          return [...updatedExisting, ...missingDefaults];
        }
      }
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_REGISTERED_USERS;
  });

  // selectedColleague puede ser null cuando el usuario vuelve hacia atrás a la vista general de contactos
  const [selectedColleague, setSelectedColleague] = useState<Colleague | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Agregar Contacto
  const [showAddModal, setShowAddModal] = useState(false);
  const [inputEmail, setInputEmail] = useState('');
  const [inputName, setInputName] = useState('');
  const [inputProfession, setInputProfession] = useState('');
  const [inputLicense, setInputLicense] = useState('');

  // Modal Adjuntar Documentos
  const [showDocModal, setShowDocModal] = useState(false);
  const [userDocs, setUserDocs] = useState<any[]>([]);
  const [docSearchQuery, setDocSearchQuery] = useState('');
  const [confirmClearChat, setConfirmClearChat] = useState(false);

  // Referencias para el manejo del botón "Atrás" físico del celular y del navegador en PC
  const stateRef = useRef({
    selectedColleague,
    mobileView,
    showAddModal,
    showDocModal
  });
  useEffect(() => {
    stateRef.current = { selectedColleague, mobileView, showAddModal, showDocModal };
  }, [selectedColleague, mobileView, showAddModal, showDocModal]);

  // Interceptar el botón "Atrás" del navegador en PC y el botón físico/gesto "Atrás" del celular
  useEffect(() => {
    // Empujar un estado base al entrar a Mensajería PRO para que "Atrás" no saque de la página
    window.history.pushState({ hysMessengerPage: 'root' }, '');

    const handlePopState = () => {
      const current = stateRef.current;

      // 1. Si hay un modal abierto, cerrarlo primero y mantenerse en Mensajería
      if (current.showAddModal || current.showDocModal) {
        setShowAddModal(false);
        setShowDocModal(false);
        window.history.pushState({ hysMessengerPage: 'root' }, '');
        return;
      }

      // 2. Si hay un chat abierto (en PC o en celular), volver a la lista de contactos sin salir de Mensajería
      if (current.selectedColleague !== null || current.mobileView === 'chat') {
        setSelectedColleague(null);
        setMobileView('contacts');
        window.history.pushState({ hysMessengerPage: 'root' }, '');
        return;
      }

      // 3. Si ya estaba en la lista de contactos sin chat activo, volver a empujar el estado para no salir por accidente
      window.history.pushState({ hysMessengerPage: 'root' }, '');
      toast('Estás en la bandeja principal de Mensajería PRO. Usá "Salir al Inicio" arriba si querés ir al menú principal.', {
        id: 'back-guard-toast',
        duration: 2500
      });
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Función unificada para el botón "Hacia Atrás" dentro de la interfaz
  const handleBackStep = () => {
    if (showAddModal || showDocModal) {
      setShowAddModal(false);
      setShowDocModal(false);
      return;
    }
    if (selectedColleague !== null || mobileView === 'chat') {
      setSelectedColleague(null);
      setMobileView('contacts');
      return;
    }
    navigate('/');
  };

  // Estado de Mensajes
  const [messages, setMessages] = useState<Record<string, Message[]>>(() => {
    try {
      const saved = localStorage.getItem('hys_professional_chat_messages_map');
      if (saved) return JSON.parse(saved);
    } catch (e) {}

    return {
      colleague_demo_1: [
        {
          id: 'msg-1',
          senderUid: 'colleague_demo_1',
          senderName: 'Ing. Carlos Mendoza',
          senderRole: 'Especialista EHS',
          text: '¡Hola colega! Te comparto la última evaluación de Carga de Fuego de la Planta 2 para tu visado técnico.',
          timestamp: Date.now() - 3600000 * 2,
          read: true,
          attachment: {
            id: 'demo-fire-1',
            cat: 'fireload',
            title: 'Carga de Fuego — Planta Industrial Norte',
            subtitle: 'Sector Depósito A1 • Dec. 351/79 Anexo VII',
            typeLabel: 'PDF • Carga de Fuego',
            date: 'Hoy',
            publicUrl: `${window.location.origin}/v/guest/fireload/demo-fire-1`
          }
        },
        {
          id: 'msg-2',
          senderUid: currentUser?.uid || 'user_me',
          senderName: 'Tú',
          senderRole: 'Lic. en Higiene y Seguridad',
          text: '¡Excelente Carlos! Ya lo abro desde acá y verifico los resultados de resistencia al fuego.',
          timestamp: Date.now() - 3600000 * 1,
          read: true
        }
      ],
      colleague_demo_2: [
        {
          id: 'msg-201',
          senderUid: 'colleague_demo_2',
          senderName: 'Lic. Mariana Gómez',
          senderRole: 'Inspectora de Obra',
          text: 'Buen día, cuando tengas listo el Programa de Seguridad Res. 51/97 pasámelo por acá así lo presentamos en la ART.',
          timestamp: Date.now() - 3600000 * 3,
          read: true
        }
      ],
      colleague_demo_3: [
        {
          id: 'msg-301',
          senderUid: 'colleague_demo_3',
          senderName: 'Téc. Roberto Rossi',
          senderRole: 'Auditor ISO 45001',
          text: 'Te dejé cargada la planilla de control de extintores antes de desconectarme. Mañana a primera hora la vemos.',
          timestamp: Date.now() - 3600000 * 5,
          read: true
        }
      ]
    };
  });

  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isInitialMountRef = useRef(true);

  useEffect(() => {
    const syncFromStorage = () => {
      const savedC = localStorage.getItem('hys_professional_contacts');
      if (savedC !== null) {
        const parsedC = safeJsonParse<Colleague[]>(savedC, []);
        if (Array.isArray(parsedC)) setContacts(parsedC);
      }
      const savedM = localStorage.getItem('hys_professional_chat_messages_map');
      if (savedM !== null) {
        const parsedM = safeJsonParse<Record<string, Message[]>>(savedM, {});
        if (parsedM && typeof parsedM === 'object') setMessages(parsedM);
      }
    };

    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'hys_professional_contacts' || ev.key === 'hys_professional_chat_messages_map') {
        syncFromStorage();
      }
    };
    window.addEventListener('storage', handleStorage);
    if (!isInitialMountRef.current) {
      syncFromStorage();
    }
    return () => window.removeEventListener('storage', handleStorage);
  }, [syncPulse]);

  useEffect(() => {
    try {
      localStorage.setItem('hys_professional_contacts', JSON.stringify(contacts));
      if (!isInitialMountRef.current) {
        syncCollection('hys_professional_contacts', contacts);
      }
    } catch (e) {}
  }, [contacts]);

  useEffect(() => {
    try {
      localStorage.setItem('hys_professional_chat_messages_map', JSON.stringify(messages));
      if (!isInitialMountRef.current) {
        syncDocument('hys_professional_chat_messages_map', messages);
      }
      isInitialMountRef.current = false;
    } catch (e) {}
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, selectedColleague?.uid, typingColleagueId]);

  const activeMessages = selectedColleague ? messages[selectedColleague.uid] || [] : [];

  const getRegisteredEmails = (): string[] => {
    const emails: Set<string> = new Set();
    DEFAULT_REGISTERED_USERS.forEach(u => emails.add(u.email.toLowerCase()));
    if (currentUser?.email) emails.add(currentUser.email.toLowerCase());

    try {
      const legajos = JSON.parse(localStorage.getItem('legajos_cache') || '[]');
      legajos.forEach((l: any) => {
        if (l.email) emails.add(String(l.email).toLowerCase().trim());
      });
    } catch (e) {}

    try {
      const personal = JSON.parse(localStorage.getItem('personalData') || '{}');
      if (personal.email) emails.add(String(personal.email).toLowerCase().trim());
    } catch (e) {}

    return Array.from(emails);
  };

  const onlineCount = contacts.filter(c => c.isOnline).length;
  const offlineCount = contacts.filter(c => !c.isOnline).length;
  const unreadTotalCount = contacts.filter(c => (c.unreadCount || 0) > 0).length;

  const filteredContacts = contacts.filter(c => {
    if (contactFilter === 'online' && !c.isOnline) return false;
    if (contactFilter === 'offline' && c.isOnline) return false;
    if (contactFilter === 'unread' && (!c.unreadCount || c.unreadCount <= 0)) return false;

    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.email && c.email.toLowerCase().includes(q)) ||
      (c.license && c.license.toLowerCase().includes(q)) ||
      c.profession.toLowerCase().includes(q)
    );
  });

  const handleSelectContact = (c: Colleague) => {
    const wasInContactsView = selectedColleague === null;
    setSelectedColleague(c);
    setMobileView('chat');
    if (wasInContactsView) {
      window.history.pushState({ hysMessengerPage: 'chat', colleagueUid: c.uid }, '');
    }
    if (c.unreadCount && c.unreadCount > 0) {
      setContacts(prev => prev.map(item => (item.uid === c.uid ? { ...item, unreadCount: 0 } : item)));
    }
  };

  const handleAddContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = inputEmail.toLowerCase().trim();

    if (!cleanEmail || !isValidEmail(cleanEmail)) {
      toast.error('Por favor ingresá un correo electrónico válido.');
      return;
    }

    const existsAlready = contacts.find(c => c.email.toLowerCase() === cleanEmail);
    if (existsAlready) {
      handleSelectContact(existsAlready);
      setShowAddModal(false);
      setInputEmail('');
      setInputName('');
      setInputProfession('');
      setInputLicense('');
      toast.success(`Chat con ${existsAlready.name} abierto.`);
      return;
    }

    let foundName = inputName.trim() || cleanEmail.split('@')[0].replace(/[._-]+/g, ' ');
    foundName = foundName.charAt(0).toUpperCase() + foundName.slice(1);
    let foundProfession = inputProfession.trim() || 'Profesional / Colega HyS';
    let foundLicense = inputLicense.trim() || undefined;

    try {
      const legajos = safeGetLocalStorage<any[]>('legajos_cache', []);
      const foundLeg = legajos.find((l: any) => String(l.email || '').toLowerCase().trim() === cleanEmail);
      if (foundLeg) {
        if (!inputName.trim() && foundLeg.name) foundName = foundLeg.name;
        if (!inputProfession.trim() && (foundLeg.jobTitle || foundLeg.puesto)) foundProfession = foundLeg.jobTitle || foundLeg.puesto;
      }

      const contractors = safeGetLocalStorage<any[]>('contractors_matrix_companies', []);
      const foundCont = contractors.find((c: any) => String(c.contactEmail || '').toLowerCase().trim() === cleanEmail);
      if (foundCont) {
        if (!inputName.trim() && foundCont.name) foundName = foundCont.name;
        if (!inputProfession.trim()) foundProfession = `Contratista • CUIT ${foundCont.cuit || '-'}`;
      }
    } catch (e) {}

    const newContact: Colleague = {
      uid: `contact_${Date.now()}`,
      name: foundName,
      profession: foundProfession,
      email: cleanEmail,
      license: foundLicense,
      isOnline: true,
      lastSeen: 'En línea ahora',
      avatarColor: 'from-[#00a884] to-[#008069]',
      lastMsg: 'Chat iniciado',
      lastTime: 'Ahora',
      unreadCount: 0
    };

    setContacts(prev => [newContact, ...prev]);
    handleSelectContact(newContact);
    setShowAddModal(false);
    setInputEmail('');
    setInputName('');
    setInputProfession('');
    setInputLicense('');
    toast.success(`¡Contacto ${newContact.name} agregado a Mensajería PRO!`);
  };

  const loadUserDocuments = () => {
    setDocSearchQuery('');
    setUserDocs(collectAttachableDocuments());
  };

  const handleExportTranscript = () => {
    if (!selectedColleague) return;
    const msgs = messages[selectedColleague.uid] || [];
    if (msgs.length === 0) {
      toast('No hay mensajes para exportar en esta conversación.');
      return;
    }
    const content = buildChatTranscript(
      selectedColleague,
      msgs,
      currentUser?.displayName || 'Profesional HyS'
    );
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Acta_Chat_${selectedColleague.name.replace(/[^a-zA-Z0-9]/g, '_')}_${getLocalTodayIso()}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast.success('Acta de conversación exportada (.txt)');
  };

  const handleClearChat = () => {
    if (!selectedColleague) return;
    const uid = selectedColleague.uid;
    setMessages(prev => ({ ...prev, [uid]: [] }));
    setContacts(prev =>
      prev.map(c => (c.uid === uid ? { ...c, lastMsg: 'Historial limpiado', lastTime: 'Ahora' } : c))
    );
    setConfirmClearChat(false);
    toast.success('Historial de conversación limpiado');
  };

  const triggerSimulatedReply = (colleague: Colleague, isAttachment: boolean) => {
    // Si el colega NO está en línea, no responde en vivo
    if (!colleague.isOnline) return;
    if (!colleague.uid.startsWith('colleague_demo_')) return;

    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    setTypingColleagueId(colleague.uid);
    replyTimerRef.current = setTimeout(() => {
      replyTimerRef.current = null;
      setTypingColleagueId(null);
      const replyText = isAttachment
        ? `¡Recibido el documento PDF! Ya lo descargo para revisarlo y dejarte la conformidad firmada. 👍`
        : `Perfecto, recibido. Estoy en línea por acá para coordinar la documentación de Higiene y Seguridad.`;
      const replyMsg: Message = {
        id: `msg-reply-${Date.now()}`,
        senderUid: colleague.uid,
        senderName: colleague.name,
        senderRole: colleague.profession,
        text: replyText,
        timestamp: Date.now(),
        read: true
      };
      setMessages(prev => ({
        ...prev,
        [colleague.uid]: [...(prev[colleague.uid] || []), replyMsg]
      }));
      setContacts(prev =>
        bumpContactToTop(prev, colleague.uid, c => ({
          ...c,
          lastMsg: replyText,
          lastTime: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
        }))
      );
    }, 1500);
  };

  const sendTextMessage = (rawText: string) => {
    if (!selectedColleague) return;
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const newMsg: Message = {
      id: `msg-${Date.now()}`,
      senderUid: currentUser?.uid || 'user_me',
      senderName: currentUser?.displayName || 'Tú',
      senderRole: 'Profesional HyS',
      text: trimmed,
      timestamp: Date.now(),
      read: selectedColleague.isOnline,
      delivered: selectedColleague.isOnline
    };

    const colleague = selectedColleague;
    setMessages(prev => ({
      ...prev,
      [colleague.uid]: [...(prev[colleague.uid] || []), newMsg]
    }));

    setContacts(prev =>
      bumpContactToTop(prev, colleague.uid, c => ({
        ...c,
        lastMsg: trimmed,
        lastTime: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      }))
    );

    setInputText('');
    triggerSimulatedReply(colleague, false);
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    sendTextMessage(inputText);
  };

  const handleSendEmailDirectly = () => {
    if (!selectedColleague?.email) {
      toast.error('Este contacto no posee un correo registrado.');
      return;
    }
    const subject = encodeURIComponent(
      `Asistente HYS — Consulta de ${currentUser?.displayName || 'Profesional HyS'}`
    );
    const body = encodeURIComponent(
      `Hola ${selectedColleague.name},\n\nTe contacto desde la Red Profesional Asistente HYS para coordinar tareas técnicas de prevención e higiene laboral.\n\nSaludos cordiales.`
    );
    window.open(`mailto:${selectedColleague.email}?subject=${subject}&body=${body}`, '_blank');
  };

  const handleAttachDocument = (doc: any) => {
    if (!selectedColleague) return;
    setShowDocModal(false);

    const publicUrl = `${window.location.origin}/v/${currentUser?.uid || 'guest'}/${doc.cat}/${doc.id}`;

    const newMsg: Message = {
      id: `msg-${Date.now()}`,
      senderUid: currentUser?.uid || 'user_me',
      senderName: currentUser?.displayName || 'Tú',
      senderRole: 'Profesional HyS',
      text: `Te comparto el documento oficial en PDF: "${doc.title}"`,
      timestamp: Date.now(),
      read: selectedColleague.isOnline,
      delivered: selectedColleague.isOnline,
      attachment: {
        id: doc.id,
        cat: doc.cat,
        title: doc.title,
        subtitle: doc.subtitle,
        typeLabel: doc.typeLabel,
        date: doc.date,
        publicUrl
      }
    };

    const colleague = selectedColleague;
    setMessages(prev => ({
      ...prev,
      [colleague.uid]: [...(prev[colleague.uid] || []), newMsg]
    }));

    setContacts(prev =>
      bumpContactToTop(prev, colleague.uid, c => ({
        ...c,
        lastMsg: `📄 PDF: ${doc.title}`,
        lastTime: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      }))
    );

    toast.success('¡Documento PDF enviado al chat!');
    triggerSimulatedReply(colleague, true);
  };

  return (
    <div className="container max-w-[1440px] mx-auto px-3 sm:px-5 pb-8 min-h-screen text-[var(--color-text)]">
      {/* ── CABECERA SUPERIOR INDUSTRIAL TÉCNICO ── */}
      <div className="rounded-lg p-3.5 sm:px-4 sm:py-3 mb-4 flex items-center justify-between gap-3 flex-wrap bg-[var(--color-surface)] border border-[var(--color-border)]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={handleBackStep}
            className="px-2.5 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] cursor-pointer transition-colors shrink-0 inline-flex items-center gap-1.5 font-semibold text-xs"
            title={
              selectedColleague
                ? 'Volver a la lista de contactos de Mensajería'
                : 'Volver al Panel Principal'
            }
          >
            <ArrowLeft size={16} />
            <span className="hidden sm:inline">
              {selectedColleague ? 'Contactos' : 'Inicio'}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-2 bg-[var(--color-background)] border border-[var(--color-border)] px-2.5 py-1.5 rounded-md shrink-0">
            <img
              src="/logo.png?v=4"
              alt="Logo Asistente HYS"
              className="w-7 h-7 object-contain"
            />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold text-[var(--color-text)] tracking-tight m-0">
                Mensajería PRO H&amp;S
              </h1>
              <span className="px-2 py-0.5 rounded bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/30 text-[10px] font-mono font-bold uppercase tracking-wider">
                {onlineCount} En Línea · {offlineCount} Offline
              </span>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5 m-0 truncate">
              Comunicación entre colegas matriculados e intercambio directo de informes PDF
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {selectedColleague && (
            <button
              onClick={() => navigate('/')}
              className="px-3 py-2 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Salir al menú principal de Asistente HYS"
            >
              <Home size={14} />
              <span className="hidden sm:inline">Salir al Inicio</span>
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs inline-flex items-center gap-1.5 border-none cursor-pointer transition-colors"
          >
            <UserPlus size={14} />
            <span>Nuevo Chat</span>
          </button>
        </div>
      </div>

      {/* ── CONTENEDOR PRINCIPAL (2 PANELES) ── */}
      <div
        className="w-full flex flex-col lg:flex-row rounded-lg overflow-hidden border border-[var(--color-border)] bg-[var(--color-surface)]"
        style={{
          height: 'calc(85vh - 95px)',
          minHeight: '580px'
        }}
      >
        {/* ================= PANEL IZQUIERDO: LISTA DE CHATS ================= */}
        <div
          className={`${
            mobileView === 'chat' && selectedColleague ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-[350px] xl:w-[385px] flex-col shrink-0 h-full bg-[var(--color-surface)] border-r border-[var(--color-border)]`}
        >
          {/* Cabecera del Panel Izquierdo */}
          <div className="px-3.5 py-3 flex items-center justify-between gap-2 shrink-0 bg-[var(--color-background)] border-b border-[var(--color-border)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-9 h-9 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] p-1 flex items-center justify-center">
                  <img
                    src="/logo.png?v=4"
                    alt="HYS"
                    className="w-full h-full object-contain"
                  />
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] border-2 border-[var(--color-background)] absolute -bottom-0.5 -right-0.5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-xs sm:text-sm text-[var(--color-text)] truncate">
                  {currentUser?.displayName || 'Mi Perfil Profesional'}
                </div>
                <div className="text-[10px] font-mono text-[#16A34A] font-semibold">
                  ● En línea · {onlineCount} activos
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="px-2.5 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs inline-flex items-center gap-1 border-none cursor-pointer transition-colors"
              title="Iniciar nuevo chat por correo electrónico"
            >
              <UserPlus size={13} />
              <span>Chat</span>
            </button>
          </div>

          {/* Buscador y Filtros */}
          <div className="p-2.5 space-y-2 shrink-0 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
            <div className="relative flex items-center">
              <Search size={14} className="absolute left-3 text-[var(--color-text-muted)] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar colega, matrícula o correo..."
                className="w-full pl-9 pr-8 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-text)] outline-none focus:border-[#F59E0B]"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] border-none bg-transparent cursor-pointer p-0.5"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'all' as const, label: `Todos (${contacts.length})` },
                { id: 'online' as const, label: `En línea (${onlineCount})` },
                { id: 'offline' as const, label: `Offline (${offlineCount})` },
                { id: 'unread' as const, label: `No leídos (${unreadTotalCount})` }
              ].map(tab => {
                const active = contactFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setContactFilter(tab.id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#F59E0B] text-[#0B0D10] border-[#F59E0B] font-bold'
                        : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lista de Conversaciones */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--color-border)] custom-scrollbar bg-[var(--color-surface)]">
            {filteredContacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--color-text-muted)] space-y-3">
                <p className="m-0">No se encontraron contactos en este filtro.</p>
                <button
                  onClick={() => setContactFilter('all')}
                  className="px-3.5 py-1.5 rounded-md bg-[#F59E0B] text-[#0B0D10] font-bold text-xs border-none cursor-pointer"
                >
                  Ver todos los contactos
                </button>
              </div>
            ) : (
              filteredContacts.map(c => {
                const isSelected = selectedColleague?.uid === c.uid;
                const isTyping = typingColleagueId === c.uid;
                return (
                  <button
                    key={c.uid}
                    onClick={() => handleSelectContact(c)}
                    style={{
                      borderLeft: isSelected ? '3px solid #F59E0B' : '3px solid transparent'
                    }}
                    className={`w-full px-3.5 py-3 text-left transition-colors flex items-center gap-3 cursor-pointer border-t-0 border-r-0 border-b border-[var(--color-border)] ${
                      isSelected
                        ? 'bg-[var(--color-background)]'
                        : 'bg-transparent hover:bg-[var(--color-background)]/60'
                    }`}
                  >
                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <div
                        className={`w-10 h-10 rounded-md flex items-center justify-center font-mono font-bold text-sm border ${
                          c.isOnline
                            ? 'bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/35'
                            : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                        }`}
                      >
                        {c.name.replace(/^(Ing\.|Lic\.|Téc\.)\s*/i, '').charAt(0)}
                      </div>
                      <span
                        className={`w-2.5 h-2.5 rounded-full border-2 border-[var(--color-surface)] absolute -bottom-0.5 -right-0.5 ${
                          c.isOnline ? 'bg-[#16A34A]' : 'bg-slate-400'
                        }`}
                        title={c.isOnline ? 'En línea' : `Desconectado (${c.lastSeen || 'inactivo'})`}
                      />
                    </div>

                    {/* Contenido del Contacto */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs sm:text-sm text-[var(--color-text)] truncate">
                          {c.name}
                        </span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            c.unreadCount && c.unreadCount > 0
                              ? 'text-[#F59E0B] font-bold'
                              : 'text-[var(--color-text-muted)]'
                          }`}
                        >
                          {c.lastTime || 'Hoy'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 mt-0.5">
                        {c.isOnline ? (
                          <span className="text-[10.5px] font-medium text-[#16A34A] flex items-center gap-1 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] inline-block shrink-0" />
                            <span className="truncate">{c.profession}</span>
                          </span>
                        ) : (
                          <span className="text-[10.5px] text-[var(--color-text-muted)] flex items-center gap-1 truncate">
                            <Clock size={10} className="shrink-0" />
                            <span className="truncate">{c.lastSeen || 'Desconectado'}</span>
                          </span>
                        )}

                        {c.license && (
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-background)] text-[var(--color-text-muted)] border border-[var(--color-border)] shrink-0">
                            {c.license}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        {isTyping ? (
                          <span className="text-xs font-semibold text-[#F59E0B] animate-pulse truncate">
                            escribiendo...
                          </span>
                        ) : (
                          <p className="text-xs text-[var(--color-text-muted)] truncate m-0 flex items-center gap-1">
                            {c.isOnline ? (
                              <CheckCheck size={13} className="text-[#F59E0B] shrink-0" />
                            ) : (
                              <Check size={12} className="text-[var(--color-text-muted)] shrink-0" />
                            )}
                            <span className="truncate">{c.lastMsg || c.email}</span>
                          </p>
                        )}

                        {c.unreadCount && c.unreadCount > 0 ? (
                          <span className="min-w-[18px] h-[18px] px-1 rounded bg-[#F59E0B] text-[#0B0D10] font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                            {c.unreadCount}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* ================= PANEL DERECHO: CONVERSACIÓN ================= */}
        <div
          className={`${
            mobileView === 'contacts' || !selectedColleague ? 'hidden lg:flex' : 'flex'
          } flex-1 flex-col h-full relative bg-[var(--color-background)]`}
        >
          {!selectedColleague ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center select-none relative">
              <div className="w-20 h-20 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] p-3 flex items-center justify-center mb-4">
                <img
                  src="/logo.png?v=4"
                  alt="Logo Asistente HYS"
                  className="w-full h-full object-contain"
                />
              </div>
              <h2 className="text-xl font-bold text-[var(--color-text)] m-0">
                Mensajería PRO · Asistente HYS
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-text-muted)] max-w-md mt-2 mb-5 leading-relaxed">
                Seleccioná un colega de la lista izquierda para chatear en vivo o compartir informes técnicos en PDF (Programas de Seguridad, ATS, Carga de Fuego y Checklists).
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 mb-5 font-mono">
                <div className="px-3 py-1.5 rounded-md bg-[var(--color-surface)] border border-[#16A34A]/30 text-xs font-semibold text-[#16A34A] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  <span>{onlineCount} En Línea</span>
                </div>
                <div className="px-3 py-1.5 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  <span>{offlineCount} Desconectados</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                <Lock size={13} className="text-[#F59E0B]" />
                <span>Mensajes técnicos y documentos verificados en la Red H&amp;S</span>
              </div>
            </div>
          ) : (
            <>
              {/* Cabecera del Chat Activo */}
              <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3 shrink-0 z-10 bg-[var(--color-surface)] border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => {
                      setSelectedColleague(null);
                      setMobileView('contacts');
                    }}
                    className="px-2 py-1.5 rounded-md bg-[var(--color-background)] hover:border-[#F59E0B] border border-[var(--color-border)] text-[var(--color-text)] cursor-pointer shrink-0 inline-flex items-center gap-1 text-xs font-semibold transition-colors"
                    title="Volver a la lista de contactos"
                  >
                    <ChevronLeft size={16} />
                    <span className="hidden sm:inline">Atrás</span>
                  </button>

                  <div className="relative shrink-0">
                    <div
                      className={`w-9 h-9 rounded-md flex items-center justify-center font-mono font-bold text-sm border ${
                        selectedColleague.isOnline
                          ? 'bg-[#F59E0B]/15 text-[#D97706] dark:text-[#F59E0B] border-[#F59E0B]/35'
                          : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                      }`}
                    >
                      {selectedColleague.name.replace(/^(Ing\.|Lic\.|Téc\.)\s*/i, '').charAt(0)}
                    </div>
                    <span
                      className={`w-2.5 h-2.5 rounded-full border-2 border-[var(--color-surface)] absolute -bottom-0.5 -right-0.5 ${
                        selectedColleague.isOnline ? 'bg-[#16A34A]' : 'bg-slate-400'
                      }`}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="font-bold text-sm text-[var(--color-text)] m-0 truncate">
                        {selectedColleague.name}
                      </h3>
                      <ShieldCheck size={14} className="text-[#F59E0B] shrink-0" />
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          selectedColleague.isOnline
                            ? 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/30'
                            : 'bg-[var(--color-background)] text-[var(--color-text-muted)] border-[var(--color-border)]'
                        }`}
                      >
                        {selectedColleague.isOnline ? 'EN LÍNEA' : 'OFFLINE'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] truncate mt-0.5">
                      {typingColleagueId === selectedColleague.uid ? (
                        <span className="text-[#F59E0B] font-semibold">escribiendo mensaje...</span>
                      ) : (
                        <span>
                          {selectedColleague.profession} · {selectedColleague.email}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acciones del Chat Activo */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={handleExportTranscript}
                    className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Descargar acta de conversación (.txt)"
                  >
                    <Download size={13} />
                    <span className="hidden md:inline">Acta</span>
                  </button>

                  <button
                    onClick={handleSendEmailDirectly}
                    className="px-2.5 py-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-[var(--color-text)] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    title="Enviar correo electrónico directo"
                  >
                    <Mail size={13} />
                    <span className="hidden sm:inline">Email</span>
                  </button>

                  <button
                    onClick={() => setConfirmClearChat(true)}
                    className="p-1.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#DC2626] text-[var(--color-text-muted)] hover:text-[#DC2626] cursor-pointer transition-colors"
                    title="Vaciar historial de este chat"
                  >
                    <Trash2 size={14} />
                  </button>

                  <button
                    onClick={() => {
                      loadUserDocuments();
                      setShowDocModal(true);
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs inline-flex items-center gap-1.5 border-none cursor-pointer transition-colors"
                    title="Adjuntar informe técnico en PDF"
                  >
                    <Paperclip size={13} />
                    <span className="hidden sm:inline">Adjuntar PDF</span>
                  </button>
                </div>
              </div>

              {/* Área de Mensajes */}
              <div className="flex-1 overflow-y-auto p-4 sm:px-6 sm:py-5 flex flex-col gap-2.5 custom-scrollbar relative bg-[var(--color-background)]">
                {/* Aviso Superior */}
                <div className="self-center my-1 z-10 flex flex-col items-center gap-1.5">
                  <div className="px-3 py-1.5 rounded-md text-[11px] font-medium text-center max-w-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] flex items-center justify-center gap-1.5">
                    <Lock size={12} className="shrink-0 text-[#F59E0B]" />
                    <span>
                      Mensajes e informes PDF verificados en <strong className="text-[var(--color-text)]">Asistente HYS</strong>.
                    </span>
                  </div>

                  {!selectedColleague.isOnline && (
                    <div className="px-3 py-1 rounded text-[10.5px] font-medium border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] flex items-center gap-1.5">
                      <Clock size={11} />
                      <span>
                        {selectedColleague.name} está desconectado ({selectedColleague.lastSeen}). Tus mensajes quedarán guardados.
                      </span>
                    </div>
                  )}
                </div>

                {activeMessages.length === 0 ? (
                  <div className="m-auto z-10 text-center p-6 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] max-w-sm">
                    <img
                      src="/logo.png?v=4"
                      alt="Asistente HYS"
                      className="w-12 h-12 object-contain mx-auto mb-2"
                    />
                    <h4 className="font-bold text-sm text-[var(--color-text)] m-0">
                      Conversación con {selectedColleague.name}
                    </h4>
                    <p className="text-xs text-[var(--color-text-muted)] mt-1 mb-0">
                      {selectedColleague.isOnline
                        ? 'El colega está en línea. Enviá un mensaje o compartí un informe PDF.'
                        : `El colega está desconectado (${selectedColleague.lastSeen}). Podés dejarle mensajes o informes PDF.`}
                    </p>
                  </div>
                ) : (
                  activeMessages.map(m => {
                    const isMe = m.senderUid === (currentUser?.uid || 'user_me');
                    return (
                      <div
                        key={m.id}
                        className={`z-10 flex flex-col max-w-[88%] sm:max-w-[68%] ${
                          isMe ? 'self-end items-end' : 'self-start items-start'
                        }`}
                      >
                        <div
                          className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-[13px] leading-relaxed relative min-w-[140px] border ${
                            isMe
                              ? 'bg-[#11151B] text-slate-100 border-[#2A313D]'
                              : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
                          }`}
                        >
                          {!isMe && (
                            <div className="text-[11px] font-bold text-[#D97706] dark:text-[#F59E0B] mb-0.5 flex items-center gap-1.5">
                              <span>{m.senderName}</span>
                              {m.senderRole && (
                                <span className="text-[10px] font-normal text-[var(--color-text-muted)]">
                                  · {m.senderRole}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="m-0 whitespace-pre-wrap pr-10">{m.text}</p>

                          {/* Tarjeta de Documento PDF Adjunto */}
                          {m.attachment && (
                            <div
                              className={`mt-2 mb-2 p-3 rounded-md border flex flex-col gap-2 ${
                                isMe
                                  ? 'bg-[#0B0D10] border-[#232830]'
                                  : 'bg-[var(--color-background)] border-[var(--color-border)]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-md bg-[#DC2626]/15 border border-[#DC2626]/30 text-[#DC2626] flex flex-col items-center justify-center shrink-0 font-mono font-bold text-[9px]">
                                  <FileText size={14} />
                                  <span>PDF</span>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] font-bold uppercase">
                                    {m.attachment.typeLabel}
                                  </span>
                                  <h4 className={`font-bold text-xs mt-1 truncate m-0 ${isMe ? 'text-white' : 'text-[var(--color-text)]'}`}>
                                    {m.attachment.title}
                                  </h4>
                                  <p className={`text-[11px] truncate m-0 ${isMe ? 'text-slate-400' : 'text-[var(--color-text-muted)]'}`}>
                                    {m.attachment.subtitle}
                                  </p>
                                </div>
                              </div>

                              <div className={`flex items-center gap-2 pt-2 border-t ${isMe ? 'border-[#232830]' : 'border-[var(--color-border)]'}`}>
                                <a
                                  href={safeHref(m.attachment.publicUrl)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex-1 py-1.5 px-3 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] text-xs font-bold flex items-center justify-center gap-1.5 no-underline transition-colors"
                                >
                                  <Eye size={13} /> Abrir Documento
                                </a>
                                <a
                                  href={safeHref(m.attachment.publicUrl ? `${m.attachment.publicUrl}?print=true` : '')}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`py-1.5 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1 no-underline border ${
                                    isMe
                                      ? 'bg-[#161B22] text-slate-200 border-[#2A313D]'
                                      : 'bg-[var(--color-surface)] text-[var(--color-text)] border-[var(--color-border)]'
                                  }`}
                                  title="Descargar / Imprimir PDF"
                                >
                                  <Download size={13} /> PDF
                                </a>
                              </div>
                            </div>
                          )}

                          {/* Hora + Estado */}
                          <div className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] font-mono select-none ${isMe ? 'text-slate-400' : 'text-[var(--color-text-muted)]'}`}>
                            <span>
                              {new Date(m.timestamp).toLocaleTimeString('es-AR', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            {isMe &&
                              (m.read !== false && selectedColleague.isOnline ? (
                                <span title="Leído (En línea)" className="inline-flex">
                                  <CheckCheck size={13} className="text-[#F59E0B]" />
                                </span>
                              ) : (
                                <span title="Enviado (Destinatario desconectado)" className="inline-flex">
                                  <Check size={12} className="text-slate-400" />
                                </span>
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Barra de Respuestas Rápidas H&S */}
              <div className="px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-[var(--color-surface)] border-t border-[var(--color-border)]">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F59E0B] shrink-0 px-1">
                  Rápidas:
                </span>
                {QUICK_REPLIES.map((qr, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => sendTextMessage(qr)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded bg-[var(--color-background)] text-[var(--color-text)] border border-[var(--color-border)] hover:border-[#F59E0B] whitespace-nowrap cursor-pointer transition-colors shrink-0"
                  >
                    {qr}
                  </button>
                ))}
              </div>

              {/* Barra Inferior de Escritura */}
              <form
                onSubmit={handleSendMessage}
                className="px-3 py-2.5 flex items-center gap-2 shrink-0 bg-[var(--color-surface)] border-t border-[var(--color-border)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    loadUserDocuments();
                    setShowDocModal(true);
                  }}
                  className="p-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[#F59E0B] cursor-pointer transition-colors shrink-0 flex items-center justify-center"
                  title="Adjuntar informe PDF"
                >
                  <Paperclip size={17} />
                </button>

                <input
                  type="text"
                  value={inputText}
                  onChange={e => setInputText(e.target.value)}
                  placeholder={`Escribí un mensaje a ${selectedColleague.name}...`}
                  className="flex-1 px-3.5 py-2.5 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs sm:text-sm outline-none focus:border-[#F59E0B]"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className="px-3.5 py-2.5 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] border-none cursor-pointer disabled:opacity-40 transition-colors shrink-0 flex items-center justify-center"
                  title="Enviar mensaje"
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* MODAL: Agregar Nuevo Contacto */}
      {showAddModal && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 max-w-[460px] w-full shadow-2xl space-y-4 text-[var(--color-text)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-md bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[var(--color-text)] m-0">
                    Nuevo Chat Profesional
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] m-0">
                    Ingresá el correo registrado del colega
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md border-none bg-transparent cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] flex items-start gap-2.5 text-xs text-[var(--color-text-muted)]">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#F59E0B]" />
              <span>
                Agregá cualquier colega, cliente o contratista por su correo. Si figura en tus{' '}
                <strong className="text-[var(--color-text)]">Legajos</strong> o{' '}
                <strong className="text-[var(--color-text)]">Contratistas</strong>, sus datos se completan automáticamente.
              </span>
            </div>

            <form onSubmit={handleAddContactSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Correo Electrónico del Colega *
                </label>
                <div className="relative">
                  <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
                  <input
                    required
                    type="email"
                    value={inputEmail}
                    onChange={e => setInputEmail(e.target.value)}
                    placeholder="ejemplo: ing.perez@empresa.com"
                    className="w-full pl-9 pr-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs focus:border-[#F59E0B] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                  Nombre y Apellido (Opcional)
                </label>
                <input
                  type="text"
                  value={inputName}
                  onChange={e => setInputName(e.target.value)}
                  placeholder="Ej: Ing. Laura Fernández"
                  className="w-full px-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs focus:border-[#F59E0B] outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                    Especialidad / Cargo
                  </label>
                  <input
                    type="text"
                    value={inputProfession}
                    onChange={e => setInputProfession(e.target.value)}
                    placeholder="Ej: Lic. HyS / Médico Laboral"
                    className="w-full px-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs focus:border-[#F59E0B] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text)] mb-1">
                    Matrícula
                  </label>
                  <input
                    type="text"
                    value={inputLicense}
                    onChange={e => setInputLicense(e.target.value)}
                    placeholder="Ej: MP-7410"
                    className="w-full px-3 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-mono text-xs focus:border-[#F59E0B] outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold text-xs cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#F59E0B] hover:bg-[#D97706] text-[#0B0D10] font-bold text-xs border-none cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                >
                  <UserPlus size={14} /> Abrir Chat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Adjuntar Informe PDF */}
      {showDocModal && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 max-w-[540px] w-full max-h-[85dvh] flex flex-col shadow-2xl space-y-4 text-[var(--color-text)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
              <div className="flex items-center gap-2.5">
                <FileText size={19} className="text-[#F59E0B]" />
                <div>
                  <h3 className="font-bold text-base text-[var(--color-text)] m-0">
                    Compartir Informe PDF en el Chat
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] m-0">
                    Seleccioná un documento generado en tu cuenta
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowDocModal(false)}
                className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-text)] rounded-md border-none bg-transparent cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={docSearchQuery}
                onChange={e => setDocSearchQuery(e.target.value)}
                placeholder="Buscar por título, empresa o tipo de informe..."
                className="w-full pl-9 pr-4 py-2 rounded-md bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text)] text-xs outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1 custom-scrollbar">
              {(() => {
                const q = docSearchQuery.trim().toLowerCase();
                const visibleDocs = q
                  ? userDocs.filter(
                      d =>
                        String(d.title || '').toLowerCase().includes(q) ||
                        String(d.subtitle || '').toLowerCase().includes(q) ||
                        String(d.typeLabel || '').toLowerCase().includes(q)
                    )
                  : userDocs;

                if (visibleDocs.length === 0) {
                  return (
                    <div className="p-8 text-center text-xs text-[var(--color-text-muted)]">
                      {userDocs.length === 0
                        ? 'No tenés informes guardados todavía. Creá un Informe Técnico, Programa de Seguridad, ATS, PTAR, Carga de Fuego o Checklist para enviarlo por acá.'
                        : 'No se encontraron informes que coincidan con tu búsqueda.'}
                    </div>
                  );
                }

                return visibleDocs.map(doc => (
                  <button
                    key={`${doc.cat}-${doc.id}`}
                    onClick={() => handleAttachDocument(doc)}
                    className="p-3 rounded-lg bg-[var(--color-background)] border border-[var(--color-border)] hover:border-[#F59E0B] text-left transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-md bg-[#F59E0B]/15 text-[#F59E0B] shrink-0">
                        <FileText size={17} />
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] font-bold uppercase">
                          {doc.typeLabel}
                        </span>
                        <h4 className="font-bold text-xs text-[var(--color-text)] truncate mt-1 m-0">
                          {doc.title}
                        </h4>
                        <span className="text-[11px] text-[var(--color-text-muted)] truncate block mt-0.5">
                          {doc.subtitle}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#0B0D10] bg-[#F59E0B] px-3 py-1.5 rounded-md shrink-0">
                      Enviar →
                    </span>
                  </button>
                ));
              })()}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearChat}
        onClose={() => setConfirmClearChat(false)}
        onConfirm={handleClearChat}
        title="¿Vaciar historial del chat?"
        message={`Se eliminarán todos los mensajes de la conversación con ${selectedColleague?.name || 'este contacto'}. Esta acción no se puede deshacer.`}
        iconEmoji="🧹"
      />
    </div>
  );
}
