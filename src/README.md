# Nullify data source for Grafana

Show security findings from [Nullify](https://www.nullify.ai) in Grafana dashboards. Nullify finds vulnerabilities in your code (SAST), your dependencies (SCA) and your secrets. With this data source you can:

- Show the open findings of each repository, team or severity.
- Follow how the number of open findings changes over time.
- Put security data next to the operational data that your teams already use.

![Security overview dashboard with sample data](https://raw.githubusercontent.com/Nullify-Platform/nullify-grafana-datasource/main/src/img/screenshots/dashboard.png)

## Requirements

- Grafana 12.3 or later.
- A Nullify account that is connected to a GitHub organization. Organizations on GitLab, Bitbucket and Azure DevOps are not supported yet.
- A Nullify API token. An administrator of your Nullify account can create one.

## Create an API token

1. In Nullify, open **Settings > Access > API access** and select **Generate token**.
2. For **Access level**, select **Read-only**.
3. Turn on **Limit permissions** and keep only these permissions:

   | Permission     | Used for                                                            |
   | -------------- | ------------------------------------------------------------------- |
   | `finding:list` | The findings queries                                                |
   | `finding:read` | The events queries                                                  |
   | `config:read`  | The lists of repositories and owners in the editor and in variables |

   You can leave out `config:read`. You then type repository IDs and owner names instead of selecting them.

4. Copy the token. Nullify shows it only once. Tokens expire, so make a note to replace the token before its expiry date.

See the [Nullify authentication documentation](https://docs.nullify.ai/api-reference/api-reference/authentication) for more about tokens.

## Configure the data source

| Setting             | Value                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **API host URL**    | The address of your Nullify API, for example `https://api.YOUR_NULLIFY_ID.nullify.ai`, without a slash at the end                      |
| **GitHub owner ID** | The numeric ID of your GitHub organization. It is the `id` value at `https://api.github.com/orgs/YOUR_ORGANIZATION`                    |
| **API token**       | The token that you created. Grafana stores it encrypted and adds it to requests on the server, so it is never sent back to the browser |

Select **Save & test**. The test reads from each Nullify endpoint that the queries use, and tells you which permission is missing if one fails.

The data source only reads data. Grafana accepts only the read requests that the queries need, so a dashboard user cannot use the token for other Nullify operations.

## Query data

Select a **Data type**, then filter by repository, by owner, or by the other fields that the data type has.

| Data type            | One row for each                                      | Uses the dashboard time range |
| -------------------- | ----------------------------------------------------- | ----------------------------- |
| **SAST findings**    | Open code finding                                     | No, shows the current state   |
| **SCA findings**     | CVE in an open dependency finding                     | No, shows the current state   |
| **Secrets findings** | Open exposed credential, without the credential value | No, shows the current state   |
| **SAST events**      | Change to a code finding, or branch summary           | Yes                           |
| **SCA events**       | Change to a dependency finding, or branch summary     | Yes                           |
| **Secrets events**   | Change to an exposed credential                       | Yes                           |

To chart open findings over time, query SAST events or SCA events with the **New branch summary** event type. Each summary has the number of open findings for each severity.

One query reads at most 5,000 findings or events. The panel shows a warning when there are more. Use a shorter time range or a filter to see the rest.

Alerting is not supported.

## Dashboard variables

Add a variable of the type **Query**, select the Nullify data source, and select **Repository** or **Owner**. You can then use the variable, for example `$repository`, in the filters of a query. For a variable with an **All** option, set the custom all value to `*`.

## Example dashboard

Import the [example dashboard](https://github.com/Nullify-Platform/nullify-grafana-datasource/blob/main/provisioning/dashboards/nullify-overview.json) to start with charts for all data types.

## Get help

- Report a problem or ask for a feature in [GitHub issues](https://github.com/Nullify-Platform/nullify-grafana-datasource/issues).
- Contact Nullify support at [support@nullify.ai](mailto:support@nullify.ai).
