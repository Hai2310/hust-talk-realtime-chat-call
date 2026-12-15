// Firebase is only downloaded when Google sign-in is configured.
import type { AppConfig } from '../types';

export async function prepareGoogle(config: NonNullable<AppConfig['firebase']>) {
  const [{ initializeApp, getApps }, auth] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const app = getApps()[0] || initializeApp(config);
  const instance = auth.getAuth(app);
  // Our server issues its own session, so Firebase does not need to remember anything.
  await auth.setPersistence(instance, auth.inMemoryPersistence);

  /** Call directly from a click, otherwise the browser blocks the popup. Resolves to an ID token. */
  return async (language: string) => {
    instance.languageCode = language;
    const provider = new auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const { user } = await auth.signInWithPopup(instance, provider);
    return user.getIdToken();
  };
}
