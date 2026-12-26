import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { createChangeEmitter } from './changes';
import { DRIVE_SCOPE, chooseGoogleAccount, chooseGoogleIdentity, googleConfigured, signOutOfGoogle } from './backup/googleAuth';
import { GoogleOneTapSignIn } from 'react-native-nitro-google-signin';
import { settingsRepository } from './settingsRepository';
import { socialClient, socialConfigured } from './social/client';
import { forgetAlerts } from './social/alerts';
import { bringChatsHere, keepChatsHere, stopPostman } from './social/postman';
import { overOurApp } from '../device/away';

/**
 * Your account. On Android it's your Google account, connected once for everything: it backs your diary up to your own
 * Drive, and it's who you are when you give someone a page (so their phone can find yours). On iPhone you may sign in
 * with Apple instead (App Store rule 4.8): that is only who you are to your friends' phones, and Drive backup is
 * connected on its own (`connectDrive`). Nothing of your diary goes anywhere but your Drive.
 */
export type SignInProvider = 'google' | 'apple';

export interface AccountStatus {
  /** False when this build can't sign in at all (no Google client, and no Apple sign-in on this phone). */
  available: boolean;
  /** Whether this build has a Google client (Drive backup). */
  googleAvailable: boolean;
  /** Whether "Sign in with Apple" is offered (iPhone, with sharing set up). */
  appleAvailable: boolean;
  /** How you're signed in to sharing, or null. */
  provider: SignInProvider | null;
  /** The Google account your diary backs up to, or null. */
  driveAccount: string | null;
  /** The connected account's email (the Drive account's, else the sign-in's; Apple may give a relay address), or null. */
  email: string | null;
  /** Your id to other phones (null until connected). */
  id: string | null;
  /** Whether phones can find you to give you pages (signed in to the introductions service). */
  findable: boolean;
}

const changes = createChangeEmitter();
socialClient?.auth.onAuthStateChange(() => changes.emit());

export const accountRepository = {
  subscribe(listener: () => void): () => void {
    const a = changes.subscribe(listener);
    const b = settingsRepository.subscribe(listener);
    return () => {
      a();
      b();
    };
  },

  async getStatus(): Promise<AccountStatus> {
    const backup = await settingsRepository.getBackup();
    const session = socialClient ? (await socialClient.auth.getSession()).data.session : null;
    const appleAvailable = await appleSignInAvailable();
    const provider = session ? (session.user.app_metadata.provider === 'apple' ? 'apple' : 'google') : null;
    return {
      available: googleConfigured || appleAvailable,
      googleAvailable: googleConfigured,
      appleAvailable,
      provider,
      driveAccount: backup.account,
      email: backup.account ?? session?.user.email ?? null,
      findable: !!session,
      id: session?.user.id ?? null,
    };
  },

  /**
   * Sign in with Apple (iPhone): makes you findable to your friends' phones. It doesn't touch Drive backup, which stays
   * a Google connection of its own. Null if they backed out.
   */
  async connectApple(): Promise<string | null> {
    if (!socialClient || !(await appleSignInAvailable())) throw new Error("Sign in with Apple isn't available here.");
    // Apple signs the hash of the nonce into its token; Supabase gets the nonce itself and checks the two match.
    const nonce = Crypto.randomUUID();
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: digest,
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
      throw error;
    }
    if (!credential.identityToken) throw new Error("Apple didn't send a sign-in. Try again.");
    const { data, error } = await socialClient.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
    if (error) throw error;
    await bringChatsHere().catch(() => undefined);
    // Apple gives the name only the first time: use it if the diary has none yet.
    const given = credential.fullName?.givenName;
    const profile = await settingsRepository.getProfile();
    if (!profile.name && given) await settingsRepository.setProfile({ name: given.slice(0, 24) }, { quiet: true });
    changes.emit();
    return data.user?.email ?? credential.email ?? 'Apple ID';
  },

  /** Drive backup on its own, for someone signed in with Apple: picks the Google account to back up to. */
  async connectDrive(): Promise<string | null> {
    const email = await chooseGoogleAccount();
    if (!email) return null;
    await settingsRepository.setBackup({ account: email, lastBackupAt: null });
    changes.emit();
    return email;
  },

  /** One Google sign-in: picks the account, connects Drive backup, and makes you findable. Null if they backed out. */
  async connect(): Promise<string | null> {
    const nonce = Crypto.randomUUID();
    const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
    const identity = await chooseGoogleIdentity(digest);
    if (!identity) return null;
    const email = identity.user.email ?? identity.user.id;
    const drive = await overOurApp(() => GoogleOneTapSignIn.requestScopes([DRIVE_SCOPE]));
    if (!drive.accessToken) return null;
    await settingsRepository.setBackup({ account: email, lastBackupAt: null });
    // Signed in with Apple already: Google is only the Drive here (signing in with it would make a second account).
    const current = socialClient ? (await socialClient.auth.getSession()).data.session : null;
    if (socialClient && identity.idToken && current?.user.app_metadata.provider !== 'apple') {
      const { error } = await socialClient.auth.signInWithIdToken({ provider: 'google', token: identity.idToken, nonce });
      if (error) throw error;
      await bringChatsHere().catch(() => undefined);
    }
    const profile = await settingsRepository.getProfile();
    if (!profile.name && identity.user.givenName) await settingsRepository.setProfile({ name: identity.user.givenName.slice(0, 24) }, { quiet: true });
    changes.emit();
    return email;
  },

  /** Signs your account out everywhere but on this phone: another phone keeps its letters, and loses the chats within the hour. */
  async signOutOtherPhones(): Promise<void> {
    const { error } = (await socialClient?.auth.signOut({ scope: 'others' })) ?? { error: null };
    if (error) throw error;
    keepChatsHere();
  },

  /** Disconnects (Google and Apple): no more backups, and phones can't find you. Your diary and kept pages stay on this phone. */
  async disconnect(): Promise<void> {
    await forgetAlerts();
    await stopPostman().catch(() => undefined);
    await socialClient?.auth.signOut().catch(() => undefined);
    await signOutOfGoogle().catch(() => undefined);
    await settingsRepository.setBackup({ account: null, lastBackupAt: null });
    changes.emit();
  },

  /**
   * Deletes your sharing account on Lettersplus's server (your sign-in, push address and nearby name), then disconnects.
   * Your diary, your Drive folder and the pages you were given stay. Connecting again makes a new account, so people
   * who had you need to add you again.
   */
  async deleteAccount(): Promise<void> {
    const session = socialClient ? (await socialClient.auth.getSession()).data.session : null;
    if (socialClient && session) {
      // Signed in with Apple: Apple must be told to forget the sign-in too (App Store rule 5.1.1(v)). It asks once more
      // (Face ID) for a fresh code; backing out keeps the account.
      if (session.user.app_metadata.provider === 'apple') {
        let code: string | null = null;
        try {
          code = (await AppleAuthentication.signInAsync({})).authorizationCode;
        } catch (error) {
          if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
          throw error;
        }
        if (!code) throw new Error("Apple didn't confirm. Try again.");
        const { error } = await socialClient.functions.invoke('apple-revoke', { body: { code } });
        if (error) throw new Error("Couldn't reach Apple to sign you out of Lettersplus. Try again.");
      }
      await stopPostman().catch(() => undefined);
      const { error } = await socialClient.rpc('delete_my_account');
      if (error) throw error;
    }
    await this.disconnect();
  },
};

let appleAvailable: Promise<boolean> | null = null;
/** Sign in with Apple is offered on iPhone only, and only when this build has sharing set up. */
function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios' || !socialConfigured) return Promise.resolve(false);
  appleAvailable ??= AppleAuthentication.isAvailableAsync().catch(() => false);
  return appleAvailable;
}
