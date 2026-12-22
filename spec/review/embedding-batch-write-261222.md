---
gusta-kind: review
---
# REVIEW embedding-batch-write-261222
> st:converted@261222 | scope:apps/api | at:6bd21858 | base:ARCH@10

## summary
Write a job's embeddings in bounded batches instead of one committed statement per neuron.

## findings
- F1 [o] P2 `apps/api/internal/memory/pg/store.go:234` sends one autocommitted upsert per neuron. `embed` jobs carry a launch's neurons and `consolidate` jobs carry the whole replay set (CONSOL-12), so a job with 300 live neurons costs 300 round trips and commits (counted from the loop). Elapsed time is not yet measured. →T450 →T453
- F2 [?] P3 `GetUniverse` reads and decodes gist ladders its response never carries. A sub-bullet of MEM-15 speaks of the next read, so its meaning needs the owner's decision before the read is narrowed. Held.
- F3 [?] P2 `apps/api/internal/memory/pg/purge.go` deletes a user's `embeddings` before their `neurons`, so an embedding write in flight can deadlock with the withdrawal purge. T453's worker reproduced 40P01 with the base statement and with the batch; the write lost and the purge went on in both. Existing at 6bd21858 and about account-data deletion, so it is held for the owner.

## notes
- Same eligibility per neuron: running job, live lease generation, matching target and revision, unsealed neuron. An ineligible neuron is skipped without stopping the others (MEM-14, MEM-18). No migration, index, interface or provider change.
- Lock rows in neuron id order. Read the other writers that lock several neurons and state whether a lock-order conflict is possible. A database error now rolls back one batch instead of keeping its earlier neurons; the job retry writes them again.
- Measure on the isolated integration-test database, never the dev database: one claimed job with 300 live targets and 1,024-dimension vectors, base and candidate alternating, at least 10 runs each. Require at most `ceil(300 / batch)` write statements and at least 50% lower median wall time. Also measure 10 neurons, which may not be slower by more than 10% or the MAD, whichever is larger.
- The gain is worker time and database load. No request latency change is claimed.
- T453 repeated the timing with 20 alternating samples: 300 neurons take 90.85 ms against 232.29 ms with table statistics, and 252.81 ms against 234.00 ms on never-analyzed tables, where the planner picks a nested loop. The gain depends on PostgreSQL having statistics; T450's run without them had shown 61% lower.
