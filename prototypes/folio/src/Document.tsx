import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { CHAPTERS, useActiveChapter, type ChapterId } from "./parts.tsx";
import { useWorkspace } from "./workspace.tsx";
import { Cover } from "./chapters/Cover.tsx";
import { Measured } from "./chapters/Measured.tsx";
import { Here } from "./chapters/Here.tsx";
import { Gap } from "./chapters/Gap.tsx";
import { Assumed } from "./chapters/Assumed.tsx";
import { Unknown } from "./chapters/Unknown.tsx";
import { Closing } from "./chapters/Closing.tsx";

function Rail({ active }: { active: ChapterId }) {
  const { state } = useWorkspace();
  return (
    <nav className="rail" aria-label="Contents">
      <ol>
        {CHAPTERS.map(chapter => (
          <li key={chapter.id}>
            <Link to={chapter.id === "cover" ? "/" : `/c/${chapter.id}`} aria-current={active === chapter.id ? "true" : undefined} className="rail-link">
              <span className="rail-number">{chapter.number}</span>
              <span>{chapter.title}</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="rail-status">
        {state.analystRequests.length === 0 ? "No requests drafted" : state.analystRequests.length === 1 ? "1 request drafted" : `${state.analystRequests.length} requests drafted`}
      </p>
    </nav>
  );
}

export function Document() {
  const { chapter } = useParams();
  const { active, setActive } = useActiveChapter();
  const first = useRef(true);

  useEffect(() => {
    const target = chapter ? document.getElementById(`ch-${chapter}`) : null;
    const calm = first.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.current = false;
    if (target) void target.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    else void window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  }, [chapter]);

  useEffect(() => {
    const sections = CHAPTERS.map(entry => document.getElementById(`ch-${entry.id}`)).filter((node): node is HTMLElement => node !== null);
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id.slice(3) as ChapterId);
        }
      },
      { rootMargin: "-30% 0px -60% 0px" }
    );
    sections.forEach(section => observer.observe(section));
    return () => observer.disconnect();
  }, [setActive]);

  return (
    <>
      <Rail active={active} />
      <main id="main" tabIndex={-1} className="document">
        <Cover />
        <Measured />
        <Here />
        <Gap />
        <Assumed />
        <Unknown />
        <Closing />
      </main>
      <footer className="colophon">
        <div className="inner">
          <p>
            A design prototype of Diagnostic Odyssey. Every figure is read from the reviewed release through the same code the application uses.
            It is descriptive planning evidence, not medical advice and not a forecast.
          </p>
        </div>
      </footer>
    </>
  );
}
