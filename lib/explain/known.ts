import type { Explainer } from './schema';

type Known = { label: string; what: string; rating: 'safe' | 'caution' | 'keep'; reason: string };

/** A small built-in table, so the demo and the offline mode say something useful. */
const KNOWN: Record<string, Known> = {
  android: { label: 'Android system', what: 'The operating system itself.', rating: 'keep', reason: 'The TV will not work without it.' },
  'com.android.systemui': { label: 'System UI', what: 'Draws notifications, volume and system dialogs.', rating: 'keep', reason: 'The screen stops responding without it.' },
  'com.android.tv.settings': { label: 'Settings', what: 'The TV settings app.', rating: 'keep', reason: 'You could not change settings or re-enable anything.' },
  'com.android.vending': { label: 'Google Play Store', what: 'Installs and updates apps.', rating: 'keep', reason: 'Apps stop updating.' },
  'com.google.android.gms': { label: 'Google Play services', what: 'Sign-in, casting, updates and APIs other apps rely on.', rating: 'keep', reason: 'Many apps break without it.' },
  'com.google.android.apps.tv.launcherx': { label: 'Google TV home screen', what: 'The home screen you see when the TV starts.', rating: 'keep', reason: 'You would be left without a home screen.' },
  'com.google.android.katniss': { label: 'Google Assistant for TV', what: 'Voice search and the Assistant button on the remote.', rating: 'caution', reason: 'Voice search stops working.' },
  'com.google.android.apps.mediashell': { label: 'Chromecast built-in', what: 'Lets phones cast to the TV.', rating: 'caution', reason: 'Casting stops working.' },
  'com.google.android.backdrop': { label: 'Ambient mode', what: 'The photo screensaver.', rating: 'caution', reason: 'The screensaver goes away.' },
  'com.google.android.tvrecommendations': { label: 'TV recommendations', what: 'Fills home screen rows with suggestions.', rating: 'caution', reason: 'Some home screen rows may go blank.' },
  'com.google.android.feedback': { label: 'Google Feedback', what: 'Sends crash and feedback reports to Google.', rating: 'safe', reason: 'Only feedback reports stop.' },
  'com.google.android.play.games': { label: 'Google Play Games', what: 'Game profiles and achievements.', rating: 'safe', reason: 'Only matters if you play games on the TV.' },
  'com.google.android.youtube.tv': { label: 'YouTube', what: 'The YouTube app for TV.', rating: 'safe', reason: 'The app disappears; nothing else depends on it.' },
  'com.google.android.youtube.tvmusic': { label: 'YouTube Music', what: 'The YouTube Music app for TV.', rating: 'safe', reason: 'The app disappears; nothing else depends on it.' },
  'com.google.android.videos': { label: 'Google TV (Play Movies)', what: 'Rents and buys movies and shows.', rating: 'safe', reason: 'You lose the store, not your home screen.' },
  'com.netflix.ninja': { label: 'Netflix', what: 'The Netflix app.', rating: 'safe', reason: 'The app disappears; the remote button may do nothing.' },
  'com.amazon.amazonvideo.livingroom': { label: 'Prime Video', what: 'The Amazon Prime Video app.', rating: 'safe', reason: 'The app disappears.' },
  'com.disney.disneyplus': { label: 'Disney+', what: 'The Disney+ app.', rating: 'safe', reason: 'The app disappears.' },
  'com.spotify.tv.android': { label: 'Spotify', what: 'The Spotify app for TV.', rating: 'safe', reason: 'The app disappears.' },
  'com.plexapp.android': { label: 'Plex', what: 'The Plex media app.', rating: 'safe', reason: 'The app disappears.' },
  'com.tcl.tvweishi': { label: 'TCL TV Guard', what: "TCL's cleaner and security scanner.", rating: 'safe', reason: 'Only the maker’s cleaner stops; Android keeps working.' },
  'com.tcl.guard': { label: 'TCL Guard', what: "TCL's background service for its own apps.", rating: 'caution', reason: 'Some TCL picture or sound menus may stop opening.' },
  'com.tcl.ui_mediacenter': { label: 'TCL Media Center', what: 'Plays files from USB drives.', rating: 'safe', reason: 'You lose USB playback unless another app does it.' },
  'com.tcl.channelplus': { label: 'TCL Channel', what: 'Free ad-supported channels from TCL.', rating: 'safe', reason: 'The channel app disappears.' },
  'com.tcl.esticker': { label: 'TCL E-Sticker', what: 'The in-store demo banner.', rating: 'safe', reason: 'Nothing you use at home.' },
};

const labelFrom = (name: string) => {
  const last = name.split('.').at(-1) ?? name;
  return last.charAt(0).toUpperCase() + last.slice(1);
};

export const offlineExplainer: Explainer = {
  name: 'built-in',
  async explain({ packages }) {
    return {
      packages: packages.map(({ name, system }) => {
        const k = KNOWN[name];
        if (k) return { package: name, label: k.label, what_it_does: k.what, rating: k.rating, reason: k.reason };
        return system
          ? { package: name, label: labelFrom(name), what_it_does: 'A system package TVTidy has no notes on.', rating: 'caution' as const, reason: 'Unknown system package. Look it up before disabling.' }
          : { package: name, label: labelFrom(name), what_it_does: 'An app installed on top of the system.', rating: 'safe' as const, reason: 'Disabling hides the app; enable it again any time.' };
      }),
    };
  },
};
