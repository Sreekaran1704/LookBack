import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComicPanel, hasUnsent, WriteBack, writeLabel } from '../components/ComicPanel';
import { useCardWidth, useRowGrid } from '../components/ChatterParts';
import { KeyboardRoom } from '../components/KeyboardRoom';
import { ProblemLine } from '../components/ProblemLine';
import { PaperCard } from '../components/ListParts';
import { answerFromWidget, seeChat } from '../data/social/postman';
import { useProfile } from '../hooks/useData';
import { useAllGivenPages, useMessages, usePeople, useReceivedLetters, useUnreadMessages } from '../hooks/useSharing';
import { exchange, talkAround, talkWhen, type TalkFacts } from '../lib/chatter';
import { problemFor } from '../lib/problems';
import { latestGiven } from '../lib/sentStatus';
import { useTheme } from '../theme';
import { refreshPersonWidget } from './index';
import { WidgetRoot } from './WidgetRoot';

/** The box never waits longer than this for a slow connection: the answer goes by itself after. */
const SEND_MS = 6000;
const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });
const close = () => BackHandler.exitApp();

/** Opened by the friend widget's balloon, over the home screen (WriteBackActivity): Chatter's own card, the pen already on your line. Android has no text box in a widget. */
export function WriteBackBox({ friend }: { friend?: string }) {
  return <WidgetRoot><Box id={friend ?? ''} /></WidgetRoot>;
}

function Box({ id }: { id: string }) {
  const { spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: profile } = useProfile();
  const people = usePeople();
  const person = people.find((p) => p.id === id) ?? null;
  const messages = useMessages(id);
  const letters = useReceivedLetters().filter((l) => l.senderId === id);
  const given = latestGiven(useAllGivenPages().filter((g) => g.personId === id));
  const unread = useUnreadMessages().get(id) ?? 0;
  const { column } = useRowGrid();
  const width = useCardWidth();
  const [now] = useState(() => new Date());
  const [failed, setFailed] = useState('');
  // It stays for the next message; putting the keyboard away is being done, unless words are still on the line.
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => { if (!hasUnsent(id)) close(); });
    return () => hidden.remove();
  }, [id]);
  // The keyboard waits until who it's for is here.
  if (!person) return <Pressable onPress={close} accessibilityLabel="Close" style={StyleSheet.absoluteFill} />;
  const last = letters[0];
  const facts: TalkFacts = {
    id, addedAt: person.addedAt, reach: person.friends ? 'yes' : 'waiting', message: messages.at(-1) ?? null, given,
    received: last ? { receivedAt: last.receivedAt, memoryDate: last.memoryDate } : null, unread: unread + letters.filter((l) => !l.openedAt).length,
  };
  const { theirs, yours } = exchange(facts, messages, now);
  const send = async (text: string) => {
    setFailed('');
    try {
      await Promise.race([answerFromWidget(id, text), wait(SEND_MS)]);
    } catch (e) {
      setFailed(problemFor('message', e).message);
      throw e;
    }
    void seeChat(id).catch(() => undefined);
    await refreshPersonWidget();
  };
  const openChat = () => { void Linking.openURL(`yearbook:///person/${id}`).finally(close); };
  const when = talkWhen(theirs?.at ?? yours?.at ?? null, now);
  return (
    <KeyboardRoom style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} />
      <View style={{ alignItems: 'center', gap: spacing.md, paddingBottom: Math.max(insets.bottom, spacing.lg) }}>
        {failed ? <PaperCard style={{ width, padding: spacing.md }}><ProblemLine>{failed}</ProblemLine></PaperCard> : null}
        <ComicPanel width={width} column={column} them={person} you={{ name: profile?.name || 'you', portrait: profile?.portrait ?? null }} theirs={theirs} yours={yours} {...talkAround(facts, messages, now)} when={when}
          label={`${person.name}, ${theirs?.words ?? ''}`} onOpen={openChat}
          write={<WriteBack width={width} column={column} label={writeLabel(theirs, yours)} id={id} to={person.name} started onSend={send} onWriting={() => undefined} onPlace={() => undefined} />} />
      </View>
    </KeyboardRoom>
  );
}
