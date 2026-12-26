import { Caveat_500Medium, Caveat_600SemiBold, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { CormorantGaramond_600SemiBold, CormorantGaramond_600SemiBold_Italic } from '@expo-google-fonts/cormorant-garamond';
import { IMFellEnglish_400Regular, IMFellEnglish_400Regular_Italic } from '@expo-google-fonts/im-fell-english';
import { useFonts } from 'expo-font';
import { useEffect, useState, type ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { preloadLook, ThemeProvider } from '../components/ThemeProvider';
import { entriesRepository } from '../data';

/** What the app's root layout gives every page, for the two screens a widget opens by itself, maybe with the app closed: the type, the database, the person's own paper. Empty until they're here. */
export function WidgetRoot({ children }: { children: ReactNode }) {
  const [fonts, fontError] = useFonts({ Caveat_500Medium, Caveat_600SemiBold, Caveat_700Bold, CormorantGaramond_600SemiBold, CormorantGaramond_600SemiBold_Italic, IMFellEnglish_400Regular, IMFellEnglish_400Regular_Italic });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void entriesRepository.count().then(preloadLook).catch(() => undefined).then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  if (!ready || !(fonts || fontError)) return null;
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><ThemeProvider>{children}</ThemeProvider></SafeAreaProvider></GestureHandlerRootView>;
}
