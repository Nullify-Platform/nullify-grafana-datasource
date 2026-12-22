import { describeRequestError } from './errors';

const fetchError = (status: number, data: unknown = {}) => ({ status, data, config: { url: '' } });

describe('describeRequestError', () => {
  it.each([
    ['401', fetchError(401), /rejected the API token/],
    [
      '401 that the Grafana proxy reports as text',
      fetchError(400, { message: 'Authentication to data source failed', error: 'Bad Request' }),
      /rejected the API token/,
    ],
    [
      '401 that the Grafana proxy reports as JSON',
      fetchError(400, { error: 'Authentication to data source failed' }),
      /rejected the API token/,
    ],
    ['400', fetchError(400, { error: 'invalid limit' }), /\(400\)\. Response: invalid limit$/],
    ['403', fetchError(403), /finding:list scope/],
    ['404', fetchError(404), /Check the API host URL/],
    ['429', fetchError(429), /too many requests/],
    ['500', fetchError(500, { error: 'internal' }), /failed on sast\/findings \(500\).*Response: internal$/],
    ['502', fetchError(502), /could not get a response/],
    ['no response', fetchError(0), /network connection/],
    ['other error', new Error('boom'), /Request to sast\/findings failed: boom/],
  ])('explains %s', (_, error, expected) => {
    expect(describeRequestError(error, 'sast/findings', 'finding:list')).toMatch(expected);
  });
});
