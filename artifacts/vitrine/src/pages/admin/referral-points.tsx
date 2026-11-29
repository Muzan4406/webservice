import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminReferralPointDetailsQueryKey,
  getGetAdminReferralPointsQueryKey,
  useAdjustAdminReferralPoints,
  useGetAdminReferralPointDetails,
  useGetAdminReferralPoints,
} from '@workspace/api-client-react';
import { useLocation } from 'wouter';
import { ArrowLeft, Coins, Search, Users } from 'lucide-react';
import { toast } from '@/lib/toast';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const money = (value: number) => `${Number(value || 0).toLocaleString('fr-FR')} XOF`;

export default function AdminReferralPointsPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [adjustment, setAdjustment] = useState('');
  const [reason, setReason] = useState('');

  const query = useGetAdminReferralPoints(
    { search: search.trim() || undefined, page },
    { query: { queryKey: getGetAdminReferralPointsQueryKey({ search: search.trim() || undefined, page }) } },
  );
  const detailQuery = useGetAdminReferralPointDetails(selectedUserId ?? 0, {
    query: {
      queryKey: getGetAdminReferralPointDetailsQueryKey(selectedUserId ?? 0),
      enabled: selectedUserId != null,
    },
  });
  const adjustMutation = useAdjustAdminReferralPoints();
  const items = query.data?.items ?? [];
  const detail = detailQuery.data;
  const pointsDelta = Number(adjustment);

  const submitAdjustment = () => {
    if (selectedUserId == null || !Number.isInteger(pointsDelta) || pointsDelta === 0 || reason.trim().length < 5) {
      toast.error('Indiquez un nombre entier non nul et un motif détaillé.');
      return;
    }
    adjustMutation.mutate(
      { userId: selectedUserId, data: { points: pointsDelta, reason: reason.trim() } },
      {
        onSuccess: () => {
          toast.success('Solde ajusté et opération auditée.');
          setAdjustment('');
          setReason('');
          queryClient.invalidateQueries({ queryKey: getGetAdminReferralPointsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminReferralPointDetailsQueryKey(selectedUserId) });
        },
        onError: (error: any) => toast.error(error?.data?.error ?? 'Impossible d’ajuster le solde.'),
      },
    );
  };

  return (
    <div className="min-h-screen bg-[#F3F5FA] pb-10">
      <header className="bg-gradient-to-br from-[#15265A] to-[#11204c] px-5 pb-6 pt-8 text-white">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/admin')} aria-label="Retour" className="rounded-full p-1 text-white/80 hover:bg-white/10">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold">Points parrainage</h1>
            <p className="mt-1 text-sm text-blue-100">Commissions, soldes et historique</p>
          </div>
        </div>
      </header>

      <main className="space-y-4 px-4 pt-4">
        <Card>
          <CardContent className="p-4">
            <label htmlFor="referral-search" className="mb-2 block text-sm font-bold text-slate-700">
              Rechercher un parrain
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="referral-search"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                placeholder="Nom, ID ou code"
                className="pl-9"
              />
            </div>
          </CardContent>
        </Card>

        {query.isLoading ? (
          <Card><CardContent className="py-10 text-center text-sm font-semibold text-slate-500">Chargement des comptes…</CardContent></Card>
        ) : query.isError ? (
          <Card><CardContent className="py-8 text-center text-sm font-semibold text-red-700">Impossible de charger les comptes de parrainage.</CardContent></Card>
        ) : items.length === 0 ? (
          <Card><CardContent className="py-10 text-center text-sm font-semibold text-slate-500">Aucun compte correspondant.</CardContent></Card>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => setSelectedUserId(item.id)}
                className={`w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition ${selectedUserId === item.id ? 'ring-2 ring-blue-500' : 'ring-slate-200/70'}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <Users className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-slate-900">{item.username}</p>
                      <p className="text-xs font-semibold text-slate-500">{item.userId} · {item.referralCount} filleul(s)</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-[#1c3c83]">{item.balance.available.toLocaleString('fr-FR')}</p>
                    <p className="text-[10px] font-bold uppercase text-slate-400">disponibles</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-left">
                  <div><p className="text-xs font-bold text-slate-700">{item.activeReferralCount}</p><p className="text-[10px] text-slate-500">actifs</p></div>
                  <div><p className="text-xs font-bold text-slate-700">{money(item.approvedDepositTotal)}</p><p className="text-[10px] text-slate-500">dépôts validés</p></div>
                  <div><p className="text-xs font-bold text-slate-700">{item.totalPointsEarned.toLocaleString('fr-FR')}</p><p className="text-[10px] text-slate-500">gagnés</p></div>
                </div>
              </button>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Précédent</Button>
              <span className="text-xs font-semibold text-slate-500">Page {page} / {Math.max(1, Math.ceil((query.data?.total ?? 0) / 20))}</span>
              <Button variant="outline" size="sm" disabled={page * 20 >= (query.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Suivant</Button>
            </div>
          </div>
        )}

        {selectedUserId != null && (
          <section className="space-y-4">
            {detailQuery.isLoading ? (
              <Card><CardContent className="py-8 text-center text-sm text-slate-500">Chargement du détail…</CardContent></Card>
            ) : detailQuery.isError || !detail ? (
              <Card><CardContent className="py-8 text-center text-sm text-red-700">Impossible de charger le détail.</CardContent></Card>
            ) : (
              <>
                <Card>
                  <CardContent className="p-5">
                    <div className="flex items-center gap-2">
                      <Coins className="h-5 w-5 text-amber-600" />
                      <h2 className="font-extrabold text-slate-900">{detail.summary.username} · détail</h2>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-emerald-50 p-3"><p className="font-extrabold text-emerald-800">{detail.summary.balance.available.toLocaleString('fr-FR')}</p><p className="text-[10px] font-bold text-emerald-700">disponibles</p></div>
                      <div className="rounded-xl bg-amber-50 p-3"><p className="font-extrabold text-amber-800">{detail.summary.balance.reserved.toLocaleString('fr-FR')}</p><p className="text-[10px] font-bold text-amber-700">réservés</p></div>
                      <div className="rounded-xl bg-slate-100 p-3"><p className="font-extrabold text-slate-800">{detail.summary.balance.used.toLocaleString('fr-FR')}</p><p className="text-[10px] font-bold text-slate-600">utilisés</p></div>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="space-y-3 p-5">
                    <h3 className="font-extrabold text-slate-900">Ajuster le solde</h3>
                    <p className="text-xs leading-5 text-slate-500">Une justification est obligatoire et sera conservée dans le journal d’audit.</p>
                    <Input
                      type="number"
                      step={1}
                      value={adjustment}
                      onChange={(event) => setAdjustment(event.target.value)}
                      placeholder="Points à ajouter ou retirer"
                    />
                    <Input
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={500}
                      placeholder="Motif détaillé (obligatoire)"
                    />
                    <Button className="w-full" onClick={submitAdjustment} disabled={adjustMutation.isPending}>
                      {adjustMutation.isPending ? 'Enregistrement…' : 'Appliquer l’ajustement'}
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <h3 className="mb-3 font-extrabold text-slate-900">Filleuls et dépôts approuvés</h3>
                    {detail.referrals.length === 0 ? (
                      <p className="text-sm text-slate-500">Aucun filleul.</p>
                    ) : (
                      <div className="space-y-3">
                        {detail.referrals.map((referral) => (
                          <div key={referral.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                            <div><p className="font-bold text-slate-800">{referral.username}</p><p className="text-xs text-slate-500">ID {referral.id} · {referral.isActive ? 'dépôt approuvé' : 'aucun dépôt approuvé'}</p></div>
                            <div className="text-right"><p className="font-bold text-slate-800">{money(referral.approvedDepositTotal)}</p><p className="text-xs text-blue-700">{referral.pointsEarned.toLocaleString('fr-FR')} points</p></div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <h3 className="mb-3 font-extrabold text-slate-900">Journal des points</h3>
                    {detail.history.length === 0 ? (
                      <p className="text-sm text-slate-500">Aucun mouvement enregistré.</p>
                    ) : (
                      <div className="space-y-3">
                        {detail.history.map((entry) => (
                          <div key={entry.id} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                            <div className="flex justify-between gap-3">
                              <p className="text-sm font-bold text-slate-800">{entry.eventType} · {entry.points.toLocaleString('fr-FR')} pts</p>
                              <p className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString('fr-FR')}</p>
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                              {entry.childUsername ? `Filleul : ${entry.childUsername} (ID ${entry.childUserId}) · dépôt ${money(entry.depositAmount ?? 0)}` : entry.reason ?? entry.reference ?? 'Mouvement de solde'}
                            </p>
                            {entry.reference && <p className="mt-0.5 break-all text-[11px] text-slate-400">Réf. {entry.reference}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
