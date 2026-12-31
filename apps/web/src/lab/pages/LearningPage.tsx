import { useId, useMemo } from "react";
import { answerLearning } from "../answers";
import { Handle, Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { Example, NumberField } from "../components/LabInputsEditor";
import { count, joinWords, money, percent, plural, points } from "../format";
import { keepExample } from "../labEdits";
import { labStore } from "../labStore";
import { CONFIDENCE, detectable, type LearningDesign } from "../model/learning";
import { evaluate } from "../model/plan";
import type { Lab } from "../useLab";

const MEASURE_LABELS: Readonly<Record<keyof LearningDesign, string>> = {
  baseline: "today’s share", sitesPerGroup: "sites", followUp: "results recorded", similarity: "alikeness"
};

export function LearningPage({ lab }: { lab: Lab }) {
  const { state, plan, world } = lab;
  const design = state.learning;
  const examples = lab.examples.learning;
  const { sentence, people, seen } = useMemo(() => answerLearning(lab, lab.state, lab.state.learningPeople), [lab]);
  const served = Math.round(evaluate(plan, world).served);
  const setDesign = (patch: Partial<LearningDesign>) => labStore.set({ learning: { ...design, ...patch } });
  // Serving someone costs their share of places as well as the cost per person.
  const each = plan.costPerPerson * world.unitCost + (world.delivery > 0 ? plan.rate / world.delivery : 0);
  const alike = Math.min(1, Math.max(0.05, design.similarity * 2.5));
  const rows = [
    { name: "This plan", cost: `${count(people)} people at ${plural(design.sitesPerGroup, "site")}, and as many again to compare with`, result: seen, now: true },
    { name: "Twice as many people", cost: `about ${money(people * each)} more`, result: detectable(people * 2, design) },
    { name: "Twice as many sites", cost: "same number of people", result: detectable(people, { ...design, sitesPerGroup: design.sitesPerGroup * 2 }) },
    { name: "A result recorded for everyone", cost: "more follow-up work", result: detectable(people, { ...design, followUp: 1 }) },
    { name: "Half as many people", cost: `about ${money((people / 2) * each)} less`, result: detectable(people / 2, design) },
    { name: `People at a site more alike (${alike})`, cost: "not a choice: this is how it could turn out", result: detectable(people, { ...design, similarity: alike }) }
  ];

  return (
    <LabPage
      id="learning" lab={lab} answer={sentence}
      limits={<>
        <p>This describes the measuring instrument, not the program. A rise the pilot could detect is not a rise anyone expects. “Detect” means that if the true rise were this big, the pilot would find it about four times in five, and miss it one time in five.</p>
        <p>It compares sites with the program to the same number of similar sites without it, at {percent(CONFIDENCE)} confidence, and allows for people at one site being alike. The comparison sites and their people are not in the plan or its cost. Without them, a change could have happened anyway. Sites of very different sizes would do worse than shown. Have a statistician check the design before you rely on it.</p>
      </>}
    >
      <Ruler design={design} seen={seen} onBaseline={baseline => setDesign({ baseline })} />

      <section className="lab-section" aria-labelledby="learning-moves">
        <h2 id="learning-moves">What would sharpen it</h2>
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead><tr><th scope="col">With</th><th scope="col">Smallest rise it could detect</th><th scope="col">What it takes</th></tr></thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.name} className={row.now ? "is-now" : undefined}><th scope="row">{row.name}</th><td>{row.result?.rise == null ? "none" : points(row.result.rise)}</td><td>{row.cost}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="lab-section" aria-labelledby="learning-size">
        <h2 id="learning-size">More people or more sites?</h2>
        <PeopleAndSites lab={lab} people={people} served={served} />
        {state.learningPeople !== null && state.learningPeople !== served && (
          <div className="lab-actions">
            <p className="lab-note">You are trying {count(people)} people. The plan serves {count(served)}.</p>
            <button type="button" className="text-button" onClick={() => labStore.set({ learningPeople: null })}>Go back to the plan</button>
          </div>
        )}
      </section>

      <fieldset className="lab-fields">
        <legend>How you would measure</legend>
        <NumberField label="Complete a referral today" unit="%" value={design.baseline * 100} min={1} max={99} onCommit={value => setDesign({ baseline: (value ?? 40) / 100 })} />
        <NumberField label="Sites with the program" value={design.sitesPerGroup} min={1} max={500} onCommit={value => setDesign({ sitesPerGroup: Math.round(value ?? 1) })} />
        <NumberField label="Results recorded for" unit="%" value={design.followUp * 100} min={1} max={100} onCommit={value => setDesign({ followUp: (value ?? 100) / 100 })} />
        <NumberField label="Alikeness within a site (0 to 1)" value={design.similarity} min={0} max={1} onCommit={value => setDesign({ similarity: value ?? 0 })} />
        {examples.length > 0 && (
          <p className="lab-inputs-note">{examples.length === 4 ? "All four are examples." : `Still ${examples.length === 1 ? "an example" : "examples"}: ${joinWords(examples.map(part => MEASURE_LABELS[part]))}.`} <Example bare name="how you would measure" onKeep={() => keepExample("learning")} /></p>
        )}
        <p className="lab-inputs-note">Completing a referral stands in for whatever step you agree to measure; none of the reviewed evidence gives its rate today.</p>
      </fieldset>
    </LabPage>
  );
}

function Ruler({ design, seen, onBaseline }: { design: LearningDesign; seen: ReturnType<typeof detectable>; onBaseline: (value: number) => void }) {
  const id = useId();
  const [ref, width] = useWidth();
  const left = 12, right = width - 12, y = 70, height = 132;
  const x = scale({ low: 0, high: 1 }, left, right);
  const low = seen?.fall == null ? 0 : design.baseline - seen.fall;
  const high = seen?.rise == null ? 1 : design.baseline + seen.rise;
  const narrow = width < 520;
  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Share completing a referral, from 0 to 100 percent. Today ${percent(design.baseline)}. A true share between ${percent(low)} and ${percent(high)} would often be missed.`}>
          <defs><Hatch id={`${id}f`} className="lab-hatch-fog" /></defs>
          <rect className="lab-ruler-clear" x={left} y={y - 26} width={right - left} height={52} rx={6} />
          <rect className="lab-ruler-fog" x={x.at(low)} y={y - 26} width={Math.max(0, x.at(high) - x.at(low))} height={52} />
          <rect x={x.at(low)} y={y - 26} width={Math.max(0, x.at(high) - x.at(low))} height={52} fill={`url(#${id}f)`} />
          {x.at(low) - left > 90 && <text className="lab-ruler-text" x={(left + x.at(low)) / 2} y={y + 5} textAnchor="middle">{narrow ? "a clear fall" : "a fall it could detect"}</text>}
          {right - x.at(high) > 90 && <text className="lab-ruler-text" x={(x.at(high) + right) / 2} y={y + 5} textAnchor="middle">{narrow ? "a clear rise" : "a rise it could detect"}</text>}
          {seen?.rise != null && <text className="lab-ruler-edge" x={x.at(high)} y={y - 34} textAnchor="middle">{percent(Math.round(high * 100) / 100)}</text>}
          {seen?.fall != null && <text className="lab-ruler-edge" x={x.at(low)} y={y - 34} textAnchor="middle">{percent(Math.round(low * 100) / 100)}</text>}
          {ticks({ low: 0, high: 1 }, narrow ? 4 : 10).map(value => (
            <text key={value} className="lab-tick" x={x.at(value)} y={height - 14} textAnchor={value === 0 ? "start" : value === 1 ? "end" : "middle"}>{percent(value)}</text>
          ))}
          <Handle
            along="x" cx={x.at(design.baseline)} cy={y} label="Share completing a referral today" value={Math.round(design.baseline * 100) / 100}
            valueText={percent(design.baseline)} min={0.05} max={0.95} step={0.01} toValue={x.back} onChange={onBaseline}
          >
            <line className="lab-today" x1={x.at(design.baseline)} x2={x.at(design.baseline)} y1={y - 32} y2={y + 32} />
            <circle className="lab-guess" cx={x.at(design.baseline)} cy={y} r={7} />
          </Handle>
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-guess">Share completing a referral today, as you assume it</span>
        <span className="lab-key is-fog">A true change this small would often be missed</span>
        <span>Drag today’s share to see how the blur moves.</span>
      </figcaption>
    </figure>
  );
}

/** This design, beside half and twice as many sites. */
function siteCounts({ sitesPerGroup }: LearningDesign): number[] {
  return [...new Set([Math.max(2, Math.round(sitesPerGroup / 2)), sitesPerGroup, sitesPerGroup * 2])].filter(sites => sites >= 2);
}

function PeopleAndSites({ lab, people, served }: { lab: Lab; people: number; served: number }) {
  const [ref, width] = useWidth();
  const design = lab.state.learning;
  const maxPeople = Math.max(200, Math.ceil((Math.max(served, people) * 1.5) / 100) * 100);
  const narrow = width < 560;
  const left = 44, right = width - (narrow ? 62 : 84), top = 14, bottom = 254, height = 300;
  const x = scale({ low: 0, high: maxPeople }, left, right);
  const y = scale({ low: 0, high: 0.4 }, bottom, top);
  const curves = useMemo(() => siteCounts(design).map(sites => ({
    sites,
    points: Array.from({ length: 80 }, (_, index) => (maxPeople * (index + 1)) / 80).flatMap(size => {
      const rise = detectable(size, { ...design, sitesPerGroup: sites })?.rise;
      return rise == null || rise > 0.4 ? [] : [{ size, rise }];
    })
  })), [design, maxPeople]);
  const here = detectable(people, design)?.rise ?? null;
  const dotY = here === null || here > 0.4 ? bottom : y.at(here);
  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Smallest detectable rise by number of people, for ${siteCounts(design).join(", ")} sites.`}>
          {ticks({ low: 0, high: 0.4 }, 4).map(value => (
            <g key={value}>
              <line className="lab-grid" x1={left} x2={right} y1={y.at(value)} y2={y.at(value)} />
              <text className="lab-tick" x={left - 8} y={y.at(value) + 4} textAnchor="end">{Math.round(value * 100)}</text>
            </g>
          ))}
          {ticks({ low: 0, high: maxPeople }, narrow ? 3 : 6).map(value => (
            <text key={value} className="lab-tick" x={x.at(value)} y={bottom + 20} textAnchor="middle">{count(value)}</text>
          ))}
          <text className="lab-axis-title" x={right} y={height - 6} textAnchor="end">People in the pilot</text>
          <text className="lab-axis-title is-on-map" x={left + 6} y={top + 12}>Points</text>
          {curves.map(curve => curve.points.length > 1 && (
            <g key={curve.sites}>
              <path className={`lab-curve${curve.sites === design.sitesPerGroup ? " is-current" : ""}`} d={curve.points.map((point, index) => `${index === 0 ? "M" : "L"}${x.at(point.size)} ${y.at(point.rise)}`).join(" ")} />
              <text className={`lab-curve-label${curve.sites === design.sitesPerGroup ? " is-current" : ""}`} x={right + 6} y={y.at(curve.points[curve.points.length - 1]!.rise) + 4}>{plural(curve.sites, "site")}</text>
            </g>
          ))}
          <Handle
            along="x" cx={x.at(people)} cy={dotY} label="People in the pilot" value={people}
            valueText={here === null ? `${count(people)} people, nothing detectable` : `${count(people)} people, a rise of ${points(here)} detectable`}
            min={0} max={maxPeople} step={50} toValue={x.back} onChange={value => labStore.set({ learningPeople: value })}
          >
            <line className="lab-drop" x1={x.at(people)} x2={x.at(people)} y1={dotY} y2={bottom} />
            <circle className="lab-guess" cx={x.at(people)} cy={dotY} r={7} />
          </Handle>
        </svg>
      </div>
      <figcaption>
        <span>Lower is sharper. The curves flatten because more people at the same few sites add little that is new.</span>
        <span>Drag the dot to try another size. The plan does not change.</span>
      </figcaption>
    </figure>
  );
}
