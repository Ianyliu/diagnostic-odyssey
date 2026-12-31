import { useMemo } from "react";
import { answerLearning } from "../answers";
import { Handle, Hatch, scale, ticks, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { NumberField } from "../components/LabInputsEditor";
import { count, money, percent, plural, points } from "../format";
import { labStore } from "../labStore";
import { CONFIDENCE, POWER, detectable, type LearningDesign } from "../model/learning";
import { evaluate } from "../model/plan";
import type { Lab } from "../useLab";

export function LearningPage({ lab }: { lab: Lab }) {
  const { state, plan, world } = lab;
  const design = state.learning;
  const { sentence, people, seen } = useMemo(() => answerLearning(lab, lab.state), [lab]);
  const served = evaluate(plan, world).served;
  const setDesign = (patch: Partial<LearningDesign>) => labStore.set({ learning: { ...design, ...patch } });

  const now = seen?.rise ?? null;
  const moves = [
    { name: "Serve twice as many people", cost: `about ${money(people * plan.costPerPerson)} more`, result: detectable(people * 2, design) },
    { name: "Use twice as many sites", cost: "same number of people", result: detectable(people, { ...design, sitesPerGroup: design.sitesPerGroup * 2 }) },
    { name: "Record a result for everyone", cost: "more follow-up work", result: detectable(people, { ...design, followUp: 1 }) },
    { name: "Serve half as many people", cost: `about ${money((people / 2) * plan.costPerPerson)} less`, result: detectable(people / 2, design) }
  ];

  return (
    <LabPage
      id="learning" lab={lab} answer={sentence}
      limits={<>
        <p>This describes the measuring instrument, not the program. A difference the pilot could see is not a difference anyone expects.</p>
        <p>It compares sites with the program to the same number of similar sites without it, at {percent(CONFIDENCE)} confidence and {percent(POWER)} power, and allows for people at one site being alike. The comparison sites are extra: their cost and people are not in the plan. Without them, a change could have happened anyway. Have a statistician check the design before you rely on it.</p>
      </>}
    >
      <Ruler design={design} seen={seen} onBaseline={baseline => setDesign({ baseline })} />

      <section className="lab-section" aria-labelledby="learning-moves">
        <h2 id="learning-moves">What would sharpen it</h2>
        <div className="lab-table-wrap">
          <table className="lab-table">
            <thead><tr><th scope="col">If you</th><th scope="col">Smallest rise you could see</th><th scope="col">What it takes</th></tr></thead>
            <tbody>
              <tr className="is-now"><th scope="row">Keep the plan</th><td>{now === null ? "none" : points(now)}</td><td>{count(people)} people, {plural(design.sitesPerGroup, "site")}</td></tr>
              {moves.map(move => (
                <tr key={move.name}><th scope="row">{move.name}</th><td>{move.result?.rise == null ? "none" : points(move.result.rise)}</td><td>{move.cost}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="lab-section" aria-labelledby="learning-size">
        <h2 id="learning-size">More people or more sites?</h2>
        <PeopleAndSites lab={lab} people={people} />
        {state.learningPeople !== null && state.learningPeople !== served && (
          <div className="lab-actions">
            <p className="lab-note">You are trying {count(people)} people. The plan serves {count(served)}.</p>
            <button type="button" className="text-button" onClick={() => labStore.set({ learningPeople: null })}>Go back to the plan</button>
          </div>
        )}
      </section>

      <fieldset className="lab-fields">
        <legend>How you would measure</legend>
        <NumberField label="Reach the agreed step today" unit="%" value={design.baseline * 100} min={1} max={99} onCommit={value => setDesign({ baseline: (value ?? 40) / 100 })} />
        <NumberField label="Sites with the program" value={design.sitesPerGroup} min={1} max={500} onCommit={value => setDesign({ sitesPerGroup: Math.round(value ?? 1) })} />
        <NumberField label="Results recorded for" unit="%" value={design.followUp * 100} min={1} max={100} onCommit={value => setDesign({ followUp: (value ?? 100) / 100 })} />
        <NumberField label="Alikeness within a site (0 to 1)" value={design.similarity} min={0} max={1} onCommit={value => setDesign({ similarity: value ?? 0 })} />
        <p className="lab-inputs-note">All four are assumptions. The agreed step could be a completed referral; none of the reviewed evidence gives its rate today.</p>
      </fieldset>
    </LabPage>
  );
}

function Ruler({ design, seen, onBaseline }: { design: LearningDesign; seen: ReturnType<typeof detectable>; onBaseline: (value: number) => void }) {
  const [ref, width] = useWidth();
  const left = 12, right = width - 12, y = 70, height = 132;
  const x = scale({ low: 0, high: 1 }, left, right);
  const low = seen?.fall == null ? 0 : design.baseline - seen.fall;
  const high = seen?.rise == null ? 1 : design.baseline + seen.rise;
  const narrow = width < 520;
  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Share reaching the agreed step, from 0 to 100 percent. Today ${percent(design.baseline)}. Results between ${percent(low)} and ${percent(high)} could not be told apart from no change.`}>
          <defs><Hatch id="lab-fog" className="lab-hatch-fog" /></defs>
          <rect className="lab-ruler-clear" x={left} y={y - 26} width={right - left} height={52} rx={6} />
          <rect className="lab-ruler-fog" x={x.at(low)} y={y - 26} width={Math.max(0, x.at(high) - x.at(low))} height={52} />
          <rect x={x.at(low)} y={y - 26} width={Math.max(0, x.at(high) - x.at(low))} height={52} fill="url(#lab-fog)" />
          {x.at(low) - left > 90 && <text className="lab-ruler-text" x={(left + x.at(low)) / 2} y={y + 5} textAnchor="middle">{narrow ? "clear" : "a fall you could see"}</text>}
          {right - x.at(high) > 90 && <text className="lab-ruler-text" x={(x.at(high) + right) / 2} y={y + 5} textAnchor="middle">{narrow ? "clear" : "a rise you could see"}</text>}
          {seen?.rise != null && <text className="lab-ruler-edge" x={x.at(high)} y={y - 34} textAnchor="middle">{percent(Math.round(high * 100) / 100)}</text>}
          {seen?.fall != null && <text className="lab-ruler-edge" x={x.at(low)} y={y - 34} textAnchor="middle">{percent(Math.round(low * 100) / 100)}</text>}
          {ticks({ low: 0, high: 1 }, narrow ? 4 : 10).map(value => (
            <text key={value} className="lab-tick" x={x.at(value)} y={height - 14} textAnchor={value === 0 ? "start" : value === 1 ? "end" : "middle"}>{percent(value)}</text>
          ))}
          <Handle
            along="x" cx={x.at(design.baseline)} cy={y} label="Share reaching the agreed step today" value={Math.round(design.baseline * 100) / 100}
            valueText={percent(design.baseline)} min={0.05} max={0.95} step={0.01} toValue={x.back} onChange={onBaseline}
          >
            <line className="lab-today" x1={x.at(design.baseline)} x2={x.at(design.baseline)} y1={y - 32} y2={y + 32} />
            <circle className="lab-guess" cx={x.at(design.baseline)} cy={y} r={7} />
          </Handle>
        </svg>
      </div>
      <figcaption>
        <span className="lab-key is-guess">Today, as you assume it</span>
        <span className="lab-key is-fog">Too close to tell apart from chance</span>
        <span>Drag today’s share to see how the blur moves.</span>
      </figcaption>
    </figure>
  );
}

/** This design, beside half and twice as many sites. */
function siteCounts({ sitesPerGroup }: LearningDesign): number[] {
  return [...new Set([Math.max(2, Math.round(sitesPerGroup / 2)), sitesPerGroup, sitesPerGroup * 2])].filter(sites => sites >= 2);
}

function PeopleAndSites({ lab, people }: { lab: Lab; people: number }) {
  const [ref, width] = useWidth();
  const design = lab.state.learning;
  const served = evaluate(lab.plan, lab.world).served;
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
  return (
    <figure className="lab-figure">
      <div ref={ref}>
        <svg width={width} height={height} role="group" aria-label={`Smallest visible rise by number of people, for ${siteCounts(design).join(", ")} sites.`}>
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
            along="x" cx={x.at(people)} cy={here === null || here > 0.4 ? bottom : y.at(here)} label="People in the pilot" value={people}
            valueText={here === null ? `${count(people)} people, nothing visible` : `${count(people)} people, a rise of ${points(here)} visible`}
            min={0} max={maxPeople} step={50} toValue={x.back} onChange={value => labStore.set({ learningPeople: value })}
          >
            <line className="lab-drop" x1={x.at(people)} x2={x.at(people)} y1={here === null || here > 0.4 ? bottom : y.at(here)} y2={bottom} />
            <circle className="lab-guess" cx={x.at(people)} cy={here === null || here > 0.4 ? bottom : y.at(here)} r={7} />
          </Handle>
        </svg>
      </div>
      <figcaption>
        <span>Lower is sharper. The curves flatten because more people at the same few sites add little that is new.</span>
        <span>Drag the dot to try another size.</span>
      </figcaption>
    </figure>
  );
}
