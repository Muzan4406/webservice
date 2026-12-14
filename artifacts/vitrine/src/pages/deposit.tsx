import { useEffect, useMemo, useRef, useState } from 'react';
import { useCreateDeposit } from '@workspace/api-client-react';
import type { CreateDepositRequest } from '@workspace/api-client-react';
import { Link, useLocation } from 'wouter';
import { BottomNav } from '@/components/BottomNav';
import { UssdDialButton } from '@/components/UssdDialButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/toast';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Clock3, ImagePlus, Info, Landmark, Smartphone, TicketCheck, Wallet, X } from 'lucide-react';
import { buildDialableUssdCode } from '@/lib/ussd';

type Operator = 'tmoney' | 'moov_money';
type Bookmaker = '1xbet' | 'melbet';
type PaymentConfig = {
  tmoneyEnabled: boolean;
  moovMoneyEnabled: boolean;
  moovMoneyNumber: string | null;
  moovMoneyUssdCode: string | null;
};

const TMONEY_USSD = '*145*5*MONTANT*1181879*CODE SECRET#';
const currency = new Intl.NumberFormat('fr-FR');

async function uploadImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const token = localStorage.getItem('muzan_auth_token');
        const response = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ base64: (reader.result as string).split(',')[1], mimeType: file.type }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Envoi de la capture impossible.');
        resolve(body.url);
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error('Lecture de la capture impossible.'));
    reader.readAsDataURL(file);
  });
}

function StepProgress({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-center gap-3 py-6" aria-label={`Étape ${step} sur 3`}>
      {[1, 2, 3].map((number) => (
        <div key={number} className="flex items-center gap-3">
          <span className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold transition-colors ${
            number === step ? 'bg-[#1b315f] text-white shadow-md shadow-[#1b315f]/20' :
            number < step ? 'bg-[#dce9e5] text-[#25866d]' : 'bg-[#e8edf4] text-[#8792a3]'
          }`}>{number < step ? <Check size={17} /> : number}</span>
          {number < 3 && <span className={`h-[2px] w-11 ${number < step ? 'bg-[#25866d]' : 'bg-[#dce2eb]'}`} />}
        </div>
      ))}
    </div>
  );
}

export default function DepositPage() {
  const [, navigate] = useLocation();
  const [step, setStep] = useState(1);
  const [bookmaker, setBookmaker] = useState<Bookmaker>('1xbet');
  const [playerId, setPlayerId] = useState('');
  const [amount, setAmount] = useState('');
  const [operator, setOperator] = useState<Operator>('tmoney');
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configLoading, setConfigLoading] = useState(true);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [paymentPending, setPaymentPending] = useState(false);
  const [trackingReference, setTrackingReference] = useState('');
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const createDeposit = useCreateDeposit();

  useEffect(() => {
    let alive = true;
    fetch('/api/config/payment')
      .then((res) => {
        if (!res.ok) throw new Error('Configuration indisponible');
        return res.json();
      })
      .then((data: PaymentConfig) => {
        if (alive) {
          setConfig(data);
          if (data.tmoneyEnabled) setOperator('tmoney');
          else if (data.moovMoneyEnabled) setOperator('moov_money');
        }
      })
      .catch(() => { if (alive) setConfigError(true); })
      .finally(() => { if (alive) setConfigLoading(false); });
    return () => { alive = false; };
  }, []);

  const amountNumber = Number(amount);
  const amountValid = Number.isInteger(amountNumber) && amountNumber >= 300 && amountNumber <= 500000;
  const enabledOperators = useMemo(() => {
    if (!config) return [] as Operator[];
    return [
      ...(config.tmoneyEnabled ? ['tmoney' as const] : []),
      ...(config.moovMoneyEnabled ? ['moov_money' as const] : []),
    ];
  }, [config]);
  const dialCode = operator === 'tmoney'
    ? buildDialableUssdCode(TMONEY_USSD, amount)
    : config?.moovMoneyUssdCode
      ? buildDialableUssdCode(config.moovMoneyUssdCode, amount, config.moovMoneyNumber)
      : null;
  const selectedNetwork = operator === 'tmoney' ? 'T-Money' : 'Moov Money';
  const bookmakerLabel = bookmaker === '1xbet' ? '1XBET' : 'Melbet';
  const formattedAmount = amount ? `${currency.format(amountNumber)} FCFA` : '— FCFA';

  const removeScreenshot = () => {
    setScreenshot(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    if (fileInput.current) fileInput.current.value = '';
  };

  const selectScreenshot = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Choisissez une image JPG, PNG ou WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('La capture doit faire 10 Mo maximum.');
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setScreenshot(file);
    setPreview(URL.createObjectURL(file));
  };

  const openConfirmation = () => {
    if (!playerId.trim() || !amountValid) {
      toast.error('Vérifiez l’identifiant et le montant (300 à 500 000 FCFA).');
      return;
    }
    if (configLoading) {
      toast.error('Chargement des moyens de paiement. Réessayez dans un instant.');
      return;
    }
    if (enabledOperators.length === 0 || !enabledOperators.includes(operator)) {
      toast.error('Ce réseau est temporairement indisponible.');
      return;
    }
    setConfirmationOpen(true);
  };

  const confirmPayment = () => {
    const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
    setTrackingReference(`DEP-${Date.now().toString(36).toUpperCase()}-${suffix}`);
    setConfirmationOpen(false);
    setPaymentPending(true);
  };

  const submitDeposit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!paymentPending) return;
    if (!amountValid || !playerId.trim()) {
      toast.error('Vérifiez l’identifiant et le montant.');
      return;
    }
    if (!screenshot) {
      toast.error('Ajoutez la capture du paiement avant de soumettre la demande.');
      return;
    }
    let screenshotUrl: string;
    try {
      setUploading(true);
      screenshotUrl = await uploadImage(screenshot);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Envoi de la capture impossible.');
      setUploading(false);
      return;
    }
    setUploading(false);

    const data: CreateDepositRequest = {
      type: 'national',
      bookmaker,
      operator,
      oneXbetAccountId: playerId.trim(),
      amount: amountNumber,
      referenceId: trackingReference,
      screenshotUrl,
      country: 'Togo',
    };
    createDeposit.mutate({ data }, {
      onSuccess: () => {
        toast.success('Demande reçue. Elle reste en attente de vérification par notre équipe.');
        navigate('/transactions');
      },
      onError: (error: any) => toast.error(error?.error || 'La demande n’a pas pu être envoyée. Réessayez.'),
    });
  };

  const goBack = () => {
    if (confirmationOpen) {
      setConfirmationOpen(false);
      return;
    }
    if (paymentPending) {
      setPaymentPending(false);
      return;
    }
    if (step > 1) setStep(step - 1);
    else navigate('/');
  };

  const continueStep = () => {
    if (step === 3) {
      openConfirmation();
      return;
    }
    if (step === 2 && !playerId.trim()) {
      toast.error('Saisissez votre identifiant joueur.');
      return;
    }
    setStep(step + 1);
  };

  return (
    <div className="min-h-[100dvh] bg-[#f3f5f8] pb-28 text-[#203252]">
      <header className="sticky top-0 z-30 flex h-[66px] items-center justify-between border-b border-[#e5e9ef] bg-white/95 px-5 backdrop-blur">
        <button onClick={goBack} aria-label="Retour" className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf2f8] text-[#1b315f]">
          <ArrowLeft size={21} />
        </button>
        <div className="text-center">
          <p className="text-[17px] font-extrabold tracking-[-0.03em] text-[#1b315f]">Muzan Service</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8590a0]">Dépôt mobile money</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1b315f] text-sm font-bold text-white">M</div>
      </header>

      <main className="mx-auto max-w-xl px-5 pt-7">
        <div className="mb-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#69809f]">{paymentPending ? 'Paiement en attente' : 'Demande de dépôt'}</p>
          <h1 className="mt-2 text-[27px] font-extrabold leading-tight tracking-[-0.045em] text-[#1b315f]">
            {paymentPending ? 'Effectuez le paiement' : 'Effectuer un dépôt'}
          </h1>
          <p className="mt-2 max-w-sm text-[15px] leading-6 text-[#7c8797]">
            {paymentPending
              ? 'Votre paiement doit être effectué puis signalé ici avec une capture. La validation reste manuelle.'
              : 'Envoyez votre demande bookmaker. Notre équipe vérifie chaque paiement manuellement.'}
          </p>
        </div>

        <StepProgress step={step} />

        <form onSubmit={submitDeposit} className="space-y-4">
          {!paymentPending && step === 1 && (
            <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5 shadow-[0_8px_28px_rgba(29,49,83,0.035)]">
              <div className="mb-5 flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf2f8] text-[#1b315f]"><Landmark size={20} /></div>
                <div>
                  <h2 className="text-[18px] font-extrabold tracking-[-0.025em]">Choisir un bookmaker</h2>
                  <p className="mt-1 text-sm text-[#818b99]">Sélectionnez la plateforme à créditer.</p>
                </div>
              </div>
              <div className="space-y-3">
                {([
                  { id: '1xbet', name: '1XBET', desc: 'Dépôt sur votre compte 1XBET', mark: '1X' },
                  { id: 'melbet', name: 'Melbet', desc: 'Dépôt sur votre compte Melbet', mark: 'M' },
                ] as const).map((item) => (
                  <button key={item.id} type="button" onClick={() => setBookmaker(item.id)}
                    className={`flex w-full items-center gap-4 rounded-2xl border-2 px-4 py-4 text-left transition-colors ${
                      bookmaker === item.id ? 'border-[#1b315f] bg-[#f1f5fb]' : 'border-[#edf0f3] bg-white'
                    }`}>
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[15px] font-black italic text-[#1b315f] shadow-sm">{item.mark}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-extrabold">{item.name}</span>
                      <span className="mt-1 block text-[13px] text-[#87919f]">{item.desc}</span>
                    </span>
                    <span className={`flex h-5 w-5 items-center justify-center rounded-full border ${bookmaker === item.id ? 'border-[#268a70] bg-[#268a70] text-white' : 'border-[#c6ccd4]'}`}>
                      {bookmaker === item.id && <Check size={13} strokeWidth={3} />}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {!paymentPending && step === 2 && (
            <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5 shadow-[0_8px_28px_rgba(29,49,83,0.035)]">
              <div className="mb-5">
                <h2 className="text-[18px] font-extrabold tracking-[-0.025em]">Identifiant joueur</h2>
                <p className="mt-1 text-sm leading-6 text-[#818b99]">Saisissez l’identifiant du compte {bookmakerLabel} à créditer.</p>
              </div>
              <Link href="/ids" className="mb-5 flex min-h-[54px] items-center gap-3 rounded-xl bg-[#edf2f8] px-4 text-sm font-bold text-[#1b315f]">
                <ContactRoundIcon />
                Mes IDs
                <span className="ml-auto text-[12px] font-medium text-[#8792a3]">Indisponible pour le moment</span>
                <ArrowRight size={18} />
              </Link>
              <div className="space-y-2">
                <Label htmlFor="player-id" className="text-sm font-bold text-[#344866]">Identifiant joueur</Label>
                <Input id="player-id" value={playerId} onChange={(event) => setPlayerId(event.target.value)}
                  placeholder="Saisissez votre ID de compte" required autoComplete="off"
                  className="h-[58px] rounded-xl border-[#e5e9ee] bg-white px-4 text-[16px] font-medium text-[#203252] placeholder:text-[#a4adba] focus-visible:ring-[#1b315f]" />
                <p className="flex items-start gap-2 pt-1 text-xs leading-5 text-[#818b99]">
                  <CircleHelp size={15} className="mt-0.5 shrink-0" />
                  Vérifiez l’identifiant dans votre application bookmaker. Muzan ne vérifie pas le compte ni son pseudonyme.
                </p>
              </div>
            </section>
          )}

          {!paymentPending && step === 3 && (
            <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5 shadow-[0_8px_28px_rgba(29,49,83,0.035)]">
              <h2 className="text-[18px] font-extrabold tracking-[-0.025em]">Montant et moyen de paiement</h2>
              <p className="mb-5 mt-1 text-sm leading-6 text-[#818b99]">Choisissez votre réseau et indiquez le montant à déposer.</p>
              {configLoading ? (
                <div className="mb-5 space-y-2" aria-label="Chargement des moyens de paiement">
                  <div className="h-4 w-36 animate-pulse rounded bg-[#e9edf2]" />
                  <div className="h-14 animate-pulse rounded-xl bg-[#f0f3f6]" />
                </div>
              ) : enabledOperators.length === 0 ? (
                <div className="mb-5 rounded-xl bg-[#fff7e9] p-4 text-sm leading-6 text-[#946b24]">Les dépôts T-Money et Moov sont temporairement indisponibles.</div>
              ) : (
                <div className="mb-5">
                  <Label className="mb-2 block text-sm font-bold text-[#344866]">Réseau Mobile Money</Label>
                  <div className={`grid gap-2 ${enabledOperators.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {enabledOperators.map((op) => (
                      <button key={op} type="button" onClick={() => setOperator(op)}
                        className={`flex min-h-[54px] items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold ${
                          operator === op ? 'border-[#1b315f] bg-[#f1f5fb] text-[#1b315f]' : 'border-[#edf0f3] text-[#738094]'
                        }`}>
                        <Smartphone size={17} />{op === 'tmoney' ? 'T-Money' : 'Moov'}
                        {operator === op && <Check size={15} className="text-[#268a70]" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="deposit-amount" className="text-sm font-bold text-[#344866]">Montant du dépôt</Label>
                <div className="relative">
                  <Wallet size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#60718b]" />
                  <Input id="deposit-amount" type="number" min="300" max="500000" step="1" required value={amount}
                    onChange={(event) => setAmount(event.target.value)} placeholder="Ex. 5 000"
                    className="h-[58px] rounded-xl border-[#e5e9ee] bg-white pl-11 pr-16 text-[17px] font-bold text-[#203252] placeholder:text-[#a4adba] focus-visible:ring-[#1b315f]" />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#7c8797]">FCFA</span>
                </div>
                <p className="text-xs text-[#8993a0]">Minimum : 300 FCFA · Maximum : 500 000 FCFA</p>
                {!!amount && !amountValid && <p className="text-xs font-semibold text-[#b35d43]">Saisissez un montant entier entre 300 et 500 000 FCFA.</p>}
              </div>
              {operator === 'moov_money' && config?.moovMoneyNumber && (
                <div className="mt-4 rounded-xl border border-[#e7ebf0] bg-[#f7f9fb] p-4">
                  <p className="text-xs font-semibold text-[#8490a0]">Numéro Moov Money destinataire</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#1b315f]">{config.moovMoneyNumber}</p>
                </div>
              )}
              {configError && <p className="mt-4 rounded-xl bg-[#fff7e9] p-3 text-sm leading-5 text-[#946b24]">La configuration publique n’a pas répondu. Aucun paiement ne peut être lancé pour le moment. Réessayez plus tard ou contactez le support.</p>}
            </section>
          )}

          {paymentPending && (
            <>
              <section className="rounded-[22px] bg-[#1b315f] p-5 text-white shadow-[0_12px_32px_rgba(27,49,95,0.17)]">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10"><Wallet size={23} /></div>
                <p className="text-center text-sm text-white/70">Montant à payer</p>
                <p className="mt-1 text-center text-[31px] font-extrabold tracking-[-0.04em]">{formattedAmount}</p>
                <p className="mx-auto mt-3 w-fit rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold">{selectedNetwork} · {bookmakerLabel}</p>
              </section>

              <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Clock3 size={18} className="text-[#b78935]" />
                  <h2 className="text-[17px] font-extrabold">Paiement en attente</h2>
                </div>
                <p className="text-sm leading-6 text-[#7d8897]">Effectuez le paiement, puis ajoutez la capture reçue. Cette demande n’est pas encore envoyée à notre équipe.</p>
                <div className="mt-4 rounded-xl bg-[#f1f4f8] p-4">
                  <p className="text-xs font-semibold text-[#8490a0]">Référence de suivi</p>
                  <p className="mt-1 break-all font-mono text-[15px] font-extrabold text-[#1b315f]">{trackingReference}</p>
                </div>
                <div className="mt-4 divide-y divide-[#edf0f3]">
                  <SummaryRow label="Bookmaker" value={bookmakerLabel} />
                  <SummaryRow label="Identifiant saisi" value={`${playerId.trim()} · non vérifié`} />
                  <SummaryRow label="Montant" value={formattedAmount} />
                  <SummaryRow label="Réseau" value={selectedNetwork} />
                  {operator === 'moov_money' && config?.moovMoneyNumber && <SummaryRow label="Téléphone destinataire" value={config.moovMoneyNumber} />}
                </div>
              </section>

              <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5">
                <h2 className="text-[17px] font-extrabold">Effectuer le paiement</h2>
                <p className="mt-2 text-sm leading-6 text-[#7d8897]">
                  {operator === 'tmoney'
                    ? 'Ouvrez le composeur avec le code T-Money prérempli. Saisissez votre code secret uniquement dans le composeur.'
                    : config?.moovMoneyUssdCode
                      ? 'Ouvrez le composeur avec le code USSD Moov configuré.'
                      : config?.moovMoneyNumber
                        ? 'Effectuez le transfert vers le numéro Moov affiché, puis joignez la capture du reçu.'
                        : 'Aucun numéro ou code Moov n’est configuré. Contactez le support avant d’effectuer un paiement.'}
                </p>
                {operator === 'tmoney' && (
                  <code className="mt-4 block break-all rounded-xl bg-[#edf2f8] px-4 py-4 text-center font-mono text-[15px] font-extrabold leading-6 text-[#1b315f]">
                    {TMONEY_USSD.replace('MONTANT', amount || 'MONTANT')}
                  </code>
                )}
                {operator === 'moov_money' && config?.moovMoneyUssdCode && (
                  <code className="mt-4 block break-all rounded-xl bg-[#edf2f8] px-4 py-4 text-center font-mono text-[15px] font-extrabold leading-6 text-[#1b315f]">
                    {config.moovMoneyUssdCode}
                  </code>
                )}
                {(operator === 'tmoney' || Boolean(config?.moovMoneyUssdCode)) && (
                  <div className="mt-4">
                    <UssdDialButton code={dialCode} label="Payer maintenant" />
                    {!dialCode && <p className="mt-2 text-center text-xs text-[#8691a0]">Entrez un montant valide pour composer le code.</p>}
                  </div>
                )}
                {operator === 'tmoney' && <p className="mt-3 text-xs leading-5 text-[#748193]">Le site ne demande ni ne stocke votre code secret.</p>}
                {operator === 'moov_money' && !config?.moovMoneyUssdCode && !config?.moovMoneyNumber && (
                  <p className="mt-3 rounded-lg bg-[#fff7e9] p-3 text-xs leading-5 text-[#946b24]">Les informations de paiement Moov ne sont pas disponibles pour cette demande.</p>
                )}
              </section>

              <section className="rounded-[22px] border border-[#e4e8ed] bg-white p-5 shadow-[0_8px_28px_rgba(29,49,83,0.035)]">
                <h2 className="text-[17px] font-extrabold">Capture du paiement</h2>
                <p className="mt-1 text-sm leading-6 text-[#818b99]">Après avoir payé, importez une capture lisible du reçu. Elle est obligatoire pour transmettre la demande.</p>
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={selectScreenshot} />
                {preview ? (
                  <div className="relative mt-4 overflow-hidden rounded-xl border border-[#e6eaf0] bg-[#f7f9fb]">
                    <img src={preview} alt="Aperçu de la capture du paiement" className="max-h-64 w-full object-contain" />
                    <button type="button" onClick={removeScreenshot} aria-label="Retirer la capture" className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#1b315f]/90 text-white"><X size={18} /></button>
                    <div className="border-t border-[#e6eaf0] px-3 py-2 text-xs font-semibold text-[#52647e]">{screenshot?.name}</div>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileInput.current?.click()}
                    className="mt-4 flex min-h-[118px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#cbd4df] bg-[#f8fafc] text-[#728198] transition-colors hover:border-[#1b315f] hover:text-[#1b315f]">
                    <ImagePlus size={25} />
                    <span className="text-sm font-bold">Importer la capture d’écran</span>
                    <span className="text-xs">JPG, PNG ou WebP · 10 Mo maximum</span>
                  </button>
                )}
              </section>

              <div className="rounded-xl border border-[#eadfbe] bg-[#fff9e9] p-4 text-sm leading-6 text-[#806d3e]">
                <p className="font-bold">Soumission et vérification manuelles</p>
                <p className="mt-1">Après l’envoi, la demande restera en attente. L’équipe vérifiera le paiement et la capture avant toute confirmation de crédit.</p>
              </div>

              <Button type="submit" disabled={!amountValid || !screenshot || uploading || createDeposit.isPending}
                className="h-[58px] w-full rounded-2xl bg-[#1b315f] text-[15px] font-extrabold text-white shadow-lg shadow-[#1b315f]/15 hover:bg-[#284477] disabled:bg-[#a7b1c1]">
                {uploading ? 'Envoi de la capture…' : createDeposit.isPending ? 'Envoi de la demande…' : <><TicketCheck size={19} className="mr-2" /> Soumettre le dépôt</>}
              </Button>
            </>
          )}

          {!paymentPending && (
            <Button type="button" disabled={
              (step === 2 && !playerId.trim()) ||
              (step === 3 && (!amountValid || configLoading || enabledOperators.length === 0 || !enabledOperators.includes(operator)))
            } onClick={continueStep}
              className="h-[58px] w-full rounded-2xl bg-[#1b315f] text-[15px] font-extrabold text-white shadow-lg shadow-[#1b315f]/15 hover:bg-[#284477] disabled:bg-[#a7b1c1]">
              {step === 3 ? 'Continuer vers la confirmation' : 'Continuer'} <ArrowRight size={19} className="ml-2" />
            </Button>
          )}
          {step > 1 && !paymentPending && (
            <button type="button" onClick={goBack} className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-[#cad2dd] bg-white text-sm font-bold text-[#425570]">
              <ArrowLeft size={17} /> Retour
            </button>
          )}
          {paymentPending && (
            <button type="button" onClick={goBack} className="flex h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-[#cad2dd] bg-white text-sm font-bold text-[#425570]">
              <ArrowLeft size={17} /> Modifier les informations
            </button>
          )}
        </form>
        <p className="mt-6 text-center text-[11px] font-medium leading-5 text-[#9aa3af]">Service disponible au Togo · Paiement mobile money traité manuellement</p>
      </main>

      {confirmationOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#12213b]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setConfirmationOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="confirm-deposit-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]">
            <div className="mb-5 flex items-center justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf2f8] text-[#1b315f]"><Wallet size={23} /></span>
              <button type="button" onClick={() => setConfirmationOpen(false)} aria-label="Fermer" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f2f4f7] text-[#60718b]"><X size={19} /></button>
            </div>
            <h2 id="confirm-deposit-title" className="text-[23px] font-extrabold tracking-[-0.035em] text-[#1b315f]">Confirmer votre paiement</h2>
            <p className="mt-2 text-sm leading-6 text-[#818b99]">Vérifiez les informations avant d’afficher les instructions de paiement.</p>
            <div className="my-5 rounded-2xl bg-[#edf2f8] px-4 py-4 text-center">
              <p className="text-xs font-semibold text-[#8490a0]">Montant à payer</p>
              <p className="mt-1 text-[27px] font-extrabold tracking-[-0.035em] text-[#1b315f]">{formattedAmount}</p>
            </div>
            <div className="divide-y divide-[#edf0f3] rounded-xl border border-[#edf0f3] px-4">
              <SummaryRow label="Bookmaker" value={bookmakerLabel} />
              <SummaryRow label="Identifiant joueur" value={`${playerId.trim()} · saisi, non vérifié`} />
              <SummaryRow label="Réseau" value={selectedNetwork} />
              {operator === 'moov_money' && config?.moovMoneyNumber
                ? <SummaryRow label="Téléphone destinataire" value={config.moovMoneyNumber} />
                : operator === 'tmoney'
                  ? <SummaryRow label="Détail paiement" value="Code T-Money affiché à l’étape suivante" />
                  : <SummaryRow label="Détail paiement" value={config?.moovMoneyUssdCode ? 'Code USSD Moov configuré' : 'Aucun numéro destinataire configuré'} />}
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-[#fff8e8] p-3 text-xs leading-5 text-[#806d3e]">
              <Info size={15} className="mt-0.5 shrink-0" />
              L’identifiant du bookmaker est seulement saisi, il n’est pas vérifié par Muzan.
            </p>
            <button type="button" onClick={confirmPayment} className="mt-5 flex h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-[#1b315f] text-sm font-extrabold text-white">
              <Check size={18} /> Confirmer et afficher le paiement
            </button>
            <button type="button" onClick={() => setConfirmationOpen(false)} className="mt-2 h-[52px] w-full rounded-2xl bg-[#edf2f8] text-sm font-bold text-[#1b315f]">
              Modifier les informations
            </button>
          </section>
        </div>
      )}
      <BottomNav />
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return <div className="flex items-start justify-between gap-4 py-3 text-sm"><span className="text-[#8490a0]">{label}</span><span className="max-w-[64%] break-all text-right font-bold text-[#30425f]">{value}</span></div>;
}

function ContactRoundIcon() {
  return <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#1b315f]"><Smartphone size={17} /></span>;
}
