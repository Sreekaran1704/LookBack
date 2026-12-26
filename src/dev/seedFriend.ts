import { sharingRepository, type ChatRow } from '../data/sharingRepository';
import { shiftYears, toLocalDate, type LocalDate } from '../lib/dates';
import { SAMPLE_PREFIX } from '../lib/sampleIds';
import { SEED_PREFIX } from './seed';

/**
 * DEV ONLY. A made-up friend, "Sam", with a short chat: a page from each of you, a few messages, a song and a
 * reaction, so chat, songs and sharing can be shown without anyone real. Every id starts with `seed-`, which keeps it
 * on this phone (postman, mailbox and the Drive backup skip sample ids). `clearSampleFriend` takes it all away.
 */
export const SAMPLE_FRIEND_ID = `${SAMPLE_PREFIX}friend-sam`;
const NAME = 'Sam';

/** The sample song: no real artist, title or cover. Its preview link is never fetched unless someone presses play. */
const SONG = {
  id: 'seed-song',
  title: 'A little sample song',
  artist: 'Lettersplus demo',
  art: '',
  preview: 'https://audio-ssl.itunes.apple.com/lookback-sample.m4a',
  startMs: 0,
  clipMs: 15000,
  line: 'this one is ours',
};

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

export async function seedSampleFriend(today: LocalDate = toLocalDate()): Promise<void> {
  await sharingRepository.addPerson(SAMPLE_FRIEND_ID, NAME);
  await sharingRepository.markFriends(SAMPLE_FRIEND_ID);
  await sharingRepository.restoreLetter({
    id: `${SAMPLE_PREFIX}letter-sam`,
    senderId: SAMPLE_FRIEND_ID,
    senderName: NAME,
    senderPortrait: null,
    memoryDate: shiftYears(today, -1),
    body: 'Found this in my diary. Same day, one year ago. Miss this crew.',
    voiceTitle: null,
    voiceMs: null,
    photoPath: null,
    voicePath: null,
    receivedAt: hoursAgo(50),
    openedAt: hoursAgo(49),
  });
  // Your sample picnic page (from "Seed sample memories"), given to Sam and kept, with a heart from them.
  const picnic = shiftYears(today, -1);
  const give = `${SAMPLE_PREFIX}give-sam`;
  await sharingRepository.restoreGiven({ id: give, entryId: `${SEED_PREFIX}${picnic}`, personId: SAMPLE_FRIEND_ID, memoryDate: picnic, givenAt: hoursAgo(48), state: 'kept' });
  await sharingRepository.setReaction({ target: give, from: SAMPLE_FRIEND_ID, emoji: '❤️', at: hoursAgo(47.5) });
  const lines: [boolean, ChatRow['kind'], string][] = [
    [false, 'text', 'Remember the picnic? We stayed till the lights came on'],
    [true, 'text', 'Best day of the year, honestly'],
    [false, 'song', JSON.stringify(SONG)],
    [true, 'text', 'Still have it on repeat'],
    [false, 'text', 'Same spot this weekend?'],
    [true, 'text', 'Yes!! Bring the blanket'],
  ];
  for (const [k, [mine, kind, body]] of lines.entries()) {
    await sharingRepository.addMessage({
      id: `${SAMPLE_PREFIX}msg-${k + 1}`,
      personId: SAMPLE_FRIEND_ID,
      mine,
      kind,
      body,
      voicePath: null,
      voiceMs: null,
      voiceWave: null,
      at: hoursAgo(26 - k * 0.4),
      state: mine ? 'seen' : 'read',
    });
  }
}

export async function clearSampleFriend(): Promise<number> {
  return sharingRepository.forgetSamplePeople();
}
