import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetAdminFootballConfigQueryKey, getGetAdminFootballLeaguesQueryKey,
  useCheckAdminFootballProvider, useGetAdminFootballConfig, useGetAdminFootballLeagues,
  useUpdateAdminFootballConfig,
} from '@workspace/api-client-react';
import type { UpdateFootballConfig } from '@workspace/api-client-react';
import { Activity, AlertTriangle, Check, CheckCircle2, Clock3, Database, Gauge, RefreshCw, Save, Server, ShieldCheck } from 'lucide-react';
import { FootballShell, Notice, SectionHeading, SkeletonRows, cx } from './_shared';

type ConfigForm = Required<Pick<UpdateFootballConfig, 'enabled' | 'baseUrl' | 'timezone' | 'liveRefreshSeconds' | 'upcomingCacheSeconds' | 'finishedCacheHours' | 'requestLimitPerMinute' | 'requestLimitPerDay' | 'maxEventFixturesPerCycle' | 'featuredLeagueIds'>>;
const initialForm: ConfigForm = {
  enabled: false, baseUrl: '', timezone: 'Africa/Lome', liveRefreshSeconds: 45,
  upcomingCacheSeconds: 600, finishedCacheHours: 24, requestLimitPerMinute: 10,
  requestLimitPerDay: 0, maxEventFixturesPerCycle: 2, featuredLeagueIds: [],
};
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const durationLabel = (seconds: number) => {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours ? `${hours} h${remainingMinutes ? ` ${remainingMinutes} min` : ''}` : `${minutes} min`;
};

export default function AdminFootballSettingsPage() {
  const client = useQueryClient();
  const configQuery = useGetAdminFootballConfig({ query: { queryKey: getGetAdminFootballConfigQueryKey() } });
  const leaguesQuery = useGetAdminFootballLeagues({ query: { queryKey: getGetAdminFootballLeaguesQueryKey() } });
  const saveConfig = useUpdateAdminFootballConfig();
  const checkProvider = useCheckAdminFootballProvider();
  const [form, setForm] = useState<ConfigForm>(initialForm);
  const [initialized, setInitialized] = useState(false);
  const [saved, setSaved] = useState(false);
  const config = configQuery.data;
  const leagues = leaguesQuery.data?.data ?? [];
  useEffect(() => {
    if (config && !initialized) {
      setForm({
        enabled: config.enabled, baseUrl: config.baseUrl, timezone: config.timezone,
        liveRefreshSeconds: config.liveRefreshSeconds, upcomingCacheSeconds: config.upcomingCacheSeconds,
        finishedCacheHours: config.finishedCacheHours, requestLimitPerMinute: config.requestLimitPerMinute,
        requestLimitPerDay: config.requestLimitPerDay, maxEventFixturesPerCycle: config.maxEventFixturesPerCycle,
        featuredLeagueIds: config.featuredLeagueIds ?? [],
      });
      setInitialized(true);
    }
  }, [config, initialized]);
  const set = <K extends keyof ConfigForm>(key: K, value: ConfigForm[K]) => {
    setSaved(false);
    setForm(current => ({ ...current, [key]: value }));
  };
  const payload = useMemo<UpdateFootballConfig>(() => ({ ...form, featuredLeagueIds: form.featuredLeagueIds }), [form]);
  const save = () => {
    saveConfig.mutate({ data: payload }, {
      onSuccess: () => {
        setSaved(true);
        client.invalidateQueries({ queryKey: getGetAdminFootballConfigQueryKey() });
      },
    });
  };
  const check = () => checkProvider.mutate(undefined, {
    onSuccess: () => client.invalidateQueries({ queryKey: getGetAdminFootballConfigQueryKey() }),
  });
  const quotaPercent = config?.providerQuotaLimit && config.providerQuotaCurrent !== null
    ? Math.min(100, Math.max(0, config.providerQuotaCurrent! / config.providerQuotaLimit * 100)) : null;
  const setNumber = (key: keyof ConfigForm, raw: string) => set(key, Number(raw) as never);

  return <FootballShell eyebrow="ADMINISTRATION · FOOTBALL" title="Configuration football" subtitle="Pilotez le fournisseur, le cache et le budget des données en direct. La clé d’accès reste côté serveur et n’est jamais affichée ici." showBottomNav={false}>
    {configQuery.isLoading ? <SkeletonRows count={4} /> : configQuery.isError ? <div className="space-y-3"><Notice tone="error">Impossible de charger la configuration football.</Notice><button type="button" onClick={() => configQuery.refetch()} className="rounded-xl bg-[#112b4d] px-4 py-2.5 text-xs font-bold text-white">Réessayer</button></div> : config && <>
      {config.providerQuotaBlockedUntil && <div className="mb-4"><Notice tone={Date.parse(config.providerQuotaBlockedUntil) > Date.now() ? 'warning' : 'neutral'}>{Date.parse(config.providerQuotaBlockedUntil) > Date.now() ? 'Les requêtes fournisseur sont en pause jusqu’au ' : 'Dernière mise en pause du fournisseur : '}{dateLabel(config.providerQuotaBlockedUntil)}{Date.parse(config.providerQuotaBlockedUntil) > Date.now() ? '. Les données disponibles en cache restent consultables.' : '.'}</Notice></div>}
      {config.providerNextRequestAt && Date.parse(config.providerNextRequestAt) > Date.now() && <div className="mb-4"><Notice>Pour répartir le quota, la prochaine requête fournisseur est prévue à {dateLabel(config.providerNextRequestAt)}. Les données en cache restent accessibles.</Notice></div>}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={Server} label="Fournisseur" value={config.provider || 'Non défini'} detail={config.lastProviderStatus || 'État inconnu'} />
        <Metric icon={Activity} label="Requêtes aujourd’hui" value={String(config.requestsToday)} detail={`${config.errorsToday} erreur${config.errorsToday === 1 ? '' : 's'}`} />
        <Metric icon={Database} label="Entrées en cache" value={String(config.cacheEntries)} detail={`Budget journalier : ${config.dailyBudget || '—'}`} />
        <Metric icon={Gauge} label="Intervalle du cycle live" value={durationLabel(config.effectiveLiveRefreshSeconds)} detail={`Demandé : ${config.liveRefreshSeconds}s`} />
      </section>
      <section className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(270px,.65fr)]">
        <div className="space-y-4">
          <Panel title="Connexion du fournisseur" icon={Server}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4edf7] bg-[#f8fafd] p-3.5">
              <div className="flex items-center gap-3">
                <span className={cx('grid h-9 w-9 place-items-center rounded-xl', config.keyConfigured ? 'bg-[#e6f5ef] text-[#2c8a62]' : 'bg-amber-50 text-amber-700')}><ShieldCheck size={17} /></span>
                <div><p className="text-xs font-extrabold text-[#35516f]">Identifiants fournisseur</p><p className="mt-0.5 text-[10px] text-[#8192a7]">{config.keyConfigured ? 'Configurés côté serveur' : 'Non configurés côté serveur'}</p></div>
              </div>
              <button type="button" onClick={check} disabled={checkProvider.isPending} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#dce7f4] bg-white px-3 text-[11px] font-extrabold text-[#3e5d7e] disabled:opacity-50"><RefreshCw size={13} className={checkProvider.isPending ? 'animate-spin' : ''} />{checkProvider.isPending ? 'Vérification…' : 'Tester la connexion'}</button>
            </div>
            {config.lastError && <div className="mt-3 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-[11px] leading-5 text-rose-800"><AlertTriangle size={15} className="mt-0.5 shrink-0" /><div><strong>Dernier incident</strong><p>{config.lastError}</p><span className="text-rose-700/70">{dateLabel(config.lastErrorAt)}</span></div></div>}
            {checkProvider.isError && <div className="mt-3"><Notice tone="error">Le test de connexion a échoué. Consultez l’historique des erreurs pour les détails sûrs.</Notice></div>}
            {checkProvider.isSuccess && <div className="mt-3"><Notice tone={checkProvider.data.connected ? 'neutral' : 'warning'}>{checkProvider.data.connected ? 'Connexion au fournisseur confirmée.' : checkProvider.data.error || 'La vérification a été différée pour préserver le quota.'}</Notice></div>}
            <Field label="URL du fournisseur" hint="Adresse de base uniquement. La clé n’est pas saisie sur cette page."><input value={form.baseUrl} onChange={e => set('baseUrl', e.target.value)} placeholder="URL configurée par l’administrateur" className={inputClass} /></Field>
            <Field label="Fuseau horaire" hint="Fuseau utilisé pour les dates des rencontres."><input value={form.timezone} onChange={e => set('timezone', e.target.value)} placeholder="Africa/Lome" className={inputClass} /></Field>
          </Panel>
          <Panel title="Cadence & cache" icon={Clock3}>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Actualisation live (secondes)" min={30} max={60} value={form.liveRefreshSeconds} onChange={value => setNumber('liveRefreshSeconds', value)} />
              <NumberField label="Cache des prochains matchs (s)" min={60} max={86400} value={form.upcomingCacheSeconds} onChange={value => setNumber('upcomingCacheSeconds', value)} />
              <NumberField label="Cache des terminés (heures)" min={1} max={720} value={form.finishedCacheHours} onChange={value => setNumber('finishedCacheHours', value)} />
              <NumberField label="Matchs événements / cycle" min={0} max={30} value={form.maxEventFixturesPerCycle} onChange={value => setNumber('maxEventFixturesPerCycle', value)} />
            </div>
            <p className="mt-3 rounded-lg bg-[#f4f8fd] px-3 py-2 text-[10px] leading-4 text-[#7c8fa5]">La cadence effective peut être ajustée automatiquement selon les limites du fournisseur.</p>
          </Panel>
          <Panel title="Limites de requêtes" icon={Gauge}>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Maximum par minute" min={1} max={120} value={form.requestLimitPerMinute} onChange={value => setNumber('requestLimitPerMinute', value)} />
              <NumberField label="Maximum par jour" min={0} max={1000000} value={form.requestLimitPerDay} onChange={value => setNumber('requestLimitPerDay', value)} hint="0 = automatique : 70 % du quota annoncé, ou 40 appels/jour si inconnu. La cadence est répartie sur 24 h." />
            </div>
            <div className="mt-4 border-t border-[#edf2f7] pt-3">
              <div className="flex items-center justify-between text-[11px]"><span className="font-bold text-[#526a85]">Utilisation déclarée aujourd’hui</span><span className="font-extrabold tabular-nums text-[#2c4f76]">{config.requestsToday} / {config.requestLimitPerDay || config.dailyBudget || '—'}</span></div>
              {quotaPercent !== null && <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#edf2f7]"><div className={cx('h-full rounded-full transition-all', quotaPercent > 85 ? 'bg-amber-500' : 'bg-[#3486df]')} style={{ width: `${quotaPercent}%` }} /></div>}
              <p className="mt-2 text-[10px] text-[#8798ac]">Quota fournisseur : {config.providerQuotaCurrent ?? '—'}{config.providerQuotaLimit !== null ? ` / ${config.providerQuotaLimit}` : ''}</p>
            </div>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="État du service" icon={Activity}>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#e5edf6] p-3.5">
              <div><p className="text-xs font-extrabold text-[#35516f]">Football activé</p><p className="mt-0.5 text-[10px] text-[#8495a9]">Rendre les données disponibles dans le PWA</p></div>
              <input type="checkbox" checked={form.enabled} onChange={e => set('enabled', e.target.checked)} className="h-5 w-5 accent-[#287ed7]" />
            </label>
            <div className="mt-3 space-y-2 text-[11px]">
              <StatusRow label="Service" value={config.enabled ? 'Activé' : 'Désactivé'} positive={config.enabled} />
              <StatusRow label="Clé configurée" value={config.keyConfigured ? 'Oui' : 'Non'} positive={config.keyConfigured} />
              <StatusRow label="Dernière vérification" value={dateLabel(config.lastProviderCheckAt)} />
              <StatusRow label="Dernier succès" value={dateLabel(config.lastSuccessAt)} />
              <StatusRow label="État fournisseur" value={config.lastProviderStatus || 'Inconnu'} positive={config.lastProviderStatus?.toLowerCase().includes('ok') || config.lastProviderStatus?.toLowerCase().includes('connected')} />
            </div>
          </Panel>
          <Panel title="Championnats affichés" icon={Activity} detail="Seuls les championnats cochés et leurs divisions connues apparaissent aux membres.">
            <p className="mb-3 rounded-lg border border-[#dce9fa] bg-[#f3f8ff] px-3 py-2 text-[10px] leading-4 text-[#627b98]">Une sélection recommandée des grands championnats est déjà cochée. Vous pouvez la modifier puis enregistrer.</p>
            {leaguesQuery.isLoading ? <div className="space-y-2"><div className="h-9 animate-pulse rounded-lg bg-[#eef3fa]" /><div className="h-9 animate-pulse rounded-lg bg-[#eef3fa]" /></div> : leaguesQuery.isError ? <Notice tone="error">Impossible de charger les compétitions.</Notice> : leagues.length === 0 ? <Notice>Aucune compétition disponible.</Notice> :
              <div className="max-h-[390px] space-y-1 overflow-y-auto pr-1">{leagues.map(league => {
                const checked = form.featuredLeagueIds.includes(league.id);
                return <label key={league.id} className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-[#f5f8fc]', checked && 'bg-[#eef6ff]')}>
                  <input type="checkbox" checked={checked} onChange={() => set('featuredLeagueIds', checked ? form.featuredLeagueIds.filter(id => id !== league.id) : [...form.featuredLeagueIds, league.id])} className="h-4 w-4 accent-[#287ed7]" />
                  {league.logo && <img src={league.logo} alt="" className="h-5 w-5 object-contain" />}
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-[#4a6380]">{league.name}</span><span className="truncate text-[9px] text-[#98a6b6]">{league.country || ''}</span>
                </label>;
              })}</div>}
          </Panel>
          <Panel title="Historique récent" icon={AlertTriangle} detail="Messages sûrs — aucun identifiant secret affiché.">
            {!config.errors?.length ? <p className="rounded-xl bg-[#f7f9fc] px-3 py-4 text-center text-[11px] text-[#8596aa]">Aucune erreur récente.</p> : <div className="space-y-2">{config.errors.slice(0, 8).map(error => <div key={error.id} className="rounded-xl border border-[#edf1f6] px-3 py-2.5"><div className="flex items-center justify-between gap-2"><p className="truncate text-[10px] font-extrabold text-[#435d7b]">{error.route}</p><span className="shrink-0 text-[9px] font-bold text-[#94a3b5]">{error.statusCode ?? '—'}</span></div><p className="mt-1 text-[10px] leading-4 text-[#7588a0]">{error.message}</p><p className="mt-1 text-[9px] text-[#9aa8b8]">{dateLabel(error.createdAt)}</p></div>)}</div>}
          </Panel>
        </div>
      </section>
      <div className="sticky bottom-3 z-10 mt-5 flex justify-end">
        <button type="button" onClick={save} disabled={saveConfig.isPending || !initialized} className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#1469c8] px-5 text-sm font-extrabold text-white shadow-[0_7px_20px_rgba(20,105,200,.22)] transition hover:bg-[#105bad] disabled:cursor-not-allowed disabled:opacity-60">
          {saved ? <Check size={17} /> : <Save size={16} />}{saveConfig.isPending ? 'Enregistrement…' : saved ? 'Configuration enregistrée' : 'Enregistrer les réglages'}
        </button>
      </div>
      {saveConfig.isError && <div className="mt-3"><Notice tone="error">L’enregistrement a échoué. Vérifiez les valeurs puis réessayez.</Notice></div>}
      {saved && <div className="mt-3"><Notice>Les réglages ont été enregistrés.</Notice></div>}
    </>}
  </FootballShell>;
}

const inputClass = 'mt-1.5 h-10 w-full rounded-xl border border-[#dfe8f2] bg-[#fbfcfe] px-3 text-xs font-semibold text-[#36516f] outline-none placeholder:text-[#a0adbc] focus:border-[#73a9e5]';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="mt-3 block text-[11px] font-extrabold text-[#536b85]">{label}{children}{hint && <span className="mt-1 block text-[9px] font-medium text-[#91a0b2]">{hint}</span>}</label>;
}
function NumberField({ label, value, min, max, hint, onChange }: { label: string; value: number; min: number; max: number; hint?: string; onChange: (value: string) => void }) {
  return <label className="block text-[10px] font-extrabold leading-4 text-[#586f89]">{label}<input type="number" min={min} max={max} value={value} onChange={e => onChange(e.target.value)} className={inputClass} />{hint && <span className="mt-1 block text-[9px] font-medium text-[#8b9bae]">{hint}</span>}</label>;
}
function Panel({ title, icon: Icon, detail, children }: { title: string; icon: typeof Activity; detail?: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-[#dce7f4] bg-white p-4 sm:p-5"><div className="mb-3 flex items-start gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#edf5ff] text-[#347fcf]"><Icon size={16} /></span><div><h2 className="text-sm font-extrabold text-[#234263]">{title}</h2>{detail && <p className="mt-0.5 text-[10px] leading-4 text-[#8496aa]">{detail}</p>}</div></div>{children}</section>;
}
function StatusRow({ label, value, positive }: { label: string; value: string; positive?: boolean }) {
  return <div className="flex items-center justify-between gap-3 border-b border-[#f0f3f7] py-2 last:border-0"><span className="text-[#8191a5]">{label}</span><span className={cx('inline-flex max-w-[60%] items-center gap-1.5 truncate text-right font-extrabold text-[#526985]', positive && 'text-[#318262]')}>{positive && <CheckCircle2 size={12} />}{value}</span></div>;
}
function Metric({ icon: Icon, label, value, detail }: { icon: typeof Activity; label: string; value: string; detail: string }) {
  return <div className="rounded-2xl border border-[#dce7f4] bg-white p-4"><div className="flex items-center justify-between"><p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-[#8496ab]">{label}</p><Icon size={16} className="text-[#4387d0]" /></div><p className="mt-3 truncate text-xl font-extrabold tracking-[-.03em] text-[#1e3d60]">{value}</p><p className="mt-1 truncate text-[10px] font-semibold text-[#8798ab]">{detail}</p></div>;
}
