import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useCreateWithdrawal, useGetAccountIds } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/toast';
import {
  ArrowLeft, ArrowRight, Banknote, Check, CheckCircle2, CircleHelp, MapPin,
  ShieldCheck, UserRound, X,
} from 'lucide-react';
import { Link, useLocation } from 'wouter';

type Operator = 'moov_money' | 'mixx_by_yas';
type LocationData = { city: string; street: string };

const PRESETS = [5000, 10000, 25000, 50000];
const STEPS = ['Point de vente', 'Compte joueur', 'Montant', 'Réception', 'Code retrait', 'Confirmation'];

function StepProgress({ current }: { current: number }) {
  return (
    <div className="grid grid-cols-6 gap-1.5" aria-label={`Étape ${current} sur 6`}>
      {STEPS.map((label, index) => (
        <div key={label} className="space-y-1.5">
          <div className={`h-1.5 rounded-full transition-colors ${index < current ? 'bg-emerald-600' : 'bg-[#e4e9f0]'}`} />
          <span className={`hidden text-[10px] leading-none sm:block ${index + 1 === current ? 'font-bold text-[#203765]' : 'text-[#9aa4b3]'}`}>
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="space-y-2"><Label className="text-sm font-semibold text-[#34445e]">{label}</Label>{children}</div>;
}

export default function WithdrawalPage() {
  const [, setLocation] = useLocation();
  const [step, setStep] = useState(0);
  const [locationData, setLocationData] = useState<LocationData | null>(null);
  const [locationLoading, setLocationLoading] = useState(true);
  const [locationError, setLocationError] = useState(false);
  const [playerId, setPlayerId] = useState('');
  const [amount, setAmount] = useState('');
  const [operator, setOperator] = useState<Operator>('moov_money');
  const [phone, setPhone] = useState('');
  const [confirmPhone, setConfirmPhone] = useState('');
  const [code, setCode] = useState('');
  const createWithdrawal = useCreateWithdrawal();
  const savedIdsQuery = useGetAccountIds();

  const loadLocation = async () => {
    setLocationLoading(true);
    setLocationError(false);
    setLocationData(null);
    try {
      const response = await fetch('/api/config/withdrawal-location');
      if (!response.ok) throw new Error('Configuration indisponible');
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('city' in data) || !('street' in data)) throw new Error('Configuration invalide');
      const configured = data as LocationData;
      if (typeof configured.city !== 'string' || !configured.city.trim() || typeof configured.street !== 'string' || !configured.street.trim()) {
        throw new Error('Point de vente indisponible');
      }
      setLocationData({ city: configured.city, street: configured.street });
    } catch {
      setLocationError(true);
    } finally {
      setLocationLoading(false);
    }
  };

  useEffect(() => { void loadLocation(); }, []);

  const amountNumber = Number(amount);
  const phoneDigits = phone.replace(/\D/g, '').replace(/^228/, '');
  const confirmDigits = confirmPhone.replace(/\D/g, '').replace(/^228/, '');
  const validAmount = Number.isSafeInteger(amountNumber) && amountNumber > 0;
  const validPhone = phoneDigits.length === 8;
  const phoneMatches = validPhone && phoneDigits === confirmDigits;
  const canAdvance = step === 1 ? !!locationData && !locationLoading
    : step === 2 ? playerId.trim().length > 0
      : step === 3 ? validAmount
        : step === 4 ? phoneMatches
          : step === 5 ? code.trim().length > 0
            : true;

  const submitRequest = () => {
    createWithdrawal.mutate(
      { data: { amount: amountNumber, phone: phone.trim(), country: 'Togo', operator, code: code.trim(), playerId: playerId.trim() } },
      {
        onSuccess: () => {
          toast.success('Votre demande a bien été soumise. Elle est en attente de traitement par notre équipe.');
          setLocation('/transactions');
        },
        onError: (error: any) => toast.error(error?.data?.error ?? error?.error ?? 'Impossible de soumettre la demande. Réessayez.'),
      },
    );
  };

  const next = () => {
    if (!canAdvance) return;
    setStep((current) => Math.min(6, current + 1));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (step === 6) submitRequest();
    else next();
  };

  const goBack = () => step === 0 ? setLocation('/') : setStep((current) => Math.max(0, current - 1));

  const renderStep = () => {
    if (step === 1) return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700"><CheckCircle2 size={22} /></div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-[#203765]">1XBET · Retrait manuel</p>
            <p className="mt-0.5 text-sm text-[#758195]">Bookmaker disponible pour cette demande</p>
          </div>
          <Check className="text-emerald-700" size={20} />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-bold text-[#34445e]">Point de vente configuré</p>
          <div className={`rounded-2xl border p-4 ${locationError ? 'border-rose-200 bg-rose-50' : 'border-[#e5eaf0] bg-[#f8fafc]'}`}>
            {locationLoading ? (
              <div className="space-y-2"><div className="h-4 w-32 animate-pulse rounded bg-[#e6ebf1]" /><div className="h-3 w-48 animate-pulse rounded bg-[#e6ebf1]" /></div>
            ) : locationError ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-rose-800">Le point de vente n’a pas pu être chargé. Réessayez pour continuer.</p>
                <Button type="button" variant="outline" onClick={() => void loadLocation()}>Réessayer</Button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <MapPin className="shrink-0 text-[#203765]" size={20} />
                <div><p className="text-xs font-medium text-[#8994a5]">Ville · Rue</p><p className="font-bold text-[#203765]">{locationData?.city} — {locationData?.street}</p></div>
              </div>
            )}
          </div>
        </div>
        <p className="text-sm leading-6 text-[#778397]">Nous vous guidons dans la préparation de votre demande. Les informations saisies sont transmises à l’équipe pour examen.</p>
      </div>
    );
    if (step === 2) return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl border border-[#e5eaf0] bg-[#f8fafc] p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eaf0fa] text-[#203765]"><UserRound size={20} /></span>
          <div><p className="font-bold text-[#203765]">Votre compte 1XBET</p><p className="text-sm text-[#8994a5]">Saisissez votre identifiant de joueur</p></div>
        </div>
        <Field label="Identifiant du compte joueur">
          {savedIdsQuery.data?.accountIds && savedIdsQuery.data.accountIds.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2">
              {savedIdsQuery.data.accountIds.map((saved) => (
                <button key={saved.id} type="button" onClick={() => setPlayerId(saved.accountId)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${playerId === saved.accountId ? 'border-[#203765] bg-[#edf2fa] text-[#203765]' : 'border-[#e5eaf0] bg-white text-[#69768a]'}`}>
                  <span className="block">{saved.label}</span><span className="mt-0.5 block font-mono font-medium">{saved.accountId}</span>
                </button>
              ))}
              <Link href="/ids" className="inline-flex items-center rounded-xl bg-[#edf2f9] px-3 py-2 text-xs font-bold text-[#203765]">Gérer mes IDs</Link>
            </div>
          )}
          <Input value={playerId} onChange={(event) => setPlayerId(event.target.value)} placeholder="Saisissez votre identifiant" autoComplete="off" className="h-12 rounded-xl border-[#dfe5ed] bg-[#fbfcfe] text-base" />
        </Field>
        <p className="text-sm leading-6 text-[#778397]">Cet identifiant est saisi manuellement. Nous ne le vérifions pas auprès de 1XBET.</p>
      </div>
    );
    if (step === 3) return (
      <div className="space-y-5">
        <Field label="Montant à retirer · FCFA">
          <div className="relative">
            <Input type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Exemple : 10 000" className="h-12 rounded-xl border-[#dfe5ed] bg-[#fbfcfe] pr-16 text-base" />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#8994a5]">FCFA</span>
          </div>
        </Field>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button key={preset} type="button" onClick={() => setAmount(String(preset))} className={`rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${amount === String(preset) ? 'bg-[#203765] text-white' : 'bg-[#edf2f9] text-[#34445e] hover:bg-[#e2eaf5]'}`}>
              {preset.toLocaleString('fr-FR')} F
            </button>
          ))}
        </div>
        <p className="text-sm leading-6 text-[#778397]">Le montant doit être un nombre entier positif et correspondre au montant de votre retrait 1XBET.</p>
      </div>
    );
    if (step === 4) return (
      <div className="space-y-5">
        <p className="font-bold leading-6 text-[#203765]">Où souhaitez-vous recevoir votre argent ?</p>
        <div className="grid grid-cols-2 gap-3">
          {([
            ['moov_money', 'Moov Money'],
            ['mixx_by_yas', 'Mixx by Yas'],
          ] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setOperator(value)} className={`flex min-h-14 items-center justify-between rounded-xl border-2 px-3 text-left text-sm font-bold transition-colors ${operator === value ? 'border-emerald-600 bg-emerald-50 text-[#203765]' : 'border-[#e5eaf0] bg-white text-[#69768a]'}`}>
              <span>{label}</span>{operator === value && <CheckCircle2 size={18} className="text-emerald-700" />}
            </button>
          ))}
        </div>
        <Field label="Numéro de réception">
          <Input type="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Ex. : 90 00 00 00" className="h-12 rounded-xl border-[#dfe5ed] bg-[#fbfcfe] text-base" />
        </Field>
        <Field label="Confirmer le numéro">
          <Input type="tel" inputMode="tel" value={confirmPhone} onChange={(event) => setConfirmPhone(event.target.value)} placeholder="Retapez le numéro" className="h-12 rounded-xl border-[#dfe5ed] bg-[#fbfcfe] text-base" />
        </Field>
        {confirmPhone && !phoneMatches && <p className="text-sm text-rose-700">{validPhone ? 'Les deux numéros ne correspondent pas.' : 'Saisissez un numéro togolais de 8 chiffres.'}</p>}
        <p className="text-sm leading-6 text-[#778397]">Vérifiez attentivement le numéro avant de poursuivre. Togo · Moov Money ou Mixx by Yas uniquement.</p>
      </div>
    );
    if (step === 5) return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl border border-[#e5eaf0] bg-[#f8fafc] p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eaf0fa] text-[#203765]"><ShieldCheck size={20} /></span>
          <div><p className="font-bold text-[#203765]">Code de retrait 1XBET</p><p className="text-sm text-[#8994a5]">Code obtenu depuis votre espace 1XBET</p></div>
        </div>
        <Field label="Votre code de retrait">
          <Input type="password" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Saisissez votre code" className="h-12 rounded-xl border-[#dfe5ed] bg-[#fbfcfe] text-base" />
        </Field>
        <p className="text-sm leading-6 text-[#778397]">Assurez-vous que le code correspond bien à votre retrait 1XBET. Il sera transmis à l’équipe pour examiner votre demande.</p>
      </div>
    );
    return (
      <div className="space-y-5">
        <p className="font-bold text-[#203765]">Relisez les informations avant d’envoyer votre demande.</p>
        <div className="overflow-hidden rounded-2xl border border-[#e5eaf0]">
          {[
            ['Bookmaker', '1XBET'],
            ['Point de vente', locationData ? `${locationData.city} · ${locationData.street}` : '—'],
            ['Compte joueur', playerId.trim()],
            ['Montant', `${amountNumber.toLocaleString('fr-FR')} FCFA`],
            ['Réception', operator === 'moov_money' ? 'Moov Money' : 'Mixx by Yas'],
            ['Téléphone', phone.trim()],
            ['Code', '•'.repeat(Math.min(code.length, 12))],
          ].map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-4 border-b border-[#edf0f4] px-4 py-3 last:border-0">
              <span className="text-sm text-[#8791a0]">{label}</span><span className="max-w-[60%] break-all text-right text-sm font-bold text-[#34445e]">{value}</span>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          L’envoi crée une demande en attente. Aucun paiement ni crédit automatique n’est effectué. L’équipe examinera votre demande.
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[#f4f6fa] pb-28">
      <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[#e8ebf0] bg-white/95 px-5 backdrop-blur">
        <button onClick={goBack} aria-label="Retour" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0f3f8] text-[#203765]"><ArrowLeft size={20} /></button>
        <div className="text-center"><p className="text-[15px] font-extrabold tracking-tight text-[#203765]">Muzan Service</p><p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9aa4b3]">Retrait</p></div>
        <Link href="/transactions" aria-label="Historique" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f0f3f8] text-[#203765]"><Banknote size={19} /></Link>
      </header>

      <main className="mx-auto max-w-xl px-4 pb-8 pt-7">
        {step === 0 ? (
          <>
            <div className="mb-6">
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#47705f]">Votre espace membre</p>
              <h1 className="text-[28px] font-extrabold tracking-tight text-[#203765]">Retrait</h1>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#7d8899]">Effectuez votre demande de retrait simplement et en toute clarté.</p>
            </div>
            <Link href="/withdrawal-guide" className="mb-5 flex items-center gap-3 rounded-2xl border border-[#e8ebf0] bg-white p-4 shadow-[0_5px_18px_rgba(32,55,101,0.035)] transition hover:border-[#c9d4e5]">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#edf2fa] text-[#203765]"><CircleHelp size={21} /></span>
              <span className="min-w-0 flex-1"><span className="block font-bold text-[#203765]">Comment effectuer un retrait</span><span className="mt-0.5 block text-sm text-[#8994a5]">Consultez notre guide étape par étape.</span></span>
              <ArrowRight size={18} className="shrink-0 text-[#203765]" />
            </Link>
            <section className="rounded-[26px] border border-[#e7ebf0] bg-white p-6 shadow-[0_12px_32px_rgba(32,55,101,0.055)] sm:p-8">
              <div className="mx-auto mb-5 flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#edf2fa] text-[#203765]"><Banknote size={34} strokeWidth={1.8} /></div>
              <div className="text-center">
                <h2 className="text-xl font-extrabold text-[#203765]">Effectuer un retrait</h2>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-[#8791a0]">Suivez les étapes pour préparer et envoyer votre demande à notre équipe.</p>
              </div>
              <div className="mt-6 rounded-2xl bg-[#f8fafc] px-4 py-3 text-center text-xs leading-5 text-[#788496]">
                Demande examinée par l’équipe · aucun transfert automatique
              </div>
              <Button onClick={() => setStep(1)} disabled={!locationData || locationLoading} className="mt-5 h-12 w-full rounded-xl bg-[#203765] text-base font-bold text-white hover:bg-[#182c53] disabled:opacity-50">
                Commencer <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
              {locationError && <p className="mt-3 text-center text-xs text-rose-700">Le point de vente doit être chargé avant de commencer. Réessayez ci-dessous.</p>}
              {locationError && <button onClick={() => void loadLocation()} className="mt-2 w-full text-center text-sm font-bold text-[#203765] underline underline-offset-4">Recharger le point de vente</button>}
            </section>
          </>
        ) : (
          <section className="overflow-hidden rounded-[24px] border border-[#e7ebf0] bg-white shadow-[0_14px_38px_rgba(32,55,101,0.08)]">
            <div className="flex items-start justify-between border-b border-[#edf0f4] px-5 py-5 sm:px-7">
              <div><p className="text-xl font-extrabold tracking-tight text-[#203765]">{STEPS[step - 1]}</p><p className="mt-1 text-sm text-[#8c96a4]">Étape {step} sur 6</p></div>
              <button onClick={() => setStep(0)} aria-label="Fermer" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f1f4f8] text-[#203765]"><X size={18} /></button>
            </div>
            <div className="px-5 pt-5 sm:px-7"><StepProgress current={step} /></div>
            <form onSubmit={handleSubmit} className="space-y-6 px-5 pb-6 pt-6 sm:px-7">
              {renderStep()}
              <div className="flex gap-3 border-t border-[#edf0f4] pt-5">
                <Button type="button" variant="outline" onClick={() => setStep((current) => current <= 1 ? 0 : current - 1)} className="h-12 flex-1 rounded-xl border-[#203765] bg-white font-bold text-[#203765] hover:bg-[#f6f8fb]">
                {step === 1 ? 'Annuler' : 'Retour'}
                </Button>
                <Button type="submit" disabled={!canAdvance || (step === 6 && createWithdrawal.isPending)} className="h-12 flex-[1.35] rounded-xl bg-[#203765] font-bold text-white hover:bg-[#182c53] disabled:bg-[#aab3c1]">
                  {step === 6 ? (createWithdrawal.isPending ? 'Envoi…' : <><CheckCircle2 className="mr-2 h-4 w-4" /> Envoyer la demande</>) : <>Continuer <ArrowRight className="ml-2 h-4 w-4" /></>}
                </Button>
              </div>
              {step === 6 && <p className="text-center text-xs leading-5 text-[#8c96a4]">En confirmant, vous transmettez une demande à examiner. Les fonds ne sont pas envoyés automatiquement.</p>}
            </form>
          </section>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
