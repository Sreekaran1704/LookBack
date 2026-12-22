import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { settingsRepository } from '../data';
import { refreshMyUsername, usernameStatus, type UsernameStatus } from '../data/social/usernames';
import { normalizeUsername, tidyTyping, usernameProblem, usernameProblemText } from '../lib/username';
import { useTheme, withAlpha } from '../theme';
import { useBarPaper } from './PaperTabs';

/** How long typing rests before the server is asked (each pause asks once). */
const ASK_AFTER_MS = 250;

/** Your username on this phone ('' until you have one), kept current. */
export function useMyUsername(): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    const load = () => void settingsRepository.getUsername().then(setName, () => setName(''));
    load();
    return settingsRepository.subscribe(load);
  }, []);
  return name;
}

/**
 * Your username, asking the server first when this phone has none (a new phone signed in to the same account gets
 * the one picked before, and is never offered the box). `looking` while that answer is on its way.
 */
export function useAccountUsername(): { name: string; looking: boolean } {
  const name = useMyUsername();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (name !== '' || asked) return;
    let live = true;
    refreshMyUsername().catch(() => undefined).finally(() => {
      if (live) setAsked(true);
    });
    return () => {
      live = false;
    };
  }, [name, asked]);
  return { name: name ?? '', looking: name === null || (name === '' && !asked) };
}

export type CheckState =
  | { kind: 'empty' | 'checking' | 'offline' | Exclude<UsernameStatus, 'invalid'> }
  | { kind: 'problem'; text: string };

/**
 * Whether a typed username can be yours, as you type: the rule at once on the phone (lib/username.ts), then the
 * server ~250 ms after you stop (free / taken / already yours). An answer for something you've since changed is dropped.
 */
export function useUsernameCheck(typed: string): CheckState {
  const name = normalizeUsername(typed);
  const problem = name ? usernameProblem(name) : null;
  const [answer, setAnswer] = useState<{ name: string; state: CheckState } | null>(null);
  useEffect(() => {
    if (!name || problem) return;
    let live = true;
    const timer = setTimeout(() => {
      usernameStatus(name).then(
        (status) => live && setAnswer({ name, state: status === 'invalid' ? { kind: 'problem', text: usernameProblemText('reserved') } : { kind: status } }),
        () => live && setAnswer({ name, state: { kind: 'offline' } }),
      );
    }, ASK_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [name, problem]);
  if (!name) return { kind: 'empty' };
  if (problem) return { kind: 'problem', text: usernameProblemText(problem) };
  return answer?.name === name ? answer.state : { kind: 'checking' };
}

/** The words under the box for a check. */
function stateText(state: CheckState): string {
  switch (state.kind) {
    case 'empty':
      return 'Letters, numbers, . and _';
    case 'problem':
      return state.text;
    case 'checking':
      return 'Checking…';
    case 'free':
      return 'Available';
    case 'mine':
      return 'This is yours';
    case 'taken':
      return 'Taken. Try another';
    case 'offline':
      return 'Can’t check right now. Are you online?';
  }
}

/**
 * The "@ username" box on bar paper, with its check under it: a gilt tick when it's free (or already yours), a red
 * cross when it's taken or breaks the rule. Without `state`: only the box (finding someone else's).
 */
export function UsernameField({ value, onChange, state, autoFocus, onSubmit, placeholder = 'username', label = 'Username' }: {
  value: string;
  onChange: (next: string) => void;
  state?: CheckState;
  autoFocus?: boolean;
  onSubmit?: () => void;
  placeholder?: string;
  label?: string;
}) {
  const theme = useTheme();
  const { colors, spacing, typography } = theme;
  const bar = useBarPaper();
  const good = state?.kind === 'free' || state?.kind === 'mine';
  const bad = state?.kind === 'taken' || state?.kind === 'problem';
  const edge = good ? colors.giltBright : bad ? colors.warn : withAlpha(theme.card.gilt, 0.5);
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 56, paddingHorizontal: spacing.md, borderRadius: 14,
        backgroundColor: theme.card.face, borderWidth: good || bad ? 2 : 1, borderColor: edge }}>
        <Text style={[typography.title, { color: theme.card.gilt, fontSize: 24, lineHeight: 30 }]}>@</Text>
        <TextInput
          value={value}
          onChangeText={(t) => onChange(tidyTyping(t))}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          keyboardType="visible-password"
          returnKeyType="done"
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          placeholderTextColor={withAlpha(theme.card.ink, 0.45)}
          accessibilityLabel={label}
          style={[typography.print, { flex: 1, color: theme.card.ink, fontSize: 20, paddingVertical: 0 }]}
        />
        {state?.kind === 'checking' ? <ActivityIndicator size="small" color={theme.card.gilt} /> : null}
        {good ? <Ionicons name="checkmark-circle" size={22} color={colors.giltBright} /> : null}
        {bad ? <Ionicons name="close-circle" size={22} color={colors.warn} /> : null}
      </View>
      {state ? (
        <Text accessibilityLiveRegion="polite" style={[typography.small, { color: bad ? colors.warn : good ? colors.giltBright : bar.muted, paddingHorizontal: spacing.xs }]}>
          {`${stateText(state)} `}
        </Text>
      ) : null}
    </View>
  );
}
