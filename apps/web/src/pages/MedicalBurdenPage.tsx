import {
  LinkedConditionServiceUseFootprint,
  LinkedConditionServiceUseUnavailable
} from "../components/LinkedConditionServiceUseFootprint";
import {
  tryLoadReviewedLinkedConditionSecondaryEvidence
} from "../data/reviewedLinkedConditionArtifact";
import { PayerLens } from "../components/PayerLens";
import { DomainPage } from "./DomainPage";

export function MedicalBurdenPage() {
  const linkedCondition = tryLoadReviewedLinkedConditionSecondaryEvidence();

  const linkedConditionContent = linkedCondition.status === "loaded"
    ? <LinkedConditionServiceUseFootprint evidence={linkedCondition.evidence} />
    : <LinkedConditionServiceUseUnavailable />;
  const secondaryContent = <><PayerLens />{linkedConditionContent}</>;

  return <DomainPage
    domainId="economic-healthcare"
    title="Economic / healthcare burden"
    description="Gross all-cause burden with explicit boundaries and release state."
    secondaryContent={secondaryContent}
  />;
}
