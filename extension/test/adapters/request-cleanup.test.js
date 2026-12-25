import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FhirTerminologyAdapter } from '../../src/adapters/FhirTerminologyAdapter.js';
import { SnowstormAdapter } from '../../src/adapters/SnowstormAdapter.js';

const options = { baseUrl: 'https://terminology.example.invalid', systemUri: 'urn:example:codes', branch: 'MAIN/TEST' };

describe.each([
  ['FhirTerminologyAdapter', FhirTerminologyAdapter],
  ['SnowstormAdapter', SnowstormAdapter]
])('%s timeout timer', (_name, Adapter) => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const calls = [
    ['search', adapter => adapter.search({ term: 'abc', limit: 5, offset: 0 })],
    ['lookup', adapter => adapter.lookup('100001')]
  ];

  it.each(calls)('is running during %s and cleared when the request fails', async (_method, call) => {
    const runningTimers = [];
    const fetchFn = async () => {
      runningTimers.push(vi.getTimerCount());
      throw new TypeError('network down');
    };

    await expect(call(new Adapter({ ...options, fetchFn }))).rejects.toMatchObject({ kind: 'network' });
    expect(runningTimers).toEqual([1]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
