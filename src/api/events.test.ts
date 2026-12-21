import { normalizeEventTypes } from './events';

describe('normalizeEventTypes', () => {
  it.each<[Parameters<typeof normalizeEventTypes>[0], string[] | undefined, string[]]>([
    ['sast/events', undefined, []],
    ['sast/events', ['new-finding', 'sast-new-finding'], ['sast-new-finding']],
    ['sast/events', ['new-pull-request-unallowlisted-finding'], ['sast-new-unallowlisted-finding']],
    ['sca/events', ['new-allowlisted-finding'], ['sca-new-allowlisted-finding']],
    ['secrets/events', ['unknown'], []],
  ])('%s %j', (endpoint, saved, expected) => {
    expect(normalizeEventTypes(endpoint, saved)).toEqual(expected);
  });
});
