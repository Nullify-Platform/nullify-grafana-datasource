import { ScopedVars } from '@grafana/data';
import { getTemplateSrv } from '@grafana/runtime';

const ALL = '*';

export function interpolate(value: string | undefined, scopedVars?: ScopedVars): string | undefined {
  return getTemplateSrv().replace(value, scopedVars).trim() || undefined;
}

function interpolateList(values: Array<number | string>, scopedVars?: ScopedVars): string[] {
  const resolved = values.flatMap((value) => getTemplateSrv().replace(String(value), scopedVars, 'csv').split(','));
  return [...new Set(resolved.map((value) => value.trim()))];
}

/** Returns undefined when the query is not limited to specific repositories. */
export function resolveRepositoryIds(
  values: Array<number | string> = [],
  scopedVars?: ScopedVars
): string[] | undefined {
  const ids = interpolateList(values, scopedVars);
  if (ids.length === 0 || ids.includes(ALL)) {
    return undefined;
  }

  const invalid = ids.filter((id) => !/^\d+$/.test(id));
  if (invalid.length > 0) {
    throw new Error(
      `The repository filter needs numeric GitHub repository IDs, but got "${invalid.join('", "')}". Check the dashboard variable or the repository filter.`
    );
  }

  return ids;
}

/** Returns undefined when the query is not limited to specific owners. An empty name selects findings without an owner. */
export function resolveOwnerNames(values: string[] = [], scopedVars?: ScopedVars): string[] | undefined {
  const names = interpolateList(values, scopedVars);
  return names.length === 0 || names.includes(ALL) ? undefined : names;
}
