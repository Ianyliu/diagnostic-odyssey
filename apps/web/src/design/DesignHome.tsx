import type { DesignId } from "./designStore";
import { AtlasHome } from "./homes/AtlasHome";
import { ChannelHome } from "./homes/ChannelHome";
import { ClarityHome } from "./homes/ClarityHome";
import { ConfluenceHome, VoyageHome } from "./homes/ConfluenceHome";
import { MidnightHome } from "./homes/MidnightHome";
import { PageHome } from "./homes/PageHome";
import { NightHome, SentenceHome } from "./homes/SentenceHome";
import "./homes.css";
import "./platform.css";

export default function DesignHome({ design, advisorAvailable }: { design: Exclude<DesignId, "current">; advisorAvailable: boolean }) {
  switch (design) {
    case "atlas": case "stage": return <AtlasHome edition={design} advisorAvailable={advisorAvailable} />;
    case "confluence": return <ConfluenceHome advisorAvailable={advisorAvailable} />;
    case "voyage": return <VoyageHome advisorAvailable={advisorAvailable} />;
    case "page": return <PageHome advisorAvailable={advisorAvailable} />;
    case "midnight": return <MidnightHome />;
    case "clarity": return <ClarityHome />;
    case "channel": return <ChannelHome />;
    case "night": return <NightHome />;
    case "sentence": return <SentenceHome />;
  }
}
