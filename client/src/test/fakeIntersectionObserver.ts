import { vi } from 'vitest';

/**
 * jsdom has no IntersectionObserver. This fake records what is observed, so a test can say
 * "this element just scrolled into view" with `setInView(element, true)`.
 */
class FakeIntersectionObserver {
  static instances = new Set<FakeIntersectionObserver>();
  readonly targets = new Set<Element>();
  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeIntersectionObserver.instances.add(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
    FakeIntersectionObserver.instances.delete(this);
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  fire(target: Element, isIntersecting: boolean) {
    const entry = { target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 } as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

/** Replaces the global IntersectionObserver for this test (setup.ts unstubs globals afterwards). */
export function installFakeIntersectionObserver() {
  FakeIntersectionObserver.instances.clear();
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
}

/** Tells every observer watching `target` that it is now on screen (or off it). */
export function setInView(target: Element, isIntersecting: boolean) {
  for (const observer of FakeIntersectionObserver.instances) {
    if (observer.targets.has(target)) observer.fire(target, isIntersecting);
  }
}
