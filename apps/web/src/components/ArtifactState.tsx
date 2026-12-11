import type { ReactNode } from "react";
import { useArtifact } from "../data/ArtifactContext";

export function ArtifactState({children}: {children: ReactNode}) {
  const {status,error} = useArtifact();
  if (status === "loading") return <>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <main id="main-content" className="page artifact-state-page" tabIndex={-1}>
      <div className="state-card" role="status">
        <p className="eyebrow">DATA CHECK</p>
        <h1>Validating the evidence workspace</h1>
        <p>Checking the version and release state of the reviewed data before showing any estimate.</p>
      </div>
    </main>
  </>;
  if (status === "error") return <>
    <a className="skip-link" href="#main-content">Skip to main content</a>
    <main id="main-content" className="page artifact-state-page" tabIndex={-1}>
      <div className="state-card error" role="alert">
        <p className="eyebrow">REVIEWED DATA UNAVAILABLE</p>
        <h1>The reviewed data could not be loaded.</h1>
        <p>No substitute evidence or estimate has been created.</p>
        {error && <details className="technical-disclosure">
          <summary>Technical details</summary>
          <p>{error}</p>
        </details>}
      </div>
    </main>
  </>;
  return <>{children}</>;
}
