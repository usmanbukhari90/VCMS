# Vessels and ownership (FR1 - FR5)

Files: `database/03_ownership.sql`, `08_seed_ownership.sql`, `transactions.sql`,
`server/routes/ownership.js`, pages *Vessels*, *Companies*, *Ownership*.

## Following a ship to its real owner

A ship's registered owner is often a shell company. `company.parent_company_id`
links each company to the one above it. The number of levels is not known in
advance, so a fixed number of joins is not enough. `sp_trace_ownership` uses a
**recursive CTE**:

1. The *anchor* selects the companies that hold a role on the vessel today.
2. The *recursive step* joins each company to its parent, one level per round.
3. It stops when a company has no parent. That is the top-level owner.

Example: MT Gulf Horizon → Crescent Tide Shipping SA (Liberia) → Blue Lagoon Trading
Ltd (Panama) → Meridian Apex Holdings (Malta).

`vw_hidden_controllers` walks the other way, from every top-level company down to its
ships. It keeps those with more than one vessel through more than one company (FR5).

## Rules in triggers

- **`trg_ownership_no_overlap_ins` / `_upd`**: two periods overlap when each starts
  before the other ends. An open end date counts as 9999-12-31.
- **`trg_company_no_cycle`**: if A owned B and B owned A, the recursive query would never
  finish. Before a parent changes, the trigger climbs from the new parent and rejects
  the change if it meets the company itself.

## Transactions

`sp_transfer_ownership` closes the old record and opens the new one. If the second
statement fails, the vessel must not be left without an owner. Both statements are in
one transaction, and the `EXIT HANDLER` rolls back and passes the error on.

`database/transactions.sql` shows this and three more examples: rollback, savepoint,
and row locking with two connections.
