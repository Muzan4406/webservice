import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, savedAccountIdsTable } from "@workspace/db";
import {
  CreateAccountIdBody,
  UpdateAccountIdBody,
} from "@workspace/api-zod";
import { requireAuth, type AuthRequest } from "../middlewares/auth";

const router: IRouter = Router();

function normalizeInput(input: { label: string; accountId: string }) {
  const label = input.label.trim();
  const accountId = input.accountId.trim();
  if (!label || !accountId) return null;
  return { label, accountId };
}

function parseId(raw: string | string[]): number | null {
  const id = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  const visited = new Set<object>();
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null || visited.has(current)) return false;
    visited.add(current);
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

router.get("/account-ids", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const rows = await db
    .select({
      id: savedAccountIdsTable.id,
      label: savedAccountIdsTable.label,
      accountId: savedAccountIdsTable.accountId,
      createdAt: savedAccountIdsTable.createdAt,
      updatedAt: savedAccountIdsTable.updatedAt,
    })
    .from(savedAccountIdsTable)
    .where(eq(savedAccountIdsTable.userId, req.userId!))
    .orderBy(desc(savedAccountIdsTable.createdAt), desc(savedAccountIdsTable.id));

  res.json({ accountIds: rows });
});

router.post("/account-ids", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const parsed = CreateAccountIdBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = normalizeInput(parsed.data);
  if (!input) {
    res.status(400).json({ error: "Le nom et l’identifiant sont obligatoires." });
    return;
  }

  const [created] = await db
    .insert(savedAccountIdsTable)
    .values({ userId: req.userId!, ...input })
    .onConflictDoNothing()
    .returning({
      id: savedAccountIdsTable.id,
      label: savedAccountIdsTable.label,
      accountId: savedAccountIdsTable.accountId,
      createdAt: savedAccountIdsTable.createdAt,
      updatedAt: savedAccountIdsTable.updatedAt,
    });

  if (!created) {
    res.status(409).json({ error: "Cet identifiant est déjà enregistré." });
    return;
  }
  res.status(201).json(created);
});

router.patch("/account-ids/:id", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Identifiant de compte invalide." });
    return;
  }
  const parsed = UpdateAccountIdBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const input = normalizeInput(parsed.data);
  if (!input) {
    res.status(400).json({ error: "Le nom et l’identifiant sont obligatoires." });
    return;
  }

  try {
    const [updated] = await db
      .update(savedAccountIdsTable)
      .set({ ...input, updatedAt: new Date() })
      .where(and(
        eq(savedAccountIdsTable.id, id),
        eq(savedAccountIdsTable.userId, req.userId!),
      ))
      .returning({
        id: savedAccountIdsTable.id,
        label: savedAccountIdsTable.label,
        accountId: savedAccountIdsTable.accountId,
        createdAt: savedAccountIdsTable.createdAt,
        updatedAt: savedAccountIdsTable.updatedAt,
      });

    if (!updated) {
      res.status(404).json({ error: "Identifiant enregistré introuvable." });
      return;
    }
    res.json(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: "Cet identifiant est déjà enregistré." });
      return;
    }
    throw error;
  }
});

router.delete("/account-ids/:id", requireAuth, async (req: AuthRequest, res): Promise<void> => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Identifiant de compte invalide." });
    return;
  }
  const [deleted] = await db
    .delete(savedAccountIdsTable)
    .where(and(
      eq(savedAccountIdsTable.id, id),
      eq(savedAccountIdsTable.userId, req.userId!),
    ))
    .returning({ id: savedAccountIdsTable.id });

  if (!deleted) {
    res.status(404).json({ error: "Identifiant enregistré introuvable." });
    return;
  }
  res.json({ success: true });
});

export default router;
