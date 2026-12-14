import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetAccountIdsQueryKey, useCreateAccountId, useDeleteAccountId, useGetAccountIds, useUpdateAccountId } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';
import { toast } from '@/lib/toast';
import { ArrowLeft, Check, ContactRound, Pencil, Plus, Shield, Trash2, X } from 'lucide-react';
import { Link } from 'wouter';

export default function IdsPage() {
  const queryClient = useQueryClient();
  const idsQuery = useGetAccountIds();
  const create = useCreateAccountId();
  const update = useUpdateAccountId();
  const remove = useDeleteAccountId();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [accountId, setAccountId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const busy = create.isPending || update.isPending;
  const ids = idsQuery.data?.accountIds ?? [];

  const startAdd = () => { setEditingId(null); setLabel(''); setAccountId(''); setFormOpen(true); };
  const startEdit = (id: typeof ids[number]) => { setEditingId(id.id); setLabel(id.label); setAccountId(id.accountId); setFormOpen(true); };
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!label.trim() || !accountId.trim()) return;
    const data = { label: label.trim(), accountId: accountId.trim() };
    const options = {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetAccountIdsQueryKey() });
        toast.success(editingId ? 'Identifiant mis à jour.' : 'Identifiant enregistré.');
        setFormOpen(false);
      },
      onError: () => toast.error('Impossible d’enregistrer cet identifiant. Réessayez.'),
    };
    if (editingId) update.mutate({ id: editingId, data }, options);
    else create.mutate({ data }, options);
  };
  const deleteId = (id: number) => {
    if (!window.confirm('Supprimer cet identifiant enregistré ?')) return;
    remove.mutate({ id }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetAccountIdsQueryKey() }); toast.success('Identifiant supprimé.'); },
      onError: () => toast.error('La suppression a échoué. Réessayez.'),
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[#f3f5f8] pb-28 text-[#203252]">
      <header className="border-b border-[#e4e9ef] bg-white px-5 pb-6 pt-8">
        <div className="mx-auto max-w-xl">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#63738a]"><ArrowLeft size={17} /> Espace membre</Link>
          <div className="mt-6 flex items-end justify-between gap-4">
            <div><p className="text-[11px] font-extrabold uppercase tracking-[.18em] text-[#75869d]">Compte 1XBET</p><h1 className="mt-1 text-3xl font-extrabold tracking-[-.05em] text-[#1b315f]">Mes identifiants</h1></div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8eef6] text-[#1b315f]"><ContactRound size={23} /></span>
          </div>
          <p className="mt-3 max-w-md text-sm leading-6 text-[#788699]">Enregistrez vos IDs pour les retrouver rapidement lors d’une demande de dépôt ou de retrait.</p>
        </div>
      </header>
      <main className="mx-auto max-w-xl space-y-4 px-4 pt-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-[#8a96a6]">{ids.length} {ids.length === 1 ? 'identifiant enregistré' : 'identifiants enregistrés'}</p>
          <button type="button" onClick={startAdd} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1b315f] px-4 text-sm font-bold text-white hover:bg-[#284477]"><Plus size={17} /> Ajouter un ID</button>
        </div>
        {idsQuery.isLoading ? (
          <div className="space-y-3" aria-label="Chargement des identifiants">{[1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-white" />)}</div>
        ) : idsQuery.isError ? (
          <section className="rounded-2xl border border-[#ead7c7] bg-[#fffaf4] p-5"><p className="font-bold text-[#7c4f31]">Identifiants indisponibles</p><p className="mt-1 text-sm text-[#8a6c58]">Vérifiez votre connexion, puis réessayez.</p><button onClick={() => idsQuery.refetch()} className="mt-3 text-sm font-bold text-[#1b315f] underline">Réessayer</button></section>
        ) : ids.length === 0 ? (
          <section className="rounded-[24px] border border-dashed border-[#cbd5e2] bg-white px-6 py-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#edf2f8] text-[#1b315f]"><ContactRound size={25} /></div>
            <h2 className="mt-4 text-lg font-extrabold text-[#203252]">Aucun ID enregistré</h2>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-[#8490a0]">Ajoutez un identifiant de joueur et un libellé court, par exemple « Principal ».</p>
            <button onClick={startAdd} className="mt-5 rounded-xl bg-[#1b315f] px-5 py-3 text-sm font-bold text-white">Enregistrer mon premier ID</button>
          </section>
        ) : ids.map((item) => (
          <article key={item.id} className="rounded-2xl border border-[#e5eaf0] bg-white p-4 shadow-[0_6px_20px_rgba(32,55,101,.04)]">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf2f8] text-[#1b315f]"><span className="text-xs font-black">1X</span></span>
              <div className="min-w-0 flex-1"><p className="truncate font-extrabold text-[#253954]">{item.label}</p><p className="mt-1 break-all font-mono text-sm text-[#6c7b90]">{item.accountId}</p></div>
              <div className="flex gap-1">
                <button type="button" aria-label={`Modifier ${item.label}`} onClick={() => startEdit(item)} className="flex h-10 w-10 items-center justify-center rounded-xl text-[#566880] hover:bg-[#f0f3f7]"><Pencil size={17} /></button>
                <button type="button" aria-label={`Supprimer ${item.label}`} disabled={remove.isPending} onClick={() => deleteId(item.id)} className="flex h-10 w-10 items-center justify-center rounded-xl text-[#a15d5d] hover:bg-[#fff1ef] disabled:opacity-40"><Trash2 size={17} /></button>
              </div>
            </div>
          </article>
        ))}
        <div className="flex gap-3 rounded-2xl border border-[#e3e9f0] bg-[#edf2f8] p-4 text-sm leading-5 text-[#5f7086]">
          <Shield size={18} className="mt-0.5 shrink-0 text-[#1b315f]" /><p>Ces IDs sont enregistrés dans votre espace membre. Ils ne sont pas vérifiés auprès de 1XBET : vérifiez toujours le numéro avant d’envoyer une demande.</p>
        </div>
      </main>
      {formOpen && <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#172642]/55 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
        <form onSubmit={save} className="w-full max-w-md rounded-t-[26px] bg-white p-6 shadow-2xl sm:rounded-[26px]">
          <div className="flex items-start justify-between"><div><p className="text-xs font-extrabold uppercase tracking-[.15em] text-[#76869a]">{editingId ? 'Modifier' : 'Nouveau'}</p><h2 className="mt-1 text-xl font-extrabold text-[#1b315f]">{editingId ? 'Modifier un ID' : 'Enregistrer un ID'}</h2></div><button type="button" onClick={() => setFormOpen(false)} aria-label="Fermer" className="rounded-full bg-[#f0f3f7] p-2 text-[#62728a]"><X size={19} /></button></div>
          <label className="mt-5 block text-sm font-bold text-[#344866]" htmlFor="account-label">Libellé court</label><input id="account-label" maxLength={50} required value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex. Principal" className="mt-2 h-12 w-full rounded-xl border border-[#dce3ec] px-4 outline-none focus:border-[#1b315f] focus:ring-2 focus:ring-[#1b315f]/10" />
          <label className="mt-4 block text-sm font-bold text-[#344866]" htmlFor="account-id">Identifiant joueur 1XBET</label><input id="account-id" maxLength={100} required autoComplete="off" value={accountId} onChange={(event) => setAccountId(event.target.value)} placeholder="Saisissez votre ID" className="mt-2 h-12 w-full rounded-xl border border-[#dce3ec] px-4 outline-none focus:border-[#1b315f] focus:ring-2 focus:ring-[#1b315f]/10" />
          <p className="mt-3 text-xs leading-5 text-[#8490a0]">Un libellé court vous aidera à choisir le bon compte au moment d’une demande.</p>
          <div className="mt-5 grid grid-cols-2 gap-3"><button type="button" onClick={() => setFormOpen(false)} className="h-12 rounded-xl border border-[#dce3ec] font-bold text-[#53647c]">Annuler</button><button disabled={busy} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1b315f] font-bold text-white disabled:opacity-50">{busy ? 'Enregistrement…' : <><Check size={17} /> Enregistrer</>}</button></div>
        </form>
      </div>}
      <BottomNav />
    </div>
  );
}
