import {
  DataFrame,
  DataQueryRequest,
  DataQueryResponse,
  DataSourceApi,
  DataSourceInstanceSettings,
  dateTime,
  LoadingState,
  MetricFindValue,
  TestDataSourceResponse,
} from '@grafana/data';
import { z } from 'zod';
import { NullifyClient, Scope } from './api/client';
import { listOwners, listRepositories, OwnerOption, Repository } from './api/directory';
import { queryEvents } from './api/events';
import { queryFindings } from './api/findings';
import { NullifyDataSourceOptions, NullifyQuery, NullifyVariableQueryType } from './types';
import { NullifyVariableSupport } from './variables';

const REQUIRED_ENDPOINTS: Array<[path: string, scope: Scope]> = [
  ['sast/findings', 'finding:list'],
  ['sca/dependencies/findings', 'finding:list'],
  ['secrets/credentials/findings', 'finding:list'],
  ['sast/events', 'finding:read'],
  ['sca/events', 'finding:read'],
  ['secrets/events', 'finding:read'],
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function settingsError({ apiHostUrl, githubOwnerId }: NullifyDataSourceOptions): string | undefined {
  if (!z.url({ protocol: /^https?$/ }).safeParse(apiHostUrl).success) {
    return 'Enter the API host URL, for example https://api.YOUR_NULLIFY_ID.nullify.ai';
  }

  if (apiHostUrl?.endsWith('/')) {
    return 'Remove the slash at the end of the API host URL.';
  }

  if (!/^[1-9]\d*$/.test(String(githubOwnerId ?? ''))) {
    return 'Enter the numeric GitHub owner ID of your organization.';
  }

  return undefined;
}

export class NullifyDataSource extends DataSourceApi<NullifyQuery, NullifyDataSourceOptions> {
  private readonly client: NullifyClient;
  private readonly settings: NullifyDataSourceOptions;

  constructor(instanceSettings: DataSourceInstanceSettings<NullifyDataSourceOptions>) {
    super(instanceSettings);
    this.settings = instanceSettings.jsonData;
    this.client = new NullifyClient(instanceSettings.url ?? '', String(instanceSettings.jsonData.githubOwnerId ?? ''));
    this.variables = new NullifyVariableSupport(this);
  }

  filterQuery(query: NullifyQuery): boolean {
    return Boolean(query.endpoint) && !query.hide;
  }

  async query(request: DataQueryRequest<NullifyQuery>): Promise<DataQueryResponse> {
    const targets = request.targets.filter((target) => this.filterQuery(target));
    const results = await Promise.allSettled(targets.map((target) => this.runQuery(target, request)));

    const errors = results.flatMap((result, index) =>
      result.status === 'rejected' ? [{ refId: targets[index].refId, message: errorMessage(result.reason) }] : []
    );

    return {
      data: results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : [])),
      state: errors.length > 0 ? LoadingState.Error : LoadingState.Done,
      errors,
    };
  }

  private async runQuery(
    { endpoint, refId, queryParameters = {} }: NullifyQuery,
    { range, scopedVars }: DataQueryRequest<NullifyQuery>
  ): Promise<DataFrame> {
    switch (endpoint) {
      case 'sast/summary':
      case 'sca/summary':
      case 'secrets/summary':
        return queryFindings(endpoint, this.client, refId, queryParameters, scopedVars);
      case 'sast/events':
      case 'sca/events':
      case 'secrets/events':
        return queryEvents(endpoint, this.client, refId, queryParameters, range, scopedVars);
      default:
        throw new Error(`Unknown data type "${endpoint}". Select a data type in the query editor.`);
    }
  }

  getRepositories(): Promise<Repository[]> {
    return listRepositories(this.client);
  }

  getOwners(): Promise<OwnerOption[]> {
    return listOwners(this.client);
  }

  async listVariableValues(queryType?: NullifyVariableQueryType): Promise<MetricFindValue[]> {
    switch (queryType) {
      case NullifyVariableQueryType.Repository:
        return (await this.getRepositories()).map(({ repository, repositoryId }) => ({
          text: repository,
          value: repositoryId,
        }));
      case NullifyVariableQueryType.Owner:
        return (await this.getOwners()).map(({ label, value }) => ({ text: label, value }));
      default:
        return [];
    }
  }

  /** Reads one item from every endpoint that queries use, so a success means that dashboards work. */
  async testDatasource(): Promise<TestDataSourceResponse> {
    const invalidSettings = settingsError(this.settings);
    if (invalidSettings) {
      return { status: 'error', message: invalidSettings };
    }

    const fromTime = dateTime().subtract(1, 'day').toISOString();
    const checks = await Promise.allSettled(
      REQUIRED_ENDPOINTS.map(([path, scope]) =>
        this.client.get(
          path,
          scope,
          z.looseObject({ nextToken: z.string() }),
          scope === 'finding:read' ? { limit: 1, fromTime } : { limit: 1 }
        )
      )
    );

    const failures = checks.flatMap((check) => (check.status === 'rejected' ? [errorMessage(check.reason)] : []));
    if (failures.length > 0) {
      return { status: 'error', message: [...new Set(failures)].join('\n') };
    }

    try {
      await Promise.all([this.getOwners(), this.getRepositories()]);
    } catch (error) {
      return {
        status: 'success',
        message: `Connected to Nullify. Findings and events work, but the repository and owner lists do not: ${errorMessage(error)}`,
      };
    }

    return {
      status: 'success',
      message: 'Connected to Nullify. Findings, events, repositories and owners are readable.',
    };
  }
}
