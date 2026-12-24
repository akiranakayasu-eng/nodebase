// Small drawn signs for controls. They are drawn (not characters of a font), so they look the same on every machine and cannot be
// taken for a dot or a letter. Each takes the colour and the size of the text around it.

/** "Put it back": an arrow going round to the left. */
export function ResetIcon({ testId }: { testId?: string }) {
  return <svg data-testid={testId} aria-hidden="true" viewBox="0 0 16 16" width="1.15em" height="1.15em" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "0 0 auto", display: "block" }}>
    <path d="M3.2 8a4.8 4.8 0 1 0 1.6-3.6" /><path d="M2.6 2.4v3h3" />
  </svg>;
}
