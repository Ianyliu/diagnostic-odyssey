import { useState } from "react";
import { useArtifact } from "../data/ArtifactContext";
import { formatEstimateInterval, formatEstimateValue } from "../data/formatEstimateValue";
import { describePayerLens, type PayerLensPair } from "../data/payerLens";
import { useEditionDrawer } from "./EditionDrawerContext";
import "./InsightTools.css";

const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

function PayerBar({ pair }: { pair: PayerLensPair }) {
  const [focus, setFocus] = useState<"oop" | "rest" | null>(null);
  const width = Math.max(1, Math.min(99, pair.pointShare * 100));
  const readout = focus === "oop"
    ? `Out-of-pocket (self or family): ${formatEstimateValue(pair.outOfPocket)}, ${formatEstimateInterval(pair.outOfPocket)}. Already counted inside the total.`
    : focus === "rest"
      ? "All other sources of payment together. This release does not split them by payer, so no payer can be read from this segment."
      : "Hover or focus a segment to read it.";
  return (
    <figure className="payer-bar-figure">
      <figcaption>
        <strong>{pair.label}</strong>
        <span>{formatEstimateValue(pair.total)} total · {formatEstimateInterval(pair.total)}</span>
      </figcaption>
      {/* Exact proportions are drawn as SVG geometry: the strict CSP allows no inline styles. */}
      <svg className="payer-bar" viewBox="0 0 1000 44" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <pattern id={`payer-rest-${pair.id}`} width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" className="payer-rest-fill" />
            <circle cx="5" cy="5" r="1.2" className="payer-rest-dot" />
          </pattern>
        </defs>
        <rect
          x="0" y="0" width={width * 10 - 3} height="44" rx="8"
          className={"payer-rect is-oop" + (focus === "oop" ? " is-active" : "")}
          onMouseEnter={() => setFocus("oop")}
          onMouseLeave={() => setFocus(null)}
        />
        <rect
          x={width * 10 + 3} y="0" width={1000 - width * 10 - 3} height="44" rx="8"
          fill={`url(#payer-rest-${pair.id})`}
          className={"payer-rect is-rest" + (focus === "rest" ? " is-active" : "")}
          onMouseEnter={() => setFocus("rest")}
          onMouseLeave={() => setFocus(null)}
        />
      </svg>
      <div className="payer-legend" role="group" aria-label={`${pair.label}: segments`}>
        <button
          type="button"
          className={"payer-key is-oop" + (focus === "oop" ? " is-active" : "")}
          onMouseEnter={() => setFocus("oop")}
          onMouseLeave={() => setFocus(null)}
          onFocus={() => setFocus("oop")}
          onBlur={() => setFocus(null)}
        >
          <i aria-hidden="true" />Out-of-pocket {formatEstimateValue(pair.outOfPocket)}
        </button>
        <button
          type="button"
          className={"payer-key is-rest" + (focus === "rest" ? " is-active" : "")}
          onMouseEnter={() => setFocus("rest")}
          onMouseLeave={() => setFocus(null)}
          onFocus={() => setFocus("rest")}
          onBlur={() => setFocus(null)}
        >
          <i aria-hidden="true" />Other sources · not split by payer
        </button>
      </div>
      <p className="micro-caption" role="status" aria-live="polite">{readout}</p>
      <p className="micro-caption">
        Out-of-pocket is about <strong>{percent.format(pair.pointShare)}</strong> of the total: a ratio of two reviewed
        point estimates, with no interval of its own.
      </p>
    </figure>
  );
}

/** Who pays, as far as the reviewed release can say. */
export function PayerLens() {
  const { bundle } = useArtifact();
  const { openEdition } = useEditionDrawer();
  if (!bundle) return null;
  const lens = describePayerLens(bundle);
  return (
    <section className="card payer-lens" aria-labelledby="payer-lens-title">
      <p className="visual-kicker">PAYER LENS</p>
      <h2 id="payer-lens-title">Who pays: what this release can and cannot say</h2>
      {lens.status === "unavailable" ? (
        <p className="subtle">{lens.reason}</p>
      ) : (
        <>
          <p className="subtle">
            Reviewed all-cause spending with the one payer component this release reports: what people and families
            paid themselves. It is nested inside the total and must not be added to it.
          </p>
          <div className="payer-lens-grid">
            {lens.pairs.map(pair => <PayerBar key={pair.id} pair={pair} />)}
          </div>
        </>
      )}
      <div className="caution cool payer-lens-gap">
        <strong>Not yet split by payer.</strong>
        <span>
          Private insurance, Medicare, Medicaid and other sources are not reported separately, and spending is all-cause
          rather than attributable to the condition.{" "}
          <button type="button" className="text-button" onClick={() => openEdition("payer-source-of-payment")}>
            See the planned payer lens
          </button>
        </span>
      </div>
    </section>
  );
}
