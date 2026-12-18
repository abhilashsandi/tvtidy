import { finalRating, ruleFor, type Rating } from '../safety';
import type { Explainer, Explanation, ExplainInput, RawExplanations } from './schema';

export const BATCH = 40;

/**
 * Keeps only explanations for packages that were asked about, fills any the model skipped,
 * and returns them keyed by package. The model's rating is advice: the final rating comes
 * from `finalRating`, which no explanation can loosen.
 */
export function ground(raw: RawExplanations, asked: ExplainInput['packages'], source: string): Map<string, Explanation> {
  const want = new Map(asked.map((p) => [p.name, p]));
  const out = new Map<string, Explanation>();
  for (const e of raw.packages) {
    if (!want.has(e.package) || out.has(e.package)) continue;
    out.set(e.package, {
      package: e.package,
      label: e.label.trim().slice(0, 80) || e.package,
      what_it_does: e.what_it_does.trim().slice(0, 300),
      rating: e.rating,
      reason: e.reason.trim().slice(0, 300),
      source,
    });
  }
  for (const p of asked)
    if (!out.has(p.name)) out.set(p.name, { package: p.name, label: p.name, what_it_does: 'No explanation came back for this package.', rating: 'caution', reason: 'Unexplained. Look it up before disabling.', source });
  return out;
}

export async function explainAll(explainer: Explainer, input: ExplainInput): Promise<Map<string, Explanation>> {
  const out = new Map<string, Explanation>();
  for (let i = 0; i < input.packages.length; i += BATCH) {
    const batch = input.packages.slice(i, i + BATCH);
    for (const [k, v] of ground(await explainer.explain({ ...input, packages: batch }), batch, explainer.name)) out.set(k, v);
  }
  return out;
}

export type RatedPackage = {
  name: string;
  system: boolean;
  enabled: boolean;
  label: string;
  whatItDoes: string | null;
  rating: Rating;
  reason: string;
  /** "rule" when TVTidy's own list decided, else the explainer's name, or null if not explained yet. */
  ratedBy: string | null;
};

export function rate(pkg: { name: string; system: boolean; enabled: boolean }, exp: Explanation | undefined): RatedPackage {
  const rule = ruleFor(pkg.name, pkg.system);
  const rating = finalRating(rule?.rating ?? null, exp?.rating ?? null, pkg.system);
  const ruleWins = rule && rule.rating === rating && (!exp || exp.rating !== rating);
  return {
    name: pkg.name,
    system: pkg.system,
    enabled: pkg.enabled,
    label: exp?.label ?? pkg.name,
    whatItDoes: exp?.what_it_does ?? null,
    rating,
    reason: ruleWins ? rule.reason : (exp?.reason ?? rule?.reason ?? (pkg.system ? 'Not explained yet. System packages count as caution until they are.' : 'Not explained yet.')),
    ratedBy: ruleWins ? 'rule' : exp ? exp.source : rule ? 'rule' : null,
  };
}
