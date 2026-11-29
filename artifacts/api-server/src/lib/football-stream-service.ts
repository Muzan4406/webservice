import { and, asc, desc, eq, gt, lte } from "drizzle-orm";
import {
  db,
  footballStreamDomainsTable,
  footballStreamsTable,
} from "@workspace/db";
import { getFootballMatches, getLiveFixtureSnapshot } from "./football-service.js";

export class FootballStreamError extends Error {
  constructor(message: string, public readonly statusCode = 400) {
    super(message);
    this.name = "FootballStreamError";
  }
}

export function normalizeFootballBroadcastHostname(value: string): string {
  const hostname = value.trim().toLowerCase().replace(/\.$/, "");
  if (
    hostname.length > 253 ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))+$/.test(hostname)
  ) {
    throw new FootballStreamError("Saisissez un nom de domaine valide, sans protocole ni chemin.");
  }
  return hostname;
}

export function validateFootballBroadcastUrl(value: string, allowedHosts: Set<string>, fieldLabel = "de diffusion"): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new FootballStreamError(`L’adresse ${fieldLabel} n’est pas valide.`);
  }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
    throw new FootballStreamError(`L’adresse ${fieldLabel} doit être HTTPS et ne pas contenir d’identifiants.`);
  }
  if (!allowedHosts.has(normalizeFootballBroadcastHostname(url.hostname))) {
    throw new FootballStreamError(`Le domaine de l’adresse ${fieldLabel} n’est pas autorisé dans la liste approuvée.`);
  }
  return url;
}

async function getApprovedHostnames() {
  const rows = await db.select({ hostname: footballStreamDomainsTable.hostname })
    .from(footballStreamDomainsTable);
  return new Set(rows.map((row) => row.hostname));
}

export async function searchFootballFixturesForBroadcasts(view: "today" | "live" | "tomorrow" | "yesterday", date?: string) {
  return getFootballMatches(view, date, true);
}

export async function listFootballStreams() {
  return db.select().from(footballStreamsTable).orderBy(desc(footballStreamsTable.startTime));
}

export async function saveFootballStream(
  fixtureId: number,
  userId: number,
  input: {
    competitionId: number;
    sourceName: string;
    pageUrl: string;
    embedUrl: string | null;
    integrationType: "embed" | "external";
    status: "active" | "disabled";
    startTime: string;
    endTime: string;
  },
) {
  const startTime = new Date(input.startTime);
  const endTime = new Date(input.endTime);
  if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(endTime.getTime()) || endTime <= startTime) {
    throw new FootballStreamError("La date de fin doit être postérieure à la date de début.");
  }
  if (input.integrationType === "embed" && !input.embedUrl) {
    throw new FootballStreamError("Une URL d’intégration officielle est requise pour ce mode.");
  }
  if (!input.sourceName.trim()) {
    throw new FootballStreamError("Indiquez le nom du diffuseur.");
  }

  const allowedHosts = await getApprovedHostnames();
  const pageUrl = validateFootballBroadcastUrl(input.pageUrl, allowedHosts, "de la page officielle");
  const embedUrl = input.embedUrl
    ? validateFootballBroadcastUrl(input.embedUrl, allowedHosts, "du lecteur intégré")
    : null;

  const values = {
    fixtureId,
    competitionId: input.competitionId,
    sourceName: input.sourceName.trim(),
    pageUrl: pageUrl.toString(),
    embedUrl: embedUrl?.toString() ?? null,
    integrationType: input.integrationType,
    status: input.status,
    startTime,
    endTime,
    createdBy: userId,
    updatedAt: new Date(),
  };

  const [stream] = await db.insert(footballStreamsTable).values(values).onConflictDoUpdate({
    target: footballStreamsTable.fixtureId,
    set: {
      competitionId: values.competitionId,
      sourceName: values.sourceName,
      pageUrl: values.pageUrl,
      embedUrl: values.embedUrl,
      integrationType: values.integrationType,
      status: values.status,
      startTime: values.startTime,
      endTime: values.endTime,
      updatedAt: values.updatedAt,
    },
  }).returning();
  return stream;
}

export async function deleteFootballStream(fixtureId: number) {
  const [deleted] = await db.delete(footballStreamsTable)
    .where(eq(footballStreamsTable.fixtureId, fixtureId))
    .returning({ fixtureId: footballStreamsTable.fixtureId });
  return Boolean(deleted);
}

export async function listFootballStreamDomains() {
  return db.select().from(footballStreamDomainsTable).orderBy(asc(footballStreamDomainsTable.hostname));
}

export async function addFootballStreamDomain(hostnameInput: string, userId: number, confirmedAuthorized: boolean) {
  if (!confirmedAuthorized) {
    throw new FootballStreamError("Confirmez que vous êtes autorisé à diffuser ce contenu.");
  }
  const hostname = normalizeFootballBroadcastHostname(hostnameInput);
  const [domain] = await db.insert(footballStreamDomainsTable).values({
    hostname,
    approvedBy: userId,
  }).onConflictDoNothing({
    target: footballStreamDomainsTable.hostname,
  }).returning();
  return domain ?? (await db.select().from(footballStreamDomainsTable)
    .where(eq(footballStreamDomainsTable.hostname, hostname)).limit(1))[0];
}

export async function deleteFootballStreamDomain(hostnameInput: string) {
  const hostname = normalizeFootballBroadcastHostname(hostnameInput);
  const [deleted] = await db.delete(footballStreamDomainsTable)
    .where(eq(footballStreamDomainsTable.hostname, hostname))
    .returning({ hostname: footballStreamDomainsTable.hostname });
  return Boolean(deleted);
}

export async function getFootballStreamForUser(fixtureId: number, now = new Date()) {
  const [stream] = await db.select({
    fixtureId: footballStreamsTable.fixtureId,
    sourceName: footballStreamsTable.sourceName,
    pageUrl: footballStreamsTable.pageUrl,
    embedUrl: footballStreamsTable.embedUrl,
    integrationType: footballStreamsTable.integrationType,
    endTime: footballStreamsTable.endTime,
  }).from(footballStreamsTable).where(and(
    eq(footballStreamsTable.fixtureId, fixtureId),
    eq(footballStreamsTable.status, "active"),
    lte(footballStreamsTable.startTime, now),
    gt(footballStreamsTable.endTime, now),
  )).limit(1);
  if (!stream) return null;
  const match = await getLiveFixtureSnapshot(fixtureId);
  if (match && ["finished", "cancelled"].includes(match.status.category)) return null;

  // If an administrator removes an approved hostname, hide the old destination immediately.
  const approvedHosts = await getApprovedHostnames();
  try {
    validateFootballBroadcastUrl(stream.pageUrl, approvedHosts, "de la page officielle");
    if (stream.integrationType === "embed" && stream.embedUrl) {
      validateFootballBroadcastUrl(stream.embedUrl, approvedHosts, "du lecteur intégré");
    }
  } catch {
    return null;
  }

  return stream;
}
