---
name: Referral point rules
description: Business rules for referral commissions and historical deposits in Muzan Service.
---

Referral commissions are 1% of a referred user's newly approved deposit, rounded down to whole XOF points. Do not grant commissions retroactively for deposits that were already approved before this feature launched.

**Why:** The user explicitly chose lower rounding and no historical backfill when approving the point-conversion rules.

**How to apply:** Create a commission ledger entry only on a newly validated deposit transition after launch, with at most one commission per deposit.
