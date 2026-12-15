import { useEffect, useState, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { settingsRepository } from '../data';
import type { ModelFeature } from '../ml/feature';
import type { IconName } from './Buttons';
import { ConfirmSheet } from './ConfirmSheet';
import { ListRow, Toggle } from './ListParts';

/**
 * A row in You for an on-phone model feature (Voice in words, Search by meaning): a switch that asks before the
 * download, shows its progress, then how many pages are left to do. Turning it off asks too (the model is deleted).
 */
export function ModelFeatureRow({ feature, icon, label, onTitle, onMessage, offTitle, offMessage }: {
  feature: ModelFeature;
  icon: IconName;
  label: string;
  onTitle: string;
  onMessage: string;
  offTitle: string;
  offMessage: string;
}) {
  const [on, setOn] = useState(false);
  const [asking, setAsking] = useState<'on' | 'off' | null>(null);
  const { downloading, left } = useSyncExternalStore(feature.subscribe, feature.getState);
  useEffect(() => {
    const load = () => void feature.ready().then(setOn, () => undefined);
    load();
    return settingsRepository.subscribe(load);
  }, [feature]);
  useEffect(() => {
    if (downloading === null) void feature.ready().then(setOn, () => undefined);
  }, [downloading, feature]);

  const busy = downloading !== null;
  const value = busy ? `${Math.floor(downloading * 100)}%` : left ? `${left} to go` : undefined;
  return (
    <>
      <ListRow icon={icon} label={label} value={value}
        right={<Toggle value={on || busy} onChange={(next) => {
          // While it downloads the switch can still turn it off (that stops the download and deletes what came).
          if (busy) {
            if (!next) setAsking('off');
          } else setAsking(next ? 'on' : 'off');
        }} label={label} />} />
      <ConfirmSheet
        visible={asking === 'on'}
        title={onTitle}
        message={onMessage}
        confirmLabel="Download"
        confirmIcon="download-outline"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          feature.turnOn().catch(() => {
            Alert.alert('Couldn’t download it', 'Check your connection and try again.');
            void feature.turnOff();
          });
        }}
      />
      <ConfirmSheet
        visible={asking === 'off'}
        title={offTitle}
        message={offMessage}
        confirmLabel="Turn off"
        confirmIcon="close"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          setAsking(null);
          void feature.turnOff().then(() => setOn(false));
        }}
      />
    </>
  );
}
