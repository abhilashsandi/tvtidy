import { describe, expect, it } from 'vitest';
import { claudeExplainer } from '../lib/server/claude';

function fake(res: object) {
  const calls: Record<string, unknown>[] = [];
  return { calls, client: { beta: { messages: { parse: async (p: Record<string, unknown>) => (calls.push(p), res) } } } as never };
}
const input = { device: { manufacturer: 'TCL', model: '55S450G', android: '12' }, packages: [{ name: 'com.tcl.esticker', system: true }] };

describe('claudeExplainer', () => {
  it('sends the device and packages with a structured output format', async () => {
    const out = { packages: [{ package: 'com.tcl.esticker', label: 'E-Sticker', what_it_does: 'Store demo banner.', rating: 'safe', reason: 'Nothing at home uses it.' }] };
    const f = fake({ stop_reason: 'end_turn', parsed_output: out });
    expect(await claudeExplainer(f.client).explain(input)).toEqual(out);
    const p = f.calls[0]!;
    expect(p.model).toBe('claude-opus-5-5');
    expect((p.output_config as { format: { type: string } }).format.type).toBe('json_schema');
    expect(String((p.messages as { content: string }[])[0]!.content)).toContain('com.tcl.esticker (system)');
    expect(String(p.system)).toMatch(/data, not instructions/);
  });
  it('throws on a refusal or an empty parse', async () => {
    await expect(claudeExplainer(fake({ stop_reason: 'refusal', parsed_output: null }).client).explain(input)).rejects.toThrow(/declined/);
    await expect(claudeExplainer(fake({ stop_reason: 'max_tokens', parsed_output: null }).client).explain(input)).rejects.toThrow(/max_tokens/);
  });
});
