import { DataSourceJsonData } from '@grafana/data';
import { DataQuery } from '@grafana/schema';

export interface NullifyDataSourceOptions extends DataSourceJsonData {
  apiHostUrl?: string;
  githubOwnerId?: number | string;
}

export interface NullifySecureJsonData {
  apiKey?: string;
}

export enum NullifyVariableQueryType {
  Repository = 'Repository',
  Owner = 'Owner',
}

export interface NullifyVariableQuery extends DataQuery {
  queryType?: NullifyVariableQueryType;
}

export type FindingsEndpoint = 'sast/summary' | 'sca/summary' | 'secrets/summary';
export type EventsEndpoint = 'sast/events' | 'sca/events' | 'secrets/events';
export type NullifyEndpoint = FindingsEndpoint | EventsEndpoint;

export interface NullifyQueryParameters {
  githubRepositoryIdsOrQueries?: Array<number | string>;
  ownerNamesOrQueries?: string[];
  severity?: string;
  package?: string;
  branch?: string;
  secretType?: string;
  isAllowlisted?: boolean;
  eventTypes?: string[];
}

export interface NullifyQuery extends DataQuery {
  endpoint?: NullifyEndpoint;
  queryParameters?: NullifyQueryParameters;
}
