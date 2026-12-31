import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { DESIGN_CANDIDATES } from "./candidates";
import { designStore, parseDesign, useDesign } from "./designStore";
import "./skins.css";

/** Loads the skins before the pages they dress, and adds the bar that switches between them. */
export default function DesignLayer({ children }: { children: ReactNode }) {
  const design = useDesign();
  return (
    <>
      {children}
      {design && (
        <aside className="design-bar" aria-label="Design comparison">
          <label>
            <span>Design</span>
            <select value={design} onChange={event => { designStore.choose(parseDesign(event.target.value)); window.scrollTo(0, 0); }}>
              {DESIGN_CANDIDATES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <Link to="/designs">Compare</Link>
          <button type="button" onClick={() => designStore.choose(null)}>Stop comparing</button>
        </aside>
      )}
    </>
  );
}
