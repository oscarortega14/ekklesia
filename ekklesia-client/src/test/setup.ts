import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// With globals:false, Testing Library's automatic cleanup isn't registered,
// so unmount rendered trees between tests ourselves.
afterEach(() => {
  cleanup()
})

// Guarantee a working localStorage in the jsdom test environment.
if (typeof globalThis.localStorage === 'undefined' || typeof globalThis.localStorage.clear !== 'function') {
  const store = new Map<string, string>()
  const mock: Storage = {
    get length() { return store.size },
    clear: () => { store.clear() },
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k) },
    setItem: (k: string, v: string) => { store.set(k, String(v)) },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: mock, configurable: true })
}
