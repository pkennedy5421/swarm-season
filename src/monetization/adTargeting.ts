import type { AgeGroup } from "../age";

/**
 * UMP consent request flags. Under-13 players are tagged for the consent SDK so Google's form is skipped.
 * This is separate from the Mobile Ads SDK targeting flags.
 */
export function consentRequestFlags(audience: AgeGroup): { tagForUnderAgeOfConsent: boolean } {
  return { tagForUnderAgeOfConsent: audience === "under13" };
}

/**
 * Mobile Ads SDK targeting. Google asks that child-directed treatment and the under-age-of-consent tag
 * not both be true; child-directed treatment takes precedence, so under 13 uses that tag alone.
 */
export function sdkTargetingFlags(audience: AgeGroup): {
  tagForChildDirectedTreatment: boolean;
  tagForUnderAgeOfConsent: boolean;
  childDirected: boolean;
  maxAdContentRating: "General" | "ParentalGuidance";
} {
  const childDirected = audience === "under13";
  return {
    tagForChildDirectedTreatment: childDirected,
    tagForUnderAgeOfConsent: false,
    childDirected,
    maxAdContentRating: childDirected ? "General" : "ParentalGuidance",
  };
}
