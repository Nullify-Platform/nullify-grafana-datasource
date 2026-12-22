import { ScopedVars } from '@grafana/data';
import { getTemplateSrv } from '@grafana/runtime';

const ALL = '*';
const SEPARATOR = '\n';

/** Stands for the owner name of findings without an owner, so that an empty variable cannot select them. */
export const NO_OWNER = '(no owner)';

function interpolate(value: number | string, scopedVars?: ScopedVars): string[] {
  return getTemplateSrv()
    .replace(String(value), scopedVars, (selected: string | string[]) => [selected].flat().join(SEPARATOR))
    .split(SEPARATOR)
    .map((resolved) => resolved.trim());
}

function interpolateList(value: number | string, scopedVars?: ScopedVars): string[] {
  return interpolate(value, scopedVars).flatMap((resolved) => resolved.split(',').map((item) => item.trim()));
}

/** Returns undefined when the query is not limited to specific repositories. */
export function resolveRepositoryIds(
  values: Array<number | string> = [],
  scopedVars?: ScopedVars
): string[] | undefined {
  const ids = [...new Set(values.flatMap((value) => interpolateList(value, scopedVars)))];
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

/** Returns undefined when the query is not limited to specific owners. */
export function resolveOwnerNames(values: string[] = [], scopedVars?: ScopedVars): string[] | undefined {
  const names = values.flatMap((value) => {
    const resolved = interpolateList(value || NO_OWNER, scopedVars);
    if (resolved.includes('')) {
      throw new Error(
        `The owner filter "${value}" has no value. Select an owner in the dashboard variable, or select "No owner" to see findings without an owner.`
      );
    }
    return resolved;
  });

  if (names.length === 0 || names.includes(ALL)) {
    return undefined;
  }

  return [...new Set(names)].map((name) => (name === NO_OWNER ? '' : name));
}

/** Returns undefined when the filter is empty or selects everything. */
export function resolveTextValues(value = '', scopedVars?: ScopedVars): string[] | undefined {
  const values = interpolate(value, scopedVars).filter(Boolean);
  return values.length === 0 || values.includes(ALL) ? undefined : [...new Set(values)];
}
