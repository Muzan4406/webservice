---
name: Manual deposit review policy
description: The current manual review requirements for Togo mobile-money bookmaker deposits.
---

Deposits use a manual workflow for now: the user pays through the phone's USSD flow, uploads a payment screenshot, and submits a request that remains pending until the team reviews it. Do not represent a player ID or pseudonym as verified; there is no bookmaker lookup integration in this workflow.

New deposits support only 1XBET and require at least 500 FCFA.

**Why:** The user explicitly requested manual review, restricted new deposits to 1XBET, and raised the minimum to 500 FCFA.

**How to apply:** Keep deposit UI, API, and admin review behavior aligned with manual confirmation. Do not credit a bookmaker account or report a deposit as confirmed before the team validates it.
