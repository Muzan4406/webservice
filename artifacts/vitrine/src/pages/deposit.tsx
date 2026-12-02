import { useState, useRef, useEffect } from 'react';
import { useCreateDeposit, useGetAppSettings } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/lib/toast';
import { ArrowLeft, Globe, Smartphone, Info, Wrench, ImagePlus, X, Check, Loader2 } from 'lucide-react';
import { useLocation } from 'wouter';
import { useAuth } from '@/contexts/AuthContext';
import { createPaymentRequestId } from '@/lib/payment-request-id';
import { savePaymentConfirmation } from '@/lib/payment-confirmation';
import { normalizeNationalPhoneInput } from '@/lib/national-phone';
import { buildDialableUssdCode, sanitizeDialableUssdCode } from '@/lib/ussd';
import { UssdDialButton } from '@/components/UssdDialButton';

async function uploadImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64 = (reader.result as string).split(',')[1];
        const token = localStorage.getItem('muzan_auth_token');
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ base64, mimeType: file.type }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Upload échoué');
        resolve(data.url);
      } catch (err: any) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Lecture du fichier échouée'));
    reader.readAsDataURL(file);
  });
}

async function apiFetch(url: string, options?: { method?: string; body?: any }): Promise<any> {
  const token = localStorage.getItem('muzan_auth_token');
  const res = await fetch(url, {
    method: options?.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data?.error ?? `Erreur réseau (${res.status})`) as Error & {
      status?: number;
      diagnosticId?: string;
      code?: string;
    };
    error.status = res.status;
    if (typeof data?.diagnosticId === 'string') error.diagnosticId = data.diagnosticId;
    if (typeof data?.code === 'string') error.code = data.code;
    throw error;
  }
  return data;
}

type AshtechPayOperator = { code: string; label: string };
type AshtechPayCountry = {
  code: string;
  name: string;
  currency: string;
  callingCode: string;
  nationalNumberLength: number;
  operators: AshtechPayOperator[];
};
type IntlStep = 'form' | 'otp' | 'wave' | 'waiting' | 'confirmRetry' | 'failed';

const TMONEY_USSD = '*145*5*MONTANT*1181879*CODE SECRET#';

export default function DepositPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth() as any;
  const { data: appSettings, isFetched: appSettingsFetched } = useGetAppSettings({
    query: { refetchInterval: 15_000, refetchOnWindowFocus: true },
  });
  const internationalMaintenanceActive = Boolean(
    appSettings?.internationalDepositMaintenance && !user?.isAdmin,
  );
  const pendingIntlStorageKey = user?.id
    ? `muzan_intl_deposit_pending:${user.id}`
    : null;
  const [activeTab, setActiveTab] = useState<'national' | 'international'>('national');

  const [paymentConfig, setPaymentConfig] = useState<{
    tmoneyEnabled: boolean;
    moovMoneyEnabled: boolean;
    moovMoneyNumber: string | null;
    moovMoneyUssdCode: string | null;
  } | null>(null);

  useEffect(() => {
    fetch('/api/config/payment')
      .then(r => r.json())
      .then(d => setPaymentConfig(d))
      .catch(() => {});
  }, []);

  // National — initialise l'opérateur par défaut selon ce qui est activé
  const defaultNational = (): 'tmoney' | 'moov_money' => {
    if (!paymentConfig) return 'tmoney';
    if (paymentConfig.tmoneyEnabled) return 'tmoney';
    if (paymentConfig.moovMoneyEnabled) return 'moov_money';
    return 'tmoney';
  };
  const [nationalOperator, setNationalOperator] = useState<'tmoney' | 'moov_money'>('tmoney');
  const [nationalAccountId, setNationalAccountId] = useState('');
  const [nationalAmount, setNationalAmount] = useState('');
  const [nationalScreenshot, setNationalScreenshot] = useState<File | null>(null);
  const [nationalScreenshotPreview, setNationalScreenshotPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const screenshotInputRef = useRef<HTMLInputElement>(null);

  // Synchroniser l'opérateur par défaut quand la config charge
  useEffect(() => {
    if (paymentConfig) {
      setNationalOperator(defaultNational());
    }
  }, [paymentConfig?.tmoneyEnabled, paymentConfig?.moovMoneyEnabled]);

  // International — Ashtechpay
  const [intlStep, setIntlStep] = useState<IntlStep>('form');
  const [intlCountry, setIntlCountry] = useState('');
  const [intlCountries, setIntlCountries] = useState<AshtechPayCountry[]>([]);
  const [intlCountriesLoading, setIntlCountriesLoading] = useState(true);
  const [intlAmount, setIntlAmount] = useState('');
  const [intlAccountId, setIntlAccountId] = useState('');
  const [intlPhone, setIntlPhone] = useState('');
  const [intlOperator, setIntlOperator] = useState('');
  const [intlTransactionId, setIntlTransactionId] = useState('');
  const [intlDiagnosticId, setIntlDiagnosticId] = useState('');
  const [intlWaveUrl, setIntlWaveUrl] = useState('');
  const [intlOtpCode, setIntlOtpCode] = useState('');
  const [intlOtpUssdCode, setIntlOtpUssdCode] = useState<string | null>(null);
  const [intlSubmitting, setIntlSubmitting] = useState(false);
  const [intlRecoveryMessage, setIntlRecoveryMessage] = useState<string | null>(null);
  const intlRequestId = useRef('');
  const intlNotFoundCount = useRef(0);
  const intlPaymentDetails = useRef({
    amount: 0,
    currency: 'XOF',
    country: '',
    operator: '',
  });
  const selectedIntlCountry = intlCountries.find(country => country.code === intlCountry);
  const selectedIntlOperator = selectedIntlCountry?.operators.find(operator => operator.code === intlOperator);

  const intlOrderReference = (id: string) => `dep_${user.id}_${id}`;

  const savePendingIntlPayment = (id: string) => {
    if (!pendingIntlStorageKey || !user?.id) return;
    intlPaymentDetails.current = {
      amount: Number(intlAmount),
      currency: selectedIntlCountry?.currency ?? 'XOF',
      country: selectedIntlCountry?.name ?? '',
      operator: selectedIntlOperator?.label ?? intlOperator,
    };
    try {
      localStorage.setItem(pendingIntlStorageKey, JSON.stringify({
        requestId: id,
        reference: intlOrderReference(id),
        ...intlPaymentDetails.current,
      }));
    } catch {
      // The server still tracks the payment if browser storage is unavailable.
    }
  };

  const showInternationalConfirmation = () => {
    const { amount, ...paymentDetails } = intlPaymentDetails.current;
    savePaymentConfirmation({
      kind: 'international_deposit',
      ...paymentDetails,
      ...(amount > 0 ? { amount } : {}),
    });
    clearPendingIntlPayment();
    intlRequestId.current = '';
    setLocation('/payment-confirmation');
  };

  const clearPendingIntlPayment = () => {
    if (!pendingIntlStorageKey) return;
    try {
      localStorage.removeItem(pendingIntlStorageKey);
    } catch {
      // Ignore storage errors; they must not hide a confirmed payment.
    }
  };

  const createDeposit = useCreateDeposit();

  // Restore an international payment if Safari/PWA was reloaded after Mobile Money.
  useEffect(() => {
    if (!pendingIntlStorageKey || !user?.id) return;
    try {
      const raw = localStorage.getItem(pendingIntlStorageKey);
      if (!raw) return;
      const pending = JSON.parse(raw) as {
        requestId?: unknown;
        reference?: unknown;
        amount?: unknown;
        currency?: unknown;
        country?: unknown;
        operator?: unknown;
      };
      if (
        typeof pending.requestId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(pending.requestId) ||
        pending.reference !== intlOrderReference(pending.requestId)
      ) {
        localStorage.removeItem(pendingIntlStorageKey);
        return;
      }
      if (typeof pending.amount === 'number' && Number.isFinite(pending.amount)) {
        intlPaymentDetails.current = {
          amount: pending.amount,
          currency: typeof pending.currency === 'string' ? pending.currency : 'XOF',
          country: typeof pending.country === 'string' ? pending.country : '',
          operator: typeof pending.operator === 'string' ? pending.operator : '',
        };
      }
      intlRequestId.current = pending.requestId;
      setIntlTransactionId(pending.reference);
      setIntlRecoveryMessage('Nous reprenons la vérification de votre dépôt. Ne relancez pas le paiement.');
      setActiveTab('international');
      setIntlStep('waiting');
    } catch {
      try { localStorage.removeItem(pendingIntlStorageKey); } catch { /* ignore */ }
    }
  }, [pendingIntlStorageKey, user?.id]);

  // Le serveur lit le catalogue actif publié par Ashtechpay.
  useEffect(() => {
    if (!appSettingsFetched) return;
    if (internationalMaintenanceActive) {
      setIntlCountriesLoading(false);
      return;
    }
    apiFetch('/api/ashtechpay/countries')
      .then((countries: AshtechPayCountry[]) => setIntlCountries(countries))
      .catch(() => toast.error('Impossible de charger les opérateurs Mobile Money.'))
      .finally(() => setIntlCountriesLoading(false));
  }, [appSettingsFetched, internationalMaintenanceActive]);

  // Polling statut
  useEffect(() => {
    if (!intlTransactionId || intlStep !== 'waiting') return;
    const interval = setInterval(async () => {
      try {
        const data = await apiFetch(`/api/ashtechpay/status/${encodeURIComponent(intlTransactionId)}`);
        if (typeof data.requestId === 'string') intlRequestId.current = data.requestId;
        intlNotFoundCount.current = 0;
        if (data.status === 'success') {
          setIntlRecoveryMessage(null);
          showInternationalConfirmation();
        }
        else if (data.status === 'otp_required') {
          setIntlOtpUssdCode(sanitizeDialableUssdCode(data.ussdCode));
          setIntlRecoveryMessage(null);
          setIntlStep('otp');
        } else if (data.status === 'failed') {
          clearPendingIntlPayment();
          setIntlRecoveryMessage(null);
          setIntlStep('failed');
        } else if (data.status === 'confirmation_required') {
          setIntlRecoveryMessage('La réponse du paiement est encore incertaine. Nous continuons à vérifier. Si votre portefeuille est débité, ne recommencez pas le paiement.');
        } else {
          setIntlRecoveryMessage(null);
        }
      } catch (error: any) {
        if (error?.status === 404) {
          intlNotFoundCount.current += 1;
          if (intlNotFoundCount.current >= 2) {
            setIntlRecoveryMessage('Nous attendons encore la création de la demande côté serveur. Ne payez pas une deuxième fois.');
          }
        }
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [intlTransactionId, intlStep]);

  const handleScreenshotChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNationalScreenshot(file);
    setNationalScreenshotPreview(URL.createObjectURL(file));
  };

  const removeScreenshot = () => {
    setNationalScreenshot(null);
    setNationalScreenshotPreview(null);
    if (screenshotInputRef.current) screenshotInputRef.current.value = '';
  };

  const handleNationalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nationalScreenshot) {
      toast.error('Veuillez importer la capture d\'écran du paiement');
      return;
    }
    let screenshotUrl: string | undefined;
    try {
      setIsUploading(true);
      screenshotUrl = await uploadImage(nationalScreenshot);
    } catch (err: any) {
      toast.error(err?.message ?? 'Erreur lors de l\'upload de la capture');
      setIsUploading(false);
      return;
    } finally {
      setIsUploading(false);
    }
    createDeposit.mutate(
      {
        data: {
          type: 'national',
          operator: nationalOperator,
          oneXbetAccountId: nationalAccountId,
          amount: Number(nationalAmount),
          screenshotUrl,
          country: 'Togo',
        } as any,
      },
      {
        onSuccess: () => {
          toast.success('Demande de dépôt soumise avec succès');
          setLocation('/transactions');
        },
        onError: (error: any) => {
          toast.error(error?.error || 'Erreur lors de la soumission');
        },
      }
    );
  };

  const startInternationalPayment = async (confirmedNoCharge = false) => {
    if (!intlOperator) { toast.error('Sélectionnez un opérateur.'); return; }
    if (!selectedIntlCountry) { toast.error('Sélectionnez un pays disponible.'); return; }
    if (!intlPhone.trim()) { toast.error('Entrez votre numéro de téléphone.'); return; }
    if (intlPhone.length !== selectedIntlCountry.nationalNumberLength) {
      toast.error(`Entrez les ${selectedIntlCountry.nationalNumberLength} chiffres du numéro local.`);
      return;
    }
    setIntlSubmitting(true);
    setIntlDiagnosticId('');
    try {
      if (!intlRequestId.current) intlRequestId.current = createPaymentRequestId();
      savePendingIntlPayment(intlRequestId.current);
      const res = await apiFetch('/api/ashtechpay/collect', { method: 'POST', body: {
        requestId: intlRequestId.current,
        amount: Number(intlAmount),
        phone: intlPhone.trim(),
        operator: intlOperator,
        countryCode: selectedIntlCountry.code,
        oneXbetAccountId: intlAccountId,
        otp: intlOtpCode.trim() || undefined,
        ...(confirmedNoCharge ? { confirmedNoCharge: true } : {}),
      } });

      if (typeof res.requestId === 'string') intlRequestId.current = res.requestId;
      if (res.requiresNoChargeConfirmation) {
        setIntlStep('confirmRetry');
      } else if (res.status === 'otp_required') {
        setIntlTransactionId(res.transactionId);
        setIntlOtpUssdCode(sanitizeDialableUssdCode(res.ussdCode));
        setIntlOtpCode('');
        setIntlStep('otp');
      } else if (res.status === 'success') {
        setIntlRecoveryMessage(null);
        intlRequestId.current = '';
        showInternationalConfirmation();
      } else if (res.type === 'wave') {
        setIntlTransactionId(res.transactionId);
        setIntlDiagnosticId('');
        setIntlWaveUrl(res.paymentUrl);
        setIntlStep('wave');
      } else {
        setIntlTransactionId(res.transactionId);
        setIntlDiagnosticId(res.diagnosticId ?? '');
        setIntlStep('waiting');
      }
    } catch (e: any) {
      if (intlStep !== 'otp' && e?.status && e.status < 500) {
        intlRequestId.current = '';
        if (e.status !== 409) clearPendingIntlPayment();
      }
      if (
        e instanceof TypeError ||
        e?.message === 'Load failed' ||
        e?.message === 'Failed to fetch'
      ) {
        if (user?.id && intlRequestId.current) {
          setIntlTransactionId(intlOrderReference(intlRequestId.current));
          setIntlRecoveryMessage('La connexion a coupé la réponse. Nous vérifions si le dépôt a été confirmé. Ne payez pas une deuxième fois.');
          setActiveTab('international');
          setIntlStep('waiting');
          return;
        }
      }
      const message = e?.diagnosticId
        ? `${e.message} (référence ${e.diagnosticId})`
        : e?.message ?? 'Erreur lors du paiement.';
      toast.error(message);
    } finally {
      setIntlSubmitting(false);
    }
  };

  const handleInternationalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await startInternationalPayment();
  };

  const returnToInternationalForm = () => {
    setIntlTransactionId('');
    setIntlDiagnosticId('');
    setIntlOtpUssdCode(null);
    setIntlOtpCode('');
    setIntlStep('form');
  };

  const resetIntl = () => {
    clearPendingIntlPayment();
    setIntlStep('form');
    setIntlRecoveryMessage(null);
    setIntlOperator('');
    setIntlPhone('');
    setIntlOtpCode('');
    setIntlOtpUssdCode(null);
    setIntlTransactionId('');
    setIntlDiagnosticId('');
    setIntlWaveUrl('');
    intlRequestId.current = '';
  };

  const tmoneyVisible = !paymentConfig || paymentConfig.tmoneyEnabled;
  const moovVisible = !paymentConfig || paymentConfig.moovMoneyEnabled;
  const selectedNationalOperatorVisible = nationalOperator === 'tmoney' ? tmoneyVisible : moovVisible;
  const bothDisabled = paymentConfig && !paymentConfig.tmoneyEnabled && !paymentConfig.moovMoneyEnabled;
  const nationalDialCode = nationalOperator === 'tmoney'
    ? buildDialableUssdCode(TMONEY_USSD, nationalAmount)
    : paymentConfig?.moovMoneyUssdCode
      ? buildDialableUssdCode(paymentConfig.moovMoneyUssdCode, nationalAmount, paymentConfig.moovMoneyNumber)
      : null;

  return (
    <div className="min-h-screen bg-[#F4F6FB] pb-24">
      {/* Header */}
      <div className="bg-white px-4 pt-4 pb-4 flex items-center gap-3 border-b border-gray-100">
        <button
          onClick={() => setLocation('/')}
          className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <h1 className="text-lg font-bold text-gray-900">Dépôt</h1>
      </div>

      <div className="px-4 pt-4 space-y-4">
        {/* Tab toggle */}
        <div className="bg-gray-100 rounded-xl p-1 flex gap-1">
          <button
            onClick={() => setActiveTab('national')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'national'
                ? 'bg-[#1a3aff] text-white shadow'
                : 'text-gray-500'
            }`}
          >
            <Smartphone className="w-4 h-4" />
            National
          </button>
          <button
            onClick={() => setActiveTab('international')}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-semibold transition-all ${
              activeTab === 'international'
                ? 'bg-[#1a3aff] text-white shadow'
                : 'text-gray-500'
            }`}
          >
            <Globe className="w-4 h-4" />
            International
          </button>
        </div>

        {/* National Form */}
        {activeTab === 'national' && (
          <div className="bg-white rounded-2xl p-5 shadow-sm">
            {bothDisabled ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex flex-col items-center text-center gap-3">
                <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center">
                  <Wrench className="w-7 h-7 text-amber-500" />
                </div>
                <p className="font-bold text-gray-800 text-base">Dépôt national indisponible</p>
                <p className="text-sm text-gray-500">
                  Les dépôts nationaux sont temporairement suspendus. Veuillez utiliser le dépôt international ou réessayer plus tard.
                </p>
              </div>
            ) : (
              <form onSubmit={handleNationalSubmit} className="space-y-5">
                {/* Operator */}
                {(tmoneyVisible || moovVisible) && (
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-medium">Opérateur</Label>
                    <div className={`grid gap-3 ${tmoneyVisible && moovVisible ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {tmoneyVisible && (
                        <button
                          type="button"
                          onClick={() => setNationalOperator('tmoney')}
                          className={`py-3 rounded-xl text-sm font-semibold border-2 transition-all ${
                            nationalOperator === 'tmoney'
                              ? 'border-[#1a3aff] text-[#1a3aff] bg-blue-50'
                              : 'border-gray-200 text-gray-500 bg-gray-50'
                          }`}
                        >
                          T-Money
                        </button>
                      )}
                      {moovVisible && (
                        <button
                          type="button"
                          onClick={() => setNationalOperator('moov_money')}
                          className={`py-3 rounded-xl text-sm font-semibold border-2 transition-all ${
                            nationalOperator === 'moov_money'
                              ? 'border-[#1a3aff] text-[#1a3aff] bg-blue-50'
                              : 'border-gray-200 text-gray-500 bg-gray-50'
                          }`}
                        >
                          Moov
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Amount */}
                <div className="space-y-2">
                  <Label className="text-gray-700 font-medium">Montant (FCFA)</Label>
                  <div className="relative">
                    <Input
                      type="number"
                      value={nationalAmount}
                      onChange={(e) => setNationalAmount(e.target.value)}
                      placeholder="Ex: 5000"
                      required
                      className="pr-16 h-14 text-base bg-gray-50 border-gray-200 rounded-xl"
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">
                      FCFA
                    </span>
                  </div>
                </div>

                {/* Use the same instruction layout for both national operators. */}
                {selectedNationalOperatorVisible && (
                  <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-[#1a3aff] font-semibold text-sm">
                      <Info className="w-4 h-4" />
                      Comment payer
                    </div>
                    <p className="text-sm text-gray-700">
                      1. {nationalOperator === 'tmoney'
                        ? 'Composez le code USSD sur votre téléphone :'
                        : paymentConfig?.moovMoneyUssdCode
                          ? 'Composez le code USSD Moov Money configuré :'
                          : 'Effectuez le transfert Moov Money vers le numéro destinataire ci-dessous.'}
                    </p>
                    {nationalOperator === 'tmoney' ? (
                      <div className="bg-white rounded-lg p-3 border border-blue-200">
                        <code className="block break-all font-mono text-base font-bold tracking-wide text-[#1a3aff]">{TMONEY_USSD}</code>
                      </div>
                    ) : (
                      <>
                        {paymentConfig?.moovMoneyUssdCode && (
                          <div className="bg-white rounded-lg p-3 border border-blue-200">
                            <code className="block break-all font-mono text-base font-bold tracking-wide text-[#1a3aff]">
                              {paymentConfig.moovMoneyUssdCode}
                            </code>
                          </div>
                        )}
                        {paymentConfig?.moovMoneyNumber && (
                          <>
                            <p className="text-sm text-gray-700">Numéro Moov Money destinataire :</p>
                            <div className="bg-white rounded-lg p-3 border border-blue-200">
                              <code className="text-[#1a3aff] font-bold text-sm break-all">
                                {paymentConfig.moovMoneyNumber}
                              </code>
                            </div>
                          </>
                        )}
                        {!paymentConfig?.moovMoneyUssdCode && !paymentConfig?.moovMoneyNumber && (
                          <p className="text-sm text-amber-700">
                            Les instructions Moov ne sont pas configurées. Contactez le support avant d’effectuer un transfert.
                          </p>
                        )}
                      </>
                    )}
                    {(nationalOperator === 'tmoney' || Boolean(paymentConfig?.moovMoneyUssdCode)) && (
                      <>
                        <UssdDialButton code={nationalDialCode} />
                        {!nationalDialCode && (
                          <p className="text-xs text-gray-600">
                            Saisissez un montant pour activer le bouton et préremplir le code dans le téléphone.
                          </p>
                        )}
                      </>
                    )}
                    {nationalOperator === 'tmoney' && (
                      <p className="text-xs text-gray-600">
                        Ajoutez votre code secret directement dans le composeur. Le site ne le demande ni ne l’enregistre.
                      </p>
                    )}
                    <p className="text-sm text-gray-700">
                      2. Après le paiement, importez la capture d’écran puis soumettez votre demande.
                    </p>
                  </div>
                )}

                {/* Account ID, screenshot and submit — hidden when selected operator is disabled */}
                {(nationalOperator !== 'moov_money' || !paymentConfig || paymentConfig.moovMoneyEnabled) && (
                  <>
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">ID de compte 1xbet</Label>
                      <Input
                        value={nationalAccountId}
                        onChange={(e) => setNationalAccountId(e.target.value)}
                        placeholder="Votre ID de compte 1xbet"
                        required
                        className="h-14 text-base bg-gray-50 border-gray-200 rounded-xl"
                      />
                    </div>

                    {/* Screenshot upload */}
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">
                        Capture d'écran du paiement <span className="text-red-500">*</span>
                      </Label>
                      <input
                        ref={screenshotInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleScreenshotChange}
                      />
                      {nationalScreenshotPreview ? (
                        <div className="relative rounded-xl overflow-hidden border border-gray-200">
                          <img
                            src={nationalScreenshotPreview}
                            alt="Capture du paiement"
                            className="w-full max-h-56 object-contain bg-gray-50"
                          />
                          <button
                            type="button"
                            onClick={removeScreenshot}
                            className="absolute top-2 right-2 w-7 h-7 bg-black/60 rounded-full flex items-center justify-center text-white hover:bg-black/80"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => screenshotInputRef.current?.click()}
                          className="w-full h-28 border-2 border-dashed border-gray-300 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-[#1a3aff] hover:text-[#1a3aff] transition-colors bg-gray-50"
                        >
                          <ImagePlus className="w-7 h-7" />
                          <span className="text-sm font-medium">Importer la capture d'écran</span>
                          <span className="text-xs">JPG, PNG — max 10 Mo</span>
                        </button>
                      )}
                    </div>

                    <Button
                      type="submit"
                      disabled={createDeposit.isPending || isUploading}
                      className="w-full h-14 bg-[#1a3aff] hover:bg-[#1a3aff]/90 text-white font-bold rounded-2xl text-base"
                    >
                      {isUploading ? 'Upload en cours...' : createDeposit.isPending ? 'Envoi en cours...' : '→  Soumettre le dépôt'}
                    </Button>
                  </>
                )}
              </form>
            )}
          </div>
        )}

        {/* International Form — Ashtechpay */}
        {activeTab === 'international' && (
          <div className="space-y-4">

            {/* Step: form */}
            {intlStep === 'form' && (
              internationalMaintenanceActive ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center shadow-sm">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
                  <Wrench className="h-7 w-7 text-amber-600" />
                </div>
                <p className="font-bold text-gray-900">Dépôt international en maintenance</p>
                <p className="mt-2 text-sm leading-6 text-gray-600">
                  {appSettings?.internationalDepositMaintenanceMessage || 'Le dépôt international est temporairement indisponible. Vous pouvez réessayer plus tard.'}
                </p>
              </div>
              ) : (
              <div className="bg-white rounded-2xl p-5 shadow-sm">
                <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 mb-5">
                  <div className="flex items-center gap-2 text-purple-600 font-semibold text-sm mb-1">
                    <Globe className="w-4 h-4" />
                    Dépôt international — Ashtechpay
                  </div>
                  <p className="text-sm text-gray-600">Payez depuis votre pays avec votre opérateur mobile local.</p>
                </div>
                <form onSubmit={handleInternationalSubmit} className="space-y-5">
                  {/* Pays */}
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-medium">Votre pays</Label>
                    <Select value={intlCountry} onValueChange={(value) => {
                      intlRequestId.current = '';
                      clearPendingIntlPayment();
                      setIntlCountry(value);
                      setIntlOperator('');
                      setIntlPhone('');
                      setIntlOtpCode('');
                      setIntlOtpUssdCode(null);
                    }} required>
                      <SelectTrigger className="h-14 text-base bg-gray-50 border-gray-200 rounded-xl">
                        <SelectValue placeholder={intlCountriesLoading ? 'Chargement…' : 'Sélectionner votre pays'} />
                      </SelectTrigger>
                      <SelectContent>
                        {intlCountries.map(country => (
                          <SelectItem key={country.code} value={country.code}>{country.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Opérateurs */}
                  {selectedIntlCountry && (
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">Opérateur Mobile Money</Label>
                      {selectedIntlCountry.operators.length === 0 ? (
                        <p className="text-sm text-gray-400 italic">Aucun opérateur disponible pour ce pays.</p>
                      ) : (
                        <div className="space-y-2">
                          {selectedIntlCountry.operators.map(op => (
                            <button
                              key={op.code}
                              type="button"
                              onClick={() => {
                                intlRequestId.current = '';
                                clearPendingIntlPayment();
                                setIntlOperator(op.code);
                                setIntlOtpCode('');
                                setIntlOtpUssdCode(null);
                              }}
                              className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-colors text-left ${
                                intlOperator === op.code
                                  ? 'border-purple-600 bg-purple-50'
                                  : 'border-gray-200 hover:border-purple-300'
                              }`}
                            >
                              <span className="font-semibold text-sm">{op.label}</span>
                              {intlOperator === op.code && <Check className="w-5 h-5 text-purple-600 flex-shrink-0" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Numéro de téléphone */}
                  {intlOperator && (
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-medium">Numéro de téléphone</Label>
                      <div className="flex">
                        <span className="flex h-14 items-center rounded-l-xl border border-r-0 border-gray-200 bg-gray-100 px-4 text-base font-semibold">
                          +{selectedIntlCountry?.callingCode}
                        </span>
                        <Input
                          type="tel"
                          inputMode="numeric"
                          maxLength={selectedIntlCountry?.nationalNumberLength}
                          value={intlPhone}
                          onChange={e => {
                            intlRequestId.current = '';
                            clearPendingIntlPayment();
                            setIntlPhone(normalizeNationalPhoneInput(
                              e.target.value,
                              selectedIntlCountry!.callingCode,
                              selectedIntlCountry!.nationalNumberLength,
                            ));
                          }}
                          placeholder={`${selectedIntlCountry?.nationalNumberLength} chiffres`}
                          required
                          className="h-14 rounded-l-none rounded-r-xl border-gray-200 bg-gray-50 text-base"
                        />
                      </div>
                      <p className="text-xs text-gray-500">
                        Entrez uniquement le numéro local, sans +{selectedIntlCountry?.callingCode}.
                      </p>
                    </div>
                  )}

                  {/* Montant */}
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-medium">
                      Montant ({selectedIntlCountry?.currency ?? 'XOF'})
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        value={intlAmount}
                        onChange={e => {
                          intlRequestId.current = '';
                          clearPendingIntlPayment();
                          setIntlAmount(e.target.value);
                        }}
                        placeholder="Ex: 5000"
                        required
                        className="pr-16 h-14 text-base bg-gray-50 border-gray-200 rounded-xl"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">
                        {selectedIntlCountry?.currency ?? 'XOF'}
                      </span>
                    </div>
                  </div>

                  {/* ID 1xBet */}
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-medium">ID de compte 1xbet</Label>
                    <Input
                      value={intlAccountId}
                      onChange={e => {
                        intlRequestId.current = '';
                        clearPendingIntlPayment();
                        setIntlAccountId(e.target.value);
                      }}
                      placeholder="Votre ID de compte 1xbet"
                      required
                      className="h-14 text-base bg-gray-50 border-gray-200 rounded-xl"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={intlSubmitting || !intlCountry || !intlOperator || !intlAmount || !intlAccountId || !selectedIntlCountry || intlPhone.length !== selectedIntlCountry.nationalNumberLength}
                    className="w-full h-14 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-2xl text-base"
                  >
                    {intlSubmitting
                      ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Paiement en cours…</>
                      : `→  Payer ${intlAmount ? Number(intlAmount).toLocaleString() : ''} ${selectedIntlCountry?.currency ?? 'XOF'}`}
                  </Button>
                </form>
              </div>
              )
            )}

            {/* Step: provider requires an OTP */}
            {intlStep === 'otp' && (
              <div className="space-y-4 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
                <div className="space-y-2">
                  <p className="text-lg font-bold text-gray-900">Confirmer le code de paiement</p>
                  {intlOtpUssdCode ? (
                    <>
                      <p className="text-sm text-gray-600">Composez ce code USSD pour recevoir ou afficher votre code OTP.</p>
                      <code className="block break-all rounded-xl border border-amber-200 bg-amber-50 p-4 font-mono text-base font-bold tracking-wide text-purple-700">
                        {intlOtpUssdCode}
                      </code>
                      <UssdDialButton code={intlOtpUssdCode} variant="purple" />
                    </>
                  ) : (
                    <p className="text-sm text-gray-600">Ashtechpay indique qu’un code vous a été envoyé par SMS.</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Code OTP</Label>
                  <Input
                    value={intlOtpCode}
                    onChange={e => setIntlOtpCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="Saisir le code reçu"
                    className="h-12"
                  />
                </div>
                <Button
                  type="button"
                  disabled={intlSubmitting || intlOtpCode.length < 4}
                  onClick={() => startInternationalPayment()}
                  className="w-full bg-purple-600 text-white hover:bg-purple-700"
                >
                  {intlSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Vérification…</> : 'Confirmer le code'}
                </Button>
              </div>
            )}

            {/* Step: Wave */}
            {intlStep === 'wave' && (
              <div className="bg-white rounded-2xl p-5 shadow-sm space-y-4 text-center">
                <p className="text-lg font-bold">Finaliser via Wave</p>
                <p className="text-sm text-gray-500">Cliquez pour ouvrir la page de paiement Wave.</p>
                <Button
                  onClick={() => { window.open(intlWaveUrl, '_blank', 'noopener,noreferrer'); setIntlStep('waiting'); }}
                  className="w-full h-12 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl"
                >
                  Ouvrir Wave
                </Button>
                <button onClick={() => setIntlStep('waiting')} className="text-sm text-gray-400 hover:text-gray-700">
                  J'ai déjà payé, vérifier le statut
                </button>
              </div>
            )}

            {/* Step: waiting */}
            {intlStep === 'waiting' && (
              <div className="bg-white rounded-2xl p-5 shadow-sm">
                <div className="py-12 text-center space-y-4">
                  <Loader2 className="w-12 h-12 animate-spin text-purple-600 mx-auto" />
                  <p className="text-lg font-bold">Vérification en cours…</p>
                  <p className="text-sm text-gray-500">Nous attendons la confirmation de votre paiement. Cette page se met à jour automatiquement.</p>
                  <p className="text-sm font-medium text-amber-700">La confirmation du service mobile peut arriver avec un délai. Ne relancez pas le paiement pendant cette vérification.</p>
                  {intlRecoveryMessage && (
                    <p role="status" className="rounded-xl bg-amber-50 p-3 text-left text-sm text-amber-900">
                      {intlRecoveryMessage}
                    </p>
                  )}
                  {intlDiagnosticId && (
                    <p className="break-all text-left text-xs text-gray-500">
                      Référence à transmettre au support : <strong>{intlDiagnosticId}</strong>
                    </p>
                  )}
                  <Button type="button" variant="outline" onClick={returnToInternationalForm} className="w-full">
                    Je n’ai reçu aucune demande
                  </Button>
                </div>
              </div>
            )}

            {/* Step: confirm a retry after an unresolved old attempt */}
            {intlStep === 'confirmRetry' && (
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-amber-200">
                <div className="space-y-4">
                  <p className="text-lg font-bold text-amber-900">Vérifiez votre précédent paiement</p>
                  <p className="text-sm text-gray-700">
                    Le résultat d’une tentative précédente est incertain. Vérifiez le solde et l’historique de votre portefeuille mobile.
                    Ne relancez pas si un débit est visible ou si une demande de paiement est encore affichée.
                  </p>
                  <Button
                    type="button"
                    disabled={intlSubmitting}
                    onClick={() => startInternationalPayment(true)}
                    className="w-full bg-purple-600 hover:bg-purple-700"
                  >
                    {intlSubmitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Vérification…</> : 'Je confirme qu’aucun débit n’a eu lieu'}
                  </Button>
                  <Button type="button" variant="outline" onClick={returnToInternationalForm} className="w-full">
                    Annuler
                  </Button>
                </div>
              </div>
            )}

            {/* Step: failed */}
            {intlStep === 'failed' && (
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-red-200 bg-red-50">
                <div className="py-10 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto">
                    <span className="text-3xl">❌</span>
                  </div>
                  <p className="text-xl font-bold text-red-800">Paiement échoué</p>
                  <p className="text-sm text-red-700">Le paiement a échoué ou a expiré. Veuillez réessayer.</p>
                  <Button variant="outline" onClick={resetIntl} className="w-full border-red-300">Réessayer</Button>
                </div>
              </div>
            )}

          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
