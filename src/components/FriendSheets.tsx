import { ProblemLine } from './ProblemLine';
import { problemFor } from '../lib/problems';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { addBack, notNowAddBack, requestFriend } from '../data/social/postman';
import { myAccountId } from '../data/social/repository';
import { claimUsername, findUsername, type FoundPerson } from '../data/social/usernames';
import { useAddBackRequests, usePeople } from '../hooks/useSharing';
import { rejectHaptic, successHaptic } from '../lib/haptics';
import { normalizeUsername, usernameProblem } from '../lib/username';
import { useTheme, withAlpha } from '../theme';
import { PillButton } from './Buttons';
import { useBarPaper } from './PaperTabs';
import { PersonSeal } from './PersonSeal';
import { Sheet, SheetActions } from './Sheet';
import { sheetIn } from './transitions';
import { UsernameField, useAccountUsername, useUsernameCheck } from './UsernameField';

/** How long typing rests before a username is looked up. */
const FIND_AFTER_MS = 300;

/** A person as a row: portrait, name, and a line under it (their @username). */
function PersonRow({ name, portrait, line, right }: { name: string; portrait: string | null | undefined; line: string; right?: ReactNode }) {
  const { spacing, typography } = useTheme();
  const bar = useBarPaper();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 64 }}>
      <PersonSeal name={name} portrait={portrait ?? null} size={48} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[typography.print, { color: bar.ink }]}>{`${name} `}</Text>
        <Text numberOfLines={1} style={[typography.small, { color: bar.muted }]}>{`${line} `}</Text>
      </View>
      {right}
    </View>
  );
}

/**
 * Choosing your username, once and for good: the box checks as you type (free / taken), and Save claims it. If
 * someone took it a moment before, it says so and you pick again. Only shown while you have none.
 */
function ClaimUsername({ onClaimed, onCancel }: { onClaimed: (name: string) => void; onCancel: () => void }) {
  const { typography } = useTheme();
  const bar = useBarPaper();
  const [value, setValue] = useState('');
  const check = useUsernameCheck(value);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // 'mine' too: claimed on another phone, not yet learned here (saving it again just confirms it).
  const ready = check.kind === 'free' || check.kind === 'mine';
  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const result = await claimUsername(value);
      if (result === 'ok') {
        successHaptic();
        onClaimed(normalizeUsername(value));
      } else if (result === 'set') {
        onClaimed('');
      } else {
        rejectHaptic();
        setProblem(result === 'taken' ? 'Someone took it a moment ago. Try another.' : 'That one can’t be used.');
      }
    } catch {
      setProblem('You’re offline. It’s still free to try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Text style={[typography.caption, { color: bar.ink }]}>{'Friends find you by typing it. It’s yours for good, so pick one you’ll still like.'}</Text>
      <UsernameField value={value} onChange={(t) => { setValue(t); setProblem(''); }} state={check} autoFocus onSubmit={() => void save()} label="Your username" />
      {problem ? <ProblemLine>{problem}</ProblemLine> : null}
      <SheetActions onCancel={onCancel} label={busy ? 'Saving…' : 'Save'} icon="checkmark" onPress={() => void save()} disabled={!ready} busy={busy} />
    </>
  );
}

/** You → Account → Username: pick one (only while you have none). */
export function UsernameSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Pick a username" onClose={onClose}>
      <ClaimUsername onClaimed={onClose} onCancel={onClose} />
    </Sheet>
  );
}

/** How big the found person's portrait is. */
const FOUND_PORTRAIT = 96;

/**
 * The person a username belongs to, popping up as soon as typing rests: their portrait big, their name, their
 * @username, and where you stand with them (Friends, Request sent, That's you).
 */
function FoundCard({ person, status }: { person: FoundPerson; status: string | null }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View key={person.id} entering={sheetIn(reduceMotion)} accessibilityLiveRegion="polite"
      accessibilityLabel={`${person.name}, @${person.username ?? ''}${status ? `. ${status}` : ''}`}
      style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, borderRadius: 16, backgroundColor: theme.card.face,
        borderWidth: 1, borderColor: withAlpha(theme.card.gilt, 0.45) }}>
      <View style={{ padding: 3, borderRadius: 8, borderWidth: 1, borderColor: colors.gilt }}>
        <PersonSeal name={person.name} portrait={person.portrait} size={FOUND_PORTRAIT} painted />
      </View>
      <Text numberOfLines={1} style={[typography.heading, { color: theme.card.ink, alignSelf: 'stretch', textAlign: 'center', paddingHorizontal: spacing.md }]}>{`${person.name} `}</Text>
      <Text numberOfLines={1} style={[typography.print, { color: theme.card.gilt, alignSelf: 'stretch', textAlign: 'center' }]}>{`@${person.username ?? ''} `}</Text>
      {status ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name={status === 'That’s you' ? 'person-outline' : 'checkmark-circle'} size={16} color={theme.card.gilt} />
          <Text style={[typography.small, { color: theme.card.gilt }]}>{`${status} `}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

type Found = { kind: 'idle' } | { kind: 'looking' } | { kind: 'none' } | { kind: 'offline' } | { kind: 'found'; person: FoundPerson };

/** Looks a typed username up ~300 ms after typing rests; an answer for something since changed is dropped. */
function useFound(typed: string): Found {
  const name = normalizeUsername(typed);
  const valid = !!name && !usernameProblem(name);
  const [answer, setAnswer] = useState<{ name: string; found: Found } | null>(null);
  useEffect(() => {
    if (!valid) return;
    let live = true;
    const timer = setTimeout(() => {
      findUsername(name).then(
        (person) => live && setAnswer({ name, found: person ? { kind: 'found', person } : { kind: 'none' } }),
        () => live && setAnswer({ name, found: { kind: 'offline' } }),
      );
    }, FIND_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, valid]);
  if (!valid) return { kind: 'idle' };
  return answer?.name === name ? answer.found : { kind: 'looking' };
}

/**
 * Add friend → Find by username: type their username and they appear (portrait, name) as soon as you stop; Send
 * request adds them here and asks them (live, plus a notification, and it waits on the server for them). If you have
 * no username yet, you're asked to pick one first (friends need it to find you back), or Later.
 */
export function FindFriendSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} title="Add a friend" onClose={onClose}>
      <FindFriend onClose={onClose} />
    </Sheet>
  );
}

function FindFriend({ onClose }: { onClose: () => void }) {
  const { spacing, typography } = useTheme();
  const bar = useBarPaper();
  const { name: mine, looking } = useAccountUsername();
  const [later, setLater] = useState(false);
  const [typed, setTyped] = useState('');
  const found = useFound(typed);
  const people = usePeople();
  // By id, built once per change of your people: each lookup is then O(1).
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const [me, setMe] = useState<string | null>(null);
  const [sent, setSent] = useState<{ id: string; result: 'friends' | 'requested' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    void myAccountId().then(setMe, () => undefined);
  }, []);

  if (looking) return <ActivityIndicator color={bar.ink} />;
  if (!mine && !later) {
    return (
      <>
        <Text style={[typography.heading, { color: bar.ink }]}>{'First, pick your username '}</Text>
        <ClaimUsername onClaimed={() => undefined} onCancel={() => setLater(true)} />
      </>
    );
  }

  const person = found.kind === 'found' ? found.person : null;
  const known = person ? peopleById.get(person.id) : undefined;
  const result = person && sent?.id === person.id ? sent.result : null;
  const status = !person ? null
    : person.id === me ? 'That’s you'
      : result === 'friends' || known?.friends ? 'Friends'
        : result === 'requested' || known ? 'Request sent'
          : null;
  const send = async () => {
    if (!person || status || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const r = await requestFriend(person);
      successHaptic();
      setSent({ id: person.id, result: r });
    } catch (e: unknown) {
      setProblem(problemFor('addFriend', e).message);
    } finally {
      setBusy(false);
    }
  };
  const hint = found.kind === 'none' ? `Nobody is @${typed}. Check the spelling with them.`
    : found.kind === 'offline' ? 'You’re offline. Try again once you’re back.'
      : found.kind === 'idle' && typed ? null
        : null;

  return (
    <>
      <UsernameField value={typed} onChange={(t) => { setTyped(t); setProblem(''); }} autoFocus placeholder="their username" label="Your friend's username" onSubmit={() => void send()} />
      <View style={{ minHeight: 64, justifyContent: 'center' }}>
        {found.kind === 'looking' ? <ActivityIndicator color={bar.ink} /> : null}
        {person ? <FoundCard person={person} status={status} /> : null}
        {hint ? <Text style={[typography.small, { color: bar.muted, textAlign: 'center' }]}>{`${hint} `}</Text> : null}
      </View>
      {problem ? <ProblemLine>{problem}</ProblemLine> : null}
      {mine ? <Text style={[typography.small, { color: bar.muted, paddingHorizontal: spacing.xs }]}>{`You’re @${mine} `}</Text> : null}
      <SheetActions onCancel={onClose} label={busy ? 'Sending…' : status === 'Request sent' || status === 'Friends' ? 'Done' : 'Send request'} icon={status ? 'checkmark' : 'person-add-outline'}
        onPress={() => (status && status !== 'That’s you' ? onClose() : void send())} busy={busy} disabled={!person || status === 'That’s you'} />
    </>
  );
}

/** Add friend → Requests: everyone who asked to be your friend, newest first. Add back, or Not now. Your choice. */
export function RequestsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const bar = useBarPaper();
  const requests = useAddBackRequests();
  const [problem, setProblem] = useState('');
  return (
    <Sheet visible={visible} title={requests.length ? 'They want to write to you' : 'Requests'} onClose={onClose}>
      {requests.length ? (
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: spacing.xs }} keyboardShouldPersistTaps="handled">
          {requests.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth * 2, marginLeft: 48 + spacing.md, backgroundColor: withAlpha(colors.gilt, 0.28) }} /> : null}
              <PersonRow name={r.name} portrait={r.portrait} line={r.username ? `@${r.username}` : 'wants to be friends'} />
              <View style={{ flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.sm }}>
                <PillButton label="Not now" grow onPress={() => void notNowAddBack(r.id)} />
                <PillButton label="Add back" icon="person-add-outline" tone="dark" grow onPress={() => {
                  setProblem('');
                  addBack(r.id).then(successHaptic, (e: unknown) => setProblem(problemFor('addFriend', e).message));
                }} />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <Text style={[typography.caption, { color: bar.muted }]}>Whoever adds you waits here for your answer.</Text>
      )}
      {problem ? <ProblemLine>{problem}</ProblemLine> : null}
      <SheetActions onCancel={onClose} cancelLabel="Close" />
    </Sheet>
  );
}
