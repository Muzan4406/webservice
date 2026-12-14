import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Clock3, Crown, Sparkles } from 'lucide-react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import {
  clearPaymentConfirmation,
  readPaymentConfirmation,
  type PaymentConfirmation,
} from '@/lib/payment-confirmation';

function formatExpiry(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function PaymentConfirmationPage() {
  const [, setLocation] = useLocation();
  const [confirmation] = useState<PaymentConfirmation | null>(() => readPaymentConfirmation());

  useEffect(() => {
    if (!confirmation) setLocation('/');
  }, [confirmation, setLocation]);

  if (!confirmation) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6FB]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
      </div>
    );
  }

  const goTo = (path: string) => {
    clearPaymentConfirmation();
    setLocation(path);
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#F4F6FB] px-4 py-8">
      <div className="pointer-events-none absolute -top-28 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-200/50 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-blue-200/50 blur-3xl" />

      <motion.section
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white bg-white shadow-[0_24px_80px_rgba(24,39,75,0.14)]"
      >
        <div className={`relative overflow-hidden px-6 pb-8 pt-10 text-center text-white ${
          'bg-gradient-to-br from-[#1a2a5e] via-[#273f83] to-[#4257a9]'
        }`}>
          <div className="absolute -right-8 -top-12 h-36 w-36 rounded-full border border-white/10" />
          <div className="absolute -left-10 bottom-0 h-28 w-28 rounded-full border border-white/10" />

          <div className="relative mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full border border-white/30 bg-white/15 shadow-inner">
            <div className="flex h-[4.25rem] w-[4.25rem] items-center justify-center rounded-full bg-white text-emerald-600 shadow-lg">
              <Crown className="h-9 w-9 fill-amber-300 text-amber-500" />
            </div>
            <Sparkles className="absolute -right-2 top-1 h-6 w-6 text-amber-200" />
          </div>

          <p className="relative mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-white/90">
            <Check className="h-3.5 w-3.5" />
            Paiement confirmé
          </p>
          <h1 className="relative text-2xl font-extrabold tracking-tight">
            Votre VIP est activé !
          </h1>
          <p className="relative mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/80">
            Bienvenue parmi nos membres VIP. Vos avantages exclusifs sont maintenant disponibles.
          </p>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Montant de l’activation
            </p>
            {confirmation.amount ? (
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
                {confirmation.amount.toLocaleString('fr-FR')} <span className="text-lg text-slate-500">{confirmation.currency}</span>
              </p>
            ) : (
              <p className="mt-1 text-lg font-bold text-slate-800">Transaction confirmée</p>
            )}

            {formatExpiry(confirmation.expiresAt) && (
              <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 text-sm text-slate-600">
                <Clock3 className="h-4 w-4 shrink-0 text-indigo-500" />
                <span>VIP actif jusqu’au <strong className="text-slate-800">{formatExpiry(confirmation.expiresAt)}</strong></span>
              </div>
            )}
            {!formatExpiry(confirmation.expiresAt) && (
              <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 text-sm text-slate-600">
                <Clock3 className="h-4 w-4 shrink-0 text-indigo-500" />
                <span>Accès VIP actif pendant <strong className="text-slate-800">30 jours</strong>.</span>
              </div>
            )}

          </div>

          <div className="flex gap-3 rounded-2xl bg-indigo-50 p-4 text-indigo-900">
            <Crown className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <p className="text-sm leading-relaxed">
              Profitez dès maintenant des coupons et services réservés aux membres VIP.
            </p>
          </div>

          <div className="space-y-3 pt-1">
            <Button
              onClick={() => goTo('/profile')}
              className="h-12 w-full rounded-xl bg-[#243d83] text-base font-bold shadow-sm hover:bg-[#1a2a5e]"
            >
              Voir mon profil VIP
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <button
              type="button"
              onClick={() => goTo('/')}
              className="min-h-10 w-full text-sm font-semibold text-slate-500 transition hover:text-slate-800"
            >
              Retour à l’accueil
            </button>
          </div>
        </div>
      </motion.section>
    </main>
  );
}
