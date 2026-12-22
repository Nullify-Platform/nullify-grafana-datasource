import { z } from 'zod';
import { NullifyDataSourceOptions } from '../types';

/** Returns what the user must correct in the data source settings, if anything. */
export function describeInvalidSettings({ apiHostUrl, githubOwnerId }: NullifyDataSourceOptions): string | undefined {
  if (!z.url({ protocol: /^https?$/ }).safeParse(apiHostUrl).success) {
    return 'Enter the API host URL in the data source settings, for example https://api.YOUR_NULLIFY_ID.nullify.ai';
  }

  if (apiHostUrl?.endsWith('/')) {
    return 'Remove the slash at the end of the API host URL in the data source settings.';
  }

  if (!/^[1-9]\d*$/.test(String(githubOwnerId ?? ''))) {
    return 'Enter the numeric GitHub owner ID of your organization in the data source settings.';
  }

  return undefined;
}
