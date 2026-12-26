import { Platform } from 'react-native';
import { getWidgetInfo, requestPinWidget, requestWidgetUpdate, type WidgetTaskHandler } from 'react-native-android-widget';
import { settingsRepository } from '../data';
import { latestRun } from '../lib/latestRun';
import { PERSON_WIDGET, PersonWidget } from './PersonWidget';
import { TODAY_WIDGET, TodayWidget } from './TodayWidget';
import { loadPersonWidget, loadTodayWidget } from './widgetData';

/**
 * Runs headless when Android asks a widget to draw (added, resized, every 30 minutes).
 */
export const widgetTaskHandler: WidgetTaskHandler = async ({ widgetInfo, widgetAction, renderWidget }) => {
  const friend = widgetInfo.widgetName === PERSON_WIDGET;
  if (widgetAction === 'WIDGET_DELETED' && friend) await settingsRepository.setWidgetFor(widgetInfo.widgetId, null);
  if (widgetAction === 'WIDGET_DELETED' || widgetAction === 'WIDGET_CLICK') return;
  if (!friend) {
    renderWidget(<TodayWidget {...await loadTodayWidget()} size={widgetInfo} />);
    return;
  }
  renderWidget(<PersonWidget {...await loadPersonWidget(widgetInfo)} />);
  if (widgetAction !== 'WIDGET_UPDATE') return;
  // An answer written here while the phone was offline goes now, and the widget says so.
  const { sendWaiting } = await import('../data/social/postman');
  if (await sendWaiting()) renderWidget(<PersonWidget {...await loadPersonWidget(widgetInfo)} />);
};

/** Redraws the Today widget now (after a save, or a change of look). Does nothing if it isn't on the home screen. */
export function refreshWidget(): void {
  if (Platform.OS !== 'android') return;
  requestWidgetUpdate({
    widgetName: TODAY_WIDGET,
    renderWidget: async (widgetInfo) => <TodayWidget {...await loadTodayWidget()} size={widgetInfo} />,
  }).catch((error: unknown) => console.warn('[widget] update failed', error));
  void refreshPersonWidget();
}

/** Redraws the friend widgets (something was said or given, you answered, or the person changed). Resolves once they're drawn. */
export function refreshPersonWidget(): Promise<void> {
  return Platform.OS === 'android' ? drawPerson() : Promise.resolve();
}
/** One at a time: a picture can take longer to draw than the words that came after it, and the older card would land last. */
const drawPerson = latestRun(() => requestWidgetUpdate({
  widgetName: PERSON_WIDGET,
  renderWidget: async (widgetInfo) => <PersonWidget {...await loadPersonWidget(widgetInfo)} />,
}).catch((error: unknown) => console.warn('[widget] person update failed', error)));

/** Asks the phone to put the friend widget on the home screen, if it isn't there. False when there's nothing to ask (it's there already, or this home screen can't). */
export async function addPersonWidget(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    if ((await getWidgetInfo(PERSON_WIDGET)).length) return false;
    return await requestPinWidget({ widgetName: PERSON_WIDGET });
  } catch {
    return false;
  }
}
