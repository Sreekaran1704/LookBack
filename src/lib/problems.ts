import { NOT_DELETED } from './letterWords';

/**
 * Everything that can go wrong, in our words: what happened, what is still safe, what to do. Shown by `components/Notice`,
 * never by a system dialog and never with a raw error message (nobody can act on "TypeError"). `settings`: the way out is
 * the phone's own settings, so the notice offers to open them. (Pure, tested.)
 */
export interface Problem { title: string; message: string; settings?: boolean }

export const PROBLEMS = {
  cameraOff: { title: 'Your phone is keeping the camera from us', message: 'Allow it in settings and come back for the photo.', settings: true },
  micOff: { title: 'Your phone is keeping the microphone from us', message: 'Allow it in settings and come back to say it.', settings: true },
  notificationsOff: { title: 'Your phone is holding our letters back', message: 'Allow notifications, and an old letter can tell you it’s here.', settings: true },
  photo: { title: 'That photo wouldn’t go in', message: 'Your letter is as you left it. Try again, or pick another one.' },
  recording: { title: 'The recording didn’t start', message: 'Another app may be using the microphone. Close it and try again.' },
  dictation: { title: 'We couldn’t make out your words', message: 'Say it again a little closer, or type it.' },
  readerComing: { title: 'Voice to text is still on its way', message: 'Type this one. Your notifications show how far the download is.' },
  readerFailed: { title: 'Voice to text didn’t download', message: 'It’s a big one. Switch it on again in You → Settings when you’re on Wi-Fi.' },
  scan: { title: 'The scanner didn’t open', message: 'Nothing on your letter changed. Try again.' },
  scanWords: { title: 'We couldn’t read this page', message: 'The first scan needs a connection. You can still keep it as a photo.' },
  spokenWords: { title: 'Your correction didn’t save', message: 'It’s still in the box. Save it again before you go.' },
  tapeLabel: { title: 'The label didn’t stick', message: 'It’s still in the box. Save it again before you go.' },
  reply: { title: 'Your reply didn’t save', message: 'It’s still on the page. Seal it again before you go.' },
  notDeleted: NOT_DELETED,
  slide: { title: 'That slide didn’t share', message: 'Your year is fine. Try sending it again.' },
  reminder: { title: 'Your reminder didn’t change', message: 'It still rings when it did before. Try again.' },
  addFriend: { title: 'That request didn’t go', message: 'It didn’t reach them. Try again.' },
  report: { title: 'That didn’t reach us', message: 'Nothing was sent. Try again.' },
  reportAfterBlock: { title: 'Blocked, but the report didn’t reach us', message: 'They can’t write to you any more. Report them again once you’re online.' },
  google: { title: 'Google didn’t connect', message: 'Your letters are safe on this phone. Connect any time in You → Settings.' },
  apple: { title: 'Apple didn’t sign you in', message: 'Your letters are safe on this phone. Sign in any time in You → Settings.' },
  message: { title: 'That didn’t go', message: 'It’s still here. Try again.' },
  give: { title: 'Your copy didn’t go', message: 'The letter is still here. Give it to them again.' },
  page: { title: 'The page didn’t come through', message: 'It’s still on their phone. Try again.' },
  code: { title: 'Your code didn’t open for sharing', message: 'They can still scan it from this screen.' },
  placeOff: { title: 'Your phone won’t say where you are', message: 'Allow location in settings, then turn the sky on again.', settings: true },
  placeLost: { title: 'Your phone can’t tell where it is', message: 'Turn its location on, then try again. Until then the window looks out over your time zone’s city.' },
  account: { title: 'That didn’t finish', message: 'Nothing on this phone changed. Try again.' },
} as const satisfies Record<string, Problem>;
export type ProblemName = keyof typeof PROBLEMS;

const OFFLINE = /network|offline|fetch|timed? ?out|internet|connection|ENOTFOUND|unreachable/i;

/** The same problem, saying you're offline when that is why. */
export function problemFor(name: ProblemName, error?: unknown): Problem {
  const problem: Problem = PROBLEMS[name];
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return raw && name !== 'reportAfterBlock' && OFFLINE.test(raw) ? { ...problem, message: 'You’re offline. Try again once you’re back.' } : problem;
}

/** An error written for the person who will read it. Anything else (a server's words, a status code) never reaches a screen. */
export class Said extends Error {}

/** One line for a spot on the page itself: our own words when we wrote them, otherwise the named problem's. */
export function problemLine(name: ProblemName, error: unknown): string {
  if (error instanceof Said) return error.message;
  const { title, message } = problemFor(name, error);
  return `${title}. ${message}`;
}
