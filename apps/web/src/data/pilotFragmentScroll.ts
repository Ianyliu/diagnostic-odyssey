export const SENSITIVITY_FRAGMENT = "#sensitivity";

export function getPilotFragmentTargetId(hash: string): string | null {
  return hash === SENSITIVITY_FRAGMENT ? "sensitivity" : null;
}

/** Strategy Lab fragments that live inside a bottom tab, and the tab that has to be open to show them. */
const TAB_FRAGMENTS = {
  "#sensitivity": "sensitivity",
  "#pilot-compare": "compare",
  "#pilot-saved": "saved",
  "#pilot-context": "context"
} as const;

export type PilotFragmentTab = (typeof TAB_FRAGMENTS)[keyof typeof TAB_FRAGMENTS];

export function bottomTabForFragment(hash: string): PilotFragmentTab | null {
  return hash in TAB_FRAGMENTS ? TAB_FRAGMENTS[hash as keyof typeof TAB_FRAGMENTS] : null;
}
