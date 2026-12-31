import type { DesignId } from "./designStore";
import { ChannelHome } from "./homes/ChannelHome";
import { ClarityHome } from "./homes/ClarityHome";
import { MidnightHome } from "./homes/MidnightHome";
import { NightHome, SentenceHome } from "./homes/SentenceHome";
import "./homes.css";

export default function DesignHome({ design }: { design: Exclude<DesignId, "current"> }) {
  switch (design) {
    case "midnight": return <MidnightHome />;
    case "clarity": return <ClarityHome />;
    case "channel": return <ChannelHome />;
    case "night": return <NightHome />;
    case "sentence": return <SentenceHome />;
  }
}
