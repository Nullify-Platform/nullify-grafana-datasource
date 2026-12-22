import { DataFrame, FieldType, ScopedVars, TimeRange } from '@grafana/data';
import { z } from 'zod';
import { EventsEndpoint, NullifyQueryParameters } from '../types';
import { NullifyClient } from './client';
import { resolveOwnerNames, resolveRepositoryIds, resolveTextValues } from './filters';
import { Column, FileOwnersSchema, formatOwners, toFrame } from './frames';

const PAGE_SIZE = 100;

/** The event types of each endpoint, with the labels that the query editor shows. */
export const EVENT_TYPES: Record<EventsEndpoint, Record<string, string>> = {
  'sast/events': {
    'sast-new-branch-summary': 'New branch summary',
    'sast-new-finding': 'New finding',
    'sast-new-fix': 'New fix',
    'sast-new-allowlisted-finding': 'New allowlisted finding',
    'sast-new-unallowlisted-finding': 'New unallowlisted finding',
    'sast-new-pull-request-finding': 'New pull request finding',
    'sast-new-pull-request-fix': 'New pull request fix',
  },
  'sca/events': {
    'sca-new-branch-summary': 'New branch summary',
    'sca-new-finding': 'New finding',
    'sca-new-fix': 'New fix',
    'sca-new-allowlisted-finding': 'New allowlisted finding',
    'sca-new-unallowlisted-finding': 'New unallowlisted finding',
    'sca-new-pull-request-finding': 'New pull request finding',
    'sca-new-pull-request-fix': 'New pull request fix',
  },
  'secrets/events': {
    'secrets-new-finding': 'New finding',
    'secrets-new-allowlisted-finding': 'New allowlisted finding',
    'secrets-new-unallowlisted-finding': 'New unallowlisted finding',
  },
};

// An event can arrive without its data when it is too large for one API response.
const EventSchema = z.object({
  id: z.string(),
  time: z.string(),
  type: z.string(),
  repository: z.string().nullish(),
  branch: z.string().nullish(),
  data: z
    .object({
      repositoryName: z.string().nullish(),
      gitRepositoryProvider: z
        .object({ github: z.object({ repositoryName: z.string().nullish() }).nullish() })
        .nullish(),
      branch: z.string().nullish(),
      commit: z.string().nullish(),
      numCritical: z.number().nullish(),
      numHigh: z.number().nullish(),
      numMedium: z.number().nullish(),
      numLow: z.number().nullish(),
      numUnknown: z.number().nullish(),
      fileOwners: FileOwnersSchema,
      finding: z
        .object({
          id: z.string().nullish(),
          repository: z.string().nullish(),
          branch: z.string().nullish(),
          secretType: z.string().nullish(),
          filePath: z.string().nullish(),
          author: z.string().nullish(),
          commit: z.string().nullish(),
          ruleId: z.string().nullish(),
          entropy: z.number().nullish(),
          isAllowlisted: z.boolean().nullish(),
          fileOwners: FileOwnersSchema,
        })
        .nullish(),
    })
    .nullish(),
});
type NullifyEvent = z.infer<typeof EventSchema>;

function eventRepository({ data, repository }: NullifyEvent): string | undefined {
  return (
    data?.finding?.repository ||
    data?.repositoryName ||
    data?.gitRepositoryProvider?.github?.repositoryName ||
    repository ||
    undefined
  );
}

function eventBranch({ data, branch }: NullifyEvent): string | undefined {
  return data?.branch || data?.finding?.branch || branch || undefined;
}

const SUMMARY_COLUMNS: Array<Column<NullifyEvent>> = [
  ['id', FieldType.string, (event) => event.id],
  ['time', FieldType.time, (event) => Date.parse(event.time)],
  ['type', FieldType.string, (event) => event.type],
  ['numCritical', FieldType.number, (event) => event.data?.numCritical],
  ['numHigh', FieldType.number, (event) => event.data?.numHigh],
  ['numMedium', FieldType.number, (event) => event.data?.numMedium],
  ['numLow', FieldType.number, (event) => event.data?.numLow],
  ['numUnknown', FieldType.number, (event) => event.data?.numUnknown],
  ['repository', FieldType.string, eventRepository],
  ['branch', FieldType.string, eventBranch],
  ['owners', FieldType.string, (event) => formatOwners(event.data?.fileOwners ?? event.data?.finding?.fileOwners)],
];

const SECRETS_COLUMNS: Array<Column<NullifyEvent>> = [
  ['id', FieldType.string, (event) => event.id],
  ['timestamp', FieldType.time, (event) => Date.parse(event.time)],
  ['type', FieldType.string, (event) => event.type],
  ['commit', FieldType.string, (event) => event.data?.commit],
  ['repository', FieldType.string, eventRepository],
  ['branch', FieldType.string, eventBranch],
  ['finding_id', FieldType.string, (event) => event.data?.finding?.id],
  ['finding_secretType', FieldType.string, (event) => event.data?.finding?.secretType],
  ['finding_filePath', FieldType.string, (event) => event.data?.finding?.filePath],
  ['finding_author', FieldType.string, (event) => event.data?.finding?.author],
  ['finding_commit', FieldType.string, (event) => event.data?.finding?.commit],
  ['finding_ruleId', FieldType.string, (event) => event.data?.finding?.ruleId],
  ['finding_entropy', FieldType.number, (event) => event.data?.finding?.entropy],
  ['finding_isAllowlisted', FieldType.boolean, (event) => event.data?.finding?.isAllowlisted],
];

/** Adds the product prefix that event types saved by plugin versions before 1.0 do not have. */
export function resolveEventTypes(endpoint: EventsEndpoint, saved: string[] = []): string[] {
  const product = endpoint.split('/')[0];
  return [...new Set(saved.map((type) => (type.startsWith(`${product}-`) ? type : `${product}-${type}`)))];
}

export async function queryEvents(
  endpoint: EventsEndpoint,
  client: NullifyClient,
  refId: string,
  parameters: NullifyQueryParameters,
  range: TimeRange,
  scopedVars?: ScopedVars
): Promise<DataFrame> {
  const columns = endpoint === 'secrets/events' ? SECRETS_COLUMNS : SUMMARY_COLUMNS;
  const eventTypes = resolveEventTypes(endpoint, parameters.eventTypes);
  const available = eventTypes.filter((type) => type in EVENT_TYPES[endpoint]);
  const unavailable = eventTypes.filter((type) => !available.includes(type));
  const warnings = unavailable.map(
    (type) => `Nullify no longer has the event type ${type}. Select other event types in the query.`
  );

  if (available.length === 0 && unavailable.length > 0) {
    return toFrame(refId, columns, [], warnings);
  }

  const branches = resolveTextValues(parameters.branch, scopedVars);
  const isAfterRange = (event: NullifyEvent) => Date.parse(event.time) > range.to.valueOf();

  const { items, isTruncated } = await client.getAllPages(
    {
      path: endpoint,
      scope: 'finding:read',
      itemsKey: 'events',
      itemSchema: EventSchema,
      params: {
        githubRepositoryId: resolveRepositoryIds(parameters.githubRepositoryIdsOrQueries, scopedVars),
        fileOwnerName: resolveOwnerNames(parameters.ownerNamesOrQueries, scopedVars),
        eventType: available.length > 0 ? available : Object.keys(EVENT_TYPES[endpoint]),
        fromTime: range.from.toISOString(),
        sort: 'asc',
      },
      pageSize: PAGE_SIZE,
    },
    (page) => page.some(isAfterRange)
  );

  // A page is not in time order when the API filters it by owner.
  const sorted = [...items].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const events = sorted.filter(
    (event) => !isAfterRange(event) && (!branches || branches.includes(eventBranch(event) ?? ''))
  );

  if (isTruncated) {
    warnings.push(
      `Only the oldest ${items.length} events in this time range were read, up to ${sorted.at(-1)?.time}. Use a shorter time range, or filter by event type or repository.`
    );
  }

  return toFrame(refId, columns, events, warnings);
}
