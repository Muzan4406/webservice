import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { Activity, CalendarDays, ChevronRight, Clock3, Star } from 'lucide-react';
import type { FootballMatch } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';

export const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

export function FootballShell({ children, eyebrow = 'MUZAN SERVICE', title, subtitle, showBottomNav = true }: {
  children: ReactNode; eyebrow?: string; title: string; subtitle?: string; showBottomNav?: boolean;
}) {
  return <div className="min-h-[100dvh] bg-[#f2f6fc] text-[#14294a]">
    <header className="relative overflow-hidden bg-[#091b38] px-4 pb-8 pt-5 text-white sm:px-7 sm:pb-10">
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border-[1px] border-[#4ea3ff]/20" />
      <div className="pointer-events-none absolute -right-4 -top-8 h-52 w-52 rounded-full border-[1px] border-[#4ea3ff]/15" />
      <div className="relative mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5 text-white no-underline">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#1976ec] shadow-[0_8px_22px_rgba(25,118,236,.28)]"><Activity size={19} /></span>
            <span className="text-[13px] font-extrabold tracking-[.14em]">MUZAN<span className="text-[#78b8ff]">·</span></span>
          </Link>
          <span className="rounded-full border border-white/10 bg-white/[.06] px-3 py-1.5 text-[10px] font-bold tracking-[.15em] text-blue-100/75">{eyebrow}</span>
        </div>
        <div className="mt-7 max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#69adff]">Football / Match centre</p>
          <h1 className="mt-2 text-[clamp(1.8rem,5vw,2.75rem)] font-extrabold leading-[1.08] tracking-[-.045em]">{title}</h1>
          {subtitle && <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100/65">{subtitle}</p>}
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-7 sm:pt-6 md:pb-10">{children}</main>
    {showBottomNav && <BottomNav />}
  </div>;
}

export function Notice({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'error' | 'warning' }) {
  const style = tone === 'error' ? 'border-rose-200 bg-rose-50 text-rose-800' : tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-[#dce7f5] bg-white text-[#526783]';
  return <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold leading-6 ${style}`}>{children}</div>;
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return <div className="space-y-3" aria-label="Chargement">
    {Array.from({ length: count }, (_, i) => <div key={i} className="h-[90px] animate-pulse rounded-2xl border border-[#e1eaf5] bg-white"><div className="m-4 h-3 w-28 rounded bg-[#e7eef8]" /><div className="mx-4 mt-5 h-4 w-3/5 rounded bg-[#eef3fa]" /></div>)}
  </div>;
}

export function isFootballDataOld(updatedAt?: string | null, maxAgeSeconds = 120) {
  const timestamp = updatedAt ? Date.parse(updatedAt) : NaN;
  return Number.isFinite(timestamp) && Date.now() - timestamp > maxAgeSeconds * 1_000;
}

export function Freshness({ updatedAt, stale }: { updatedAt?: string | null; stale?: boolean }) {
  if (!updatedAt && !stale) return null;
  const updatedAtMs = updatedAt ? Date.parse(updatedAt) : NaN;
  const ageSeconds = Number.isFinite(updatedAtMs) ? Math.max(0, Math.floor((Date.now() - updatedAtMs) / 1_000)) : null;
  const ageLabel = ageSeconds === null
    ? '—'
    : ageSeconds < 60
      ? `${ageSeconds} s`
      : ageSeconds < 3600
        ? `${Math.floor(ageSeconds / 60)} min`
        : `${Math.floor(ageSeconds / 3600)} h ${Math.floor((ageSeconds % 3600) / 60)} min`;
  const old = ageSeconds !== null && ageSeconds > 120;
  const needsAttention = Boolean(stale || old);
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold', needsAttention ? 'bg-amber-50 text-amber-800' : 'bg-[#edf5ff] text-[#50739c]')}>
    <span className={cx('h-1.5 w-1.5 rounded-full', needsAttention ? 'bg-amber-500' : 'bg-[#3184e8]')} />
    {stale ? 'Données en cache' : old ? `Données anciennes · ${ageLabel}` : updatedAt ? `Mis à jour il y a ${ageLabel}` : 'À jour'}
  </span>;
}

export function getLiveElapsedMinute(baseMinute: number | null | undefined, updatedAt?: string | null, live = false) {
  if (baseMinute == null) return null;
  if (live && isFootballDataOld(updatedAt)) return null;
  return baseMinute;
}

export function TeamMark({ src, name, size = 'md' }: { src?: string | null; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const sz = size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-7 w-7' : 'h-10 w-10';
  return src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} className={`${sz} object-contain`} /> :
    <span className={`${sz} grid place-items-center rounded-full bg-[#e8f1fc] text-[11px] font-extrabold text-[#315c92]`}>{name.slice(0, 2).toUpperCase()}</span>;
}

export function MatchCard({ match, favorite, onFavorite, showCompetition = true, updatedAt }: { match: FootballMatch; favorite: boolean; onFavorite: () => void; showCompetition?: boolean; updatedAt?: string | null }) {
  const live = ['live', 'halftime'].includes(match.status.category);
  const dataOld = live && isFootballDataOld(updatedAt);
  const elapsed = getLiveElapsedMinute(match.status.elapsed, updatedAt, match.status.category === 'live');
  const time = match.date ? new Date(match.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';
  return <article className="group overflow-hidden rounded-2xl border border-[#dce7f4] bg-white transition hover:border-[#a9c8ed] hover:shadow-[0_8px_24px_rgba(26,69,119,.07)]">
    <div className="flex items-center justify-between gap-2 border-b border-[#edf2f8] px-3.5 py-2.5 sm:px-4">
      {showCompetition ? <div className="flex min-w-0 items-center gap-2">
        {match.league.flag && <img src={match.league.flag} alt="" className="h-3.5 w-5 shrink-0 rounded-sm object-cover" />}
        {match.league.logo ? <img src={match.league.logo} alt="" className="h-4 w-4 shrink-0 object-contain" /> : <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3787e7]" />}
        <span className="truncate text-[11px] font-bold text-[#526783]">{match.league.country ? `${match.league.country} · ` : ''}{match.league.name}</span>
        {match.league.round && <span className="hidden truncate text-[10px] text-[#93a4b8] sm:block">{match.league.round}</span>}
      </div> : <span className="truncate text-[10px] font-semibold text-[#8899ad]">{match.league.round || match.status.label}</span>}
      <button type="button" onClick={onFavorite} aria-label={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#a6b5c7] hover:bg-[#fff8e6] hover:text-[#d89b13]">
        <Star size={16} fill={favorite ? 'currentColor' : 'none'} className={favorite ? 'text-[#e5a917]' : ''} />
      </button>
    </div>
    <Link href={`/matches/${match.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 px-3.5 py-3.5 text-inherit no-underline sm:px-4">
      <div className="space-y-3">
        {[match.home, match.away].map((team, index) => <div key={`${team.id}-${index}`} className="flex min-w-0 items-center gap-2.5">
          <TeamMark src={team.logo} name={team.name} size="sm" />
          <span className={cx('truncate text-sm', team.winner ? 'font-extrabold text-[#102b50]' : 'font-semibold text-[#47607e]')}>{team.name}</span>
          {team.winner && <span className="text-[9px] font-bold uppercase tracking-wide text-[#2a83e9]">W</span>}
        </div>)}
      </div>
      <div className="flex min-w-[52px] flex-col items-end gap-1.5 text-right">
        {match.goals.home !== null && match.goals.away !== null ?
          <div className="space-y-1 text-[16px] font-extrabold tabular-nums leading-5 text-[#173252]"><div>{match.goals.home}</div><div>{match.goals.away}</div></div> :
          <span className={cx('inline-flex items-center gap-1 text-xs font-bold', live && !dataOld ? 'text-[#1775e3]' : dataOld ? 'text-amber-700' : 'text-[#5f748e]')}>{live && !dataOld ? <Activity size={12} /> : <Clock3 size={12} />}{dataOld ? 'Statut à confirmer' : live ? (elapsed !== null ? `${elapsed}'` : match.status.label) : time}</span>}
        {match.goals.home !== null && <span className={cx('text-[9px] font-extrabold uppercase tracking-[.12em]', dataOld ? 'text-amber-700' : live ? 'text-[#1676e5]' : 'text-[#8092a8]')}>{dataOld ? 'Statut à confirmer' : live && elapsed !== null ? `${elapsed}' · ${match.status.label}` : match.status.label}</span>}
      </div>
      <div className="col-span-2 flex items-center justify-between pt-0.5 text-[10px] font-semibold text-[#90a0b4]">
        <span>{match.venue || match.league.season || 'Détails du match'}</span><ChevronRight size={14} className="text-[#9aacc0] transition group-hover:translate-x-0.5" />
      </div>
    </Link>
  </article>;
}

export function SectionHeading({ title, detail, right }: { title: string; detail?: string; right?: ReactNode }) {
  return <div className="mb-3 flex items-end justify-between gap-3">
    <div><h2 className="text-base font-extrabold tracking-[-.02em] text-[#183454]">{title}</h2>{detail && <p className="mt-0.5 text-xs text-[#8193a9]">{detail}</p>}</div>{right}
  </div>;
}

export function DateToolbar({ date, onChange }: { date: string; onChange: (value: string) => void }) {
  return <label className="relative flex h-10 items-center gap-2 rounded-xl border border-[#dce7f4] bg-white px-3 text-xs font-bold text-[#47617f]">
    <CalendarDays size={15} className="text-[#317ed4]" /><span className="sr-only">Choisir une date</span>
    <input type="date" value={date} onChange={event => onChange(event.target.value)} className="min-w-0 border-0 bg-transparent text-xs font-bold text-[#355171] outline-none" />
  </label>;
}
