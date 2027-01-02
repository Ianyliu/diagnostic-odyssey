import { lazy, Suspense, useState, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ArtifactState } from "./components/ArtifactState";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ArtifactProvider } from "./data/ArtifactContext";
import { MismatchFlagsProvider } from "./data/MismatchFlagsContext";
import { ScenarioLibraryProvider } from "./data/ScenarioLibraryContext";
import { UncertaintyLensProvider } from "./components/UncertaintyLens";
import { OverviewPage } from "./pages/OverviewPage";
import { BurdenPage } from "./pages/BurdenPage";
import { DomainPage } from "./pages/DomainPage";
import { MedicalBurdenPage } from "./pages/MedicalBurdenPage";
import { LocalContextPage } from "./pages/LocalContextPage";
import { PilotPage } from "./pages/PilotPage";
import { EvidencePage } from "./pages/EvidencePage";
import { DataRequestsPage } from "./pages/DataRequestsPage";
import { BriefPage } from "./pages/BriefPage";
import { useDesign } from "./design/designStore";

// Illustrative concept / Strategy AI Studio is available by default; explicit build-time "off" excludes its route and chunk.
const FutureAIExperiencePage = import.meta.env.VITE_FUTURE_AI_EXPERIENCE_DEMO !== "off"
  ? lazy(() => import("./concept/FutureAIExperiencePage")) : null;

// Analytical tools load on demand: the county candidate and plotting code stay out of the main bundle.
const SynthesisPage = lazy(() => import("./pages/SynthesisPage"));
const CountyMapPage = lazy(() => import("./pages/CountyMapPage"));
// Experimental Strategy Lab concepts. The build constant is tested here, not through an import, so the
// bundler can drop the whole chunk from production (see vite.config.ts).
declare const __DO_STRATEGY_LAB_CONCEPTS__: boolean;
const LabRoute = __DO_STRATEGY_LAB_CONCEPTS__ ? lazy(() => import("./lab/LabRoute")) : null;
// Design candidates (/designs), under the same rule: tested here so production drops every chunk.
declare const __DO_DESIGN_CANDIDATES__: boolean;
const DesignLayer = __DO_DESIGN_CANDIDATES__ ? lazy(() => import("./design/DesignLayer")) : null;
const DesignHome = __DO_DESIGN_CANDIDATES__ ? lazy(() => import("./design/DesignHome")) : null;
const DesignsPage = __DO_DESIGN_CANDIDATES__ ? lazy(() => import("./design/DesignsPage")) : null;
// Boardroom mode renders without the application chrome, so it sits beside the shell, not inside it.
const BoardroomPage = lazy(() => import("./pages/BoardroomPage"));
const toolFallback = <p className="page" role="status">Opening…</p>;

/** Dresses the pages in a design candidate while one is chosen. Otherwise it is not there at all. */
function DesignGate({ children }: { children: ReactNode }) {
  const design = useDesign();
  return DesignLayer && design !== null ? <Suspense fallback={null}><DesignLayer>{children}</DesignLayer></Suspense> : <>{children}</>;
}

export function App() {
  const [showFutureConcept, setShowFutureConcept] = useState(FutureAIExperiencePage !== null);
  const advisorAvailable = FutureAIExperiencePage !== null && showFutureConcept;
  const design = useDesign();
  const home = DesignHome && design !== null && design !== "current"
    ? <Suspense fallback={null}><DesignHome design={design} advisorAvailable={advisorAvailable} /></Suspense>
    : <OverviewPage advisorAvailable={advisorAvailable} />;
  return (
    <ErrorBoundary>
      <ArtifactProvider>
        <ArtifactState>
          <ScenarioLibraryProvider>
          <MismatchFlagsProvider>
          <UncertaintyLensProvider>
          <DesignGate>
          <Routes>
            <Route path="brief/present" element={<Suspense fallback={toolFallback}><BoardroomPage /></Suspense>} />
            <Route element={<AppShell advisorAvailable={advisorAvailable} />}>
              <Route index element={home} />
              {DesignsPage && <Route path="designs" element={<Suspense fallback={toolFallback}><DesignsPage /></Suspense>} />}
              <Route path="burden" element={<BurdenPage />} />
              <Route path="burden/medical" element={<MedicalBurdenPage />} />
              <Route path="burden/work" element={<DomainPage domainId="work-function" title="Work and function" description="Standalone route reserved for released work/function measures; no proxy borrowing." />} />
              <Route path="burden/admin" element={<DomainPage domainId="healthcare-work-admin" title="Administrative time" description="Healthcare paperwork, bills, and navigation hours." />} />
              <Route path="burden/human" element={<DomainPage domainId="mental-human" title="Human & distress measures" description="K6 and PHQ-2 remain screening measures, not diagnoses." />} />
              <Route path="local-context" element={<LocalContextPage />} />
              <Route path="pilot" element={<PilotPage advisorAvailable={advisorAvailable} />} />
              {LabRoute && <Route path="lab/*" element={<Suspense fallback={toolFallback}><LabRoute /></Suspense>} />}
              <Route path="evidence" element={<EvidencePage />} />
              <Route path="synthesis" element={<Suspense fallback={toolFallback}><SynthesisPage /></Suspense>} />
              <Route path="map" element={<Suspense fallback={toolFallback}><CountyMapPage /></Suspense>} />
              <Route path="data-requests" element={<DataRequestsPage />} />
              <Route
                path="brief"
                element={
                  <BriefPage
                    conceptAvailable={FutureAIExperiencePage !== null}
                    showFutureConcept={showFutureConcept}
                    onFutureConceptChange={setShowFutureConcept}
                  />
                }
              />
              <Route
                path="advisor"
                element={
                  FutureAIExperiencePage && showFutureConcept
                    ? <Suspense fallback={<p className="page" role="status">Opening Strategy AI Studio…</p>}><FutureAIExperiencePage onHide={() => setShowFutureConcept(false)} /></Suspense>
                    : <Navigate to="/brief" replace />
                }
              />
              <Route
                path="concept/future-ai"
                element={
                  FutureAIExperiencePage && showFutureConcept
                    ? <Suspense fallback={<p className="page" role="status">Opening Strategy AI Studio…</p>}><FutureAIExperiencePage onHide={() => setShowFutureConcept(false)} /></Suspense>
                    : <Navigate to="/brief" replace />
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          </DesignGate>
          </UncertaintyLensProvider>
          </MismatchFlagsProvider>
          </ScenarioLibraryProvider>
        </ArtifactState>
      </ArtifactProvider>
    </ErrorBoundary>
  );
}
