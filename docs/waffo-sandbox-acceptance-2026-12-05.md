# Waffo sandbox acceptance — 2026-12-05

Scope: isolated payment-test branch and its verified test database. No live charges or production checkout authorization.

## Evidence

- 2026-12-05: CAL01 ($6.99) and BOOK01 ($4.99) actual sandbox paid/fulfilled, verified server settlement, entitlements, and private recovery: https://github.com/chenmu2024/Advent-Together/actions/runs/47505436753 .
- Back to merchant without payment and no delivery: https://github.com/chenmu2024/Advent-Together/actions/runs/47506019776 .
- User manually completed GIFT01 ($1.99) and supplied the verified receipt showing paid/fulfilled and Waffo sandbox decline screen; merchant transaction list showed successful Visa 0110 and pending Visa 0220. The user then performed a full sandbox refund.
- 2026-12-05 10:35 UTC, read-only verification: https://github.com/chenmu2024/Advent-Together/actions/runs/47509646608 (attempt 2, job 145643317735). Refunded gift b50e4fa0…: refunded/fulfilled, charged 199 cents, refunded 199 cents, active entitlements 0, original message retained once with classic wrapping. Unpaid gift e0740083…: pending/pending, no charge, no refund, zero entitlements, zero messages. REAL GIFT REFUND AND UNPAID NON-DELIVERY: PASS.

## Closure

Temporary refund diagnostic endpoint and its one-off runner are retired; no additional payment or refund is requested. Keep commerce, signature, and abuse tests in the regular sandbox CI. A decline is intentionally represented as unpaid/pending locally, not a completed sale. The refunded order retains fulfillment history; its paid entitlement is revoked.

This establishes three representative product flows and one actual gift refund. It does not establish live credentials, all 18 production SKUs, merchant approval, or production payment acceptance. Keep live checkout disabled until separate production readiness requirements are met.
