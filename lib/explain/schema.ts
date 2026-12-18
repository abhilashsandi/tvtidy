import { z } from 'zod';

export const ExplanationSchema = z.object({
  packages: z.array(
    z.object({
      package: z.string(),
      label: z.string().describe('The app name people know, e.g. "YouTube Music"'),
      what_it_does: z.string().describe('One plain sentence'),
      rating: z.enum(['safe', 'caution', 'keep']).describe('safe: disabling only hides the app; caution: works but turns off a feature; keep: the TV or other apps need it'),
      reason: z.string().describe('One short sentence on what changes if it is disabled'),
    }),
  ),
});
export type RawExplanations = z.infer<typeof ExplanationSchema>;

export type Explanation = RawExplanations['packages'][number] & { source: string };

export type DeviceContext = { manufacturer: string; model: string; android: string };
export type ExplainInput = { device: DeviceContext; packages: { name: string; system: boolean }[] };
export type Explainer = { name: string; explain: (input: ExplainInput) => Promise<RawExplanations> };
