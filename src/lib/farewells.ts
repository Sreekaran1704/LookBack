import { ENDING_DAYS } from './couple';

/**
 * Every question asked before something ends between people, or for good. Each names who, says what really happens (who is
 * told, what is deleted, how long there is to change your mind) and its button says the deed. Written once, here; the
 * screens only show them (`FarewellSheet`). `partner`: they also write Love letters with you, which ends too.
 */
export interface Farewell { title: string; message: string; confirm: string; cancel: string }

const love = (partner: boolean) => (partner ? ' Your Love letters end too.' : '');

export const removeWords = (name: string, partner = false): Farewell => ({
  title: `Remove ${name}?`,
  message: `Nothing gets through between you until you add each other again. ${name} isn’t told.${love(partner)}\nIf ${name} removes you too, your chats and pages are deleted from both phones.`,
  confirm: 'Remove', cancel: 'Keep',
});

export const blockWords = (name: string, partner = false): Farewell => ({
  title: `Block ${name}?`,
  message: `${name} can’t reach you any more, and isn’t told.${love(partner)}\nYou have 7 days to unblock them in You → Settings. Then your chats and pages with them are deleted.`,
  confirm: 'Block', cancel: 'Don’t',
});

export const breakUpWords = (name: string): Farewell => ({
  title: `Break up with ${name}?`,
  message: `${name} is told now.\nYou have ${ENDING_DAYS} days to come back. After that, your chats and every page you gave each other are deleted from both phones.`,
  confirm: 'Yes, break up', cancel: 'Stay',
});

export const endNowWords = (name: string): Farewell => ({
  title: `Let ${name} go now?`,
  message: `${name} has already ended it.\nIf you do too, there’s no waiting: your chats and every page you gave each other are deleted from both phones.`,
  confirm: 'End it now', cancel: 'Wait',
});

export const deleteAccountWords = (username: string | null): Farewell => ({
  title: 'Delete your sharing account?',
  message: `Friends lose you${username ? `, and @${username} is free for anyone to take` : ''}.\nWhat you’ve written stays on this phone and in your Drive.`,
  confirm: 'Yes, delete my account', cancel: 'Keep it',
});
