import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetFootballFavoritesQueryKey, getGetFootballLeaguesQueryKey, getGetFootballMatchesQueryKey,
  useGetFootballFavorites, useGetFootballLeagues, useGetFootballMatches,
  useRemoveFootballFavorite, useSaveFootballFavorite, useUpdateFootballNotificationPreference,
} from '@workspace/api-client-react';
import type { GetFootballMatchesParams, FootballFavoriteInput } from '@workspace/api-client-react';
import { CalendarDays, ChevronDown, Filter, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { FootballShell, Freshness, MatchCard, Notice, SectionHeading, SkeletonRows, cx } from './_shared';

type View = GetFootballMatchesParams['view'];
const views: { id: View; label: string }[] = [
  { id: 'live', label: 'En direct' }, { id: 'today', label: "Aujourd'hui" },
  { id: 'yesterday', label: 'Hier' }, { id: 'tomorrow', label: 'Demain' }, { id: 'calendar', label: 'Calendrier' },
];
const today = () => new Date().toLocaleDateString('en-CA');

export default function FootballMatchesPage() {
  const client = useQueryClient();
  const [view, setView] = useState<View>('live');
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('all');
  const [leagueId, setLeagueId] = useState('all');
  const [status, setStatus] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const params: GetFootballMatchesParams = view === 'calendar' ? { view, date } : { view };
  const matchesQuery = useGetFootballMatches(params, { query: {
    queryKey: getGetFootballMatchesQueryKey(params),
    refetchInterval: view === 'live' ? 5_000 : view === 'today' ? 30_000 : false,
    refetchOnWindowFocus: view === 'live' || view === 'today',
  } });
  const matchLoadError = (matchesQuery.error as { data?: { error?: string }; message?: string } | null)?.data?.error
    ?? (matchesQuery.error as { message?: string } | null)?.message
    ?? 'Les rencontres ne sont pas disponibles pour le moment.';
  const leaguesQuery = useGetFootballLeagues({ query: { queryKey: getGetFootballLeaguesQueryKey() } });
  const favoritesQuery = useGetFootballFavorites({ query: { queryKey: getGetFootballFavoritesQueryKey() } });
  const saveFavorite = useSaveFootballFavorite();
  const removeFavorite = useRemoveFootballFavorite();
  const updateNotifications = useUpdateFootballNotificationPreference();
  const favorites = favoritesQuery.data?.favorites ?? [];
  const matches = matchesQuery.data?.data ?? [];
  const favoriteSet = useMemo(() => new Set(favorites.map(item => `${item.type}:${item.entityId}`)), [favorites]);
  const countries = useMemo(() => [...new Set(matches.map(match => match.league.country).filter((v): v is string => !!v))].sort(), [matches]);
  const visibleMatches = matches.filter(match => {
    const term = search.trim().toLowerCase();
    const searchMatches = !term || [match.home.name, match.away.name, match.league.name, match.league.country].some(value => value?.toLowerCase().includes(term));
    const countryMatches = country === 'all' || match.league.country === country;
    const leagueMatches = leagueId === 'all' || match.league.id === Number(leagueId);
    const statusMatches = status === 'all' || match.status.category === status;
    const favoriteMatches = !favoritesOnly || favoriteSet.has(`fixture:${match.id}`) || favoriteSet.has(`team:${match.home.id}`) || favoriteSet.has(`team:${match.away.id}`) || favoriteSet.has(`league:${match.league.id}`);
    const hidden = favoriteSet.has(`hidden_league:${match.league.id}`);
    return searchMatches && countryMatches && leagueMatches && statusMatches && favoriteMatches && !hidden;
  });
  const favoriteItem = (type: FootballFavoriteInput['type'], entityId: number, displayName: string, countryValue?: string | null) => {
    const present = favoriteSet.has(`${type}:${entityId}`);
    if (present) {
      removeFavorite.mutate({ type, entityId }, { onSuccess: () => client.invalidateQueries({ queryKey: getGetFootballFavoritesQueryKey() }) });
    } else {
      const data: FootballFavoriteInput = { type, entityId, displayName, ...(countryValue ? { country: countryValue } : {}) };
      saveFavorite.mutate({ data }, { onSuccess: () => client.invalidateQueries({ queryKey: getGetFootballFavoritesQueryKey() }) });
    }
  };
  const leagues = leaguesQuery.data?.data ?? [];
  const favoriteLeagues = favorites.filter(f => f.type === 'league');
  const favoriteTeams = favorites.filter(f => f.type === 'team');
  const hiddenLeagues = favorites.filter(f => f.type === 'hidden_league');
  const groupedMatches = visibleMatches.reduce((groups, match) => {
    let group = groups.get(match.league.id);
    if (!group) {
      group = { league: match.league, matches: [] };
      groups.set(match.league.id, group);
    }
    group.matches.push(match);
    return groups;
  }, new Map<number, { league: (typeof visibleMatches)[number]['league']; matches: (typeof visibleMatches)[number][] }>());

  return <FootballShell title="Le football, sans détour." subtitle="L’écran vérifie régulièrement le dernier état disponible. La fréquence des nouveaux scores dépend aussi du quota de l’API fournisseur.">
    <section className="-mt-1 rounded-2xl border border-[#dce7f4] bg-white p-3 shadow-[0_8px_30px_rgba(27,65,111,.05)] sm:p-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {views.map(item => <button key={item.id} type="button" onClick={() => setView(item.id)} className={cx('shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition', view === item.id ? 'bg-[#102849] text-white shadow-sm' : 'bg-[#f2f6fb] text-[#617792] hover:bg-[#e8f1fc]')}>
          {item.id === 'live' && <span className={cx('mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle', view === 'live' ? 'bg-[#66b5ff]' : 'bg-[#4a91dc]')} />}{item.label}
        </button>)}
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[minmax(220px,1fr)_auto_auto]">
        <label className="flex h-11 min-w-0 items-center gap-2.5 rounded-xl border border-[#e2eaf4] bg-[#f8fafd] px-3.5 focus-within:border-[#6ba8ec]">
          <Search size={17} className="shrink-0 text-[#8297b0]" />
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Équipe, compétition…" className="w-full bg-transparent text-sm font-semibold text-[#173454] outline-none placeholder:text-[#9cabbc]" />
          {search && <button type="button" aria-label="Effacer la recherche" onClick={() => setSearch('')}><X size={15} className="text-[#91a2b7]" /></button>}
        </label>
        {view === 'calendar' && <label className="flex h-11 items-center gap-2 rounded-xl border border-[#e2eaf4] bg-[#f8fafd] px-3 text-xs font-bold text-[#506985]"><CalendarDays size={15} className="text-[#317ed4]" /><input aria-label="Date" type="date" value={date} onChange={e => setDate(e.target.value)} className="w-[120px] bg-transparent text-xs font-bold outline-none" /></label>}
        <button type="button" onClick={() => setFiltersOpen(v => !v)} className={cx('flex h-11 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-extrabold', filtersOpen ? 'border-[#a8c9ee] bg-[#edf5ff] text-[#176dca]' : 'border-[#e2eaf4] bg-white text-[#536c88]')}>
          <SlidersHorizontal size={15} /> <span className="hidden sm:inline">Filtres</span><ChevronDown size={13} />
        </button>
      </div>
      {filtersOpen && <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#edf2f8] pt-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex h-10 items-center gap-2 rounded-xl bg-[#f5f8fc] px-3 text-xs font-bold text-[#71849c]"><Filter size={14} /><span className="shrink-0">Pays</span><select value={country} onChange={e => setCountry(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs font-bold text-[#284563] outline-none"><option value="all">Tous les pays</option>{countries.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="flex h-10 items-center gap-2 rounded-xl bg-[#f5f8fc] px-3 text-xs font-bold text-[#71849c]"><span className="shrink-0">Compétition</span><select value={leagueId} onChange={e => setLeagueId(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs font-bold text-[#284563] outline-none"><option value="all">Toutes</option>{leagues.map(league => <option key={league.id} value={league.id}>{league.name}</option>)}</select></label>
        <label className="flex h-10 items-center gap-2 rounded-xl bg-[#f5f8fc] px-3 text-xs font-bold text-[#71849c]"><span className="shrink-0">Statut</span><select value={status} onChange={e => setStatus(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs font-bold text-[#284563] outline-none"><option value="all">Tous les statuts</option><option value="live">En direct</option><option value="halftime">Mi-temps</option><option value="upcoming">À venir</option><option value="finished">Terminé</option><option value="delayed">Reporté</option><option value="cancelled">Annulé</option></select></label>
        <button type="button" onClick={() => setFavoritesOnly(value => !value)} className={cx('flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-xs font-extrabold', favoritesOnly ? 'bg-[#e6f1ff] text-[#176dca]' : 'bg-[#f5f8fc] text-[#617792]')}><Star size={14} fill={favoritesOnly ? 'currentColor' : 'none'} /> Favoris uniquement</button>
      </div>}
    </section>

    <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
      <section className="min-w-0">
        <SectionHeading title={view === 'live' ? 'En direct' : view === 'today' ? "Aujourd'hui" : view === 'yesterday' ? 'Hier' : view === 'tomorrow' ? 'Demain' : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} detail={`${visibleMatches.length} rencontre${visibleMatches.length === 1 ? '' : 's'}`} right={<Freshness updatedAt={matchesQuery.data?.updatedAt} stale={matchesQuery.data?.isStale} />} />
        {matchesQuery.isLoading ? <SkeletonRows /> : matchesQuery.isError ? <div className="space-y-3"><Notice tone="error">{matchLoadError}</Notice><button type="button" onClick={() => matchesQuery.refetch()} className="rounded-xl bg-[#112b4d] px-4 py-2.5 text-xs font-bold text-white">Réessayer</button></div> : matchesQuery.data?.isStale ? <div className="mb-3"><Notice tone="warning">Affichage du dernier instantané disponible. Les informations peuvent ne pas être à jour.</Notice></div> : null}
        {!matchesQuery.isLoading && !matchesQuery.isError && <div className="space-y-5">
          {[...groupedMatches.values()].map(group => <section key={group.league.id} className="space-y-2.5">
            <div className="flex items-center gap-2 border-b border-[#dce7f4] px-1 pb-2">
              {group.league.flag && <img src={group.league.flag} alt="" className="h-3.5 w-5 rounded-sm object-cover" />}
              {group.league.logo && <img src={group.league.logo} alt="" className="h-5 w-5 object-contain" />}
              <h3 className="min-w-0 flex-1 truncate text-xs font-extrabold text-[#3e5b7c]">{group.league.name}</h3>
              <span className="text-[10px] font-semibold text-[#8a9bb0]">{group.matches.length} match{group.matches.length === 1 ? '' : 's'}</span>
            </div>
            {group.matches.map(match => <MatchCard key={match.id} match={match} updatedAt={matchesQuery.data?.updatedAt} showCompetition={false} favorite={favoriteSet.has(`fixture:${match.id}`)} onFavorite={() => favoriteItem('fixture', match.id, `${match.home.name} – ${match.away.name}`, match.league.country)} />)}
          </section>)}
          {visibleMatches.length === 0 && <div className="rounded-2xl border border-dashed border-[#cddbeb] bg-white px-5 py-11 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-[#edf5ff] text-[#4288d2]"><CalendarDays size={19} /></div>
            <h3 className="mt-3 text-sm font-extrabold text-[#294666]">{matches.length ? 'Aucune rencontre avec ces filtres' : view === 'live' ? 'Aucun match en cours' : 'Aucune rencontre disponible'}</h3>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-[#8293a8]">{matches.length ? 'Modifiez le pays, le statut ou la recherche.' : view === 'live' ? 'Les matchs apparaîtront ici dès leur coup d’envoi.' : 'Aucun match n’a été fourni pour cette période.'}</p>
            {matches.length > 0 && <button type="button" onClick={() => { setSearch(''); setCountry('all'); setLeagueId('all'); setStatus('all'); setFavoritesOnly(false); }} className="mt-3 text-xs font-extrabold text-[#2879d1]">Effacer les filtres</button>}
          </div>}
        </div>}
      </section>

      <aside className="space-y-4">
        {favoritesQuery.isError && <Notice tone="warning">Les favoris ne sont pas disponibles. Vous pouvez consulter les rencontres normalement.</Notice>}
        <section className="rounded-2xl border border-[#dce7f4] bg-white p-4">
          <SectionHeading title="Vos repères" detail="Compétitions et équipes suivies" />
          {favoritesQuery.isLoading || leaguesQuery.isLoading ? <div className="space-y-2"><div className="h-9 animate-pulse rounded-xl bg-[#eef3fa]" /><div className="h-9 animate-pulse rounded-xl bg-[#eef3fa]" /></div> : favoritesQuery.isError || leaguesQuery.isError ? <Notice tone="error">Vos favoris ne sont pas disponibles.</Notice> :
            <div className="space-y-3">
              <div><p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[.13em] text-[#8a9bb0]">Compétitions favorites</p>
                <div className="flex flex-wrap gap-1.5">
                  {favoriteLeagues.map(f => <button key={f.id} type="button" onClick={() => favoriteItem('league', f.entityId, f.displayName, f.country)} className="rounded-full bg-[#eaf3ff] px-2.5 py-1.5 text-[10px] font-bold text-[#276bb3]">{f.displayName} ×</button>)}
                  {favoriteLeagues.length === 0 && <span className="text-[11px] text-[#9aa9ba]">Aucune pour le moment</span>}
                </div>
              </div>
              <div><p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[.13em] text-[#8a9bb0]">Équipes favorites</p>
                <div className="flex flex-wrap gap-1.5">
                  {favoriteTeams.map(f => <button key={f.id} type="button" onClick={() => favoriteItem('team', f.entityId, f.displayName, f.country)} className="rounded-full bg-[#eff7f4] px-2.5 py-1.5 text-[10px] font-bold text-[#317258]">{f.displayName} ×</button>)}
                  {favoriteTeams.length === 0 && <span className="text-[11px] text-[#9aa9ba]">Ajoutez une équipe depuis un match</span>}
                </div>
              </div>
            </div>}
        </section>
        <section className="rounded-2xl border border-[#dce7f4] bg-white p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <SectionHeading title="Alertes de match" detail="Coup d’envoi, buts, mi-temps, cartons rouges et fin de match" />
              <p className="text-[10px] leading-4 text-[#8596aa]">Les alertes apparaissent dans votre espace notifications. Le push nécessite l’autorisation de l’appareil et la configuration VAPID du serveur.</p>
            </div>
            <input
              type="checkbox"
              aria-label="Activer les notifications de football"
              checked={favoritesQuery.data?.notificationsEnabled ?? false}
              disabled={favoritesQuery.isLoading || updateNotifications.isPending}
              onChange={event => updateNotifications.mutate(
                { data: { enabled: event.target.checked } },
                { onSuccess: () => client.invalidateQueries({ queryKey: getGetFootballFavoritesQueryKey() }) },
              )}
              className="mt-1 h-5 w-5 shrink-0 accent-[#287ed7]"
            />
          </div>
          {updateNotifications.isError && <div className="mt-3"><Notice tone="error">Impossible d’enregistrer cette préférence. Réessayez.</Notice></div>}
        </section>
        <section className="rounded-2xl border border-[#dce7f4] bg-white p-4">
          <SectionHeading title="Compétitions" detail="Suivre ou masquer une ligue" />
          {leaguesQuery.isLoading ? <div className="space-y-2">{[0, 1, 2].map(i => <div key={i} className="h-10 animate-pulse rounded-xl bg-[#eef3fa]" />)}</div> : leaguesQuery.isError ? <Notice tone="error">Impossible de charger les compétitions.</Notice> :
            <div className="max-h-[370px] space-y-1 overflow-y-auto pr-1">
              {leagues.slice(0, 60).map(league => {
                const followed = favoriteSet.has(`league:${league.id}`);
                const hidden = favoriteSet.has(`hidden_league:${league.id}`);
                return <div key={league.id} className={cx('flex items-center gap-2 rounded-xl px-2 py-2', hidden && 'bg-[#f4f6f9] opacity-60')}>
                  {league.logo ? <img src={league.logo} alt="" className="h-6 w-6 shrink-0 object-contain" /> : <span className="h-6 w-6 shrink-0 rounded-full bg-[#edf3fb]" />}
                  <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-[#3b5675]">{league.name}</p><p className="truncate text-[9px] text-[#91a1b5]">{league.country || 'Compétition'}</p></div>
                  <button type="button" title={followed ? 'Ne plus suivre' : 'Suivre la compétition'} onClick={() => favoriteItem('league', league.id, league.name, league.country)} className="grid h-7 w-7 place-items-center rounded-lg text-[#a2b0c1] hover:bg-[#fff7e5] hover:text-[#dfa713]"><Star size={14} fill={followed ? 'currentColor' : 'none'} className={followed ? 'text-[#dfa713]' : ''} /></button>
                  <button type="button" title={hidden ? 'Afficher la compétition' : 'Masquer la compétition'} onClick={() => favoriteItem('hidden_league', league.id, league.name, league.country)} className={cx('rounded-lg px-2 py-1 text-[9px] font-bold', hidden ? 'bg-[#e3eaf3] text-[#536985]' : 'text-[#91a1b4] hover:bg-[#f1f5fa]')}>{hidden ? 'Masquée' : 'Masquer'}</button>
                </div>;
              })}
              {leagues.length === 0 && <p className="py-4 text-center text-xs text-[#8798ad]">Aucune compétition disponible.</p>}
            </div>}
          {hiddenLeagues.length > 0 && <p className="mt-3 border-t border-[#edf2f8] pt-2 text-[10px] text-[#8596aa]">{hiddenLeagues.length} compétition{hiddenLeagues.length > 1 ? 's' : ''} masquée{hiddenLeagues.length > 1 ? 's' : ''} · retrouvez-les ici pour les réafficher.</p>}
        </section>
      </aside>
    </div>
  </FootballShell>;
}
