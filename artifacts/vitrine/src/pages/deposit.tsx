import { useState, useRef, useEffect } from 'react';
import { useCreateDeposit } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/lib/toast';
import { ArrowLeft, Smartphone, Info, Wrench, ImagePlus, X } from 'lucide-react';
import { useLocation } from 'wouter';
import { buildDialableUssdCode } from '@/lib/ussd';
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

const TMONEY_USSD = '*145*5*MONTANT*1181879*CODE SECRET#';

export default function DepositPage() {
  const [, setLocation] = useLocation();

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

  const createDeposit = useCreateDeposit();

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

        {/* National Form */}
        <div className="bg-white rounded-2xl p-5 shadow-sm">
            {bothDisabled ? (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex flex-col items-center text-center gap-3">
                <div className="w-14 h-14 rounded-full bg-amber-100 flex items-center justify-center">
                  <Wrench className="w-7 h-7 text-amber-500" />
                </div>
                <p className="font-bold text-gray-800 text-base">Dépôt national indisponible</p>
                <p className="text-sm text-gray-500">
                  Les dépôts nationaux sont temporairement suspendus. Veuillez réessayer plus tard.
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
      </div>

      <BottomNav />
    </div>
  );
}
