import { useArtifact } from "../../data/ArtifactContext";
import { MarkedPage } from "./MarkedPage";
import { PlatformStory } from "./PlatformStory";
import { EditionLine } from "./StrandsFigure";

/**
 * New. No artwork: the first screen is the thing a visitor would leave with. Hiding the guesses shows how
 * little is left, which is the point of the product.
 */
export function PageHome({ advisorAvailable }: { advisorAvailable: boolean }) {
  const { scenario } = useArtifact();
  return (
    <div className="dh dh-platform dh-page">
      <section className="dh-hero" aria-labelledby="overview-title">
        <div className="dh-inner dh-opening">
          <EditionLine />
          <h1 id="overview-title">Show what you know. <em>Mark what you don’t.</em></h1>
          <p className="dh-sub">Diagnostic Odyssey turns scattered health evidence into one page you can explain, line by line. A guess is never dressed as a fact.</p>
        </div>
        {scenario && <MarkedPage scenario={scenario} />}
      </section>
      <PlatformStory advisorAvailable={advisorAvailable} />
    </div>
  );
}
