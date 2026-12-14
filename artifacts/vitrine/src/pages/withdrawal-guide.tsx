import { useEffect, useState } from 'react';
import { BottomNav } from '@/components/BottomNav';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, CircleAlert, MapPin, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'wouter';

type LocationData = { city: string; street: string };

const instructions = [
  'Ouvrez la rubrique Retrait de votre compte 1XBET.',
  'Faites défiler les options de retrait puis sélectionnez Espèces (logo 1XBET).',
  'Choisissez la ville et la rue indiquées ci-dessous, puis saisissez le montant souhaité.',
  'Confirmez la demande sur 1XBET. Quand le retrait apparaît en attente, récupérez le code de retrait.',
  'Revenez dans Muzan Service et remplissez les six étapes. Vérifiez votre compte joueur, le montant et votre numéro avant l’envoi.',
];

export default function WithdrawalGuidePage() {
  const [, setLocation] = useLocation();
  const [locationData, setLocationData] = useState<LocationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const loadLocation = async () => {
    setLoading(true);
    setFailed(false);
    setLocationData(null);
    try {
      const response = await fetch('/api/config/withdrawal-location');
      if (!response.ok) throw new Error('Point de vente indisponible');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('city' in data) || !('street' in data)) throw new Error('Configuration invalide');
      const point = data as LocationData;
      if (typeof point.city !== 'string' || !point.city.trim() || typeof point.street !== 'string' || !point.street.trim()) throw new Error('Configuration invalide');
      setLocationData({ city: point.city, street: point.street });
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadLocation(); }, []);

  return (
    <div className="min-h-[100dvh] bg-[#f4f6fa] pb-28">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[#e8ebf0] bg-white/95 px-5 backdrop-blur">
        <button onClick={() => setLocation('/withdrawal')} aria-label="Retour au retrait" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0f3f8] text-[#203765]"><ArrowLeft size={20} /></button>
        <div className="text-center"><p className="text-[15px] font-extrabold tracking-tight text-[#203765]">Muzan Service</p><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9aa4b3]">Guide de retrait</p></div>
        <span className="h-10 w-10" />
      </header>
      <main className="mx-auto max-w-xl px-4 pb-8 pt-7">
        <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#47705f]">1XBET · Togo</p>
        <h1 className="text-[28px] font-extrabold tracking-tight text-[#203765]">Comment effectuer un retrait</h1>
        <p className="mt-2 text-sm leading-6 text-[#7d8899]">Préparez votre retrait sur 1XBET, puis envoyez une demande à l’équipe Muzan Service.</p>

        <section className="mt-6 rounded-[24px] border border-[#e7ebf0] bg-white p-5 shadow-[0_10px_30px_rgba(32,55,101,0.05)] sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf2fa] text-[#203765]"><MapPin size={21} /></span>
            <div><p className="text-xs font-bold uppercase tracking-wide text-[#8994a5]">Point de vente à sélectionner</p><p className="font-extrabold text-[#203765]">Configuré par Muzan Service</p></div>
          </div>
          {loading ? (
            <div className="space-y-2 rounded-xl bg-[#f7f9fc] p-4"><div className="h-4 w-28 animate-pulse rounded bg-[#e6ebf1]" /><div className="h-3 w-44 animate-pulse rounded bg-[#e6ebf1]" /></div>
          ) : failed ? (
            <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4">
              <div className="flex items-start gap-2 text-sm leading-6 text-rose-900"><CircleAlert size={18} className="mt-0.5 shrink-0" />Impossible de charger la ville et la rue configurées. Réessayez avant d’effectuer votre retrait.</div>
              <Button variant="outline" onClick={() => void loadLocation()} className="h-10 rounded-lg border-rose-300 bg-white text-rose-900"><RefreshCw className="mr-2 h-4 w-4" />Réessayer</Button>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-lg font-extrabold text-emerald-800">{locationData?.city} — {locationData?.street}</p>
            </div>
          )}
        </section>

        <section className="mt-5 rounded-[24px] border border-[#e7ebf0] bg-white p-5 shadow-[0_10px_30px_rgba(32,55,101,0.05)] sm:p-6">
          <h2 className="text-lg font-extrabold text-[#203765]">Les étapes à suivre</h2>
          <ol className="mt-5 space-y-5">
            {instructions.map((text, index) => (
              <li key={text} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eaf0fa] text-sm font-extrabold text-[#203765]">{index + 1}</span>
                <p className="pt-1 text-sm leading-6 text-[#59677c]">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
          La demande envoyée dans l’application reste en attente d’examen. Muzan Service ne vérifie pas automatiquement votre compte 1XBET et aucun paiement automatique n’est effectué.
        </div>
        <Link href="/withdrawal" className="mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-[#203765] font-bold text-white transition hover:bg-[#182c53]">
          Préparer ma demande <ArrowRight className="ml-2 h-4 w-4" />
        </Link>
      </main>
      <BottomNav />
    </div>
  );
}
