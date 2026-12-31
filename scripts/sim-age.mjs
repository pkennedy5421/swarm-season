// The age question and how its answer reaches the ads: under 13 never gets the consent form, tracking
// prompt or Privacy choices, and nothing asks for consent or loads an ad before the answer exists.
// Run: npx tsx scripts/sim-age.mjs
import { ageGroupFor } from "../src/age.ts";
import { consentRequestFlags, sdkTargetingFlags } from "../src/monetization/adTargeting.ts";
import { Monetization } from "../src/monetization/controller.ts";
import { newGame } from "../src/game.ts";

let failures = 0;
function check(ok, label, detail) {
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail ?? "");
  }
}

// 13 only once the whole birth month is 13 years past.
const now = new Date(2026, 11, 28);
check(ageGroupFor(2013, 11, now) === "13plus", "born Nov 2013 is 13 on Dec 28, 2026");
check(ageGroupFor(2013, 12, now) === "under13", "born Dec 2013 counts as 12 until January");
check(ageGroupFor(2013, 12, new Date(2027, 0, 1)) === "13plus", "born Dec 2013 is 13 from Jan 1, 2027");
check(ageGroupFor(2020, 1, now) === "under13", "a 6-year-old is under 13");
check(ageGroupFor(1980, 6, now) === "13plus", "an adult is 13 or older");
check(ageGroupFor(2026, 12, now) === "under13", "this month's birth is under 13");
{
  const child = sdkTargetingFlags("under13");
  const adult = sdkTargetingFlags("13plus");
  check(child.tagForChildDirectedTreatment && !child.tagForUnderAgeOfConsent, "under 13 uses child-directed treatment alone", child);
  check(!adult.tagForChildDirectedTreatment && !adult.tagForUnderAgeOfConsent, "13+ sets neither child tag", adult);
  check(consentRequestFlags("under13").tagForUnderAgeOfConsent && !consentRequestFlags("13plus").tagForUnderAgeOfConsent, "UMP still tags under-13 consent separately");
}

class FakeAds {
  constructor() {
    this.calls = [];
    this.delayMs = 0;
  }
  async prepare(audience) {
    this.calls.push(audience);
    if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    return { canRequestAds: true, privacyOptionsRequired: audience !== "under13" };
  }
  async showPrivacyOptions(audience) {
    return { canRequestAds: true, privacyOptionsRequired: audience !== "under13" };
  }
  async showRewarded() {
    return true;
  }
  async preloadInterstitial() {}
  async showInterstitial() {}
}

function setup() {
  const state = newGame();
  const host = { state: () => state, changed: () => {}, redraw: () => {}, now: () => Date.UTC(2026, 11, 28) };
  const ads = new FakeAds();
  return { state, ads, shop: new Monetization(host, null, ads) };
}

// Nothing asks for consent or requests an ad before the age is known.
{
  const { ads, shop, state } = setup();
  await shop.start();
  check(ads.calls.length === 0, "no consent prompt before the age answer", ads.calls);
  const before = state.credits;
  await shop.watchRewarded();
  check(state.credits === before && ads.calls.length === 0, "no rewarded ad before the age answer", ads.calls);
  check(!shop.interstitialDue(), "no interstitial before the age answer");
  state.phase = "result";
  state.store.adLevelsByMode = { "campaign:1": 5 };
  check(!shop.interstitialDue(), "five finished levels still wait for the age answer");
}

// Answering after launch prepares ads for that group; under 13 gets no Privacy choices.
{
  const { ads, shop, state } = setup();
  await shop.start();
  shop.setAudience("under13");
  await shop.prepareAds();
  check(ads.calls.join() === "under13", "ads prepared once for under 13", ads.calls);
  check(shop.consent?.privacyOptionsRequired === false, "no Privacy choices under 13", shop.consent);
  state.phase = "result";
  state.store.adLevelsByMode = { "campaign:1": 5 };
  check(shop.interstitialDue(), "under 13 still gets the every-5 interstitial, child-directed");
}

// An answer known at launch is used by the launch prepare, once.
{
  const { ads, shop } = setup();
  shop.setAudience("13plus");
  await shop.start();
  await shop.prepareAds();
  check(ads.calls.join() === "13plus", "launch prepare uses the stored answer", ads.calls);
}

// Correcting the answer prepares ads again for the new group, and the same answer changes nothing.
{
  const { ads, shop } = setup();
  shop.setAudience("13plus");
  await shop.start();
  await shop.prepareAds();
  shop.setAudience("13plus");
  check(ads.calls.length === 1, "the same answer doesn't prepare again", ads.calls);
  shop.setAudience("under13");
  const consent = await shop.prepareAds();
  check(ads.calls.join() === "13plus,under13", "a correction prepares for the new group", ads.calls);
  check(consent.privacyOptionsRequired === false && shop.consent?.privacyOptionsRequired === false, "corrected consent is the under-13 one", consent);
  await ads.preloadInterstitial();
  shop.setAudience("13plus");
  await shop.prepareAds();
  check(ads.calls.join() === "13plus,under13,13plus", "an age change after a preload prepares ads again", ads.calls);
}

// A correction made while consent is still pending wins over the stale answer.
{
  const { ads, shop } = setup();
  ads.delayMs = 30;
  shop.setAudience("13plus");
  await shop.start();
  const pending = shop.prepareAds();
  shop.setAudience("under13");
  const consent = await pending;
  check(consent.privacyOptionsRequired === false, "a pending prepare resolves for the corrected group", ads.calls);
  check(shop.consent?.privacyOptionsRequired === false, "the stale 13+ answer is not kept", shop.consent);
}

if (failures) {
  console.error(`${failures} age check(s) failed`);
  process.exit(1);
}
console.log("age gate: all checks passed");
