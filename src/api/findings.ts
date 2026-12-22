import { DataFrame, FieldType, ScopedVars } from '@grafana/data';
import { z } from 'zod';
import { FindingsEndpoint, NullifyQueryParameters } from '../types';
import { NullifyClient, PageRequest, RequestParams } from './client';
import { resolveOwnerNames, resolveRepositoryIds, resolveTextValues } from './filters';
import { Column, FileOwnersSchema, formatOwners, toFrame } from './frames';

const PAGE_SIZE = 100;

const SastFindingSchema = z.object({
  id: z.string(),
  severity: z.string(),
  cwe: z.number(),
  language: z.string(),
  filePath: z.string(),
  isAllowlisted: z.boolean(),
  repository: z.string(),
  branch: z.string(),
  fileOwners: FileOwnersSchema,
});
type SastFinding = z.infer<typeof SastFindingSchema>;

const ScaFindingSchema = z.object({
  id: z.string(),
  isDirect: z.boolean(),
  package: z.string(),
  packageFilePath: z.string(),
  version: z.string(),
  suggestedVersion: z.string(),
  filePath: z.string(),
  numCritical: z.number(),
  numHigh: z.number(),
  numMedium: z.number(),
  numLow: z.number(),
  numUnknown: z.number(),
  vulnerabilitiesMaxSeverity: z.string(),
  vulnerabilitiesCVEIds: z.array(z.string()).nullable(),
  repository: z.string(),
  branch: z.string(),
  fileOwners: FileOwnersSchema,
});
type ScaFinding = z.infer<typeof ScaFindingSchema>;
type ScaRow = ScaFinding & { cveId?: string };

const SecretsFindingSchema = z.object({
  id: z.string(),
  secretType: z.string(),
  filePath: z.string(),
  author: z.string(),
  createdAt: z.string(),
  ruleId: z.string(),
  entropy: z.number(),
  repository: z.string(),
  branch: z.string(),
  isDefaultBranch: z.boolean(),
  isAllowlisted: z.boolean(),
  isResolved: z.boolean(),
  isArchived: z.boolean(),
  isFalsePositive: z.boolean(),
  isFixed: z.boolean().optional(),
  isDuplicate: z.boolean().optional(),
  lifecycleReason: z.string().optional(),
  fileOwners: FileOwnersSchema,
});
type SecretsFinding = z.infer<typeof SecretsFindingSchema>;

const SEVERITY_RANKS: Record<string, string> = { CRITICAL: 'S1', HIGH: 'S2', MEDIUM: 'S3', LOW: 'S4' };

function formatSeverity(severity: string): string {
  const rank = SEVERITY_RANKS[severity];
  return rank ? `${rank} - ${severity}` : severity;
}

const SAST_COLUMNS: Array<Column<SastFinding>> = [
  ['id', FieldType.string, (finding) => finding.id],
  ['formatted_severity', FieldType.string, (finding) => formatSeverity(finding.severity)],
  ['severity', FieldType.string, (finding) => finding.severity],
  ['cwe', FieldType.string, (finding) => `CWE-${String(finding.cwe).padStart(3, '0')}`],
  ['language', FieldType.string, (finding) => finding.language],
  ['filePath', FieldType.string, (finding) => finding.filePath],
  ['isAllowlisted', FieldType.boolean, (finding) => finding.isAllowlisted],
  ['repository', FieldType.string, (finding) => finding.repository],
  ['branch', FieldType.string, (finding) => finding.branch],
  ['owners', FieldType.string, (finding) => formatOwners(finding.fileOwners)],
];

const SCA_COLUMNS: Array<Column<ScaRow>> = [
  ['id', FieldType.string, (row) => row.id],
  ['isDirect', FieldType.boolean, (row) => row.isDirect],
  ['package', FieldType.string, (row) => row.package],
  ['packageFilePath', FieldType.string, (row) => row.packageFilePath],
  ['version', FieldType.string, (row) => row.version],
  ['suggestedVersion', FieldType.string, (row) => row.suggestedVersion],
  ['filePath', FieldType.string, (row) => row.filePath],
  ['numCritical', FieldType.number, (row) => row.numCritical],
  ['numHigh', FieldType.number, (row) => row.numHigh],
  ['numMedium', FieldType.number, (row) => row.numMedium],
  ['numLow', FieldType.number, (row) => row.numLow],
  ['numUnknown', FieldType.number, (row) => row.numUnknown],
  ['repository', FieldType.string, (row) => row.repository],
  ['branch', FieldType.string, (row) => row.branch],
  ['owners', FieldType.string, (row) => formatOwners(row.fileOwners)],
  ['maxSeverity', FieldType.string, (row) => row.vulnerabilitiesMaxSeverity],
  ['vulnerabilityCveId', FieldType.string, (row) => row.cveId],
];

const SECRETS_COLUMNS: Array<Column<SecretsFinding>> = [
  ['id', FieldType.string, (finding) => finding.id],
  ['secretType', FieldType.string, (finding) => finding.secretType],
  ['filePath', FieldType.string, (finding) => finding.filePath],
  ['author', FieldType.string, (finding) => finding.author],
  ['createdAt', FieldType.time, (finding) => Date.parse(finding.createdAt)],
  ['ruleId', FieldType.string, (finding) => finding.ruleId],
  ['entropy', FieldType.number, (finding) => finding.entropy],
  ['repository', FieldType.string, (finding) => finding.repository],
  ['branch', FieldType.string, (finding) => finding.branch],
  ['isDefaultBranch', FieldType.boolean, (finding) => finding.isDefaultBranch],
  ['isAllowlisted', FieldType.boolean, (finding) => finding.isAllowlisted],
  ['owners', FieldType.string, (finding) => formatOwners(finding.fileOwners)],
];

type TextFilter = 'severity' | 'package' | 'branch' | 'secretType';

interface FindingsSource<Finding, Row> {
  path: string;
  schema: z.ZodType<Finding>;
  columns: Array<Column<Row>>;
  toRows: (findings: Finding[]) => Row[];
  params: (parameters: NullifyQueryParameters) => RequestParams;
  textFilters: TextFilter[];
}

/**
 * The API counts an allowlisted secret as resolved, together with secrets that are archived, fixed or dismissed.
 * This keeps the open secrets, and those that are resolved only because the team accepted them.
 */
function isOpenOrAccepted(finding: SecretsFinding): boolean {
  const isResolvedOtherwise =
    finding.isArchived ||
    finding.isFalsePositive ||
    finding.isFixed ||
    finding.isDuplicate ||
    (finding.lifecycleReason ?? 'allowlisted') !== 'allowlisted';

  return !finding.isResolved || (finding.isAllowlisted && !isResolvedOtherwise);
}

const sast: FindingsSource<SastFinding, SastFinding> = {
  path: 'sast/findings',
  schema: SastFindingSchema,
  columns: SAST_COLUMNS,
  toRows: (findings) => findings,
  params: () => ({ isResolved: false }),
  textFilters: ['severity'],
};

const sca: FindingsSource<ScaFinding, ScaRow> = {
  path: 'sca/dependencies/findings',
  schema: ScaFindingSchema,
  columns: SCA_COLUMNS,
  toRows: (findings) =>
    findings.flatMap<ScaRow>((finding) =>
      finding.vulnerabilitiesCVEIds?.length
        ? finding.vulnerabilitiesCVEIds.map((cveId) => ({ ...finding, cveId }))
        : [finding]
    ),
  params: () => ({ isResolved: false }),
  textFilters: ['package'],
};

const secrets: FindingsSource<SecretsFinding, SecretsFinding> = {
  path: 'secrets/credentials/findings',
  schema: SecretsFindingSchema,
  columns: SECRETS_COLUMNS,
  toRows: (findings) => findings.filter(isOpenOrAccepted),
  params: ({ isAllowlisted = true }) => (isAllowlisted ? { isFalsePositive: false } : { isResolved: false }),
  textFilters: ['branch', 'secretType'],
};

function pageRequest<Finding, Row>(
  source: FindingsSource<Finding, Row>,
  params: RequestParams,
  pageSize: number
): PageRequest<Finding> {
  return {
    path: source.path,
    scope: 'finding:list',
    itemsKey: 'findings',
    itemSchema: source.schema,
    params,
    pageSize,
  };
}

/** The API accepts one value for each text filter, so several values need one request for each combination. */
function combineTextFilters(
  filters: TextFilter[],
  parameters: NullifyQueryParameters,
  scopedVars?: ScopedVars
): RequestParams[] {
  return filters.reduce<RequestParams[]>(
    (combinations, filter) => {
      const values = resolveTextValues(parameters[filter], scopedVars);
      return values
        ? combinations.flatMap((combination) => values.map((value) => ({ ...combination, [filter]: value })))
        : combinations;
    },
    [{}]
  );
}

async function querySource<Finding, Row>(
  source: FindingsSource<Finding, Row>,
  client: NullifyClient,
  refId: string,
  parameters: NullifyQueryParameters,
  scopedVars?: ScopedVars
): Promise<DataFrame> {
  const params = {
    ...source.params(parameters),
    githubRepositoryId: resolveRepositoryIds(parameters.githubRepositoryIdsOrQueries, scopedVars),
    fileOwnerName: resolveOwnerNames(parameters.ownerNamesOrQueries, scopedVars),
  };

  const findings: Finding[] = [];
  let isTruncated = false;

  for (const textFilters of combineTextFilters(source.textFilters, parameters, scopedVars)) {
    const result = await client.getAllPages(pageRequest(source, { ...params, ...textFilters }, PAGE_SIZE));
    findings.push(...result.items);
    isTruncated ||= result.isTruncated;
  }

  return toFrame(
    refId,
    source.columns,
    source.toRows(findings),
    isTruncated
      ? [`Only the first ${findings.length} findings were read. Filter by repository or owner to see the rest.`]
      : []
  );
}

export function queryFindings(
  endpoint: FindingsEndpoint,
  client: NullifyClient,
  refId: string,
  parameters: NullifyQueryParameters,
  scopedVars?: ScopedVars
): Promise<DataFrame> {
  switch (endpoint) {
    case 'sast/summary':
      return querySource(sast, client, refId, parameters, scopedVars);
    case 'sca/summary':
      return querySource(sca, client, refId, parameters, scopedVars);
    case 'secrets/summary':
      return querySource(secrets, client, refId, parameters, scopedVars);
  }
}
