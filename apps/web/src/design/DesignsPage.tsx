import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LAB_ROUTE, labConceptsEnabled } from "../data/labConcepts";
import { DESIGN_CANDIDATES } from "./candidates";
import { designStore, useDesign, type DesignId } from "./designStore";
import { ARCHIVE_URL, COMPARED_PAGES, COMPARED_VERSIONS, DESIGN_MILESTONES, type DesignMilestone } from "./history";
import "./designs.css";

/** Screenshots live with the report, so the page and the report can never show different pictures. */
const IMAGES = import.meta.glob<string>("../../../../docs/design-experiments/design-history-20261231/*.webp", { eager: true, query: "?url", import: "default" });
const image = (name: string) => Object.entries(IMAGES).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];

function Shot({ name, alt, width, height }: { name: string; alt: string; width: number; height: number }) {
  const source = image(name);
  return source ? <img src={source} alt={alt} width={width} height={height} loading="lazy" /> : null;
}

const firstOf = (id: DesignId) => (id === "current" ? "h20-first" : `${id}-first`);
const phoneOf = (id: DesignId) => (id === "current" ? "h20-phone" : `${id}-phone`);
const sourceLink = (sha: string) => `https://github.com/Ianyliu/diagnostic-odyssey/commit/${sha}`;

export default function DesignsPage() {
  const active = useDesign();
  const navigate = useNavigate();
  const [page, setPage] = useState<(typeof COMPARED_PAGES)[number]["id"]>("burden");
  const open = (id: DesignId, to = "/") => { designStore.choose(id); void navigate(to); };
  const compared = COMPARED_PAGES.find(item => item.id === page)!;
  return (
    <section className="page page-stack designs-page">
      <header className="page-heading">
        <h1>Design comparison</h1>
        <p>Five designs of the same application, and every design that came before. Choosing one changes how all pages look. The data, the calculations and the exports stay the same.</p>
      </header>

      <section aria-labelledby="designs-choose">
        <h2 id="designs-choose">Choose a design and use it</h2>
        <ol className="designs-candidates">
          {DESIGN_CANDIDATES.map(item => (
            <li key={item.id} className={active === item.id ? "is-active" : undefined}>
              <div className="designs-shots">
                <Shot name={firstOf(item.id)} alt={`First screen of ${item.name}`} width={1200} height={750} />
                <Shot name={phoneOf(item.id)} alt={`${item.name} on a phone`} width={300} height={649} />
              </div>
              <div>
                <h3>{item.name}</h3>
                <p className="designs-meta">{item.kind}. {item.from}.</p>
                <p>{item.idea}</p>
                <div className="designs-actions">
                  <button type="button" className="button" onClick={() => open(item.id)}>{active === item.id ? "Open the homepage" : `Use ${item.name}`}</button>
                  <button type="button" className="text-button" onClick={() => open(item.id, "/burden")}>See its Burden page</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        {labConceptsEnabled && <p>The new <Link to={LAB_ROUTE.to}>Route to a decision</Link> works in all of them.</p>}
      </section>

      <section aria-labelledby="designs-first">
        <h2 id="designs-first">The first screen, from September to today</h2>
        <p>Rebuilt from source and photographed at the same size. The original deployments from before 10 December have been deleted, so <a href={ARCHIVE_URL} target="_blank" rel="noreferrer">the archive</a> is the only place to use them. Their figures may be out of date.</p>
        <ol className="designs-history">
          {DESIGN_MILESTONES.map(item => <Milestone key={item.id} item={item} />)}
        </ol>
      </section>

      <section aria-labelledby="designs-inner">
        <h2 id="designs-inner">The same page in every design</h2>
        <div className="designs-tabs" role="group" aria-label="Page to compare">
          {COMPARED_PAGES.map(item => <button key={item.id} type="button" aria-pressed={page === item.id} onClick={() => setPage(item.id)}>{item.label}</button>)}
        </div>
        <p aria-live="polite">{compared.note}</p>
        <ul className="designs-pages">
          {COMPARED_VERSIONS.map(id => {
            const item = DESIGN_MILESTONES.find(entry => entry.id === id)!;
            return <li key={id}><Shot name={`${id}-${page}`} alt={`${compared.label}, ${item.name}`} width={560} height={467} /><span>{item.name}, {day(item.date)}</span></li>;
          })}
          {DESIGN_CANDIDATES.slice(1).map(item => (
            <li key={item.id} className="is-candidate"><Shot name={`${item.id}-${page}`} alt={`${compared.label}, ${item.name}`} width={560} height={467} /><span>{item.name}, today’s data</span></li>
          ))}
        </ul>
      </section>
    </section>
  );
}

const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" });

function Milestone({ item }: { item: DesignMilestone }) {
  const live = item.preview ?? (item.rebuilt ? `${ARCHIVE_URL}/${item.id}/` : null);
  return (
    <li>
      <div className="designs-shots">
        <Shot name={`${item.id}-first`} alt={`First screen of ${item.name}`} width={960} height={600} />
        <Shot name={`${item.id}-phone`} alt={`${item.name} on a phone`} width={300} height={649} />
      </div>
      <h3>{item.name}</h3>
      <p className="designs-meta">{day(item.date)}, <a href={sourceLink(item.sha)} target="_blank" rel="noreferrer">{item.sha}</a>. {item.seen}.</p>
      <p><strong>Better:</strong> {item.better}</p>
      <p><strong>Worse:</strong> {item.worse}</p>
      {live && <a className="designs-open" href={live} target="_blank" rel="noreferrer">Open this version</a>}
    </li>
  );
}
