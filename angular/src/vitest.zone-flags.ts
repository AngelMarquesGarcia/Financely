// Must load before zone.js. Zone's MutationObserver wrapper loses `observe` on happy-dom's
// implementation, which spartan's class helper (shared/ui/utils/hlm.ts) relies on.
(globalThis as Record<string, unknown>)['__Zone_disable_MutationObserver'] = true;
