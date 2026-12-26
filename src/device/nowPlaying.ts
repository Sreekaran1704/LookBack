/**
 * Now playing: while a song clip, a voice message or a voice note plays, Android shows media controls in the
 * notifications and on the lock screen (expo-audio's media session + AudioControlsService: title, artist, picture,
 * progress, play / pause), and playback carries on with the screen off. One at a time: a new one takes over the last.
 * The controls go when the sound ends, is stopped, or its page closes (`hideNowPlaying`, and expo-audio drops them
 * when the player is released). Back to mixing with other apps and pausing in the background once nothing is shown.
 */
import { setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { defaultPortrait, encodePortrait, parsePortrait } from '../lib/portrait';

export interface NowPlaying {
  title: string;
  artist: string;
  /** https or file:// picture (a song's cover, a portrait); null = none. */
  artworkUrl?: string | null;
}

let active: AudioPlayer | null = null;

/** A friend's (or your) portrait as a picture file for the media controls; null if it can't be painted. */
export async function portraitArtwork(name: string, code: string | null): Promise<string | null> {
  try {
    const portrait = parsePortrait(code) ?? defaultPortrait(name);
    const file = new File(Paths.cache, `now-playing-${encodePortrait(portrait)}.png`);
    if (!file.exists) {
      const { portraitPartUri } = await import('../components/scrapbook/portraitImage');
      const uri = portraitPartUri(portrait, 'round', 384);
      if (!uri) return null;
      file.write(uri.slice(uri.indexOf(',') + 1), { encoding: 'base64' });
    }
    return file.uri;
  } catch {
    return null;
  }
}

/** Shows the controls for `player` (call just before it plays). */
export async function showNowPlaying(player: AudioPlayer, what: NowPlaying): Promise<void> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  if (active && active !== player) {
    try {
      active.clearLockScreenControls();
    } catch {
      // Released already.
    }
  }
  active = player;
  // The media session needs audio focus of its own (not mixing), and keeps playing with the screen off.
  await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'doNotMix', shouldPlayInBackground: true }).catch(() => undefined);
  const artworkUrl = what.artworkUrl ?? undefined;
  if (active !== player) return;
  try {
    player.setActiveForLockScreen(true, { title: what.title, artist: what.artist, albumTitle: 'Lettersplus', artworkUrl }, { showSeekForward: false, showSeekBackward: false });
  } catch {
    // Only the controls; the sound still plays.
  }
}

/** Takes the controls away (the sound ended, was stopped, or its page is closing). */
export function hideNowPlaying(player: AudioPlayer): void {
  if (active !== player) return;
  active = null;
  try {
    player.clearLockScreenControls();
  } catch {
    // Released already: expo-audio took them away with it.
  }
  setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => undefined);
}

/** Your own portrait as a picture file (your voice notes and messages). */
export async function myPortraitArtwork(): Promise<string | null> {
  const { settingsRepository } = await import('../data');
  const profile = await settingsRepository.getProfile().catch(() => null);
  return portraitArtwork(profile?.name || 'You', profile?.portrait ?? null);
}
