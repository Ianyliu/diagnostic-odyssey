import { Block, ChapterHeading, FigureNotes, National, Plate } from "../parts.tsx";
import { NationalTable } from "../plates/NationalTable.tsx";
import { useWorkspace } from "../workspace.tsx";

const ID = {
  population: "meps24-current-long-covid-population",
  total: "meps24-gross-all-cause-spending-total",
  perPerson: "meps24-gross-all-cause-spending-mean",
  outOfPocket: "meps24-out-of-pocket-spending-mean",
  bills: "meps24-medical-bills-insurance-time-mean",
  paperwork: "meps24-healthcare-paperwork-time-mean",
  priorApproval: "meps24-prior-approval-denied-delayed",
  distress: "meps24-k6-serious-distress",
  depressionScreen: "meps24-phq2-screen-positive"
} as const;

export function Measured() {
  const { nationalById, national, evidence } = useWorkspace();
  const figure = (id: string) => nationalById.get(id)?.figure;
  const year = evidence.bundle.context.evidence_year;
  return (
    <section id="ch-measured" className="chapter" aria-labelledby="title-measured">
      <div className="inner">
        <ChapterHeading id="measured">What is measured</ChapterHeading>
        <Block margin={<FigureNotes figures={[figure(ID.population)]} />}>
          <p>
            The national figures in this brief come from one source, the {year} Medical Expenditure Panel Survey run by the Agency for Healthcare
            Research and Quality. They describe U.S. adults aged 18 to 64 who reported current Long COVID symptoms when they were interviewed that
            year: an estimated <National id={ID.population} />. Each figure is a survey estimate, so each is printed with the range the survey
            supports.
          </p>
        </Block>

        <h3 className="passage-title">Money</h3>
        <Block margin={<FigureNotes figures={[figure(ID.total), figure(ID.perPerson), figure(ID.outOfPocket)]} />}>
          <p>
            In {year} this group&rsquo;s health care cost <National id={ID.total} />. That comes to <National id={ID.perPerson} noun="a person" again />, of
            which <National id={ID.outOfPocket} again /> was paid out of pocket.
          </p>
          <p>
            The survey has no comparison group, so none of this says what Long COVID itself adds. It describes what people who have it spent on all
            of their care.
          </p>
        </Block>

        <h3 className="passage-title">Time</h3>
        <Block margin={<FigureNotes figures={[figure(ID.bills), figure(ID.paperwork), figure(ID.priorApproval)]} />}>
          <p>
            People in this group spent <National id={ID.bills} /> managing medical bills and insurance, and <National id={ID.paperwork} again /> on
            paperwork, finding clinicians and getting approvals. Of those who answered the question, <National id={ID.priorApproval} /> had a prior
            approval denied or delayed by their insurer.
          </p>
        </Block>

        <h3 className="passage-title">Distress</h3>
        <Block margin={<FigureNotes figures={[figure(ID.distress), figure(ID.depressionScreen)]} />}>
          <p>
            On the K6 scale, <National id={ID.distress} /> met the threshold for serious psychological distress. On the PHQ-2,{" "}
            <National id={ID.depressionScreen} again /> screened positive for depressive symptoms. Both are screens. Neither is a diagnosis.
          </p>
        </Block>
      </div>
      <Plate id="plate-national" number={1} title={`All ${national.length} national measures`} invitation={`Show all ${national.length} measures`}>
        <NationalTable />
      </Plate>
    </section>
  );
}
