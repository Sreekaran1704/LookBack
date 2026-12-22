import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addBack, notNowAddBack, requestFriend } from '../data/social/postman';
import { myAccountId } from '../data/social/repository';
import { claimUsername, findUsername, type FoundPerson } from '../data/social/usernames';
import { useAddBackRequests, usePeople } from '../hooks/useSharing';
import { rejectHaptic, successHaptic } from '../lib/haptics';
import { normalizeUsername, usernameProblem } from '../lib/username';
import { useTheme, withAlpha } from '../theme';
import { Modal } from './AppColumn';
import { PillButton } from './Buttons';
import { useBarPaper } from './PaperTabs';
import { PersonSeal } from './PersonSeal';
import { SheetActions } from './ScheduleSheet';
import { sheetIn } from './transitions';
import { UsernameField, useAccountUsername, useUsernameCheck } from './UsernameField';

/** How long typing rests before a username is looked up. */
const FIND_AFTER_MS = 300;

/**
 * A sheet at the foot on bar paper, like Schedule and Delivery: dimmed page behind (a tap outside closes it), a small
 * spaced heading, and it rides up with the keyboard.
 */
function BarSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {visible ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.paper.darkDeep, 0.55) }]}>
          <Pressable accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill} />
          <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1 }}>
            <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: spacing.gutter, paddingBottom: insets.bottom + spacing.lg, paddingTop: insets.top + spacing.lg }}>
              <Animated.View entering={sheetIn(reduceMotion)} style={{
                padding: spacing.lg, gap: spacing.md, borderRadius: 22, backgroundColor: bar.bg, maxHeight: '100%',
                borderWidth: StyleSheet.hairlineWidth, borderColor: withAlpha(colors.gilt, 0.6), boxShadow: theme.shadow(undefined, 3),
              }}>
                <Text accessibilityRole="header" style={[typography.label, { color: bar.muted, letterSpacing: 2, fontSize: 13 }]}>{title}</Text>
                {children}
              </Animated.View>
            </View>
          </KeyboardAvoidingView>
        </View>
      ) : null}
    </Modal>
  );
}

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
  const { colors, typography } = useTheme();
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
        setProblem(result === 'taken' ? 'Someone just took that one. Try another.' : 'That one can’t be used.');
      }
    } catch {
      setProblem('Couldn’t save it. Are you online?');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Text style={[typography.caption, { color: bar.ink }]}>{'Friends add you by typing it. It’s yours for good: it can’t be changed. '}</Text>
      <UsernameField value={value} onChange={(t) => { setValue(t); setProblem(''); }} state={check} autoFocus onSubmit={() => void save()} label="Your username" />
      {problem ? <Text style={[typography.small, { color: colors.warn }]}>{`${problem} `}</Text> : null}
      <SheetActions onCancel={onCancel} label={busy ? 'Saving…' : 'Save'} icon="checkmark" onPress={() => void save()} disabled={busy || !ready} />
    </>
  );
}

/** You → Account → Username: pick one (only while you have none). */
export function UsernameSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <BarSheet visible={visible} title="YOUR USERNAME" onClose={onClose}>
      <ClaimUsername onClaimed={onClose} onCancel={onClose} />
    </BarSheet>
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
          <Ionicons name={status === 'That’s you' ? 'person-outline' : 'checkmark-circle'} size={16} color={colors.giltBright} />
          <Text style={[typography.small, { color: colors.giltBright }]}>{`${status} `}</Text>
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
    <BarSheet visible={visible} title="ADD A FRIEND" onClose={onClose}>
      <FindFriend onClose={onClose} />
    </BarSheet>
  );
}

function FindFriend({ onClose }: { onClose: () => void }) {
  const { colors, spacing, typography } = useTheme();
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
      setProblem(e instanceof Error ? e.message : 'Couldn’t send it. Are you online?');
    } finally {
      setBusy(false);
    }
  };
  const hint = found.kind === 'none' ? 'No one has that username'
    : found.kind === 'offline' ? 'Can’t look it up right now. Are you online?'
      : found.kind === 'idle' && typed ? 'Keep typing…'
        : null;

  return (
    <>
      <UsernameField value={typed} onChange={(t) => { setTyped(t); setProblem(''); }} autoFocus placeholder="their username" label="Your friend's username" onSubmit={() => void send()} />
      <View style={{ minHeight: 64, justifyContent: 'center' }}>
        {found.kind === 'looking' ? <ActivityIndicator color={bar.ink} /> : null}
        {person ? <FoundCard person={person} status={status} /> : null}
        {hint ? <Text style={[typography.small, { color: bar.muted, textAlign: 'center' }]}>{`${hint} `}</Text> : null}
      </View>
      {problem ? <Text style={[typography.small, { color: colors.warn }]}>{`${problem} `}</Text> : null}
      {mine ? <Text style={[typography.small, { color: bar.muted, paddingHorizontal: spacing.xs }]}>{`You’re @${mine} `}</Text> : null}
      <SheetActions onCancel={onClose} label={busy ? 'Sending…' : status === 'Request sent' || status === 'Friends' ? 'Done' : 'Send request'} icon={status ? 'checkmark' : 'person-add-outline'}
        onPress={() => (status && status !== 'That’s you' ? onClose() : void send())} disabled={busy || !person || status === 'That’s you'} />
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
    <BarSheet visible={visible} title={requests.length ? `REQUESTS · ${requests.length}` : 'REQUESTS'} onClose={onClose}>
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
                  addBack(r.id).then(successHaptic, (e: unknown) => setProblem(e instanceof Error ? e.message : String(e)));
                }} />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg }}>
          <Ionicons name="mail-open-outline" size={28} color={bar.muted} />
          <Text style={[typography.caption, { color: bar.muted }]}>{'No requests right now '}</Text>
        </View>
      )}
      {problem ? <Text style={[typography.small, { color: colors.warn }]}>{`${problem} `}</Text> : null}
      <PillButton label="Close" grow onPress={onClose} />
    </BarSheet>
  );
}
