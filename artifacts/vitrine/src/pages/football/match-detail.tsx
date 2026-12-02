import { useState } from 'react';
import { useParams } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetFootballFavoritesQueryKey, getGetFootballEventsQueryKey, getGetFootballLineupsQueryKey,
  getGetFootballMatchQueryKey, getGetFootballStandingsQueryKey, getGetFootballStatisticsQueryKey,
  getGetFootballMatchBroadcastQueryKey, useGetFootballMatchBroadcast,
  useGetFootballEvents, useGetFootballFavorites, useGetFootballLineups, useGetFootballMatch,
  useGetFootballStandings, useGetFootballStatistics, useRemoveFootballFavorite, useSaveFootballFavorite,
} from '@workspace/api-client-react';
import type { GetFootballStandingsParams } from '@workspace/api-client-react';
import { ArrowLeft, CalendarDays, MapPin, ShieldCheck, Star, UserRound, Tv2, ExternalLink } from 'lucide-react';
import { Link } from 'wouter';
import { FootballShell, Freshness, Notice, SectionHeading, SkeletonRows, TeamMark, cx, getLiveElapsedMinute, isFootballDataOld } from './_shared';

type Tab = 'overview' | 'events' | 'statistics' | 'lineups' | 'standings';
const tabs: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Aperçu' }, { id: 'events', label: 'Événements' },
  { id: 'statistics', label: 'Statistiques' }, { id: 'lineups', label: 'Compositions' }, { id: 'standings', label: 'Classement' },
];
const dateTime = (value?: string | null) => value ? new Date(value).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'Date non disponible';

export default function MatchDetailPage() {
  const { fixtureId: rawId } = useParams<{ fixtureId: string }>();
  const fixtureId = Number(rawId);
  const validId = Number.isInteger(fixtureId) && fixtureId > 0;
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('overview');
  const matchQuery = useGetFootballMatch(fixtureId, { query: {
    queryKey: getGetFootballMatchQueryKey(fixtureId), enabled: validId,
    refetchInterval: query => ['live', 'halftime'].includes(query.state.data?.data?.status.category ?? '') ? 15_000 : false,
    refetchOnWindowFocus: true,
  } });
  const broadcastQuery = useGetFootballMatchBroadcast(fixtureId, { query: {
    queryKey: getGetFootballMatchBroadcastQueryKey(fixtureId), enabled: validId,
  } });
  const activeMatch = ['live', 'halftime'].includes(matchQuery.data?.data?.status.category ?? '');
  const eventsQuery = useGetFootballEvents(fixtureId, { query: {
    queryKey: getGetFootballEventsQueryKey(fixtureId),
    enabled: validId && Boolean(matchQuery.data?.data) &&
      !['upcoming', 'cancelled'].includes(matchQuery.data?.data.status.category ?? '') &&
      tab === 'events',
    refetchInterval: activeMatch && tab === 'events' ? 15_000 : false,
  } });
  const statisticsQuery = useGetFootballStatistics(fixtureId, { query: {
    queryKey: getGetFootballStatisticsQueryKey(fixtureId), enabled: validId && tab === 'statistics',
    refetchInterval: activeMatch && tab === 'statistics' ? 15_000 : false,
  } });
  const lineupsQuery = useGetFootballLineups(fixtureId, { query: {
    queryKey: getGetFootballLineupsQueryKey(fixtureId), enabled: validId && tab === 'lineups',
  } });
  const match = matchQuery.data?.data;
  const broadcast = broadcastQuery.data?.broadcast ?? null;
  const broadcastEligible = !['finished', 'cancelled'].includes(match?.status.category ?? '');
  const safeEmbedUrl = (() => {
    if (!broadcast?.embedUrl || broadcast.integrationType !== 'embed') return null;
    try {
      const url = new URL(broadcast.embedUrl);
      return url.protocol === 'https:' ? url.toString() : null;
    } catch { return null; }
  })();
  const matchStatusOld = activeMatch && isFootballDataOld(matchQuery.data?.updatedAt);
  const elapsedMinute = getLiveElapsedMinute(match?.status.elapsed, matchQuery.data?.updatedAt, match?.status.category === 'live');
  const tableParams: GetFootballStandingsParams = { leagueId: match?.league.id ?? 1, season: match?.league.season ?? new Date().getFullYear() };
  const standingsQuery = useGetFootballStandings(tableParams, { query: {
    queryKey: getGetFootballStandingsQueryKey(tableParams),
    enabled: validId && tab === 'standings' && !!match?.league.id && !!match?.league.season,
  } });
  const favoritesQuery = useGetFootballFavorites({ query: { queryKey: getGetFootballFavoritesQueryKey(), enabled: validId } });
  const saveFavorite = useSaveFootballFavorite();
  const removeFavorite = useRemoveFootballFavorite();
  const favorite = favoritesQuery.data?.favorites.some(item => item.type === 'fixture' && item.entityId === fixtureId) ?? false;
  const events = eventsQuery.data?.data ?? [];
  const stats = statisticsQuery.data?.data ?? [];
  const lineups = lineupsQuery.data?.data ?? [];
  const standings = standingsQuery.data?.data ?? [];
  const followedTeamIds = new Set(
    (favoritesQuery.data?.favorites ?? []).filter(item => item.type === 'team').map(item => item.entityId),
  );
  const favoriteToggle = () => {
    if (!match) return;
    const onSuccess = () => client.invalidateQueries({ queryKey: getGetFootballFavoritesQueryKey() });
    if (favorite) removeFavorite.mutate({ type: 'fixture', entityId: fixtureId }, { onSuccess });
    else saveFavorite.mutate({ data: { type: 'fixture', entityId: fixtureId, displayName: `${match.home.name} – ${match.away.name}`, ...(match.league.country ? { country: match.league.country } : {}) } }, { onSuccess });
  };
  const toggleTeamFavorite = (team: { id: number; name: string }) => {
    const onSuccess = () => client.invalidateQueries({ queryKey: getGetFootballFavoritesQueryKey() });
    if (followedTeamIds.has(team.id)) {
      removeFavorite.mutate({ type: 'team', entityId: team.id }, { onSuccess });
    } else {
      saveFavorite.mutate({ data: {
        type: 'team',
        entityId: team.id,
        displayName: team.name,
        ...(match?.league.country ? { country: match.league.country } : {}),
      } }, { onSuccess });
    }
  };
  const overallLoading = matchQuery.isLoading;
  const currentTabStale = tab === 'events' ? eventsQuery.data?.isStale : tab === 'statistics' ? statisticsQuery.data?.isStale : tab === 'lineups' ? lineupsQuery.data?.isStale : tab === 'standings' ? standingsQuery.data?.isStale : matchQuery.data?.isStale;
  const currentUpdatedAt = tab === 'events' ? eventsQuery.data?.updatedAt : tab === 'statistics' ? statisticsQuery.data?.updatedAt : tab === 'lineups' ? lineupsQuery.data?.updatedAt : tab === 'standings' ? standingsQuery.data?.updatedAt : matchQuery.data?.updatedAt;

  return <FootballShell eyebrow="CENTRE DU MATCH" title={match ? `${match.home.name} contre ${match.away.name}` : 'Détails de la rencontre'} subtitle={match ? `${match.league.name}${match.league.country ? ` · ${match.league.country}` : ''}` : 'Aperçu, événements et données disponibles du match.'}>
    <div className="mb-4 flex items-center justify-between">
      <Link href="/matches" className="inline-flex items-center gap-2 rounded-xl border border-[#dce7f4] bg-white px-3 py-2 text-xs font-extrabold text-[#4f6884] no-underline"><ArrowLeft size={15} /> Tous les matchs</Link>
      {match && <button type="button" onClick={favoriteToggle} aria-label={favorite ? 'Retirer des matchs favoris' : 'Ajouter aux matchs favoris'} className={cx('grid h-10 w-10 place-items-center rounded-xl border bg-white', favorite ? 'border-amber-200 text-[#dda516]' : 'border-[#dce7f4] text-[#96a7ba]')}><Star size={17} fill={favorite ? 'currentColor' : 'none'} /></button>}
    </div>
    {overallLoading ? <SkeletonRows count={2} /> : matchQuery.isError ? <Notice tone="error">Les informations de cette rencontre ne sont pas disponibles. <button onClick={() => matchQuery.refetch()} className="ml-2 underline">Réessayer</button></Notice> : !match ? <Notice>Cette rencontre est introuvable ou n’est pas disponible.</Notice> : <>
      {(matchQuery.data?.isStale || matchStatusOld) && <div className="mb-3"><Notice tone="warning">{matchStatusOld ? 'La dernière donnée date de plus de 2 minutes. Le score affiché est le dernier connu et le statut final attend la confirmation du fournisseur.' : 'Informations issues du cache. Le fournisseur n’a pas confirmé de mise à jour récente.'}</Notice></div>}
      <section className="overflow-hidden rounded-3xl border border-[#dce7f4] bg-white shadow-[0_10px_32px_rgba(27,65,111,.06)]">
        <div className="flex items-center justify-between gap-3 border-b border-[#eef2f7] px-4 py-3 sm:px-7">
          <div className="flex min-w-0 items-center gap-2">{match.league.logo && <img src={match.league.logo} alt="" className="h-6 w-6 object-contain" />}
            <div className="min-w-0"><p className="truncate text-xs font-extrabold text-[#355273]">{match.league.name}</p><p className="truncate text-[10px] text-[#91a1b5]">{match.league.round || match.league.season || match.league.country}</p></div>
          </div><Freshness updatedAt={matchQuery.data?.updatedAt} stale={matchQuery.data?.isStale} />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-7 sm:px-10 sm:py-9">
          <div className="flex flex-col items-center gap-2 text-center">
            <TeamMark src={match.home.logo} name={match.home.name} size="lg" />
            <p className="max-w-[140px] text-sm font-extrabold leading-5 text-[#1b3859] sm:text-base">{match.home.name}</p>
          </div>
          <div className="min-w-[95px] text-center">
            {match.goals.home !== null && match.goals.away !== null ? <p className="text-3xl font-black tabular-nums tracking-[-.06em] text-[#132e50] sm:text-4xl">{match.goals.home}<span className="px-2 text-[#b3c1d0]">:</span>{match.goals.away}</p> : <p className="text-lg font-bold text-[#8193a9]">VS</p>}
            <span className={cx('mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-extrabold', matchStatusOld ? 'bg-amber-50 text-amber-800' : ['live', 'halftime'].includes(match.status.category) ? 'bg-[#e7f2ff] text-[#1977dc]' : 'bg-[#f0f4f8] text-[#6f839b]')}>{matchStatusOld ? 'Statut à confirmer' : match.status.category === 'live' && elapsedMinute !== null ? `${elapsedMinute}' · ${match.status.label}` : match.status.label}</span>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <TeamMark src={match.away.logo} name={match.away.name} size="lg" />
            <p className="max-w-[140px] text-sm font-extrabold leading-5 text-[#1b3859] sm:text-base">{match.away.name}</p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2 border-t border-[#eef2f7] bg-[#fbfcfe] px-3 py-3">
          {[match.home, match.away].map(team => {
            const followed = followedTeamIds.has(team.id);
            return <button key={team.id} type="button" disabled={team.id <= 0 || saveFavorite.isPending || removeFavorite.isPending} onClick={() => toggleTeamFavorite(team)} className={cx('inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[10px] font-extrabold disabled:cursor-not-allowed disabled:opacity-50', followed ? 'border-amber-200 bg-amber-50 text-[#b07a0a]' : 'border-[#e1eaf4] bg-white text-[#627893]')}>
              <Star size={13} fill={followed ? 'currentColor' : 'none'} />{followed ? 'Équipe suivie' : `Suivre ${team.name}`}
            </button>;
          })}
        </div>
        <div className="grid grid-cols-1 gap-2 border-t border-[#eef2f7] bg-[#f9fbfd] px-4 py-3 text-[11px] font-semibold text-[#71859d] sm:grid-cols-3 sm:px-7">
          <span className="flex items-center gap-2"><CalendarDays size={14} className="text-[#4e8fd4]" />{dateTime(match.date)}</span>
          <span className="flex items-center gap-2"><MapPin size={14} className="text-[#4e8fd4]" />{[match.venue, match.city].filter(Boolean).join(' · ') || 'Lieu non communiqué'}</span>
          <span className="flex items-center gap-2"><UserRound size={14} className="text-[#4e8fd4]" />{match.referee || 'Arbitre non communiqué'}</span>
        </div>
      </section>
      {broadcastEligible && broadcastQuery.isLoading && <div className="mt-4 animate-pulse rounded-2xl border border-[#dce7f4] bg-white p-4" role="status" aria-label="Vérification de la diffusion"><div className="h-3 w-36 rounded bg-[#e8eff7]" /><div className="mt-3 h-7 w-52 rounded bg-[#eef3f9]" /></div>}
      {broadcastEligible && broadcast && <section className="mt-4 overflow-hidden rounded-2xl border border-[#dce7f4] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf2f7] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#e8f3ff] text-[#317ed4]"><Tv2 size={17} /></span><div><p className="text-[9px] font-extrabold uppercase tracking-[.14em] text-[#8194aa]">Diffusion autorisée</p><h2 className="text-sm font-extrabold text-[#294766]">{broadcast.sourceName}</h2></div></div>
          <a href={broadcast.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-[#dce7f4] bg-white px-3 py-2 text-[10px] font-extrabold text-[#3478bd] no-underline">Page officielle <ExternalLink size={13} /></a>
        </div>
        {broadcast.integrationType === 'embed' && safeEmbedUrl ? <div className="bg-[#10243a] p-2 sm:p-3">
          <iframe title={`Diffusion officielle : ${broadcast.sourceName}`} src={safeEmbedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen className="aspect-video w-full rounded-xl border-0 bg-[#10243a]" />
          <p className="px-1 pt-2 text-[10px] leading-4 text-blue-100/70">Si le lecteur ne s’affiche pas, ouvrez la page officielle du diffuseur.</p>
        </div> : <div className="px-4 py-4 sm:px-5"><a href={broadcast.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1469c8] px-4 text-xs font-extrabold text-white no-underline">Regarder chez {broadcast.sourceName} <ExternalLink size={14} /></a><p className="mt-2 text-[10px] leading-4 text-[#8294a8]">La diffusion s’ouvre sur le site officiel du diffuseur.</p></div>}
      </section>}
      {broadcastQuery.isError && <div className="mt-4"><Notice tone="warning">La disponibilité de la diffusion n’a pas pu être vérifiée.</Notice></div>}
      <div className="mt-4 flex gap-1 overflow-x-auto rounded-2xl border border-[#dce7f4] bg-white p-1.5 [scrollbar-width:none]">
        {tabs.map(item => <button key={item.id} type="button" onClick={() => setTab(item.id)} className={cx('shrink-0 rounded-xl px-3 py-2.5 text-[11px] font-extrabold transition sm:flex-1 sm:px-2', tab === item.id ? 'bg-[#102849] text-white' : 'text-[#6e829a] hover:bg-[#f1f6fc]')}>{item.label}</button>)}
      </div>
      <section className="mt-4 rounded-2xl border border-[#dce7f4] bg-white p-4 sm:p-5">
        <SectionHeading title={tabs.find(item => item.id === tab)?.label ?? 'Aperçu'} right={<Freshness updatedAt={currentUpdatedAt} stale={currentTabStale} />} />
        {tab === 'overview' && <div className="rounded-xl bg-[#f7f9fc] px-4 py-7 text-center">
          <p className="text-sm font-bold text-[#506985]">Le fil des événements est disponible</p>
          <p className="mt-1 text-xs text-[#91a0b2]">Ouvre l’onglet Événements pour le charger sans ralentir l’actualisation des scores.</p>
        </div>}
        {tab === 'events' && <>
          {!['upcoming', 'cancelled'].includes(match.status.category) ? <>
          {eventsQuery.isLoading ? <SkeletonRows count={2} /> : eventsQuery.isError ? <Notice tone="error">Les événements ne sont pas disponibles pour cette rencontre.</Notice> : events.length === 0 ? <div className="rounded-xl bg-[#f7f9fc] px-4 py-7 text-center"><p className="text-sm font-bold text-[#506985]">Aucun événement disponible</p><p className="mt-1 text-xs text-[#91a0b2]">Les événements n’ont pas été fournis pour ce match.</p></div> :
            <div className="divide-y divide-[#edf2f7]">
              {events.map((event, index) => <div key={event.id || index} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
                <span className="w-12 shrink-0 pt-0.5 text-right text-xs font-extrabold tabular-nums text-[#4382c2]">{event.elapsed !== null ? `${event.elapsed}${event.extra ? `+${event.extra}` : ''}′` : '—'}</span>
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#4a91df]" />
                <div className="min-w-0 flex-1"><p className="text-xs font-extrabold text-[#36516f]">{[event.type, event.detail].filter(Boolean).join(' · ') || 'Événement'}</p><p className="mt-0.5 text-[11px] text-[#7f91a7]">{[event.player.name, event.assist.name ? `Passe : ${event.assist.name}` : null, event.team.name].filter(Boolean).join(' · ') || 'Détail non fourni'}</p>{event.comments && <p className="mt-1 text-[11px] text-[#8797aa]">{event.comments}</p>}</div>
              </div>)}
            </div>}
          </> : <Notice>Les événements seront disponibles après le coup d’envoi.</Notice>}
        </>}
        {tab === 'statistics' && (statisticsQuery.isLoading ? <SkeletonRows count={3} /> : statisticsQuery.isError ? <Notice tone="error">Les statistiques ne sont pas disponibles pour cette rencontre.</Notice> : stats.length === 0 ? <Notice>Les statistiques ne sont pas fournies pour ce match.</Notice> :
          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_1.3fr_1fr] gap-3 border-b border-[#edf2f7] pb-2 text-[10px] font-extrabold uppercase tracking-wide text-[#8092a7]"><span className="truncate text-left">{match.home.name}</span><span className="text-center">Statistique</span><span className="truncate text-right">{match.away.name}</span></div>
            {stats.map((stat, index) => <div key={`${stat.type}-${index}`}>
              <div className="grid grid-cols-[1fr_1.3fr_1fr] items-center gap-3 text-xs font-bold text-[#48617d]"><span className="text-left tabular-nums">{stat.home ?? '—'}</span><span className="text-center text-[10px] font-bold text-[#7589a1]">{stat.type}</span><span className="text-right tabular-nums">{stat.away ?? '—'}</span></div>
            </div>)}
          </div>)}
        {tab === 'lineups' && (lineupsQuery.isLoading ? <SkeletonRows count={2} /> : lineupsQuery.isError ? <Notice tone="error">Les compositions ne sont pas disponibles pour cette rencontre.</Notice> : lineups.length === 0 ? <Notice>Les compositions officielles ne sont pas fournies pour ce match.</Notice> :
          <div className="grid gap-3 md:grid-cols-2">{lineups.map((lineup, index) => <div key={`${lineup.team.id}-${index}`} className="rounded-xl border border-[#e5edf6] p-3.5">
            <div className="flex items-center gap-2 border-b border-[#edf2f7] pb-3">{lineup.team.logo && <img src={lineup.team.logo} alt="" className="h-7 w-7 object-contain" />}<div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-[#294766]">{lineup.team.name || 'Équipe'}</p><p className="text-[10px] text-[#8294a9]">{lineup.formation || 'Formation non fournie'}{lineup.coach.name ? ` · ${lineup.coach.name}` : ''}</p></div><ShieldCheck size={16} className="text-[#4184ca]" /></div>
            <p className="mb-2 mt-3 text-[9px] font-extrabold uppercase tracking-[.14em] text-[#8b9caf]">Titulaires</p>
            {lineup.startXI.length ? <div className="space-y-1">{lineup.startXI.map((player, i) => <div key={`${player.id}-${i}`} className="flex items-center gap-2 text-[11px]"><span className="w-5 text-right font-bold tabular-nums text-[#4784c2]">{player.number ?? '—'}</span><span className="truncate font-semibold text-[#455e7a]">{player.name}</span><span className="ml-auto text-[9px] text-[#94a3b5]">{player.position || ''}</span></div>)}</div> : <p className="text-[11px] text-[#8c9bad]">Aucun titulaire fourni.</p>}
            {lineup.substitutes.length > 0 && <><p className="mb-2 mt-4 text-[9px] font-extrabold uppercase tracking-[.14em] text-[#8b9caf]">Remplaçants</p><div className="space-y-1">{lineup.substitutes.map((player, i) => <div key={`${player.id}-${i}`} className="flex items-center gap-2 text-[11px]"><span className="w-5 text-right font-bold tabular-nums text-[#8799ae]">{player.number ?? '—'}</span><span className="truncate font-semibold text-[#657991]">{player.name}</span><span className="ml-auto text-[9px] text-[#94a3b5]">{player.position || ''}</span></div>)}</div></>}
          </div>)}</div>)}
        {tab === 'standings' && (match.league.season === null ? <Notice>La saison de cette compétition n’est pas renseignée.</Notice> : standingsQuery.isLoading ? <SkeletonRows count={4} /> : standingsQuery.isError ? <Notice tone="error">Le classement de cette compétition n’est pas disponible.</Notice> : standings.length === 0 ? <Notice>Aucun classement fourni pour cette compétition.</Notice> :
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse text-left text-xs">
            <thead><tr className="border-b border-[#e8eef5] text-[9px] font-extrabold uppercase tracking-wide text-[#8294aa]"><th className="px-2 py-2">#</th><th className="px-2 py-2">Équipe</th><th className="px-2 py-2 text-center">MJ</th><th className="px-2 py-2 text-center">V</th><th className="px-2 py-2 text-center">N</th><th className="px-2 py-2 text-center">D</th><th className="px-2 py-2 text-center">Diff.</th><th className="px-2 py-2 text-right">Pts</th></tr></thead>
            <tbody>{standings.map((row, index) => <tr key={`${row.team.id}-${index}`} className="border-b border-[#f0f3f7] last:border-0"><td className="px-2 py-2.5 font-extrabold text-[#7589a0]">{row.rank ?? '—'}</td><td className="px-2 py-2.5"><div className="flex items-center gap-2">{row.team.logo && <img src={row.team.logo} alt="" className="h-5 w-5 object-contain" />}<span className="max-w-[230px] truncate font-bold text-[#385471]">{row.team.name}</span></div></td><td className="px-2 py-2.5 text-center text-[#6f839b]">{row.played ?? '—'}</td><td className="px-2 py-2.5 text-center text-[#6f839b]">{row.win ?? '—'}</td><td className="px-2 py-2.5 text-center text-[#6f839b]">{row.draw ?? '—'}</td><td className="px-2 py-2.5 text-center text-[#6f839b]">{row.lose ?? '—'}</td><td className="px-2 py-2.5 text-center text-[#6f839b]">{row.goalsDiff ?? '—'}</td><td className="px-2 py-2.5 text-right font-extrabold text-[#214b7d]">{row.points ?? '—'}</td></tr>)}</tbody>
          </table></div>)}
      </section>
    </>}
  </FootballShell>;
}
