import { useCallback, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import type Svg from 'react-native-svg';
import { settingsRepository } from '../data';
import { useProfile, useWritingReminderSettings } from '../hooks/useData';
import { encodePortrait, type Portrait } from '../lib/portrait';
import { refreshWritingReminders } from '../notifications/scheduler';
import { pruneWritingPortraits, saveWritingPortrait, writingPortrait, writingPortraitFile } from '../notifications/writingArtwork';
import { WRITING_EXPRESSIONS, type WritingExpression } from '../notifications/writingPlanner';
import { PortraitSticker } from './scrapbook/FilmPortrait';

export function WritingReminderPortraits() {
  const { data: settings } = useWritingReminderSettings();
  const { data: profile } = useProfile();
  if (Platform.OS === 'web' || !settings?.enabled || !profile) return null;
  const portrait = writingPortrait(profile);
  return <PortraitExport key={encodePortrait(portrait)} portrait={portrait} />;
}

function PortraitExport({ portrait }: { portrait: Portrait }) {
  const [missing, setMissing] = useState(() => WRITING_EXPRESSIONS.filter((face) => !writingPortraitFile(portrait, face).exists));
  const remaining = useRef(new Set(missing));
  const finish = useCallback((face: WritingExpression) => {
    remaining.current.delete(face);
    setMissing((current) => current.filter((item) => item !== face));
    if (remaining.current.size === 0) {
      refreshWritingReminders().then(async () => {
        const current = writingPortrait(await settingsRepository.getProfile());
        if (encodePortrait(current) === encodePortrait(portrait)) pruneWritingPortraits(portrait);
      }).catch((error: unknown) => {
        console.warn('[writing reminders] artwork refresh failed', error);
      });
    }
  }, [portrait]);

  if (!missing.length) return null;
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={{ position: 'absolute', top: 0, left: 0, opacity: 0.01, zIndex: -1 }}>
      {missing.map((face) => <ExportSticker key={face} portrait={portrait} face={face} onDone={finish} />)}
    </View>
  );
}

function ExportSticker({ portrait, face, onDone }: { portrait: Portrait; face: WritingExpression; onDone: (face: WritingExpression) => void }) {
  const svg = useRef<Svg>(null);
  const requested = useRef(false);
  return (
    <View onLayout={() => {
      if (requested.current || !svg.current) return;
      requested.current = true;
      svg.current.toDataURL(async (png) => {
        try {
          if (svg.current && png) await saveWritingPortrait(writingPortraitFile(portrait, face), png);
        } catch (error) {
          console.warn('[writing reminders] portrait export failed', error);
        }
        if (svg.current) onDone(face);
      });
    }}>
      <PortraitSticker size={96} portrait={portrait} face={face} svgRef={svg} />
    </View>
  );
}
