# Changelog

## 1.0.0 (2026-12-22)

The first version for the Grafana plugin catalog. It works with the current Nullify API and needs Grafana 12.3 or later.

### Breaking changes

- Grafana 12.3 is the oldest supported version.
- Findings queries return only open findings. Secrets findings queries have an option to include allowlisted secrets.
- The SCA findings query has one row for each CVE. The columns `vulnerabilityHasFix`, `vulnerabilityTitle`, `vulnerabilitySeverity`, `vulnerabilityCwe`, `vulnerabilityIntroduced`, `vulnerabilityFixed` and `vulnerabilityVersion` are replaced by `suggestedVersion` and `maxSeverity`.
- In secrets queries, `timeStamp` is now `createdAt`, `isBranchHead` is now `isDefaultBranch`, and events no longer have `finding_isBranchHead`.
- The `type` column of events has a prefix, for example `sast-new-finding` instead of `new-finding`. Queries that have the old event types selected continue to work.

### Fixed

- All queries, variables and lists work again with the current Nullify API.
- Queries read all pages of results, up to 5,000 rows, and show a warning when there are more.
- Events after the end of the dashboard time range are no longer shown.
- Variables work in repeated panels.
- One failed query no longer hides the results of the other queries in a panel.
- A repository variable without a value shows an error instead of the findings of all repositories.

### Added

- Error messages for rejected tokens, missing permissions, wrong addresses, rate limits and server errors.
- **Save & test** checks every endpoint that queries use.
- New unallowlisted finding events for SCA and secrets.
- An example dashboard, and a sample API to try the plugin without a Nullify account.

### Security

- Grafana accepts only the read requests that the plugin needs, so dashboard users cannot use the API token for other Nullify operations.

## 0.8.8 (2024-07-30)

The last release before the plugin catalog version.
