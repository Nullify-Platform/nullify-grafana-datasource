import {
  CoreApp,
  DataFrame,
  DataQueryRequest,
  DataSourceInstanceSettings,
  dateTime,
  FieldType,
  LoadingState,
} from '@grafana/data';
import { BackendSrvRequest } from '@grafana/runtime';
import { of, throwError } from 'rxjs';
import { NullifyDataSource } from './datasource';
import { NullifyDataSourceOptions, NullifyQuery, NullifyVariableQueryType } from './types';

const fetchMock = jest.fn();
const variables: Record<string, string | string[]> = {
  $repository: ['1001', '1002'],
  $severity: ['HIGH', 'LOW'],
  $all: '*',
  $missing: '',
  $branch: 'main',
};

jest.mock('@grafana/runtime', () => ({
  ...jest.requireActual('@grafana/runtime'),
  getBackendSrv: () => ({ fetch: fetchMock }),
  getTemplateSrv: () => ({
    replace: (value: string, _scopedVars: unknown, format: (selected: string | string[]) => string) =>
      value in variables ? format(variables[value]) : value,
  }),
}));

const RANGE_START = dateTime('2026-03-01T00:00:00.000Z');
const RANGE_END = dateTime('2026-03-02T00:00:00.000Z');

const SAST_FINDING = {
  id: 'sast-1',
  severity: 'HIGH',
  cwe: 79,
  language: 'Go',
  filePath: 'cmd/main.go',
  isAllowlisted: false,
  repository: 'storefront',
  branch: 'main',
  fileOwners: [
    { name: 'example-org/web', type: 'team' },
    { name: 'sample-user', type: 'username' },
  ],
};

const SCA_FINDING = {
  id: 'sca-1',
  isDirect: true,
  package: 'example-http',
  packageFilePath: 'package.json',
  version: '1.0.0',
  suggestedVersion: '1.0.1',
  filePath: 'package-lock.json',
  numCritical: 0,
  numHigh: 2,
  numMedium: 0,
  numLow: 0,
  numUnknown: 0,
  vulnerabilitiesMaxSeverity: 'HIGH',
  vulnerabilitiesCVEIds: ['CVE-0000-0001', 'CVE-0000-0002'],
  repository: 'storefront',
  branch: 'main',
  fileOwners: null,
};

const SECRETS_FINDING = {
  id: 'secrets-1',
  secretType: 'private-key',
  filePath: 'config/sample.env',
  author: 'sample-user',
  createdAt: '2026-03-01T10:00:00Z',
  ruleId: 'private-key',
  entropy: 4.2,
  repository: 'storefront',
  branch: 'main',
  isDefaultBranch: true,
  isAllowlisted: false,
  isResolved: false,
  isArchived: false,
  isFalsePositive: false,
  match: 'REDACTED-MATCH',
  fileOwners: null,
};

const ALLOWLISTED_SECRET = { ...SECRETS_FINDING, isAllowlisted: true, isResolved: true };

const GIT_PROVIDER = {
  id: 'GitHub',
  github: { owner: 'example-org', repositoryName: 'storefront', repositoryId: 1001 },
};

const summaryEvent = (id: string, time: string, branch = 'main') => ({
  id,
  time,
  type: 'sast-new-branch-summary',
  data: {
    gitRepositoryProvider: GIT_PROVIDER,
    branch,
    numCritical: 1,
    numHigh: 2,
    numMedium: 3,
    numLow: 4,
    numUnknown: 0,
  },
});

function createDataSource(jsonData: NullifyDataSourceOptions = {}) {
  return new NullifyDataSource({
    url: '/proxy',
    jsonData: { apiHostUrl: 'https://api.example.com', githubOwnerId: 1000, ...jsonData },
  } as DataSourceInstanceSettings<NullifyDataSourceOptions>);
}

function createRequest(...targets: NullifyQuery[]): DataQueryRequest<NullifyQuery> {
  return {
    requestId: 'test',
    app: CoreApp.Dashboard,
    interval: '1m',
    intervalMs: 60_000,
    startTime: 0,
    timezone: 'utc',
    scopedVars: {},
    range: { from: RANGE_START, to: RANGE_END, raw: { from: RANGE_START, to: RANGE_END } },
    targets,
  };
}

function toRows(frame: DataFrame) {
  return Array.from({ length: frame.length }, (_, index) =>
    Object.fromEntries(frame.fields.map((field) => [field.name, field.values[index]]))
  );
}

const respondWith = (...pages: unknown[]) =>
  pages.forEach((data) => fetchMock.mockReturnValueOnce(of({ status: 200, data })));

const sentParams = () => fetchMock.mock.calls.map(([request]: [BackendSrvRequest]) => request.params);

beforeEach(() => fetchMock.mockReset());

describe('findings queries', () => {
  it.each<[string, NullifyQuery, unknown[], string, object, object[]]>([
    [
      'SAST',
      { refId: 'A', endpoint: 'sast/summary', queryParameters: { severity: 'HIGH' } },
      [SAST_FINDING],
      '/proxy/sast/findings',
      { severity: 'HIGH', isResolved: false },
      [{ id: 'sast-1', formatted_severity: 'S2 - HIGH', cwe: 'CWE-079', owners: 'example-org/web, sample-user' }],
    ],
    [
      'SCA, with one row for each CVE',
      { refId: 'A', endpoint: 'sca/summary', queryParameters: { package: 'example-http' } },
      [SCA_FINDING, { ...SCA_FINDING, id: 'sca-2', vulnerabilitiesCVEIds: null }],
      '/proxy/sca/dependencies/findings',
      { package: 'example-http', isResolved: false },
      [
        { id: 'sca-1', vulnerabilityCveId: 'CVE-0000-0001', maxSeverity: 'HIGH', suggestedVersion: '1.0.1' },
        { id: 'sca-1', vulnerabilityCveId: 'CVE-0000-0002', maxSeverity: 'HIGH', suggestedVersion: '1.0.1' },
        { id: 'sca-2', vulnerabilityCveId: undefined },
      ],
    ],
    [
      'open secrets',
      {
        refId: 'A',
        endpoint: 'secrets/summary',
        queryParameters: { branch: '$branch', secretType: 'private-key', isAllowlisted: false },
      },
      [SECRETS_FINDING],
      '/proxy/secrets/credentials/findings',
      { branch: 'main', secretType: 'private-key', isResolved: false },
      [{ id: 'secrets-1', createdAt: Date.parse('2026-03-01T10:00:00Z'), isDefaultBranch: true }],
    ],
    [
      'open and allowlisted secrets by default, without the others that are resolved',
      { refId: 'A', endpoint: 'secrets/summary' },
      [
        SECRETS_FINDING,
        { ...ALLOWLISTED_SECRET, id: 'allowlisted' },
        { ...ALLOWLISTED_SECRET, id: 'allowlisted-lifecycle', lifecycleReason: 'allowlisted' },
        { ...ALLOWLISTED_SECRET, id: 'archived', isArchived: true },
        { ...ALLOWLISTED_SECRET, id: 'fixed', isFixed: true },
        { ...ALLOWLISTED_SECRET, id: 'duplicate', isDuplicate: true },
        { ...ALLOWLISTED_SECRET, id: 'rotated', lifecycleReason: 'credential_rotated_or_revoked' },
        { ...SECRETS_FINDING, id: 'dismissed', isResolved: true, lifecycleReason: 'archived' },
      ],
      '/proxy/secrets/credentials/findings',
      { isFalsePositive: false },
      [{ id: 'secrets-1' }, { id: 'allowlisted', isAllowlisted: true }, { id: 'allowlisted-lifecycle' }],
    ],
  ])('reads %s', async (_, query, findings, url, params, rows) => {
    respondWith({ findings, nextToken: '' });

    const response = await createDataSource().query(createRequest(query));

    expect(response.errors).toEqual([]);
    expect(toRows(response.data[0])).toEqual(rows.map((row) => expect.objectContaining(row)));
    expect(fetchMock.mock.calls[0][0].url).toBe(url);
    expect(JSON.parse(JSON.stringify(sentParams()[0]))).toEqual({ githubOwnerId: '1000', limit: 100, ...params });
  });

  it('never returns the matched secret text', async () => {
    respondWith({ findings: [SECRETS_FINDING], nextToken: '' });

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'secrets/summary' }));

    expect(JSON.stringify(response.data)).not.toContain(SECRETS_FINDING.match);
  });

  it('returns typed columns when there are no findings', async () => {
    respondWith({ findings: null, nextToken: '' });

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'sast/summary' }));

    expect(response.data[0]).toMatchObject({ length: 0, refId: 'A' });
    expect(response.data[0].fields[0]).toMatchObject({ name: 'id', type: FieldType.string });
  });

  it('continues past a page that the owner filter emptied', async () => {
    respondWith({ findings: [], nextToken: 'second' }, { findings: [SAST_FINDING], nextToken: '' });

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'sast/summary' }));

    expect(response.data[0]).toHaveLength(1);
    expect(sentParams().map((params) => params?.nextToken)).toEqual([undefined, 'second']);
  });

  it('warns when it stops before the last page', async () => {
    fetchMock.mockReturnValue(of({ status: 200, data: { findings: [SAST_FINDING], nextToken: 'more' } }));

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'sast/summary' }));

    expect(fetchMock).toHaveBeenCalledTimes(50);
    expect(response.data[0].meta.notices[0]).toMatchObject({
      severity: 'warning',
      text: expect.stringContaining('50'),
    });
  });

  it.each<[string, NullifyQuery['queryParameters'], object]>([
    ['numeric IDs saved by older versions', { githubRepositoryIdsOrQueries: [1001] }, { githubRepositoryId: ['1001'] }],
    [
      'a multi-value variable',
      { githubRepositoryIdsOrQueries: ['$repository'] },
      { githubRepositoryId: ['1001', '1002'] },
    ],
    ['all repositories', { githubRepositoryIdsOrQueries: ['$all'] }, { githubRepositoryId: undefined }],
    ['no selection', { githubRepositoryIdsOrQueries: [], ownerNamesOrQueries: [] }, { githubRepositoryId: undefined }],
    ['all owners', { ownerNamesOrQueries: ['*'] }, { fileOwnerName: undefined }],
    ['no owner, as saved by older versions', { ownerNamesOrQueries: [''] }, { fileOwnerName: [''] }],
    ['no owner', { ownerNamesOrQueries: ['(no owner)'] }, { fileOwnerName: [''] }],
    ['every severity', { severity: '$all' }, { severity: undefined }],
  ])('filters by %s', async (_, queryParameters, expected) => {
    respondWith({ findings: [], nextToken: '' });

    await createDataSource().query(createRequest({ refId: 'A', endpoint: 'sast/summary', queryParameters }));

    expect(sentParams()[0]).toEqual({ githubOwnerId: '1000', isResolved: false, limit: 100, ...expected });
  });

  it.each<[string, NullifyQuery, object[]]>([
    [
      'severity',
      { refId: 'A', endpoint: 'sast/summary', queryParameters: { severity: '$severity' } },
      [{ severity: 'HIGH' }, { severity: 'LOW' }],
    ],
    [
      'package',
      { refId: 'A', endpoint: 'sca/summary', queryParameters: { package: '$severity' } },
      [{ package: 'HIGH' }, { package: 'LOW' }],
    ],
    [
      'branch and secret type',
      {
        refId: 'A',
        endpoint: 'secrets/summary',
        queryParameters: { branch: '$severity', secretType: '$repository' },
      },
      [
        { branch: 'HIGH', secretType: '1001' },
        { branch: 'HIGH', secretType: '1002' },
        { branch: 'LOW', secretType: '1001' },
        { branch: 'LOW', secretType: '1002' },
      ],
    ],
  ])('sends one request for each value of a multi-value %s variable', async (_, query, expected) => {
    fetchMock.mockReturnValue(of({ status: 200, data: { findings: [], nextToken: '' } }));

    await createDataSource().query(createRequest(query));

    expect(sentParams()).toEqual(expected.map((params) => expect.objectContaining(params)));
  });

  it.each<[string, NullifyDataSourceOptions, NullifyQuery['queryParameters'], string]>([
    [
      'a repository variable without a value',
      {},
      { githubRepositoryIdsOrQueries: ['$missing'] },
      'numeric GitHub repository IDs',
    ],
    ['an owner variable without a value', {}, { ownerNamesOrQueries: ['$missing'] }, '"$missing" has no value'],
    ['an API host URL that ends with a slash', { apiHostUrl: 'https://api.example.com/' }, {}, 'Remove the slash'],
  ])('refuses %s without a request', async (_, jsonData, queryParameters, message) => {
    const response = await createDataSource(jsonData).query(
      createRequest({ refId: 'A', endpoint: 'sast/summary', queryParameters })
    );

    expect(response.errors).toEqual([{ refId: 'A', message: expect.stringContaining(message) }]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('events queries', () => {
  it('reads forward from the start of the time range and stops after its end', async () => {
    respondWith(
      { events: [summaryEvent('1', '2026-03-01T01:00:00Z')], nextToken: 'second' },
      {
        events: [
          summaryEvent('2', '2026-03-01T02:00:00Z', 'feature'),
          summaryEvent('3', '2026-03-01T03:00:00Z'),
          summaryEvent('4', '2026-03-02T00:00:01Z'),
        ],
        nextToken: 'third',
      }
    );

    const response = await createDataSource().query(
      createRequest({
        refId: 'A',
        endpoint: 'sast/events',
        queryParameters: { branch: 'main', eventTypes: ['new-branch-summary'] },
      })
    );

    expect(toRows(response.data[0])).toEqual([
      expect.objectContaining({
        id: '1',
        time: Date.parse('2026-03-01T01:00:00Z'),
        numHigh: 2,
        repository: 'storefront',
      }),
      expect.objectContaining({ id: '3' }),
    ]);
    expect(sentParams()).toEqual([
      expect.objectContaining({
        fromTime: '2026-03-01T00:00:00.000Z',
        sort: 'asc',
        eventType: ['sast-new-branch-summary'],
      }),
      expect.objectContaining({ fromTime: '2026-03-01T00:00:00.000Z', nextToken: 'second' }),
    ]);
  });

  it('puts the events of a page in time order', async () => {
    respondWith({
      events: [summaryEvent('2', '2026-03-01T02:00:00Z'), summaryEvent('1', '2026-03-01T01:00:00Z')],
      nextToken: '',
    });

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'sca/events' }));

    expect(toRows(response.data[0]).map(({ id }) => id)).toEqual(['1', '2']);
  });

  it.each<[string, string[], object[]]>([
    ['only a removed event type', ['new-pull-request-allowlisted-finding'], []],
    [
      'a removed and a current event type',
      ['new-pull-request-allowlisted-finding', 'new-fix'],
      [expect.objectContaining({ eventType: ['sast-new-fix'] })],
    ],
  ])('warns about %s and never widens the filter', async (_, eventTypes, requests) => {
    fetchMock.mockReturnValue(of({ status: 200, data: { events: [], nextToken: '' } }));

    const response = await createDataSource().query(
      createRequest({ refId: 'A', endpoint: 'sast/events', queryParameters: { eventTypes } })
    );

    expect(sentParams()).toEqual(requests);
    expect(response.data[0].meta.notices).toEqual([
      { severity: 'warning', text: expect.stringContaining('sast-new-pull-request-allowlisted-finding') },
    ]);
  });

  it.each<[string, object, object]>([
    [
      'a finding event',
      { data: { gitRepositoryProvider: GIT_PROVIDER, branch: 'main', commit: 'abc', finding: SECRETS_FINDING } },
      { repository: 'storefront', branch: 'main', commit: 'abc', finding_secretType: 'private-key' },
    ],
    [
      'an event without its data',
      { repository: 'storefront', branch: 'main', data: null },
      { repository: 'storefront', branch: 'main', finding_id: undefined },
    ],
  ])('reads %s', async (_, event, expected) => {
    respondWith({
      events: [{ id: '1', time: '2026-03-01T01:00:00Z', type: 'secrets-new-finding', ...event }],
      nextToken: '',
    });

    const response = await createDataSource().query(createRequest({ refId: 'A', endpoint: 'secrets/events' }));

    expect(toRows(response.data[0])).toEqual([expect.objectContaining(expected)]);
  });
});

it('keeps the results of the queries that succeed', async () => {
  fetchMock
    .mockReturnValueOnce(throwError(() => ({ status: 403, data: {}, config: { url: '' } })))
    .mockReturnValueOnce(of({ status: 200, data: { findings: [SCA_FINDING], nextToken: '' } }));

  const response = await createDataSource().query(
    createRequest({ refId: 'A', endpoint: 'sast/summary' }, { refId: 'B', endpoint: 'sca/summary' })
  );

  expect(response.state).toBe(LoadingState.Error);
  expect(response.errors).toEqual([{ refId: 'A', message: expect.stringContaining('403') }]);
  expect(response.data.map((frame) => frame.refId)).toEqual(['B']);
});

describe('variables', () => {
  it.each([
    [
      NullifyVariableQueryType.Repository,
      {
        repositories: [{ id: 'x', repository: 'storefront', repositoryId: '1001', owner: 'example-org' }],
        nextToken: '',
      },
      [{ text: 'storefront', value: '1001' }],
    ],
    [
      NullifyVariableQueryType.Owner,
      { organization: { slug: 'example-org', teams: [{ slug: 'web' }], members: null } },
      [
        { text: 'No owner', value: '(no owner)' },
        { text: 'All owners', value: '*' },
        { text: 'example-org/web (Team)', value: 'example-org/web' },
      ],
    ],
  ])('lists %s values', async (queryType, data, expected) => {
    respondWith(data);

    await expect(createDataSource().listVariableValues(queryType)).resolves.toEqual(expected);
  });
});

describe('testDatasource', () => {
  const page = of({ status: 200, data: { nextToken: '', repositories: [], organization: { slug: 'example-org' } } });
  const forbidden = throwError(() => ({ status: 403, data: {}, config: { url: '' } }));

  it.each<[string, NullifyDataSourceOptions, RegExp | undefined, string, RegExp]>([
    ['every endpoint is readable', {}, undefined, 'success', /^Connected to Nullify\. Findings, events, repositories/],
    ['the lists are not readable', {}, /admin/, 'success', /repository and owner lists do not.*config:read/],
    ['the events are not readable', {}, /events/, 'error', /finding:read/],
    ['the API host URL is missing', { apiHostUrl: '' }, undefined, 'error', /API host URL/],
    [
      'the API host URL ends with a slash',
      { apiHostUrl: 'https://api.example.com/' },
      undefined,
      'error',
      /Remove the slash/,
    ],
    ['the API host URL has no scheme', { apiHostUrl: 'api.example.com' }, undefined, 'error', /API host URL/],
    ['the owner ID is a name', { githubOwnerId: 'example-org' }, undefined, 'error', /numeric GitHub owner ID/],
  ])('reports when %s', async (_, jsonData, refused, status, message) => {
    fetchMock.mockImplementation(({ url }: BackendSrvRequest) => (refused?.test(url) ? forbidden : page));

    await expect(createDataSource(jsonData).testDatasource()).resolves.toEqual({
      status,
      message: expect.stringMatching(message),
    });
  });
});
