import { resolveEventTypes } from './events';

describe('resolveEventTypes', () => {
  it.each<[Parameters<typeof resolveEventTypes>[0], string[] | undefined, string[]]>([
    ['sast/events', undefined, []],
    ['sast/events', ['new-finding', 'sast-new-finding'], ['sast-new-finding']],
    ['sca/events', ['new-allowlisted-finding'], ['sca-new-allowlisted-finding']],
  ])('%s %j', (endpoint, saved, expected) => {
    expect(resolveEventTypes(endpoint, saved)).toEqual(expected);
  });
});
