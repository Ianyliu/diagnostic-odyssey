import { FigureRow } from "../Figure.tsx";
import { Block, ChapterHeading, FigureNotes, Plate } from "../parts.tsx";
import { CountyPlate } from "../plates/CountyPlate.tsx";
import { LocalTable } from "../plates/LocalTable.tsx";
import { useWorkspace } from "../workspace.tsx";

/** Plain names for the six indicators shown before the full list. The values and notes are the kit's. */
const PLAIN_NAMES: Readonly<Record<string, string>> = {
  "wv.hrsa.primary-care.designated-distinct-count": "Primary care shortage designations",
  "wv.hrsa.mental-health.designated-distinct-count": "Mental health shortage designations",
  "wv.acs.uninsured_pct": "No health insurance coverage",
  "wv.acs.no_vehicle_pct": "No vehicle available",
  "wv.acs.broadband_pct": "Broadband internet subscription",
  "wv.acs.poverty_pct": "Below the poverty level"
};

export function Here() {
  const { local, evidence, county, pinned, pin } = useWorkspace();
  const place = evidence.local.geography.geography_name;
  const lead = local.filter(entry => entry.lead);
  const pinnedLead = lead.find(entry => entry.figure.id === pinned);
  return (
    <section id="ch-here" className="chapter" aria-labelledby="title-here">
      <div className="inner">
        <ChapterHeading id="here">What it is like here</ChapterHeading>
        <Block>
          <p className="stop">The national figures stop here. None of them describes {place}, and none can be scaled down to it.</p>
        </Block>
        <Block
          margin={
            pinnedLead ? (
              <FigureNotes figures={[pinnedLead.figure]} />
            ) : (
              <p className="note-text">
                Shortage designations come from HRSA. The four shares come from the Census American Community Survey and carry its published margin
                of error. Choose a figure for its full record.
              </p>
            )
          }
        >
          <p>
            What has been reviewed for {place} describes access to care across the state. It says nothing about how many people there have Long
            COVID or what their care costs.
          </p>
        </Block>
        <div className="block block-wide">
          <table className="ftable ftable-lead">
            <caption>Access conditions in {place}</caption>
            <thead>
              <tr>
                <th scope="col">Indicator</th>
                <th scope="col" className="frow-value">Value</th>
                <th scope="col">Margin</th>
                <th scope="col">Read it as</th>
              </tr>
            </thead>
            <tbody>
              {lead.map(entry => (
                <FigureRow
                  key={entry.figure.id}
                  figure={entry.figure}
                  label={PLAIN_NAMES[entry.figure.id] ?? entry.figure.label}
                  drawRange={false}
                  onChoose={() => pin(entry.figure.id)}
                  chosen={pinned === entry.figure.id}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Plate id="plate-local" number={2} title={`All ${local.length} state indicators`} invitation={`Show all ${local.length} indicators and choose which to cite`}>
        <LocalTable />
      </Plate>
      <Plate id="plate-county" number={3} title={`Counties, not reviewed`} invitation={`Open the county map (${county.candidate.geography.county_count} counties, not reviewed)`}>
        <CountyPlate />
      </Plate>
    </section>
  );
}
