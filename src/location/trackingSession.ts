import { haversineKm, isFreshFix } from './geo';
import type { LocationFix } from './types';

export interface TrackingSubscription { remove(): void }
export interface TrackingDependencies {
  watch: (receive: (fix: LocationFix) => void, fail: (error: unknown) => void) => Promise<TrackingSubscription>;
  publish: (fix: LocationFix, signal: AbortSignal) => Promise<void>;
  onFix?: (fix: LocationFix) => void;
  onError?: (error: unknown) => void;
  onPublished?: (fix: LocationFix) => void;
  now?: () => number;
}
/** One foreground delivery session. Its owner must dispose on identity/state changes. */
export function startTrackingSession(dependencies: TrackingDependencies): TrackingSubscription {
  let disposed = false;
  let subscription: TrackingSubscription | null = null;
  let inFlight: AbortController | null = null;
  let lastAttemptAt = -Infinity;
  let lastPublishedAt = -Infinity;
  let lastPublishedFix: LocationFix | null = null;
  const now = dependencies.now ?? Date.now;
  const receive = async (fix: LocationFix) => {
    if (disposed || !isFreshFix(fix, now())) return;
    dependencies.onFix?.(fix);
    if (inFlight || now() - lastAttemptAt < 10000) return;
    const distance = haversineKm(lastPublishedFix, fix);
    if (distance !== null && distance < 0.015 && now() - lastPublishedAt < 30000) return;
    lastAttemptAt = now();
    const controller = new AbortController();
    inFlight = controller;
    try {
      await dependencies.publish(fix, controller.signal);
      if (!disposed) { lastPublishedAt = now(); lastPublishedFix = fix; dependencies.onPublished?.(fix); }
    } catch (error) { if (!disposed && !controller.signal.aborted) dependencies.onError?.(error); }
    finally { if (inFlight === controller) inFlight = null; }
  };
  void dependencies.watch((fix) => { void receive(fix); }, (error) => { if (!disposed) dependencies.onError?.(error); }).then((value) => {
    if (disposed) value.remove(); else subscription = value;
  }).catch((error) => { if (!disposed) dependencies.onError?.(error); });
  return { remove() { if (disposed) return; disposed = true; subscription?.remove(); subscription = null; inFlight?.abort(); inFlight = null; } };
}
