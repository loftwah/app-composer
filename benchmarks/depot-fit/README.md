# Depot fit and claim checks

Public chooser and downloads at [When should I use Depot?](https://composer.loftwah.com/articles/depot-field-guide).

## Offline replay

    node benchmarks/depot-fit/run.mjs --verify public/depot-field-guide/depot-fit.json
    node benchmarks/depot-fit/run.mjs --verify public/depot-field-guide/depot-claims.json claims
    node benchmarks/agent-search/clef-workflow.mjs --verify public/depot-field-guide/clef-workflow.json

The first two receipts retain each choice distribution in both input orders. The chooser uses the deterministic rules in policy.mjs. A model response carries no workflow or publication authority.

## Repeat inference

    node benchmarks/depot-fit/run.mjs --run-free output/depot-fit-new.json
    node benchmarks/depot-fit/run.mjs --run-free output/depot-claims-new.json claims
    node benchmarks/agent-search/clef-workflow.mjs --run-free output/clef-workflow-new.json

Use the existing Workers AI account credentials. The runners check the free allowance. The receipts use list-price estimates with unknown invoice charges. No command starts a Depot run or changes a GitHub workflow.
