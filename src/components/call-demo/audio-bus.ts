/**
 * Only one call demonstration on the page may have its sound on. The demo
 * that turns its sound on claims the bus, and the one that had it is told to
 * stop. Switching tabs, trades or the hero's workflow also stops whatever is
 * playing (stopDemoSound). Module state: one bus per page.
 */
type Owner = { id: symbol; stop: () => void };

let owner: Owner | null = null;

export function claimDemoSound(id: symbol, stop: () => void) {
  if (owner && owner.id !== id) owner.stop();
  owner = { id, stop };
}

export function releaseDemoSound(id: symbol) {
  if (owner?.id === id) owner = null;
}

export function stopDemoSound() {
  const current = owner;
  owner = null;
  current?.stop();
}

/** For tests. */
export function demoSoundOwner() {
  return owner?.id ?? null;
}
