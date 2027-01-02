/**
 * Every design milestone, reconstructed from its own commit and looked at as a rendered page.
 * The rebuilt versions live on a separate branch and Preview (exp/design-history-archive-20261231).
 */

export const ARCHIVE_URL = "https://diagnostic-odyssey-qlvg4c322-northern-medical-center.vercel.app";

export interface DesignMilestone {
  readonly id: string;
  readonly date: string;
  readonly sha: string;
  readonly name: string;
  /** Whether visitors ever saw it. */
  readonly seen: string;
  readonly better: string;
  readonly worse: string;
  /** Rebuilt and usable in the archive. */
  readonly rebuilt?: true;
  /** A prototype with its own Preview, still online. */
  readonly preview?: string;
}

const preview = (id: string) => `https://diagnostic-odyssey-${id}-northern-medical-center.vercel.app`;

export const DESIGN_MILESTONES: readonly DesignMilestone[] = [
  { id: "h01", date: "2026-09-21", sha: "de5b1d8", name: "First working app", seen: "Development only", better: "Five plain steps.", worse: "Nothing to look at yet." },
  { id: "h02", date: "2026-09-24", sha: "a371ef9", name: "Decision workspace", seen: "Development only", better: "Asks “what is known, assumed and still missing?” on the first screen.", worse: "Reads like an internal tool.", rebuilt: true },
  { id: "h03", date: "2026-10-02", sha: "b99d1c7", name: "Cohesive evidence workspace", seen: "Development only", better: "The first real homepage, with a clear split between words and picture.", worse: "The picture shows labels, not evidence.", rebuilt: true },
  { id: "h04", date: "2026-10-15", sha: "d141256", name: "First production release", seen: "Live 15–16 October", better: "Same design, online.", worse: "Same picture." },
  { id: "h05", date: "2026-10-16", sha: "917b471", name: "Landing hierarchy refined", seen: "Live 16–19 October", better: "A calmer headline.", worse: "Little else changed." },
  { id: "h06", date: "2026-10-19", sha: "dac9b64", name: "Guided planning journey", seen: "Live 19–20 October", better: "Four numbered stages, and a homepage half as long.", worse: "Still a picture of the software." },
  { id: "h07", date: "2026-10-26", sha: "832f896", name: "Provenance circuit", seen: "Live 20 October to 24 November, in this form from the 26th", better: "Says who it is for and names the condition. The longest-lived early design.", worse: "Teal and beige, both since ruled out.", rebuilt: true },
  { id: "h08", date: "2026-11-16", sha: "24585e5", name: "Dark editorial route", seen: "Preview only", better: "The first dark stage and the first route, after the Lovable prototype.", worse: "The route falls below the first screen.", rebuilt: true },
  { id: "h09", date: "2026-11-23", sha: "617d6fb", name: "Sovereign Editorial", seen: "Preview only", better: "A confident headline.", worse: "Rust, and the same console as October.", rebuilt: true },
  { id: "h10", date: "2026-11-23", sha: "43e3ab8", name: "Tactical Monograph", seen: "Preview only", better: "Feels like a published report.", worse: "Mustard, and slow to say what it does.", rebuilt: true },
  { id: "h11", date: "2026-11-23", sha: "28dd5c6", name: "Architectural Blueprint", seen: "Preview only", better: "Crisp blue, with working tabs.", worse: "The most generic of the three.", rebuilt: true },
  { id: "h12", date: "2026-11-23", sha: "6ee5ec6", name: "Obsidian Command", seen: "Preview only", better: "The best Burden page: every measure beside its details.", worse: "Built for an expert. A visitor gets a cockpit.", rebuilt: true },
  { id: "h13", date: "2026-11-23", sha: "e4f9dd2", name: "Cupertino Clarity", seen: "Preview only", better: "The best first screen for understanding: a plan you can move beside two real figures.", worse: "“Health costs, finally clear” promises more than the evidence can. The look belongs to someone else.", rebuilt: true },
  { id: "h14", date: "2026-11-23", sha: "034d3a0", name: "Atelier Atlas", seen: "Preview only", better: "The route crosses the whole dark screen and has room around it. Five words of headline, one line of text. Local context leads with six real numbers.", worse: "Terracotta and gold. “Lower the hidden cost” implies a saving no one has shown.", rebuilt: true },
  { id: "h15", date: "2026-11-23", sha: "a839a6a", name: "Strategic Atlas, first version", seen: "Preview only", better: "Atelier Atlas in cool colours. A third as long as today, with the evidence open.", worse: "The route is a picture of the menu.", rebuilt: true },
  { id: "h16", date: "2026-11-24", sha: "706e56d", name: "Strategic Atlas, midday", seen: "Preview only, for hours", better: "The same, with today’s stage names and an inspector on Burden.", worse: "The headline shrank to fit the route.", rebuilt: true },
  { id: "h17", date: "2026-11-24", sha: "5b81f5f", name: "Strategic Atlas, released", seen: "Live 24 November to 10 December", better: "The centred question with its blue italic, over three curves that cross and arrive apart. The strongest composition the live site has had.", worse: "The assumption was drawn as solid as evidence, by mistake. The page below became two and a half times longer, and evidence went behind plus signs.", rebuilt: true },
  { id: "h18", date: "2026-12-10", sha: "62eabd8", name: "Platform design language", seen: "Live 10 December", better: "Search, the county map, the uncertainty lens.", worse: "Five small tools crowd the header, and the homepage gained another section." },
  { id: "h19", date: "2026-12-11", sha: "654c92f", name: "Stage bar", seen: "Live 10 to 29 December, in this form from the 11th", better: "The same composition, now naming the product and its edition. One place for every tool: the clearest navigation so far.", worse: "The homepage reached 8,100 pixels.", rebuilt: true },
  { id: "p2", date: "2026-12-12", sha: "73658bd", name: "Folio", seen: "Prototype Preview", better: "Each kind of number has its own way of being printed.", worse: "2,100 words. Too much for a first visit.", preview: preview("anwm6eyji") },
  { id: "p3", date: "2026-12-12", sha: "c06ca86", name: "Triptych", seen: "Prototype Preview", better: "Measured, not known and assumed, side by side.", worse: "Everything at once.", preview: preview("835fzduzv") },
  { id: "p4", date: "2026-12-13", sha: "c719b83", name: "Working Plan", seen: "Prototype Preview", better: "“Every health plan is part evidence, part assumption and part unknown.”", worse: "The best line, surrounded by too much else.", preview: preview("4itpq6w0z") },
  { id: "p5", date: "2026-12-13", sha: "25d4eb0", name: "Pencil in a year", seen: "Prototype Preview", better: "The most original idea: guess first, then see what the survey found.", worse: "A teaching piece, not a planning tool.", preview: preview("h0c6tslio") },
  { id: "h20", date: "2026-12-30", sha: "c1ca8af", name: "Known, assumed, unknown", seen: "Live since 29 December", better: "One meaning per colour and line. Flat, calm inner pages.", worse: "The curves no longer cross, the headline lost its italic and its centre, and the first screen has no evidence on it." }
];

/** Pages compared across versions. `id` matches the image names. */
export const COMPARED_PAGES = [
  { id: "burden", label: "Burden", note: "Until midday on 24 November the measures were on the page. Since then a visitor sees three closed rows." },
  { id: "local-context", label: "Local context", note: "Six real numbers became two numbers and the words “4 reviewed indicators”." },
  { id: "pilot", label: "Strategy Lab", note: "The steadiest page. November’s layout has only been tidied since." },
  { id: "brief", label: "Planning Brief", note: "Better in every version. The known, assumed, unknown summary is worth keeping." }
] as const;

export const COMPARED_VERSIONS = ["h03", "h07", "h12", "h13", "h14", "h15", "h17", "h20"] as const;
