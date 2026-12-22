# Changelog

## 1.0.0 (2026-12-22)

The first version for the Grafana plugin catalog. It works with the current Nullify API and needs Grafana 12.3 or later.

### Breaking changes

- Grafana 12.3 is the oldest supported version.
- Findings queries return only open findings. Secrets findings queries also return allowlisted secrets, unless you turn off **Include allowlisted secrets**. Archived, fixed and dismissed secrets are never returned.
- The SCA findings query has one row for each CVE. The columns `vulnerabilityHasFix`, `vulnerabilityTitle`, `vulnerabilitySeverity`, `vulnerabilityCwe`, `vulnerabilityIntroduced`, `vulnerabilityFixed` and `vulnerabilityVersion` are replaced by `suggestedVersion` and `maxSeverity`.
- In secrets queries, `timeStamp` is now `createdAt`, `isBranchHead` is now `isDefaultBranch`, and events no longer have `finding_isBranchHead`.
- The `type` column of events has a prefix, for example `sast-new-finding` instead of `new-finding`. Queries that have the old event types selected continue to work, except for the next change.
- The Nullify API no longer has the SAST event types `new-pull-request-allowlisted-finding` and `new-pull-request-unallowlisted-finding`. A query that selects them shows a warning and returns no events for them.
- In owner variables, the value of **No owner** is now `(no owner)` instead of an empty value.
- An API host URL that ends with a slash shows an error. Remove the slash in the data source settings.

### Fixed

- All queries, variables and lists work again with the current Nullify API.
- Queries read all pages of results, up to 5,000 rows, and show a warning when there are more.
- Events after the end of the dashboard time range are no longer shown.
- Variables work in repeated panels.
- One failed query no longer hides the results of the other queries in a panel.
- A repository or owner variable without a value shows an error instead of the wrong findings.
- Variables with several values, and the custom all value `*`, work in all filters.
- **Include allowlisted secrets** no longer hides the open secrets when it is on, and hides the allowlisted secrets when it is off.
- Events are in time order.

### Added

- Error messages for rejected tokens, missing permissions, wrong addresses, rate limits and server errors.
- **Save & test** checks every endpoint that queries use.
- New unallowlisted finding events for SCA and secrets.
- An example dashboard, and a sample API to try the plugin without a Nullify account.

### Security

- Users who can query the data source can use the API token only for `GET` requests to the paths that the plugin reads and the paths below them. The permissions of the token still apply.

## 0.8.8 (2024-07-30)

The last release before the plugin catalog version.
