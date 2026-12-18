import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { SYSTEM, userPrompt } from '../explain/prompt';
import { ExplanationSchema, type Explainer } from '../explain/schema';

export const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-opus-5-5';

/** Explainer backed by Claude structured outputs, so every reply parses into the schema. */
export function claudeExplainer(client: Pick<Anthropic, 'beta'> = new Anthropic()): Explainer {
  return {
    name: `claude:${MODEL}`,
    async explain(input) {
      const res = await client.beta.messages.parse({
        model: MODEL,
        max_tokens: 8192,
        system: SYSTEM,
        messages: [{ role: 'user', content: userPrompt(input) }],
        output_config: { effort: 'low', format: betaZodOutputFormat(ExplanationSchema) },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
      if (res.stop_reason === 'refusal') throw new Error('Claude declined to explain these packages.');
      if (!res.parsed_output) throw new Error(`No explanations came back (stop_reason: ${res.stop_reason}).`);
      return res.parsed_output;
    },
  };
}
