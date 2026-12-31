import type { DesignId } from "./designStore";
import { ChannelHome } from "./homes/ChannelHome";
import { ClarityHome } from "./homes/ClarityHome";
import { MidnightHome } from "./homes/MidnightHome";
import { SentenceHome } from "./homes/SentenceHome";
import "./homes.css";

export default function DesignHome({ design, advisorAvailable }: { design: Exclude<DesignId, "current">; advisorAvailable: boolean }) {
  switch (design) {
    case "midnight": return <MidnightHome advisorAvailable={advisorAvailable} />;
    case "clarity": return <ClarityHome />;
    case "channel": return <ChannelHome />;
    case "sentence": return <SentenceHome />;
  }
}
