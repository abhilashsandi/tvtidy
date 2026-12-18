import { describe, expect, it } from 'vitest';
import { BATCH, explainAll, ground, rate } from '../lib/explain/explain';
import { offlineExplainer } from '../lib/explain/known';
import { userPrompt } from '../lib/explain/prompt';
import type { Explainer } from '../lib/explain/schema';
import { finalRating, ruleFor } from '../lib/safety';

const device = { manufacturer: 'Google', model: 'Google TV Streamer', android: '14' };

describe('safety rules', () => {
  it('protects core packages, launchers, keyboards and providers', () => {
    for (const p of ['android', 'com.android.systemui', 'com.google.android.gms', 'com.android.providers.media', 'com.google.android.apps.tv.launcherx', 'com.android.vending']) expect(ruleFor(p, true)?.rating).toBe('keep');
    expect(ruleFor('com.vendor.launcher3', true)?.rating).toBe('keep');
    expect(ruleFor('com.vendor.launcher3', false)).toBeNull(); // a launcher the user installed is theirs to turn off
    expect(ruleFor('com.google.android.katniss', true)?.rating).toBe('caution');
    expect(ruleFor('com.netflix.ninja', false)).toBeNull();
  });

  it('always takes the most careful of the rule and the model', () => {
    expect(finalRating('keep', 'safe', true)).toBe('keep');
    expect(finalRating('caution', 'safe', true)).toBe('caution');
    expect(finalRating(null, 'keep', false)).toBe('keep');
    expect(finalRating(null, null, true)).toBe('caution');
    expect(finalRating(null, null, false)).toBe('safe');
  });
});

describe('grounding explanations', () => {
  const asked = [{ name: 'com.a.one', system: true }, { name: 'com.a.two', system: false }];

  it('drops invented packages and duplicates and fills skipped ones as caution', () => {
    const out = ground(
      {
        packages: [
          { package: 'com.a.one', label: ' One ', what_it_does: 'x', rating: 'safe', reason: 'y' },
          { package: 'com.a.one', label: 'Dupe', what_it_does: 'x', rating: 'keep', reason: 'y' },
          { package: 'com.evil.extra', label: 'Extra', what_it_does: 'x', rating: 'safe', reason: 'y' },
        ],
      },
      asked,
      'test',
    );
    expect([...out.keys()]).toEqual(['com.a.one', 'com.a.two']);
    expect(out.get('com.a.one')!.label).toBe('One');
    expect(out.get('com.a.two')).toMatchObject({ rating: 'caution', source: 'test' });
  });

  it('a model cannot rate a protected package safe', () => {
    const r = rate({ name: 'com.google.android.gms', system: true, enabled: true }, { package: 'com.google.android.gms', label: 'Play services', what_it_does: 'x', rating: 'safe', reason: 'harmless', source: 'claude' });
    expect(r).toMatchObject({ rating: 'keep', ratedBy: 'rule', label: 'Play services' });
    expect(r.reason).toMatch(/never disables/);
  });

  it('unexplained system packages count as caution', () => {
    expect(rate({ name: 'com.vendor.thing', system: true, enabled: true }, undefined)).toMatchObject({ rating: 'caution', ratedBy: null });
  });

  it('explains in batches and keeps every package', async () => {
    const sizes: number[] = [];
    const e: Explainer = { name: 'counting', explain: async (input) => (sizes.push(input.packages.length), offlineExplainer.explain(input)) };
    const packages = Array.from({ length: BATCH + 5 }, (_, i) => ({ name: `com.app.n${i}`, system: false }));
    const out = await explainAll(e, { device, packages });
    expect(sizes).toEqual([BATCH, 5]);
    expect(out.size).toBe(BATCH + 5);
  });

  it('fences the package list as data in the prompt', () => {
    const p = userPrompt({ device, packages: [{ name: 'com.x.y', system: true }] });
    expect(p).toContain('<packages>\ncom.x.y (system)\n</packages>');
    expect(p).toContain('Google Google TV Streamer, Android 14');
  });
});
