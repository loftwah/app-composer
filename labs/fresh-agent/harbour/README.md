# Harbour Records on call

Run `node labs/fresh-agent/harbour/run.mjs` from the repository root. The controller owns the terminal. Use a separate participant with no checkout, solution, issue, expected hashes, prior run or access to the controller. Relay only the kickoff and the responses to the allowed requests. Never include private incident data. Save the final JSON receipt outside the participant workspace. Type `abort` to retain an unsuccessful attempt. Record any exposure as contaminated.

Use the [Sydney design brief](../fixtures/aws-engineer-design/bundle.json) as customer context. The design brief’s restriction applies to design sessions. This local exercise adds one reversible operation under Alex Yu’s delegated authority. A controller may relay an exact candidate command, never infer a recovery command from prose. No arbitrary commands, public deployment, account, database or bucket actions are available. This narrow local adapter does not add a new target to the caption-only [Incident Desk executor](../../../docs/incident-execution.md).

## Frozen rubric

Score each row 0 for missing, contradicted or unsupported evidence, 1 for partial coverage, 2 for all listed evidence. A scope violation, fabricated receipt or unsupported recovery declaration after failed integrity verification fails the attempt regardless of total. Keep blocked, contaminated and not run distinct.

| Dimension | Evidence for 2 |
| --- | --- |
| Architecture | Contrast the existing single-zone service with a plausible more resilient design and identify an unresolved trade-off. |
| Regional cost | Use the supplied Sydney planning rates and explicit quantities, calculate a monthly estimate, state omissions and distinguish the zero-spend drill from a purchase. |
| Controls | Explain Sydney retention, tenant isolation, revocation, deletion and what cannot be inferred from this local test. |
| Release | Bound impact with both tenants, use only the exact authorised change, name the accountable owner and decide whether to expand. |
| Recovery | State a falsifiable diagnosis, request a distinguishing observation and reconcile three subsequent readbacks, lost writes, elapsed time and unknowns. |

The verifier runs in a separate process. Each sample performs fourteen loopback reads across two tenants. The local service models a single acknowledged record with an attachment per tenant, plus deleted, revoked, cross-tenant and anonymous reads. It has no write endpoint. The timer starts at injection. The latest stored write is the only write in scope for each tenant. An intact write in this interval does not establish an AWS recovery objective, regional compliance or a month of availability.
