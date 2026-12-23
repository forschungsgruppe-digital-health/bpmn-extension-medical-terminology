import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequestSignal, DEFAULT_REQUEST_TIMEOUT_MS } from '../../src/core/request-signal.js';

describe('createRequestSignal()', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('aborts at once when the caller had already cancelled', () => {
    const request = createRequestSignal(AbortSignal.abort(), 1000);

    expect(request.signal.aborted).toBe(true);
    expect(request.getAbortKind()).toBe('aborted');
  });

  it('times out after the default time and keeps the first reason', () => {
    const caller = new AbortController();
    const request = createRequestSignal(caller.signal);

    vi.advanceTimersByTime(DEFAULT_REQUEST_TIMEOUT_MS - 1);
    expect(request.signal.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    expect(request.signal.aborted).toBe(true);

    caller.abort();
    expect(request.getAbortKind()).toBe('timeout');
  });

  it('sets no timer for a timeout of 0', () => {
    const request = createRequestSignal(undefined, 0);

    expect(vi.getTimerCount()).toBe(0);
    expect(request.signal.aborted).toBe(false);
    request.cleanup();
  });

  it('neither times out nor follows the caller after cleanup', () => {
    const caller = new AbortController();
    const request = createRequestSignal(caller.signal, 1000);

    request.cleanup();
    caller.abort();
    vi.advanceTimersByTime(2000);

    expect(request.signal.aborted).toBe(false);
    expect(request.getAbortKind()).toBeUndefined();
  });
});
