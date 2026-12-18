export type Rating = 'safe' | 'caution' | 'keep';
export const RANK: Record<Rating, number> = { safe: 0, caution: 1, keep: 2 };

/**
 * Packages TVTidy never disables, whatever the model says: without them the TV can lose its
 * home screen, settings, input, network or the Play services everything else depends on.
 * Disabling them without root is undoable over adb, but only if adb still works, so we don't risk it.
 */
const KEEP_EXACT = new Set([
  'android',
  'com.android.systemui',
  'com.android.settings',
  'com.android.tv.settings',
  'com.android.vending',
  'com.android.shell',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.android.bluetooth',
  'com.android.phone',
  'com.android.webview',
  'com.google.android.webview',
  'com.google.android.gms',
  'com.google.android.gsf',
  'com.google.android.ext.services',
  'com.google.android.tvlauncher',
  'com.google.android.leanbacklauncher',
  'com.google.android.apps.tv.launcherx',
  'com.google.android.tungsten.setupwraith',
  'com.google.android.tv.remote.service',
]);
const KEEP_PREFIX = ['com.android.providers.', 'com.android.inputmethod', 'com.google.android.inputmethod', 'com.android.networkstack', 'com.android.server.', 'com.android.externalstorage'];
const KEEP_WORDS = /(launcher|setupwizard|inputmethod|keyboard)/i;

/** Work but with a cost the user should know about: voice search, casting, screensaver. */
const CAUTION: Record<string, string> = {
  'com.google.android.katniss': 'Voice search and the Assistant button stop working.',
  'com.google.android.apps.mediashell': 'Casting to this TV (Chromecast built-in) stops working.',
  'com.google.android.backdrop': 'The ambient screensaver goes away.',
  'com.google.android.tvrecommendations': 'Home screen recommendations may go blank.',
};

export function ruleFor(pkg: string, system: boolean): { rating: Rating; reason: string } | null {
  if (KEEP_EXACT.has(pkg) || KEEP_PREFIX.some((p) => pkg.startsWith(p))) return { rating: 'keep', reason: 'Core system component. TVTidy never disables it.' };
  if (system && KEEP_WORDS.test(pkg)) return { rating: 'keep', reason: 'Looks like a launcher, setup or keyboard component. TVTidy never disables it.' };
  if (CAUTION[pkg]) return { rating: 'caution', reason: CAUTION[pkg] };
  return null;
}

/** The final rating is the most careful of the rule and the explainer: a model can never make a protected package safe. */
export function finalRating(rule: Rating | null, model: Rating | null, system: boolean): Rating {
  const fallback: Rating = system ? 'caution' : 'safe';
  const picks = [rule, model ?? fallback].filter((r): r is Rating => r !== null);
  return picks.reduce((a, b) => (RANK[b] > RANK[a] ? b : a));
}
