import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminPointDepositRequestQueryKey,
  getGetAdminPointDepositRequestsQueryKey,
  useGetAdminPointDepositRequest,
  useGetAdminPointDepositRequests,
  useUpdateAdminPointDepositRequest,
  type PointDepositRequestStatus,
} from '@workspace/api-client-react';
import { useLocation } from 'wouter';
import { ArrowLeft, CheckCircle2, Clock3, Search, ShieldCheck } from 'lucide-react';
import { toast } from '@/lib/toast';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const statusLabel: Record<PointDepositRequestStatus, string> = {
  pending: 'En attente',
  processing: 'En traitement',
  approved: 'Approuvée',
  completed: 'Effectuée',
  rejected: 'Rejetée',
};
const money = (value: number) => `${Number(value || 0).toLocaleString('fr-FR')} XOF`;
type Filter = 'all' | PointDepositRequestStatus;

export default function AdminPointDepositRequestsPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Filter>('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [rejectRequestId, setRejectRequestId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const params = { status: status === 'all' ? undefined : status, search: search.trim() || undefined, page };
  const listQuery = useGetAdminPointDepositRequests(params);
  const detailQuery = useGetAdminPointDepositRequest(selectedId ?? 0, {
    query: {
      queryKey: getGetAdminPointDepositRequestQueryKey(selectedId ?? 0),
      enabled: selectedId != null,
    },
  });
  const update = useUpdateAdminPointDepositRequest();
  const requests = listQuery.data?.requests ?? [];
  const detail = detailQuery.data;

  const updateStatus = (id: number, next: PointDepositRequestStatus, reason?: string) => {
    if (next === 'completed' && !window.confirm('Confirmez-vous que le montant a réellement été crédité sur le compte 1XBET ?')) {
      return;
    }
    if (next === 'rejected' && (!reason || reason.trim().length < 5)) {
      toast.error('Veuillez indiquer un motif de rejet détaillé.');
      return;
    }
    update.mutate(
      {
        id,
        data: {
          status: next,
          ...(reason ? { reason: reason.trim() } : {}),
          ...(next === 'completed' ? { confirmActualCredit: true } : {}),
        },
      },
      {
        onSuccess: () => {
          toast.success(next === 'completed' ? 'Dépôt marqué effectué après confirmation.' : `Demande mise à jour : ${statusLabel[next].toLowerCase()}.`);
          setRejectReason('');
          if (next === 'rejected') setRejectRequestId(null);
          queryClient.invalidateQueries({ queryKey: getGetAdminPointDepositRequestsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetAdminPointDepositRequestQueryKey(id) });
        },
        onError: (error: any) => toast.error(error?.data?.error ?? 'Impossible de mettre à jour la demande.'),
      },
    );
  };

  const requestReject = (id: number) => {
    setRejectRequestId(id);
    setRejectReason('');
  };

  const availableTransitions = (current: PointDepositRequestStatus) => {
    if (current === 'pending') return ['processing', 'rejected'] as PointDepositRequestStatus[];
    if (current === 'processing') return ['approved', 'completed', 'rejected'] as PointDepositRequestStatus[];
    if (current === 'approved') return ['completed', 'rejected'] as PointDepositRequestStatus[];
    return [];
  };

  return (
    <div className="min-h-screen bg-[#F3F5FA] pb-10">
      <header className="bg-gradient-to-br from-[#15265A] to-[#11204c] px-5 pb-6 pt-8 text-white">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/admin')} aria-label="Retour" className="rounded-full p-1 text-white/80 hover:bg-white/10">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold">Dépôts avec points</h1>
            <p className="mt-1 text-sm text-blue-100">Suivi des transferts vers les comptes 1XBET</p>
          </div>
        </div>
      </header>

      <main className="space-y-4 px-4 pt-4">
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Nom, référence ou compte 1XBET" className="pl-9" />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(['pending', 'processing', 'approved', 'completed', 'rejected', 'all'] as Filter[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => { setStatus(value); setPage(1); }}
                  className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold ${status === value ? 'bg-[#17295f] text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {value === 'all' ? 'Toutes' : statusLabel[value]}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {listQuery.isLoading ? (
          <Card><CardContent className="py-10 text-center text-sm font-semibold text-slate-500">Chargement des demandes…</CardContent></Card>
        ) : listQuery.isError ? (
          <Card><CardContent className="py-8 text-center text-sm font-semibold text-red-700">Impossible de charger les demandes.</CardContent></Card>
        ) : requests.length === 0 ? (
          <Card><CardContent className="py-10 text-center text-sm font-semibold text-slate-500">Aucune demande pour ce filtre.</CardContent></Card>
        ) : (
          <div className="space-y-3">
            {requests.map((request) => (
              <Card key={request.id} className={selectedId === request.id ? 'ring-2 ring-blue-500' : ''}>
                <CardContent className="p-4">
                  <button type="button" onClick={() => setSelectedId(selectedId === request.id ? null : request.id)} className="w-full text-left">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-extrabold text-[#1d3d83]">{money(request.amount)}</p>
                        <p className="mt-1 text-sm font-bold text-slate-800">{request.username} · {request.userDisplayId}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${request.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : request.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                        {statusLabel[request.status]}
                      </span>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-slate-500">
                      <p>Référence : <strong className="text-slate-700">{request.reference}</strong></p>
                      <p>Compte 1XBET : <strong className="text-slate-700">{request.oneXbetAccountId}</strong></p>
                      <p>Reçue le {new Date(request.createdAt).toLocaleString('fr-FR')}</p>
                    </div>
                  </button>

                  {selectedId === request.id && (
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      {detailQuery.isLoading ? (
                        <p className="text-sm text-slate-500">Chargement de l’historique…</p>
                      ) : detailQuery.isError || !detail ? (
                        <p className="text-sm text-red-700">Impossible de charger l’historique.</p>
                      ) : (
                        <>
                          <div className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
                            <p className="font-extrabold">Sécurité du solde</p>
                            <p>Les points sont réservés. Ils ne sont débités qu’après confirmation de leur crédit réel sur 1XBET. En cas de rejet, ils sont rendus automatiquement.</p>
                          </div>
                          {request.rejectionReason && <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">Motif : {request.rejectionReason}</p>}
                          <div className="mt-3 space-y-2">
                            <h3 className="text-sm font-extrabold text-slate-800">Historique</h3>
                            {detail.events.map((event) => (
                              <div key={event.id} className="flex gap-2 text-xs">
                                <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <div><p className="font-bold text-slate-700">{event.fromStatus ? `${statusLabel[event.fromStatus as PointDepositRequestStatus]} → ` : ''}{statusLabel[event.toStatus]}</p><p className="text-slate-500">{event.actorUsername ?? 'Système'} · {new Date(event.createdAt).toLocaleString('fr-FR')}</p>{event.note && <p className="text-slate-500">{event.note}</p>}</div>
                              </div>
                            ))}
                          </div>
                          {availableTransitions(request.status).length > 0 && (
                            <div className="mt-4 grid grid-cols-2 gap-2">
                              {availableTransitions(request.status).filter((next) => next !== 'rejected' && next !== 'completed').map((next) => (
                                <Button key={next} variant="outline" onClick={() => updateStatus(request.id, next)} disabled={update.isPending}>
                                  {next === 'processing' ? 'Prendre en charge' : 'Approuver'}
                                </Button>
                              ))}
                              {availableTransitions(request.status).includes('completed') && (
                                <Button onClick={() => updateStatus(request.id, 'completed')} disabled={update.isPending} className="col-span-2 bg-emerald-600 hover:bg-emerald-700">
                                  <ShieldCheck className="mr-2 h-4 w-4" /> Confirmer le crédit réel
                                </Button>
                              )}
                              {availableTransitions(request.status).includes('rejected') && (
                                <Button variant="destructive" onClick={() => requestReject(request.id)} disabled={update.isPending} className={availableTransitions(request.status).includes('completed') ? 'col-span-2' : 'col-span-2'}>
                                  Rejeter et rendre les points
                                </Button>
                              )}
                            </div>
                          )}
                          {request.status === 'completed' && (
                            <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">
                              <CheckCircle2 className="h-5 w-5" /> Crédit confirmé et points débités.
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Précédent</Button>
              <span className="text-xs font-semibold text-slate-500">Page {page} / {Math.max(1, Math.ceil((listQuery.data?.total ?? 0) / 20))}</span>
              <Button variant="outline" size="sm" disabled={page * 20 >= (listQuery.data?.total ?? 0)} onClick={() => setPage((value) => value + 1)}>Suivant</Button>
            </div>
          </div>
        )}
      </main>

      {rejectRequestId != null && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4">
          <Card className="w-full max-w-md">
            <CardContent className="space-y-4 p-5">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Rejeter la demande</h2>
                <p className="mt-1 text-sm text-slate-500">Les points réservés seront rendus immédiatement. Expliquez le motif à l’utilisateur.</p>
              </div>
              <Textarea
                value={rejectReason}
                onChange={(event) => setRejectReason(event.target.value)}
                maxLength={500}
                rows={4}
                placeholder="Motif détaillé (obligatoire)"
              />
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => setRejectRequestId(null)}>Annuler</Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  disabled={update.isPending || rejectReason.trim().length < 5}
                  onClick={() => updateStatus(rejectRequestId, 'rejected', rejectReason)}
                >
                  {update.isPending ? 'Envoi…' : 'Rejeter et rendre'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
