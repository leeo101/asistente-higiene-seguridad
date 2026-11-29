import React from 'react';
import { Link } from 'react-router-dom';
import { FileText, ArrowLeft } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const LAST_UPDATE = 'noviembre de 2026';
const SUPPORT_EMAIL = 'asistente.hs.soporte@gmail.com';

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: '1. Objeto',
    body: (
      <p>
        Asistente H&amp;S (en adelante, “la Plataforma”) es un software de gestión que asiste a profesionales de
        Higiene, Seguridad y Medio Ambiente en la confección de documentos técnicos, registros y cálculos. Al crear una
        cuenta o usar la Plataforma aceptás estos Términos y la{' '}
        <Link to="/privacy" className="text-blue-400 hover:underline">Política de Privacidad</Link>.
      </p>
    ),
  },
  {
    title: '2. Responsabilidad profesional',
    body: (
      <>
        <p>
          La Plataforma es una <strong>herramienta de apoyo</strong>. Los formatos se basan en la normativa vigente
          (Ley 19.587, Decretos 351/79, 911/96, 617/97 y resoluciones de la SRT), pero{' '}
          <strong>no reemplaza el criterio, la verificación ni la firma del profesional matriculado</strong>.
        </p>
        <p>
          El usuario es el único responsable por los datos ingresados, las mediciones realizadas, las conclusiones y
          los documentos que firme o presente ante empleadores, ART u organismos de control. Las respuestas del asesor
          de inteligencia artificial son orientativas y deben ser verificadas contra la fuente oficial.
        </p>
      </>
    ),
  },
  {
    title: '3. Cuenta de usuario',
    body: (
      <p>
        Debés brindar información veraz y mantener la confidencialidad de tus credenciales. Sos responsable de toda
        actividad realizada desde tu cuenta. Podemos suspender cuentas que infrinjan estos Términos, hagan uso abusivo
        del servicio o vulneren derechos de terceros.
      </p>
    ),
  },
  {
    title: '4. Planes, precios y pagos',
    body: (
      <>
        <p>
          Existe un plan gratuito con funciones limitadas y un plan Profesional (PRO) de suscripción mensual. El precio
          se expresa en dólares estadounidenses; en Argentina se cobra en pesos a través de Mercado Pago al tipo de
          cambio vigente al momento de cada débito. Fuera de Argentina el cobro puede realizarse por PayPal en USD.
        </p>
        <p>
          La suscripción se renueva automáticamente y podés cancelarla en cualquier momento desde{' '}
          <em>Perfil → Suscripción</em>; la cancelación tiene efecto al finalizar el período ya abonado.
        </p>
      </>
    ),
  },
  {
    title: '5. Derecho de arrepentimiento',
    body: (
      <p>
        Conforme al art. 34 de la Ley 24.240 de Defensa del Consumidor y la Res. 424/2020 de la Secretaría de Comercio
        Interior, podés revocar la contratación dentro de los 10 (diez) días corridos desde la compra, sin costo ni
        necesidad de justificar el motivo, escribiendo a{' '}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=Bot%C3%B3n%20de%20arrepentimiento`} className="text-blue-400 hover:underline">
          {SUPPORT_EMAIL}
        </a>{' '}
        con el asunto “Botón de arrepentimiento”.
      </p>
    ),
  },
  {
    title: '6. Propiedad intelectual y datos',
    body: (
      <p>
        El software, su diseño y sus contenidos son propiedad de Asistente H&amp;S. Los datos, fotos, logos y documentos
        que cargues siguen siendo tuyos: solo los tratamos para prestarte el servicio, de acuerdo con la Ley 25.326 de
        Protección de Datos Personales y nuestra Política de Privacidad. Podés exportarlos o solicitar su eliminación
        en cualquier momento.
      </p>
    ),
  },
  {
    title: '7. Disponibilidad y limitación de responsabilidad',
    body: (
      <p>
        Trabajamos para que el servicio esté disponible de forma continua, pero puede haber interrupciones por
        mantenimiento, fallas de terceros (hosting, pagos, proveedores de IA) o causas de fuerza mayor. En la medida
        permitida por la ley, Asistente H&amp;S no será responsable por daños indirectos, lucro cesante ni por
        decisiones tomadas en base a la información generada por la Plataforma.
      </p>
    ),
  },
  {
    title: '8. Modificaciones',
    body: (
      <p>
        Podemos actualizar estos Términos. Ante cambios relevantes te avisaremos dentro de la Plataforma o por correo
        electrónico con anticipación razonable. El uso continuado posterior implica la aceptación de la nueva versión.
      </p>
    ),
  },
  {
    title: '9. Ley aplicable y contacto',
    body: (
      <p>
        Estos Términos se rigen por las leyes de la República Argentina. Para consultas o reclamos escribinos a{' '}
        <a href={`mailto:${SUPPORT_EMAIL}`} className="text-blue-400 hover:underline">{SUPPORT_EMAIL}</a>.
      </p>
    ),
  },
];

export default function Terms(): React.ReactElement {
  useDocumentTitle('Términos y Condiciones');

  return (
    <div className="min-h-screen bg-[#020617] text-slate-300 px-4 sm:px-8 py-16">
      <article className="max-w-3xl mx-auto">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white mb-8">
          <ArrowLeft size={16} /> Volver al inicio
        </Link>

        <header className="mb-10">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mb-4">
            <FileText size={24} className="text-blue-400" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">Términos y Condiciones</h1>
          <p className="text-sm text-slate-400 mt-2">Última actualización: {LAST_UPDATE}</p>
        </header>

        <div className="space-y-8 text-[15px] leading-relaxed">
          {sections.map((s) => (
            <section key={s.title} className="space-y-3">
              <h2 className="text-lg font-bold text-white">{s.title}</h2>
              {s.body}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
