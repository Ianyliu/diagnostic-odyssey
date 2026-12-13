// Build guard for the Working Plan Vercel Preview. Pure, so it can be tested.
//
// Hosted builds must declare VERCEL_ENV=preview. Any other VERCEL_ENV (production, development,
// a custom environment) is refused, as is a hosted-looking build with VERCEL_ENV unset. A local
// build may opt in with WORKING_PLAN_LOCAL_BUILD=1, but only when no Vercel variable at all is
// present, so the override can never apply to a hosted or production build.
export function previewBuildDecision(env) {
  const vercelEnv = env.VERCEL_ENV;
  if (vercelEnv === "preview") return { allowed: true, reason: "Vercel Preview build" };
  if (vercelEnv !== undefined && vercelEnv !== "") {
    return { allowed: false, reason: `VERCEL_ENV=${vercelEnv} is not preview; the Working Plan prototype builds only for Vercel Previews.` };
  }
  const hostedSignals = Object.keys(env).filter(key => key === "VERCEL" || key.startsWith("VERCEL_") || key === "NOW_BUILDER");
  if (hostedSignals.length > 0) {
    return { allowed: false, reason: `Hosted build signals (${hostedSignals.join(", ")}) without VERCEL_ENV=preview; refusing.` };
  }
  if (env.WORKING_PLAN_LOCAL_BUILD === "1") return { allowed: true, reason: "explicit local build override" };
  return { allowed: false, reason: "No VERCEL_ENV=preview and no WORKING_PLAN_LOCAL_BUILD=1; refusing." };
}
