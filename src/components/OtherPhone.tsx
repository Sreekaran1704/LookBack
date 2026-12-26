import { useState } from 'react';
import { accountRepository } from '../data';
import { bringChatsHere, keepChatsHere } from '../data/social/postman';
import { useMyChatsPhone } from '../hooks/useSharing';
import { ConfirmSheet } from './ConfirmSheet';
import { tellProblem } from './Notice';
import { useStatusPill } from './StatusPill';

/**
 * One account, two phones (lib/phoneKeys.ts): what's sealed for you opens on one of them only, the last you signed in on. Asked once on each: on this one, whether the
 * other should be signed out; on the one your chats left, whether they should come back.
 */
export function OtherPhone() {
  const phone = useMyChatsPhone();
  const pill = useStatusPill();
  const [left, setLeft] = useState(false);
  const [busy, setBusy] = useState(false);
  if (phone === 'moved') {
    return (
      <ConfirmSheet visible={!left} title="Your chats are on your other phone" message={'You signed in there last, so that’s where friends’ messages go.\nYour letters stay on this phone either way.'}
        cancelLabel="Leave them" confirmLabel="Bring them here" onCancel={() => setLeft(true)} onConfirm={() => void bringChatsHere().catch((e) => tellProblem('account', e))} />
    );
  }
  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await accountRepository.signOutOtherPhones();
      pill.show('Signed out on your other phone');
    } catch (e) {
      tellProblem('account', e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ConfirmSheet visible={phone === 'tookOver'} title="You’ve been signed in on another phone" message={'Friends’ messages come to this one now.\nSign the other one out? The letters on it stay on it.'}
      cancelLabel="Keep it signed in" confirmLabel="Sign it out" onCancel={keepChatsHere} onConfirm={() => void signOut()} />
  );
}
