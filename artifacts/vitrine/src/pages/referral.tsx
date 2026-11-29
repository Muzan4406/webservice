import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  getGetReferralsQueryKey,
  getGetPointDepositRequestsQueryKey,
  useCreatePointDepositRequest,
  useGetPointDepositRequests,
  useGetReferrals,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { BottomNav } from '@/components/BottomNav';
import { toast } from '@/lib/toast';
import {
  ArrowDownToLine,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Gift,
  Link as LinkIcon,
  LockKeyhole,
  Share2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';

const money = (value: number) => `${Number(value || 0).toLocaleString('fr-FR')} XOF`;

const statusLabel: Record<string, string> = {
  pending: 'En attente',
  processing: 'En traitement',
  approved: 'Approuvée',
  completed: 'Effectuée',
  rejected: 'Rejetée',
};

const eventLabel: Record<string, string> = {
  commission: 'Commission de parrainage',
  reserve: 'Points réservés pour un dépôt',
  release: 'Points rendus au solde',
  spend: 'Dépôt 1XBET effectué',
  adjustment: 'Ajustement administratif',
};

function newClientRequestId() {
  return globalThis.crypto?.randomUUID?.()
    ?? `req-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getClientRequestId() {
  try {
    const stored = window.sessionStorage.getItem('point-deposit-client-request-id');
    if (stored) return stored;
    const created = newClientRequestId();
    window.sessionStorage.setItem('point-deposit-client-request-id', created);
    return created;
  } catch {
    return newClientRequestId();
  }
}

export default function ReferralPage() {
  const queryClient = useQueryClient();
  const referralsQuery = useGetReferrals();
  const requestsQuery = useGetPointDepositRequests();
  const createRequest = useCreatePointDepositRequest();
  const [accountId, setAccountId] = useState('');
  const [pointsInput, setPointsInput] = useState('');
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [clientRequestId, setClientRequestId] = useState(getClientRequestId);

  useEffect(() => {
    if (window.location.hash !== '#points-deposit') return;
    const timer = window.setTimeout(() => {
      document.getElementById('points-deposit')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  const data = referralsQuery.data;
  const requests = requestsQuery.data?.requests ?? [];
  const points = Number(pointsInput);
  const isValidAmount = Number.isInteger(points) && points >= 500 && points % 500 === 0;
  const referralLink = data?.referralCode
    ? `${window.location.origin}/inscription/${data.referralCode}`
    : '';

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copié.`);
    } catch {
      toast.error('Impossible de copier. Veuillez réessayer.');
    }
  };

  const shareReferralLink = async () => {
    if (!referralLink) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Muzan Service — Invitation',
          text: 'Rejoins Muzan Service avec mon lien de parrainage.',
          url: referralLink,
        });
      } catch {
        // Share dialogs can be dismissed without an error.
      }
    } else {
      await copyText(referralLink, 'Lien');
    }
  };

  const earnedPoints = data?.totalPointsEarned ?? 0;
  const availablePoints = data?.balance.available ?? 0;

  const submitRequest = () => {
    if (!accountId.trim()) {
      toast.error('Saisissez votre identifiant de compte 1XBET.');
      return;
    }
    if (!isValidAmount) {
      toast.error('Le montant doit être un multiple de 500 points.');
      return;
    }
    if (points > availablePoints) {
      toast.error('Votre solde disponible est insuffisant.');
      return;
    }

    createRequest.mutate(
      { data: { clientRequestId, oneXbetAccountId: accountId.trim(), points } },
      {
        onSuccess: () => {
          toast.success('Votre demande de dépôt a été envoyée.');
          setShowConfirmation(false);
          setPointsInput('');
          const nextClientRequestId = newClientRequestId();
          try {
            window.sessionStorage.setItem('point-deposit-client-request-id', nextClientRequestId);
          } catch {
            // Requests remain protected by the server-side unique reference.
          }
          setClientRequestId(nextClientRequestId);
          queryClient.invalidateQueries({ queryKey: getGetReferralsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetPointDepositRequestsQueryKey() });
        },
        onError: (error: any) => {
          toast.error(error?.data?.error ?? 'Impossible d’envoyer la demande.');
        },
      },
    );
  };

  const stats = useMemo(() => [
    { label: 'Filleuls inscrits', value: data?.referralCount ?? 0, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Avec dépôt approuvé', value: data?.activeReferralCount ?? 0, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Dépôts approuvés', value: money(data?.approvedDepositTotal ?? 0), icon: ArrowDownToLine, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { label: 'Points gagnés', value: earnedPoints.toLocaleString('fr-FR'), icon: Gift, color: 'text-amber-600', bg: 'bg-amber-50' },
  ], [data, earnedPoints]);

  return (
    <div className="min-h-screen bg-[#F3F5FA] pb-24">
      <header className="relative overflow-hidden bg-gradient-to-br from-[#15265A] via-[#1b3475] to-[#11204c] px-5 pt-10 pb-16 text-white">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/5" />
        <div className="absolute -bottom-20 left-1/3 h-52 w-52 rounded-full bg-blue-300/10" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
            <LinkIcon className="h-5 w-5 text-blue-100" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-100">Programme permanent</p>
            <h1 className="text-2xl font-extrabold">Mon parrainage</h1>
          </div>
        </div>
        <p className="relative mt-3 max-w-sm text-sm leading-6 text-white/75">
          Gagnez 1 point pour chaque tranche de 100 XOF déposée et approuvée par vos filleuls.
        </p>
      </header>

      <main className="relative z-10 -mt-10 space-y-4 px-4">
        {referralsQuery.isLoading ? (
          <div className="flex justify-center rounded-2xl bg-white py-12 shadow-sm">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-blue-100 border-t-[#1b3475]" />
          </div>
        ) : referralsQuery.isError ? (
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm font-semibold text-red-700">
            Impossible de charger vos informations de parrainage. Actualisez la page.
          </div>
        ) : (
          <>
            <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Votre code</p>
                  <p className="mt-1 text-2xl font-extrabold tracking-[0.15em] text-[#17295f]">
                    {data?.referralCode || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => data?.referralCode && copyText(data.referralCode, 'Code')}
                  className="flex shrink-0 items-center gap-2 rounded-xl bg-[#17295f] px-3 py-2.5 text-sm font-bold text-white"
                >
                  <Copy className="h-4 w-4" /> Copier
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => referralLink && copyText(referralLink, 'Lien')}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-bold text-slate-700"
                >
                  <Copy className="h-4 w-4" /> Copier le lien
                </button>
                <button
                  type="button"
                  onClick={shareReferralLink}
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-50 py-2.5 text-sm font-bold text-blue-800"
                >
                  <Share2 className="h-4 w-4" /> Partager
                </button>
              </div>
            </section>

            <section className="grid grid-cols-2 gap-3">
              {stats.map(({ label, value, icon: Icon, color, bg }) => (
                <div key={label} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
                  <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${bg}`}>
                    <Icon className={`h-4 w-4 ${color}`} />
                  </div>
                  <p className="text-xl font-extrabold text-slate-900">{value}</p>
                  <p className="mt-1 text-xs font-semibold leading-4 text-slate-500">{label}</p>
                </div>
              ))}
            </section>

            <section className="rounded-2xl bg-gradient-to-br from-[#17295f] to-[#244694] p-5 text-white shadow-md">
              <div className="flex items-center gap-2 text-blue-100">
                <Wallet className="h-5 w-5" />
                <h2 className="text-sm font-bold uppercase tracking-wide">Mon solde de points</h2>
              </div>
              <p className="mt-3 text-3xl font-extrabold">{availablePoints.toLocaleString('fr-FR')}</p>
              <p className="text-sm font-semibold text-blue-100">points disponibles · 1 point = 1 XOF</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
                <div><span className="text-blue-100">Réservés</span><p className="mt-1 font-bold">{(data?.balance.reserved ?? 0).toLocaleString('fr-FR')}</p></div>
                <div><span className="text-blue-100">Déjà utilisés</span><p className="mt-1 font-bold">{(data?.balance.used ?? 0).toLocaleString('fr-FR')}</p></div>
              </div>
            </section>

            <section id="points-deposit" className="scroll-mt-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <ArrowDownToLine className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-slate-900">Demander un dépôt 1XBET</h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Minimum 500 points, puis par tranches de 500. Les points restent réservés jusqu’au traitement.
                  </p>
                </div>
              </div>

              <label className="mb-1.5 block text-sm font-bold text-slate-700" htmlFor="one-xbet-account">
                Identifiant du compte 1XBET
              </label>
              <input
                id="one-xbet-account"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                maxLength={100}
                autoComplete="off"
                placeholder="Saisissez votre identifiant"
                className="mb-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />

              <label className="mb-1.5 block text-sm font-bold text-slate-700" htmlFor="points-amount">
                Montant à convertir
              </label>
              <div className="relative">
                <input
                  id="points-amount"
                  type="number"
                  min={500}
                  step={500}
                  inputMode="numeric"
                  value={pointsInput}
                  onChange={(event) => setPointsInput(event.target.value)}
                  placeholder="Ex. 500"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 pr-20 text-base font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">POINTS</span>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-xl bg-blue-50 px-4 py-3">
                <span className="text-sm font-semibold text-blue-900">Montant du dépôt</span>
                <span className="text-base font-extrabold text-blue-900">{money(isValidAmount ? points : 0)}</span>
              </div>

              {points > availablePoints && points > 0 && (
                <p className="mt-2 text-xs font-semibold text-red-600">Le montant dépasse votre solde disponible.</p>
              )}
              <button
                type="button"
                onClick={() => setShowConfirmation(true)}
                disabled={!accountId.trim() || !isValidAmount || points > availablePoints || createRequest.isPending}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1e4ecb] px-4 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#193fa8] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <ArrowDownToLine className="h-4 w-4" />
                Prévisualiser la demande
              </button>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
              <div className="mb-4 flex items-center gap-2">
                <Users className="h-5 w-5 text-[#1d3d83]" />
                <h2 className="font-extrabold text-slate-900">Mes filleuls</h2>
              </div>
              {(data?.referrals.length ?? 0) === 0 ? (
                <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm font-medium text-slate-500">
                  Aucun filleul pour le moment. Partagez votre lien pour commencer.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data?.referrals.map((referral) => (
                    <div key={referral.id} className="flex items-center gap-3 py-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${referral.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
                        {referral.isActive ? <Check className="h-4 w-4" /> : <Users className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-800">{referral.username}</p>
                        <p className="text-xs text-slate-500">
                          {referral.isActive ? `${money(referral.approvedDepositTotal)} approuvés` : 'Aucun dépôt approuvé'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-[#1d3d83]">{referral.pointsEarned.toLocaleString('fr-FR')}</p>
                        <p className="text-[10px] font-semibold uppercase text-slate-400">points</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
              <div className="mb-4 flex items-center gap-2">
                <Clock3 className="h-5 w-5 text-[#1d3d83]" />
                <h2 className="font-extrabold text-slate-900">Mes demandes de dépôt</h2>
              </div>
              {requestsQuery.isLoading ? (
                <p className="text-sm text-slate-500">Chargement…</p>
              ) : requests.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm font-medium text-slate-500">
                  Aucune demande de dépôt avec des points.
                </p>
              ) : (
                <div className="space-y-3">
                  {requests.map((request) => (
                    <div key={request.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-extrabold text-slate-900">{money(request.amount)}</p>
                          <p className="mt-1 text-xs text-slate-500">Réf. {request.reference} · compte {request.oneXbetAccountId}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${request.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : request.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                          {statusLabel[request.status] ?? request.status}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        {format(new Date(request.createdAt), 'dd MMM yyyy à HH:mm', { locale: fr })}
                      </p>
                      {request.rejectionReason && (
                        <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-medium text-red-700">
                          Motif : {request.rejectionReason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/70">
              <div className="mb-4 flex items-center gap-2">
                <Gift className="h-5 w-5 text-amber-600" />
                <h2 className="font-extrabold text-slate-900">Historique des points</h2>
              </div>
              {(data?.history.length ?? 0) === 0 ? (
                <p className="text-sm font-medium text-slate-500">Les prochaines commissions apparaîtront ici après validation des dépôts.</p>
              ) : (
                <div className="space-y-3">
                  {data?.history.map((entry) => {
                    const credit = entry.availableDelta > 0;
                    const debit = entry.availableDelta < 0 || entry.eventType === 'spend';
                    return (
                      <div key={entry.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800">{eventLabel[entry.eventType] ?? 'Mouvement de points'}</p>
                          {entry.childUsername && <p className="mt-0.5 text-xs text-slate-500">Filleul : {entry.childUsername} · ID {entry.childUserId}</p>}
                          {entry.depositAmount != null && <p className="text-xs text-slate-500">Dépôt approuvé : {money(entry.depositAmount)}</p>}
                          {entry.reference && <p className="truncate text-xs text-slate-400">Réf. {entry.reference}</p>}
                          {entry.reason && <p className="mt-1 text-xs text-slate-500">{entry.reason}</p>}
                          <p className="mt-1 text-[11px] text-slate-400">{format(new Date(entry.createdAt), 'dd MMM yyyy à HH:mm', { locale: fr })}</p>
                        </div>
                        <span className={`shrink-0 text-sm font-extrabold ${credit ? 'text-emerald-700' : debit ? 'text-slate-700' : 'text-blue-700'}`}>
                          {credit ? '+' : debit ? '−' : ''}{entry.points.toLocaleString('fr-FR')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {showConfirmation && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-4 sm:items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Vérification</p>
                <h2 className="mt-1 text-xl font-extrabold text-slate-900">Confirmer la demande</h2>
              </div>
              <button type="button" onClick={() => setShowConfirmation(false)} aria-label="Fermer" className="rounded-full p-2 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Compte 1XBET</span><strong className="text-right text-slate-900">{accountId.trim()}</strong></div>
              <div className="flex justify-between gap-4 text-sm"><span className="text-slate-500">Points réservés</span><strong className="text-slate-900">{points.toLocaleString('fr-FR')}</strong></div>
              <div className="flex justify-between gap-4 border-t border-slate-200 pt-3"><span className="font-bold text-slate-700">Dépôt demandé</span><strong className="text-lg font-extrabold text-[#1d3d83]">{money(points)}</strong></div>
            </div>
            <div className="mt-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
              Les points seront bloqués pendant le traitement. Ils ne seront débités qu’après confirmation du crédit réel sur 1XBET.
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setShowConfirmation(false)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700">
                Modifier
              </button>
              <button
                type="button"
                onClick={submitRequest}
                disabled={createRequest.isPending}
                className="rounded-xl bg-[#1e4ecb] px-4 py-3 text-sm font-extrabold text-white disabled:bg-slate-300"
              >
                {createRequest.isPending ? 'Envoi…' : 'Confirmer'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
      <BottomNav />
    </div>
  );
}
