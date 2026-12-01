/**
 * Demo Agent feature gate — default off so partial agent/assembly work
 * cannot break the normal app or production build.
 * Enable via Lab/toolbar "Demo agent" toggle or ?demo=1 (when compile-time true).
 */
export const DEMO_AGENT_ENABLED = false
