import { useGetAppSettings } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';
import { ArrowLeft, ArrowUpRight, Headset, MessageCircle, Send, Users, Wifi } from 'lucide-react';
import { Link } from 'wouter';

type CommunityLink = { title: string; detail: string; url?: string | null; icon: typeof MessageCircle; color: string; wash: string };

export default function CommunityPage() {
  const settingsQuery = useGetAppSettings();
  const settings = settingsQuery.data;
  const links: CommunityLink[] = [
    { title: 'Assistance WhatsApp 1', detail: 'Écrire à notre première équipe support', url: settings?.whatsappSupport1Url, icon: MessageCircle, color: 'text-[#31765e]', wash: 'bg-[#e4f1eb]' },
    { title: 'Assistance WhatsApp 2', detail: 'Un autre contact pour vous accompagner', url: settings?.whatsappSupport2Url, icon: Headset, color: 'text-[#31765e]', wash: 'bg-[#e4f1eb]' },
    { title: 'Canal WhatsApp', detail: 'Suivre les actualités et annonces Muzan', url: settings?.whatsappChannelUrl, icon: Wifi, color: 'text-[#31765e]', wash: 'bg-[#e4f1eb]' },
    { title: 'Telegram', detail: 'Retrouver la communauté sur Telegram', url: settings?.telegramSupportUrl, icon: Send, color: 'text-[#3d6f83]', wash: 'bg-[#e6f0f2]' },
  ];
  return <div className="min-h-[100dvh] bg-[#f3f5f8] pb-28 text-[#203252]">
    <header className="bg-[#1b315f] px-5 pb-8 pt-8 text-white">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-white/70"><ArrowLeft size={17} /> Accueil</Link>
        <div className="mt-6 flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10"><Users size={23} /></span><div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-white/55">Restez en contact</p><h1 className="text-3xl font-extrabold tracking-[-.05em]">Communauté</h1></div></div>
        <p className="mt-3 max-w-md text-sm leading-6 text-white/70">Choisissez le canal qui vous convient. Pour une question sur votre compte ou une opération, notre support est aussi disponible ici.</p>
      </div>
    </header>
    <main className="mx-auto max-w-xl space-y-3 px-4 pt-5">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-extrabold uppercase tracking-[.13em] text-[#728197]">Nos canaux</h2>{settingsQuery.isLoading && <span className="h-3 w-20 animate-pulse rounded bg-[#dfe5ec]" />}</div>
      {settingsQuery.isError && <div className="rounded-xl border border-[#ead7c7] bg-[#fffaf4] p-3 text-sm text-[#845a3e]"><p>Les liens des canaux ne sont pas disponibles pour le moment.</p><button onClick={() => settingsQuery.refetch()} className="mt-1 font-bold underline">Réessayer</button></div>}
      {links.map(({ title, detail, url, icon: Icon, color, wash }) => (
        <section key={title} className={`flex items-center gap-3 rounded-2xl border border-[#e5eaf0] bg-white p-4 ${!url ? 'opacity-75' : ''}`}>
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${wash} ${color}`}><Icon size={20} /></span>
          <div className="min-w-0 flex-1"><h3 className="font-extrabold text-[#2c3d57]">{title}</h3><p className="mt-1 text-xs leading-5 text-[#8490a0]">{detail}</p></div>
          {url ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ouvrir ${title}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f1f4f7] text-[#52647d] hover:bg-[#e7edf4]"><ArrowUpRight size={19} /></a> : <span className="max-w-[90px] text-right text-[11px] font-semibold text-[#9aa4b1]">{settingsQuery.isLoading ? 'Chargement…' : 'Lien non configuré'}</span>}
        </section>
      ))}
      <Link href="/chat" className="mt-5 flex items-center gap-3 rounded-2xl bg-[#263c68] p-4 text-white shadow-[0_8px_22px_rgba(32,55,101,.12)]">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10"><Headset size={21} /></span><span className="min-w-0 flex-1"><span className="block font-extrabold">Support dans l’application</span><span className="mt-1 block text-xs leading-5 text-white/65">Envoyez un message, une image ou un vocal à notre équipe.</span></span><ArrowUpRight size={19} />
      </Link>
      <p className="px-2 pt-2 text-center text-xs leading-5 text-[#909baa]">Les liens externes sont gérés par Muzan Service. Vérifiez toujours les informations avant d’effectuer un paiement.</p>
    </main><BottomNav />
  </div>;
}
