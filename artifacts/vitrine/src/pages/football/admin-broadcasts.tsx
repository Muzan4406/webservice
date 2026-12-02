import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminFootballBroadcastDomainsQueryKey,
  getGetAdminFootballBroadcastFixturesQueryKey,
  getGetAdminFootballBroadcastsQueryKey,
  getGetFootballMatchBroadcastQueryKey,
  useAddAdminFootballBroadcastDomain,
  useDeleteAdminFootballBroadcast,
  useDeleteAdminFootballBroadcastDomain,
  useGetAdminFootballBroadcastDomains,
  useGetAdminFootballBroadcastFixtures,
  useGetAdminFootballBroadcasts,
  useSaveAdminFootballBroadcast,
} from '@workspace/api-client-react';
import type { AdminFootballBroadcast, FootballMatch, SaveFootballBroadcastInput } from '@workspace/api-client-react';
import { AlertTriangle, ArrowUpRight, CalendarDays, Check, CirclePlay, Clock3, Globe2, Plus, Search, ShieldCheck, Trash2, Tv2 } from 'lucide-react';
import { FootballShell, Notice, SectionHeading, SkeletonRows, TeamMark, cx } from './_shared';

type View = 'live' | 'today' | 'yesterday' | 'tomorrow';
type FormState = {
  sourceName: string;
  pageUrl: string;
  embedUrl: string;
  integrationType: 'embed' | 'external';
  status: 'active' | 'disabled';
  startTime: string;
  endTime: string;
};
const today = () => new Date().toISOString().slice(0, 10);
const dateTimeInput = (value?: string | null) => {
  const date = value ? new Date(value) : new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const inputClass = 'mt-1.5 h-11 w-full rounded-xl border border-[#dce7f4] bg-[#fbfcfe] px-3 text-xs font-semibold text-[#284765] outline-none transition focus:border-[#6aa5e5] focus:ring-2 focus:ring-[#6aa5e5]/15';
const defaultForm = (fixture?: FootballMatch, existing?: AdminFootballBroadcast): FormState => ({
  sourceName: existing?.sourceName ?? '',
  pageUrl: existing?.pageUrl ?? '',
  embedUrl: existing?.embedUrl ?? '',
  integrationType: existing?.integrationType ?? 'external',
  status: existing?.status ?? 'active',
  startTime: dateTimeInput(existing?.startTime ?? fixture?.date),
  endTime: dateTimeInput(existing?.endTime ?? (fixture?.date ? new Date(Date.parse(fixture.date) + 2 * 60 * 60 * 1000).toISOString() : null)),
});
function hostnameOf(raw: string) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.hostname.toLowerCase() : '';
  } catch {
    return '';
  }
}
function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Date à confirmer';
}
function apiErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object') return fallback;
  const value = error as { data?: unknown; message?: unknown };
  if (value.data && typeof value.data === 'object' && 'error' in value.data) {
    const message = (value.data as { error?: unknown }).error;
    if (typeof message === 'string' && message.trim()) return message;
  }
  return typeof value.message === 'string' && value.message.trim() ? value.message : fallback;
}

export default function AdminFootballBroadcastsPage() {
  const client = useQueryClient();
  const [view, setView] = useState<View>('today');
  const [date, setDate] = useState(today());
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<FootballMatch | null>(null);
  const [form, setForm] = useState<FormState>(() => defaultForm());
  const [domainDraft, setDomainDraft] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState('');
  const params = useMemo(() => ({ view, ...(view === 'live' ? {} : { date }) }), [view, date]);
  const fixturesQuery = useGetAdminFootballBroadcastFixtures(params, { query: { queryKey: getGetAdminFootballBroadcastFixturesQueryKey(params) } });
  const broadcastsQuery = useGetAdminFootballBroadcasts({ query: { queryKey: getGetAdminFootballBroadcastsQueryKey() } });
  const domainsQuery = useGetAdminFootballBroadcastDomains({ query: { queryKey: getGetAdminFootballBroadcastDomainsQueryKey() } });
  const saveBroadcast = useSaveAdminFootballBroadcast();
  const deleteBroadcast = useDeleteAdminFootballBroadcast();
  const addDomain = useAddAdminFootballBroadcastDomain();
  const deleteDomain = useDeleteAdminFootballBroadcastDomain();
  const broadcasts = broadcastsQuery.data ?? [];
  const domains = domainsQuery.data ?? [];
  const fixtures = fixturesQuery.data?.data ?? [];
  const approvedHosts = useMemo(() => new Set(domains.map(domain => domain.hostname.toLowerCase())), [domains]);
  const filteredFixtures = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('fr');
    return fixtures.filter(fixture => !needle || [
      fixture.home.name, fixture.away.name, fixture.league.name, fixture.league.country, String(fixture.id),
    ].some(value => value?.toLocaleLowerCase('fr').includes(needle)));
  }, [fixtures, search]);
  const broadcastByFixture = useMemo(() => new Map(broadcasts.map(item => [item.fixtureId, item])), [broadcasts]);
  const pageHost = hostnameOf(form.pageUrl);
  const embedHost = hostnameOf(form.embedUrl);
  const pageAllowed = !!pageHost && approvedHosts.has(pageHost);
  const embedAllowed = !!embedHost && approvedHosts.has(embedHost);
  const previewAllowed = form.integrationType === 'embed' && embedAllowed;

  const refreshBroadcasts = (fixtureId?: number) => {
    client.invalidateQueries({ queryKey: getGetAdminFootballBroadcastsQueryKey() });
    if (fixtureId) client.invalidateQueries({ queryKey: getGetFootballMatchBroadcastQueryKey(fixtureId) });
  };
  const beginEdit = (fixture: FootballMatch, existing?: AdminFootballBroadcast) => {
    setSelected(fixture);
    setForm(defaultForm(fixture, existing));
    setFormError('');
    setFeedback('');
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    if (!form.sourceName.trim() || form.sourceName.trim().length > 100) return setFormError('Indiquez un nom de diffuseur (100 caractères maximum).');
    if (!pageAllowed) return setFormError('L’URL de la page doit utiliser HTTPS et un domaine approuvé.');
    if (form.integrationType === 'embed' && (!form.embedUrl.trim() || !embedAllowed)) return setFormError('Un lecteur intégré doit utiliser HTTPS et un domaine approuvé.');
    if (Date.parse(form.startTime) >= Date.parse(form.endTime)) return setFormError('La fin du créneau doit être postérieure à son début.');
    const payload: SaveFootballBroadcastInput = {
      competitionId: selected.league.id,
      sourceName: form.sourceName.trim(),
      pageUrl: form.pageUrl.trim(),
      embedUrl: form.integrationType === 'embed' ? form.embedUrl.trim() : null,
      integrationType: form.integrationType,
      status: form.status,
      startTime: new Date(form.startTime).toISOString(),
      endTime: new Date(form.endTime).toISOString(),
    };
    setFormError('');
    saveBroadcast.mutate({ fixtureId: selected.id, data: payload }, {
      onSuccess: () => {
        refreshBroadcasts(selected.id);
        setFeedback('Programmation enregistrée.');
        setSelected(null);
      },
      onError: error => setFormError(apiErrorMessage(error, 'Enregistrement impossible. Vérifiez les informations puis réessayez.')),
    });
  };
  const removeBroadcast = (fixtureId: number) => {
    if (!window.confirm('Supprimer cette programmation de diffusion ? Cette action est irréversible.')) return;
    deleteBroadcast.mutate({ fixtureId }, {
      onSuccess: () => { refreshBroadcasts(fixtureId); setSelected(null); setFeedback('Programmation supprimée.'); },
    });
  };
  const addApprovedDomain = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const hostname = domainDraft.trim().toLowerCase().replace(/\.$/, '');
    if (!authorized) return setFormError('Confirmez votre autorisation avant d’ajouter un domaine.');
    if (!/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/.test(hostname)) {
      return setFormError('Saisissez un nom d’hôte exact, par exemple diffuseur.example.');
    }
    setFormError('');
    addDomain.mutate({ data: { hostname, confirmedAuthorized: true } }, {
      onSuccess: () => {
        client.invalidateQueries({ queryKey: getGetAdminFootballBroadcastDomainsQueryKey() });
        setDomainDraft('');
        setAuthorized(false);
        setFeedback(`Domaine ${hostname} approuvé.`);
      },
      onError: error => setFormError(apiErrorMessage(error, 'Ce domaine n’a pas pu être ajouté. Vérifiez la liste puis réessayez.')),
    });
  };
  const removeDomain = (hostname: string) => {
    if (!window.confirm(`Retirer ${hostname} des domaines approuvés ? Les URL existantes utilisant ce domaine ne pourront plus être validées.`)) return;
    deleteDomain.mutate({ hostname }, {
      onSuccess: () => {
        client.invalidateQueries({ queryKey: getGetAdminFootballBroadcastDomainsQueryKey() });
        setFeedback(`Domaine ${hostname} retiré.`);
      },
    });
  };

  return <FootballShell eyebrow="ADMINISTRATION · DIFFUSION" title="Diffusions autorisées" subtitle="Approuvez d’abord l’hôte HTTPS du diffuseur, puis associez son lien officiel à une rencontre." showBottomNav={false}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <a href="/admin/football" className="rounded-xl border border-[#dce7f4] bg-white px-3.5 py-2.5 text-xs font-extrabold text-[#47617f] no-underline">Réglages football</a>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e9f4ef] px-3 py-1.5 text-[10px] font-extrabold text-[#367b5a]"><ShieldCheck size={13} /> Liens officiels uniquement</span>
    </div>
    {feedback && <div className="mb-4" role="status"><Notice>{feedback}</Notice></div>}
    {formError && !selected && <div className="mb-4" role="alert"><Notice tone="error">{formError}</Notice></div>}
    {broadcastsQuery.isLoading && <div className="mb-4"><SkeletonRows count={1} /></div>}
    {broadcastsQuery.isError && <div className="mb-4"><Notice tone="error">{apiErrorMessage(broadcastsQuery.error, 'Les programmations existantes n’ont pas pu être chargées.')} <button type="button" onClick={() => broadcastsQuery.refetch()} className="ml-1 underline">Réessayer</button></Notice></div>}

    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(310px,.6fr)]">
      <section className="overflow-hidden rounded-2xl border border-[#dce7f4] bg-white">
        <div className="border-b border-[#edf2f7] p-4 sm:p-5">
          <SectionHeading title="Rencontres du cache" detail={`${fixtures.length} rencontre${fixtures.length === 1 ? '' : 's'} chargée${fixtures.length === 1 ? '' : 's'}`} right={<span className="text-[10px] font-bold text-[#8a9caf]">Recherche locale</span>} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search size={15} className="absolute left-3 text-[#8b9eb4]" />
              <input aria-label="Rechercher une rencontre chargée" value={search} onChange={event => setSearch(event.target.value)} placeholder="Équipe, compétition ou identifiant" className={`${inputClass} mt-0 pl-9`} />
            </label>
            <div className="flex gap-1 rounded-xl bg-[#f2f6fb] p-1">
              {(['live', 'yesterday', 'today', 'tomorrow'] as View[]).map(item => <button key={item} type="button" onClick={() => setView(item)} className={cx('rounded-lg px-2.5 py-2 text-[10px] font-extrabold capitalize', view === item ? 'bg-white text-[#20456b] shadow-sm' : 'text-[#7e91a8]')}>{item === 'live' ? 'En direct' : item === 'today' ? 'Aujourd’hui' : item === 'yesterday' ? 'Hier' : 'Demain'}</button>)}
            </div>
          </div>
          {view !== 'live' && <label className="mt-2 inline-flex items-center gap-2 text-[10px] font-bold text-[#7489a2]"><CalendarDays size={14} /><span>Date affichée</span><input type="date" value={date} onChange={event => setDate(event.target.value)} className="rounded-lg border border-[#dce7f4] bg-white px-2 py-1.5 text-xs text-[#375574]" /></label>}
          {fixturesQuery.data?.isStale && <div className="mt-3"><Notice tone="warning">Le fournisseur est temporairement indisponible ou en pause. Ces rencontres proviennent du dernier cache disponible.</Notice></div>}
        </div>
        <div className="divide-y divide-[#edf2f7]">
          {fixturesQuery.isLoading ? <div className="p-4"><SkeletonRows count={3} /></div> : fixturesQuery.isError ? <div className="p-4"><Notice tone="error">{apiErrorMessage(fixturesQuery.error, 'Impossible de charger les rencontres depuis le cache partagé.')} <button type="button" onClick={() => fixturesQuery.refetch()} className="ml-1 underline">Réessayer</button></Notice></div> : filteredFixtures.length === 0 ? <div className="px-5 py-12 text-center"><CalendarDays size={25} className="mx-auto text-[#8ca2ba]" /><p className="mt-3 text-sm font-extrabold text-[#35516f]">{fixtures.length ? 'Aucun résultat' : 'Aucune rencontre chargée'}</p><p className="mt-1 text-xs text-[#8799ad]">{fixtures.length ? 'Essayez un autre nom ou identifiant.' : 'Changez la période pour consulter les données présentes dans le cache.'}</p></div> :
            filteredFixtures.map(fixture => {
              const configured = broadcastByFixture.get(fixture.id);
              return <article key={fixture.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex items-center gap-2">{fixture.league.logo && <img src={fixture.league.logo} alt="" className="h-4 w-4 object-contain" />}<p className="truncate text-[10px] font-bold text-[#7d91a8]">{fixture.league.name} · {fixture.league.country || 'Compétition'}</p></div>
                  <div className="flex items-center gap-2">
                    <TeamMark src={fixture.home.logo} name={fixture.home.name} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-xs font-extrabold text-[#294766]">{fixture.home.name}</span>
                    <span className="text-[10px] font-extrabold text-[#9aabbd]">VS</span>
                    <span className="min-w-0 flex-1 truncate text-right text-xs font-extrabold text-[#294766]">{fixture.away.name}</span>
                    <TeamMark src={fixture.away.logo} name={fixture.away.name} size="sm" />
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-[#899aae]"><Clock3 size={12} />{formatDate(fixture.date)} <span>· ID {fixture.id}</span></p>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                  {configured && <span className={cx('rounded-full px-2.5 py-1 text-[9px] font-extrabold', configured.status === 'active' ? 'bg-[#e7f4ed] text-[#397d5a]' : 'bg-[#f1f3f6] text-[#77889c]')}>{configured.status === 'active' ? 'Programmée' : 'Désactivée'}</span>}
                  <button type="button" onClick={() => beginEdit(fixture, configured)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#12355a] px-3 text-[10px] font-extrabold text-white transition hover:bg-[#1d4d7d]"><Tv2 size={13} />{configured ? 'Modifier' : 'Programmer'}</button>
                </div>
              </article>;
            })}
        </div>
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-[#dce7f4] bg-white p-4 sm:p-5">
          <SectionHeading title="Domaines approuvés" detail="Ajoutez chaque hôte exact avant d’enregistrer un lien HTTPS de ce diffuseur." right={<Globe2 size={17} className="text-[#4387d0]" />} />
          {domainsQuery.isLoading ? <div className="space-y-2"><div className="h-10 animate-pulse rounded-lg bg-[#eef3fa]" /><div className="h-10 animate-pulse rounded-lg bg-[#eef3fa]" /></div> : domainsQuery.isError ? <Notice tone="error">{apiErrorMessage(domainsQuery.error, 'La liste des domaines n’a pas pu être chargée.')} <button type="button" onClick={() => domainsQuery.refetch()} className="underline">Réessayer</button></Notice> : domains.length === 0 ? <p className="rounded-xl bg-[#f6f9fc] px-3 py-4 text-center text-[11px] text-[#8799ad]">Aucun domaine approuvé pour le moment.</p> :
            <ul className="divide-y divide-[#edf2f7]">{domains.map(domain => <li key={domain.hostname} className="flex items-center gap-2 py-2.5 first:pt-0"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#edf5ff] text-[#4387d0]"><ShieldCheck size={14} /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-[#35516f]">{domain.hostname}</p><p className="text-[9px] text-[#94a3b4]">Ajouté le {formatDate(domain.createdAt)}</p></div><button type="button" aria-label={`Retirer ${domain.hostname}`} onClick={() => removeDomain(domain.hostname)} disabled={deleteDomain.isPending} className="grid h-8 w-8 place-items-center rounded-lg text-[#a77979] hover:bg-rose-50 disabled:opacity-50"><Trash2 size={14} /></button></li>)}</ul>}
          <form onSubmit={addApprovedDomain} className="mt-4 border-t border-[#edf2f7] pt-4">
            <label className="block text-[10px] font-extrabold text-[#536b85]">Ajouter un hôte exact<input value={domainDraft} onChange={event => setDomainDraft(event.target.value)} placeholder="diffuseur.example" className={inputClass} /></label>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[10px] leading-4 text-amber-900"><input type="checkbox" checked={authorized} onChange={event => setAuthorized(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#b87916]" /><span>J’atteste être autorisé à référencer ce diffuseur et ses liens officiels.</span></label>
            {formError && !selected && <p className="mt-2 text-[10px] font-semibold text-rose-700" role="alert">{formError}</p>}
            {addDomain.isError && !formError && <p className="mt-2 text-[10px] text-rose-700" role="alert">{apiErrorMessage(addDomain.error, 'Échec de l’ajout du domaine. Vérifiez puis réessayez.')}</p>}
            <button type="submit" disabled={!authorized || !domainDraft.trim() || addDomain.isPending} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#12355a] text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"><Plus size={14} />{addDomain.isPending ? 'Ajout en cours…' : 'Approuver le domaine'}</button>
          </form>
        </section>
        <section className="rounded-2xl border border-[#dce7f4] bg-[#f8fbff] p-4">
          <div className="flex gap-2.5"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#b57d21]" /><div><p className="text-xs font-extrabold text-[#4b617a]">Respect des droits</p><p className="mt-1 text-[10px] leading-4 text-[#8091a5]">Aucun lecteur n’est forcé. Les restrictions du diffuseur restent applicables et le lien officiel reste disponible en cas de refus d’intégration.</p></div></div>
        </section>
      </aside>
    </div>

    {selected && <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0a1d34]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="broadcast-form-title" className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[#dce7f4] bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#4387d0]">Rencontre · {selected.id}</p><h2 id="broadcast-form-title" className="mt-1 text-xl font-extrabold tracking-tight text-[#193a5c]">{selected.home.name} — {selected.away.name}</h2><p className="mt-1 text-xs text-[#8193a8]">{selected.league.name} · {formatDate(selected.date)}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-xl bg-[#f2f6fb] text-[#6f8298]">×</button></div>
        <form onSubmit={save} className="mt-5 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[10px] font-extrabold text-[#536b85]">Nom du diffuseur<input required maxLength={100} value={form.sourceName} onChange={event => setForm({ ...form, sourceName: event.target.value })} placeholder="Nom officiel" className={inputClass} /></label>
            <label className="text-[10px] font-extrabold text-[#536b85]">Mode de diffusion<select value={form.integrationType} onChange={event => setForm({ ...form, integrationType: event.target.value as FormState['integrationType'] })} className={inputClass}><option value="external">Lien externe uniquement</option><option value="embed">Lecteur intégré autorisé</option></select></label>
          </div>
          <label className="block text-[10px] font-extrabold text-[#536b85]">Page officielle du diffuseur<input required type="url" value={form.pageUrl} onChange={event => setForm({ ...form, pageUrl: event.target.value })} placeholder="https://diffuseur.example/match" className={inputClass} /><span className={cx('mt-1 block font-medium', pageHost && !pageAllowed ? 'text-rose-700' : 'text-[#8b9caf]')}>{pageHost ? pageAllowed ? `Hôte approuvé : ${pageHost}` : 'Cet hôte HTTPS ne figure pas dans la liste approuvée.' : 'Lien sécurisé HTTPS requis.'}</span></label>
          {form.integrationType === 'embed' && <label className="block text-[10px] font-extrabold text-[#536b85]">URL officielle du lecteur intégré<input required type="url" value={form.embedUrl} onChange={event => setForm({ ...form, embedUrl: event.target.value })} placeholder="https://lecteur.diffuseur.example/embed/…" className={inputClass} /><span className={cx('mt-1 block font-medium', embedHost && !embedAllowed ? 'text-rose-700' : 'text-[#8b9caf]')}>{embedHost ? embedAllowed ? `Hôte approuvé : ${embedHost}` : 'Le lecteur doit être hébergé sur un hôte approuvé.' : 'Ne pas supposer que la page officielle est intégrable.'}</span></label>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[10px] font-extrabold text-[#536b85]">Début de disponibilité<input required type="datetime-local" value={form.startTime} onChange={event => setForm({ ...form, startTime: event.target.value })} className={inputClass} /></label>
            <label className="text-[10px] font-extrabold text-[#536b85]">Fin de disponibilité<input required type="datetime-local" value={form.endTime} onChange={event => setForm({ ...form, endTime: event.target.value })} className={inputClass} /></label>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[#e5edf6] p-3"><span><span className="block text-xs font-extrabold text-[#35516f]">Programmation active</span><span className="text-[10px] text-[#8799ad]">Désactivez le flux sans supprimer ses réglages.</span></span><input type="checkbox" checked={form.status === 'active'} onChange={event => setForm({ ...form, status: event.target.checked ? 'active' : 'disabled' })} className="h-5 w-5 accent-[#318363]" /></label>
          {previewAllowed ? <div className="rounded-xl border border-[#dce7f4] bg-[#f6f9fc] p-3"><div className="mb-2 flex items-center justify-between"><p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold text-[#526a85]"><CirclePlay size={14} /> Aperçu — domaine approuvé</p><a href={form.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[9px] font-extrabold text-[#3478bd]">Lien officiel <ArrowUpRight size={12} /></a></div><iframe title={`Aperçu du lecteur ${form.sourceName || 'du diffuseur'}`} src={form.embedUrl} className="aspect-video w-full rounded-lg border border-[#dce7f4] bg-[#0e2034]" referrerPolicy="no-referrer" allowFullScreen /></div> : form.integrationType === 'embed' && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[10px] leading-4 text-amber-900">L’aperçu s’affichera uniquement après approbation du domaine du lecteur. Le lien officiel restera affiché aux membres.</div>}
          {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800" role="alert">{formError}</p>}
           {saveBroadcast.isError && !formError && <Notice tone="error">{apiErrorMessage(saveBroadcast.error, 'L’enregistrement a échoué. Vérifiez les champs requis.')}</Notice>}
          <div className="flex flex-col-reverse gap-2 border-t border-[#edf2f7] pt-4 sm:flex-row sm:justify-between">
            {broadcastByFixture.has(selected.id) ? <button type="button" onClick={() => removeBroadcast(selected.id)} disabled={deleteBroadcast.isPending} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-rose-200 px-3 text-xs font-extrabold text-rose-700 disabled:opacity-50"><Trash2 size={14} />{deleteBroadcast.isPending ? 'Suppression…' : 'Supprimer la programmation'}</button> : <span />}
            <div className="flex gap-2"><button type="button" onClick={() => setSelected(null)} className="h-10 rounded-xl border border-[#dce7f4] px-4 text-xs font-extrabold text-[#627991]">Annuler</button><button type="submit" disabled={saveBroadcast.isPending || !pageAllowed || (form.integrationType === 'embed' && !embedAllowed)} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1469c8] px-4 text-xs font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"><Check size={14} />{saveBroadcast.isPending ? 'Enregistrement…' : form.status === 'active' ? 'Enregistrer la programmation' : 'Enregistrer désactivée'}</button></div>
          </div>
        </form>
      </section>
    </div>}
    {deleteBroadcast.isError && <div className="mt-4"><Notice tone="error">La suppression de la programmation a échoué. Réessayez.</Notice></div>}
    {deleteDomain.isError && <div className="mt-4"><Notice tone="error">Le retrait du domaine a échoué. Réessayez.</Notice></div>}
  </FootballShell>;
}
