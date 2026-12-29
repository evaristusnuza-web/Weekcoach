import { beforeEach } from 'vitest';

/** Shared setup for the automatic tests. */

// jsdom has no matchMedia. The app treats it as optional; this keeps it tidy.
if (!globalThis.matchMedia) {
  globalThis.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof globalThis.matchMedia;
}

beforeEach(() => {
  globalThis.localStorage?.clear();
});
