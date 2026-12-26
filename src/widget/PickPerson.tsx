import { ScrollView, View } from 'react-native';
import type { WidgetConfigurationScreenProps } from 'react-native-android-widget';
import { PeekAlone } from '../components/PeekTalk';
import { useCardWidth } from '../components/ChatterParts';
import { ListGroup, ListRow } from '../components/ListParts';
import { PaperBackground } from '../components/scrapbook/PaperBackground';
import { PersonSeal } from '../components/PersonSeal';
import { PageHeader, usePageContentStyle } from '../components/Screen';
import { settingsRepository } from '../data';
import { useProfile } from '../hooks/useData';
import { usePeople } from '../hooks/useSharing';
import { useTheme } from '../theme';
import { PersonWidget } from './PersonWidget';
import { loadPersonWidget } from './widgetData';
import { WidgetRoot } from './WidgetRoot';

/** Asked as the friend widget is put on the home screen, or when it's held and set up again: who it's for. Leaving without an answer leaves it as it was. */
export function PickPerson(props: WidgetConfigurationScreenProps) {
  return <WidgetRoot><Friends {...props} /></WidgetRoot>;
}

function Friends({ widgetInfo, renderWidget, setResult }: WidgetConfigurationScreenProps) {
  const { colors } = useTheme();
  const people = usePeople().filter((p) => p.friends);
  const { data: profile } = useProfile();
  const width = useCardWidth();
  const page = usePageContentStyle({ withNavBar: false });
  const pick = async (id: string) => {
    await settingsRepository.setWidgetFor(widgetInfo.widgetId, id);
    renderWidget(<PersonWidget {...await loadPersonWidget(widgetInfo)} />);
    setResult('ok');
  };
  return (
    <View style={{ flex: 1 }}>
      <PaperBackground variant="dots" desk />
      <ScrollView contentContainerStyle={page}>
        <PageHeader title="Who do you want on your home screen?" accent={colors.primary} />
        {people.length ? (
          <ListGroup pictured>
            {people.map((p) => <ListRow key={p.id} label={p.name} hint="puts them on your home screen" picture={<PersonSeal name={p.name} portrait={p.portrait} size={44} painted />} onPress={() => void pick(p.id)} />)}
          </ListGroup>
        ) : <PeekAlone width={width} you={{ name: profile?.name || 'you', portrait: profile?.portrait ?? null }} title="Nobody yet" message="Add a friend in Chatter first, then put them here." />}
      </ScrollView>
    </View>
  );
}
