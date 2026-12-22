import { createServer } from 'node:http';

const PORT = 8080;
const TOKEN = 'sample-token';
const DAY = 24 * 60 * 60 * 1000;
const MAX_PAGE_SIZE = 100;

const ORGANIZATION = 'example-org';
const REPOSITORIES = [
  { name: 'storefront', id: '1001', language: 'TypeScript', team: 'web', findings: 34 },
  { name: 'payments-api', id: '1002', language: 'Go', team: 'payments', findings: 21 },
  { name: 'data-pipeline', id: '1003', language: 'Python', team: 'data', findings: 27 },
  { name: 'mobile-app', id: '1004', language: 'Kotlin', team: 'mobile', findings: 12 },
];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'MEDIUM', 'LOW', 'CRITICAL', 'MEDIUM', 'HIGH'];
const CWES = [79, 89, 22, 502, 918, 327];
const PACKAGES = [
  {
    name: 'example-http',
    version: '1.4.0',
    fixed: '1.4.3',
    severity: 'HIGH',
    cves: ['CVE-0000-0001', 'CVE-0000-0002'],
  },
  { name: 'example-yaml', version: '2.0.1', fixed: '2.1.0', severity: 'CRITICAL', cves: ['CVE-0000-0003'] },
  { name: 'example-image', version: '0.9.7', fixed: '', severity: 'MEDIUM', cves: ['CVE-0000-0004'] },
  { name: 'example-crypto', version: '3.2.0', fixed: '3.2.5', severity: 'LOW', cves: ['CVE-0000-0005'] },
];
const SECRET_TYPES = ['generic-api-key', 'private-key', 'webhook-url'];

const OPEN = { isResolved: false, isAllowlisted: false, isArchived: false };
const ALLOWLISTED = { isResolved: true, isAllowlisted: true, isArchived: false, lifecycleReason: 'allowlisted' };
const ARCHIVED = { isResolved: true, isAllowlisted: true, isArchived: true, lifecycleReason: 'archived' };
const DISMISSED = { isResolved: true, isAllowlisted: false, isArchived: false, lifecycleReason: 'duplicate' };
const SECRET_STATES = [OPEN, ALLOWLISTED, ARCHIVED, DISMISSED, OPEN, OPEN, OPEN];

const pick = (values, index) => values[index % values.length];
const range = (length) => Array.from({ length }, (_, index) => index);
const teamOwner = ({ team }) => [{ name: `${ORGANIZATION}/${team}`, type: 'team' }];

const sastFindings = REPOSITORIES.flatMap((repository) =>
  range(repository.findings).map((index) => ({
    id: `sast-${repository.name}-${index}`,
    title: 'Sample finding',
    severity: pick(SEVERITIES, index),
    cwe: pick(CWES, index * index + repository.findings),
    language: index % 5 === 4 ? 'YAML' : repository.language,
    filePath: `src/module-${index}/handler`,
    isAllowlisted: false,
    repository: repository.name,
    repositoryId: repository.id,
    branch: 'main',
    fileOwners: index % 6 === 5 ? null : teamOwner(repository),
  }))
);

const scaFindings = REPOSITORIES.flatMap((repository, repositoryIndex) =>
  PACKAGES.slice(repositoryIndex % 2).map((dependency, index) => ({
    id: `sca-${repository.name}-${index}`,
    isDirect: index % 2 === 0,
    package: dependency.name,
    packageFilePath: 'manifest.lock',
    version: dependency.version,
    suggestedVersion: dependency.fixed,
    filePath: 'manifest.lock',
    numCritical: dependency.severity === 'CRITICAL' ? dependency.cves.length : 0,
    numHigh: dependency.severity === 'HIGH' ? dependency.cves.length : 0,
    numMedium: dependency.severity === 'MEDIUM' ? dependency.cves.length : 0,
    numLow: dependency.severity === 'LOW' ? dependency.cves.length : 0,
    numUnknown: 0,
    vulnerabilitiesMaxSeverity: dependency.severity,
    vulnerabilitiesCVEIds: dependency.cves,
    repository: repository.name,
    repositoryId: repository.id,
    branch: 'main',
    fileOwners: teamOwner(repository),
  }))
);

const secretsFindings = REPOSITORIES.flatMap((repository, repositoryIndex) =>
  SECRET_STATES.slice(0, 4 + repositoryIndex).map((state, index) => ({
    id: `secrets-${repository.name}-${index}`,
    secretType: pick(SECRET_TYPES, index),
    filePath: `config/sample-${index}.env`,
    author: `sample-user-${index + 1}`,
    createdAt: new Date(Date.now() - (index + 1) * 3 * DAY).toISOString(),
    ruleId: pick(SECRET_TYPES, index),
    entropy: 3.5 + index / 10,
    repository: repository.name,
    repositoryId: repository.id,
    branch: 'main',
    isDefaultBranch: true,
    ...state,
    isFalsePositive: false,
    fileOwners: teamOwner(repository),
  }))
);

function branchSummaryEvents(product, scale, index = 0) {
  return REPOSITORIES.flatMap((repository, repositoryIndex) =>
    range(90).map((daysAgo) => {
      const total = Math.round(
        (repository.findings + daysAgo / 4 + 3 * Math.sin(daysAgo / 5 + repositoryIndex)) * scale
      );
      const counts = {
        numCritical: Math.round(total * 0.1),
        numHigh: Math.round(total * 0.25),
        numMedium: Math.round(total * 0.4),
        numLow: Math.round(total * 0.25),
        numUnknown: 0,
      };
      const data = { ...counts, fileOwners: teamOwner(repository) };
      return event(product, 'new-branch-summary', repository, daysAgo, data, index);
    })
  );
}

function findingEvents(product, type, findings) {
  return findings.map((finding, index) =>
    event(
      product,
      type,
      REPOSITORIES.find(({ name }) => name === finding.repository),
      (index * 7) % 90,
      { finding: { ...finding, commit: '0000000000000000000000000000000000000000' } },
      index
    )
  );
}

function event(product, type, repository, daysAgo, data, index = 0) {
  return {
    id: `${product}-${type}-${repository.name}-${daysAgo}-${index}`,
    time: new Date(Date.now() - daysAgo * DAY - 60_000).toISOString(),
    type: `${product}-${type}`,
    data: {
      gitRepositoryProvider: {
        id: 'GitHub',
        github: { owner: ORGANIZATION, repositoryName: repository.name, repositoryId: Number(repository.id) },
      },
      branch: 'main',
      commit: '0000000000000000000000000000000000000000',
      ...data,
    },
  };
}

const openFindings = (findings) => (query) =>
  findings.filter(
    (finding) =>
      (query.get('isResolved') !== 'false' || !finding.isResolved) &&
      (!query.has('severity') || finding.severity === query.get('severity')) &&
      (!query.has('package') || finding.package === query.get('package')) &&
      (!query.has('secretType') || finding.secretType === query.get('secretType')) &&
      (!query.has('branch') || finding.branch === query.get('branch'))
  );

const eventsSince = (events) => (query) =>
  events
    .filter(({ time }) => Date.parse(time) >= Date.parse(query.get('fromTime') ?? 0))
    .filter(({ type }) => !query.has('eventType') || query.getAll('eventType').includes(type))
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

const LISTS = {
  '/sast/findings': ['findings', openFindings(sastFindings)],
  '/sca/dependencies/findings': ['findings', openFindings(scaFindings)],
  '/secrets/credentials/findings': ['findings', openFindings(secretsFindings)],
  '/sast/events': [
    'events',
    eventsSince([...branchSummaryEvents('sast', 1), ...findingEvents('sast', 'new-finding', sastFindings)]),
  ],
  '/sca/events': [
    'events',
    eventsSince([
      ...branchSummaryEvents('sca', 0.35, 0),
      ...branchSummaryEvents('sca', 0.15, 1),
      ...findingEvents('sca', 'new-finding', scaFindings),
    ]),
  ],
  '/secrets/events': ['events', eventsSince(findingEvents('secrets', 'new-finding', secretsFindings))],
  '/admin/repositories': [
    'repositories',
    () =>
      REPOSITORIES.map(({ name, id }) => ({
        id: `repository-${id}`,
        repository: name,
        repositoryId: id,
        owner: ORGANIZATION,
        platform: 'github',
      })),
  ],
};

const ORGANIZATION_RESPONSE = {
  organization: {
    id: '1',
    slug: ORGANIZATION,
    name: 'Example organization',
    teams: REPOSITORIES.map(({ team }, index) => ({ id: String(index), name: team, slug: team })),
    members: range(2).map((index) => ({ id: String(index), name: 'Sample user', slug: `sample-user-${index + 1}` })),
  },
};

function matchesScope(item, query) {
  const repositoryIds = query.getAll('githubRepositoryId');
  const ownerNames = query.getAll('fileOwnerName');
  const repositoryId = item.repositoryId ?? String(item.data?.gitRepositoryProvider.github.repositoryId);
  const owners = (item.fileOwners ?? item.data?.fileOwners ?? item.data?.finding?.fileOwners ?? []).map(
    ({ name }) => name
  );

  return (
    (repositoryIds.length === 0 || repositoryIds.includes(repositoryId)) &&
    (ownerNames.length === 0 ||
      (owners.length === 0 ? ownerNames.includes('') : owners.some((name) => ownerNames.includes(name))))
  );
}

function respond(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

function handle(request, response) {
  const { pathname, searchParams } = new URL(request.url, `http://localhost:${PORT}`);

  if (request.headers.authorization !== `Bearer ${TOKEN}`) {
    return respond(response, 401, { status: 401, error: 'Unauthorized' });
  }

  if (!searchParams.get('githubOwnerId')) {
    return respond(response, 400, { status: 400, error: 'a tenant query parameter is required' });
  }

  if (pathname === '/admin/organization') {
    return respond(response, 200, ORGANIZATION_RESPONSE);
  }

  if (!(pathname in LISTS)) {
    return respond(response, 404, { status: 404, error: 'Not found' });
  }

  const [key, list] = LISTS[pathname];
  const limit = Number(searchParams.get('limit') ?? MAX_PAGE_SIZE);
  const maximum = pathname === '/admin/repositories' ? 500 : MAX_PAGE_SIZE;
  if (!(limit > 0 && limit <= maximum)) {
    return respond(response, 400, { status: 400, error: `limit must be between 1 and ${maximum}` });
  }

  const offset = Number(searchParams.get('nextToken') ?? 0);
  const items = list(searchParams);
  const page = items.slice(offset, offset + limit).filter((item) => matchesScope(item, searchParams));
  const nextToken = offset + limit < items.length ? String(offset + limit) : '';

  return respond(response, 200, { [key]: page, nextToken, numItems: page.length });
}

createServer(handle).listen(PORT, () => console.log(`Sample Nullify API listening on port ${PORT}`));
