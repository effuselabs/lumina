/**
 * Where the home page sends people, in one place: the project on GitHub, and
 * Effuse Labs, who build Lumina.
 */

const REPOSITORY = 'https://github.com/effuselabs/lumina';
const EFFUSE_LABS = 'https://www.effuse.io';

export const siteLinks = {
  source: REPOSITORY,
  plan: `${REPOSITORY}/blob/main/docs/PLAN.md`,
  /** What is planned after launch, feature by feature. */
  features: `${REPOSITORY}/blob/main/docs/PLAN.md#after-launch-every-planned-feature`,
  quickStart: `${REPOSITORY}#quick-start`,
  licence: `${REPOSITORY}/blob/main/LICENSE`,
  effuseLabs: EFFUSE_LABS,
  /** Lumina's own form on Effuse Labs' site, which asks about the salon. */
  earlyAccess: `${EFFUSE_LABS}/products/lumina#early-access`,
  /** Effuse Labs' general form, for anything that isn't early access. */
  contact: `${EFFUSE_LABS}/#contact`,
  hosting: `${EFFUSE_LABS}/services/self-hosting`,
} as const;

/** The issue a piece of work is tracked in. */
export const issueLink = (issue: number) => `${REPOSITORY}/issues/${issue}`;
