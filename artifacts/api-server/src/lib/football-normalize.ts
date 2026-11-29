export type FootballMatchStatus = "upcoming" | "live" | "halftime" | "finished" | "delayed" | "cancelled" | "unknown";

export type FootballMatch = {
  id: number;
  date: string | null;
  timestamp: number | null;
  timezone: string | null;
  status: {
    code: string;
    label: string;
    category: FootballMatchStatus;
    elapsed: number | null;
    extra: number | null;
  };
  venue: string | null;
  city: string | null;
  referee: string | null;
  league: {
    id: number;
    name: string;
    country: string | null;
    flag: string | null;
    logo: string | null;
    season: number | null;
    round: string | null;
  };
  home: { id: number; name: string; logo: string | null; winner: boolean | null };
  away: { id: number; name: string; logo: string | null; winner: boolean | null };
  goals: { home: number | null; away: number | null };
  score: {
    halftime: { home: number | null; away: number | null };
    fulltime: { home: number | null; away: number | null };
    extratime: { home: number | null; away: number | null };
    penalty: { home: number | null; away: number | null };
  };
};

export type FootballEvent = {
  id: string;
  elapsed: number | null;
  extra: number | null;
  team: { id: number | null; name: string | null; logo: string | null };
  player: { id: number | null; name: string | null };
  assist: { id: number | null; name: string | null };
  type: string;
  detail: string;
  comments: string | null;
};

export type FootballStatistic = {
  type: string;
  home: string | number | null;
  away: string | number | null;
};

export type FootballLineup = {
  team: { id: number | null; name: string | null; logo: string | null };
  formation: string | null;
  coach: { name: string | null; photo: string | null };
  startXI: Array<{ id: number | null; name: string; number: number | null; position: string | null; grid: string | null }>;
  substitutes: Array<{ id: number | null; name: string; number: number | null; position: string | null; grid: string | null }>;
};

export type FootballStanding = {
  rank: number | null;
  team: { id: number | null; name: string; logo: string | null };
  points: number | null;
  goalsDiff: number | null;
  group: string | null;
  form: string | null;
  status: string | null;
  played: number | null;
  win: number | null;
  draw: number | null;
  lose: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
};

export type FootballLeague = {
  id: number;
  name: string;
  type: string | null;
  logo: string | null;
  country: string | null;
  countryCode: string | null;
  flag: string | null;
  seasons: Array<{
    year: number;
    current: boolean;
    coverage: { events: boolean; statistics: boolean; lineups: boolean; standings: boolean };
  }>;
};

type RecordValue = Record<string, unknown>;

function record(value: unknown): RecordValue {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as RecordValue
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function id(value: unknown): number {
  return number(value) ?? 0;
}

function team(value: unknown) {
  const source = record(value);
  const winner = source.winner;
  return {
    id: id(source.id),
    name: text(source.name) ?? "Équipe inconnue",
    logo: text(source.logo),
    winner: typeof winner === "boolean" ? winner : null,
  };
}

function pair(value: unknown) {
  const source = record(value);
  return { home: number(source.home), away: number(source.away) };
}

export function classifyFootballStatus(code: string): FootballMatchStatus {
  if (["1H", "2H", "ET", "P", "LIVE", "BT"].includes(code)) return "live";
  if (code === "HT") return "halftime";
  if (["FT", "AET", "PEN"].includes(code)) return "finished";
  if (["PST", "SUSP", "INT", "TBD"].includes(code)) return "delayed";
  if (["CANC", "ABD"].includes(code)) return "cancelled";
  if (["AWD", "WO"].includes(code)) return "finished";
  if (code === "NS") return "upcoming";
  return "unknown";
}

export function normalizeMatch(value: unknown): FootballMatch {
  const source = record(value);
  const fixture = record(source.fixture);
  const status = record(fixture.status);
  const league = record(source.league);
  const venue = record(fixture.venue);
  const goals = pair(source.goals);
  const score = record(source.score);
  const short = text(status.short) ?? "UNK";

  return {
    id: id(fixture.id),
    date: text(fixture.date),
    timestamp: number(fixture.timestamp),
    timezone: text(fixture.timezone),
    status: {
      code: short,
      label: text(status.long) ?? "Statut inconnu",
      category: classifyFootballStatus(short),
      elapsed: number(status.elapsed),
      extra: number(status.extra),
    },
    venue: text(venue.name),
    city: text(venue.city),
    referee: text(fixture.referee),
    league: {
      id: id(league.id),
      name: text(league.name) ?? "Compétition inconnue",
      country: text(league.country),
      flag: text(league.flag),
      logo: text(league.logo),
      season: number(league.season),
      round: text(league.round),
    },
    home: team(record(source.teams).home),
    away: team(record(source.teams).away),
    goals,
    score: {
      halftime: pair(score.halftime),
      fulltime: pair(score.fulltime),
      extratime: pair(score.extratime),
      penalty: pair(score.penalty),
    },
  };
}

export function normalizeMatches(payload: unknown): FootballMatch[] {
  return array(record(payload).response).map(normalizeMatch).filter((match) => match.id > 0);
}

export function normalizeEvents(payload: unknown): FootballEvent[] {
  return array(record(payload).response).map((raw) => {
    const source = record(raw);
    const time = record(source.time);
    const team = record(source.team);
    const player = record(source.player);
    const assist = record(source.assist);
    const elapsed = number(time.elapsed);
    const type = text(source.type) ?? "Événement";
    const detail = text(source.detail) ?? "";
    return {
      id: [
        elapsed ?? "x",
        number(time.extra) ?? "x",
        id(team.id),
        text(player.name) ?? "",
        type,
        detail,
      ].join(":"),
      elapsed,
      extra: number(time.extra),
      team: { id: number(team.id), name: text(team.name), logo: text(team.logo) },
      player: { id: number(player.id), name: text(player.name) },
      assist: { id: number(assist.id), name: text(assist.name) },
      type,
      detail,
      comments: text(source.comments),
    };
  });
}

export function normalizeStatistics(payload: unknown, homeTeamId?: number): FootballStatistic[] {
  const rows = array(record(payload).response);
  if (rows.length < 2) return [];
  const homeRow = homeTeamId === undefined
    ? rows[0]
    : rows.find((row) => number(record(record(row).team).id) === homeTeamId) ?? rows[0];
  const awayRow = rows.find((row) => row !== homeRow) ?? rows[1];
  const home = array(record(homeRow).statistics);
  const away = array(record(awayRow).statistics);
  const awayValues = new Map(away.map((item) => {
    const stat = record(item);
    return [text(stat.type) ?? "", stat.value];
  }));

  return home.flatMap((item) => {
    const stat = record(item);
    const type = text(stat.type);
    if (!type) return [];
    const cleanValue = (value: unknown): string | number | null =>
      typeof value === "string" || typeof value === "number" ? value : null;
    return [{ type, home: cleanValue(stat.value), away: cleanValue(awayValues.get(type)) }];
  });
}

function normalizePlayer(value: unknown) {
  const player = record(record(value).player);
  return {
    id: number(player.id),
    name: text(player.name) ?? "Joueur inconnu",
    number: number(player.number),
    position: text(player.pos),
    grid: text(player.grid),
  };
}

export function normalizeLineups(payload: unknown): FootballLineup[] {
  return array(record(payload).response).map((raw) => {
    const source = record(raw);
    const team = record(source.team);
    const coach = record(source.coach);
    return {
      team: { id: number(team.id), name: text(team.name), logo: text(team.logo) },
      formation: text(source.formation),
      coach: { name: text(coach.name), photo: text(coach.photo) },
      startXI: array(source.startXI).map(normalizePlayer),
      substitutes: array(source.substitutes).map(normalizePlayer),
    };
  });
}

export function normalizeStandings(payload: unknown): FootballStanding[] {
  const leagues = array(record(payload).response);
  const league = record(record(leagues[0]).league);
  const groups = array(league.standings);
  return groups.flatMap((group) => array(group)).map((raw) => {
    const row = record(raw);
    const all = record(row.all);
    const goals = record(all.goals);
    const team = record(row.team);
    return {
      rank: number(row.rank),
      team: { id: number(team.id), name: text(team.name) ?? "Équipe inconnue", logo: text(team.logo) },
      points: number(row.points),
      goalsDiff: number(row.goalsDiff),
      group: text(row.group),
      form: text(row.form),
      status: text(row.status),
      played: number(all.played),
      win: number(all.win),
      draw: number(all.draw),
      lose: number(all.lose),
      goalsFor: number(goals.for),
      goalsAgainst: number(goals.against),
    };
  });
}

export function normalizeLeagues(payload: unknown): FootballLeague[] {
  return array(record(payload).response).flatMap((raw) => {
    const source = record(raw);
    const league = record(source.league);
    const country = record(source.country);
    const leagueId = number(league.id);
    if (!leagueId) return [];
    return [{
      id: leagueId,
      name: text(league.name) ?? "Compétition inconnue",
      type: text(league.type),
      logo: text(league.logo),
      country: text(country.name),
      countryCode: text(country.code),
      flag: text(country.flag),
      seasons: array(source.seasons).flatMap((rawSeason) => {
        const season = record(rawSeason);
        const coverage = record(season.coverage);
        const fixtures = record(coverage.fixtures);
        const statistics = record(fixtures.statistics);
        const year = number(season.year);
        if (!year) return [];
        return [{
          year,
          current: season.current === true,
          coverage: {
            events: fixtures.events === true,
            statistics: statistics.hasOwnProperty("0") || Object.values(statistics).some((value) => value === true),
            lineups: fixtures.lineups === true,
            standings: coverage.standings === true,
          },
        }];
      }),
    }];
  });
}
