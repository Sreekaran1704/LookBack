import { PixelRatio } from 'react-native';
import type { WidgetInfo } from 'react-native-android-widget';
import type { Drawn } from '../components/ComicPanel';
import { portraitArtUri } from '../components/scrapbook/portraitImage';
import { entriesRepository, settingsRepository, widgetPhoto } from '../data';
import { sharingRepository, type Person } from '../data/sharingRepository';
import { exchange, talkWhen, type TalkFacts } from '../lib/chatter';
import { defaultPortrait, parsePortrait } from '../lib/portrait';
import { latestGiven } from '../lib/sentStatus';
import { addDays, formatMonthDay, matchesOnThisDay, toLocalDate, yearProgress } from '../lib/dates';
import { formatVoiceMs } from '../lib/voice';
import { cassetteStyle, makeTheme } from '../theme';
import { comicColors } from '../theme/comic';
import { widgetComicFit } from '../theme/fit';
import { widgetThing } from './comicThing';
import type { PersonWidgetProps, WidgetFigure } from './PersonWidget';
import type { TodayWidgetProps } from './TodayWidget';

const WORDS_LIMIT = 220;
/** What a chat shows (the rest are ticks and signals). */
const SHOWN = new Set(['text', 'voice', 'song', 'sticker', 'gif', 'image']);

/** Everything the Today widget shows, read through the repositories (it runs without the app open). */
export async function loadTodayWidget(now: Date = new Date()): Promise<TodayWidgetProps> {
  const todayDate = toLocalDate(now);
  const [entry, dates, look] = await Promise.all([
    entriesRepository.getByDate(todayDate),
    entriesRepository.listDates(),
    settingsRepository.getLook(),
  ]);
  const theme = makeTheme(look);
  let streak = 0;
  for (let d = entry ? todayDate : addDays(todayDate, -1); dates.includes(d); d = addDays(d, -1)) streak += 1;
  const text = entry?.text.trim() ?? '';
  // What the widget shows follows what today holds: a photo first (the strongest picture), then a voice note, then words.
  const photo = entry?.photoPath ? await widgetPhoto(entry.photoPath) : null;
  const kind: TodayWidgetProps['kind'] = !entry ? 'empty' : photo ? 'photo' : entry.voicePath ? 'voice' : 'words';
  return {
    kind,
    entryId: entry?.id ?? null,
    words: text.slice(0, WORDS_LIMIT),
    photo,
    voiceLabel: entry?.voicePath ? `${entry.voiceTitle || 'your voice'} · ${formatVoiceMs(entry.voiceMs)}` : null,
    dateLabel: formatMonthDay(todayDate),
    weekday: now.toLocaleDateString('en-US', { weekday: 'long' }),
    yearProgress: yearProgress(todayDate),
    letters: dates.filter((d) => d < todayDate && matchesOnThisDay(d, todayDate)).length,
    streak,
    paper: theme.paper,
    dark: theme.dark,
    cassette: cassetteStyle(look.cassette),
  };
}

const portrait = (who: Drawn, size: number): WidgetFigure => ({ ...who, picture: portraitArtUri(parsePortrait(who.portrait) ?? defaultPortrait(who.name), null, '2 -3 60 60', Math.round(size * PixelRatio.get())) });

/** Whose widget it is: whoever was picked for it, else the one pinned from their page, else whoever you last talked with. Null when there's nobody. */
async function personFor(widgetId: number): Promise<Person | null> {
  const [picked, pinned, people, latest] = await Promise.all([settingsRepository.getWidgetPeople(), settingsRepository.getWidgetPerson(), sharingRepository.people(), sharingRepository.latestMessages()]);
  const find = (id: string | null | undefined) => people.find((p) => p.id === id) ?? null;
  const talked = [...latest.values()].sort((a, b) => (a.at < b.at ? 1 : -1))[0]?.personId;
  return find(picked[widgetId]) ?? find(pinned) ?? find(talked) ?? people[0] ?? null;
}

/** Everything the friend widget shows: the same exchange as on Chatter's card, read without the app open. */
export async function loadPersonWidget({ widgetId, width, height, screenInfo }: WidgetInfo, now: Date = new Date()): Promise<PersonWidgetProps> {
  const [person, look, profile] = await Promise.all([personFor(widgetId), settingsRepository.getLook(), settingsRepository.getProfile()]);
  const theme = makeTheme(look);
  const ink = comicColors(theme.colors.desk, theme.dark);
  const scale = screenInfo?.fontScale ?? 1;
  const me = { name: profile.name || 'you', portrait: profile.portrait ?? null };
  const base = { width, height, ink, dark: theme.dark, cassette: cassetteStyle(look.cassette) };
  const alone = widgetComicFit(width, height, scale, false);
  if (!person) return { ...base, fit: alone, them: null, you: portrait(me, alone.them), theirs: null, yours: null, thing: null, when: '', open: false };
  const [messages, latest, unread, given, letters] = await Promise.all([
    sharingRepository.messages(person.id), sharingRepository.latestMessages(), sharingRepository.unreadMessages(), sharingRepository.given(person.id), sharingRepository.letters(),
  ]);
  const theirLetters = letters.filter((l) => l.senderId === person.id);
  const last = [...theirLetters].sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1))[0];
  const facts: TalkFacts = {
    id: person.id, addedAt: person.addedAt, reach: person.friends ? 'yes' : 'waiting', message: latest.get(person.id) ?? null, given: latestGiven(given),
    received: last ? { receivedAt: last.receivedAt, memoryDate: last.memoryDate } : null, unread: theirLetters.filter((l) => !l.openedAt).length + (unread.get(person.id) ?? 0),
  };
  const { theirs, yours } = exchange(facts, messages.filter((m) => SHOWN.has(m.kind) && m.state !== 'scheduled'), now);
  const words = widgetComicFit(width, height, scale, false, theirs?.words.length);
  const out = theirs?.thing ? widgetComicFit(width, height, scale, true) : words;
  const thing = theirs?.thing ? await widgetThing(theirs, width, out, theme, ink).catch(() => null) : null;
  const fit = thing ? out : words;
  return { ...base, fit, them: { id: person.id, ...portrait(person, fit.them) }, you: portrait(me, fit.you), theirs, yours, thing, when: talkWhen(theirs?.at ?? yours?.at ?? null, now), open: person.friends };
}
