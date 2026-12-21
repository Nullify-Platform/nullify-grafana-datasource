import { FetchError, isFetchError } from '@grafana/runtime';

/** Grafana's data source proxy replaces a 401 from the API with a 400 that carries this text. */
const PROXY_UNAUTHORIZED = 'Authentication to data source failed';

function responseDetail(error: FetchError): string {
  const detail = error.data?.error ?? error.data?.message;
  return typeof detail === 'string' && detail !== '' ? ` Response: ${detail}` : '';
}

/** Explains a failed request to the Nullify API in terms of what the user can do about it. */
export function describeRequestError(error: unknown, path: string, scope: string): string {
  if (!isFetchError(error)) {
    return `Request to ${path} failed: ${error instanceof Error ? error.message : String(error)}`;
  }

  if (error.status === 401 || [error.data?.error, error.data?.message].includes(PROXY_UNAUTHORIZED)) {
    return 'Nullify rejected the API token. It may be missing, mistyped, expired or revoked. Create a new token and save it in the data source settings.';
  }

  if (error.status === 403) {
    return `Nullify refused access to ${path} (403). Check that the token has the ${scope} scope, has not expired, and belongs to the organization with the configured GitHub owner ID. Also check the API host URL.`;
  }

  if (error.status === 404) {
    return `Nullify has no ${path} endpoint at the configured address (404). Check the API host URL.`;
  }

  if (error.status === 429) {
    return 'Nullify is receiving too many requests (429). Wait a minute, then use a longer dashboard refresh interval or fewer panels.';
  }

  if (error.status === 502 || error.status === 504) {
    return `Grafana could not get a response from the Nullify API (${error.status}). Check the API host URL and that the Grafana server can reach it.`;
  }

  if (error.status >= 500) {
    return `The Nullify API failed on ${path} (${error.status}). Try again later.${responseDetail(error)}`;
  }

  if (!error.status) {
    return 'The request to Grafana did not complete. Check your network connection.';
  }

  return `Nullify rejected the request to ${path} (${error.status}).${responseDetail(error)}`;
}
