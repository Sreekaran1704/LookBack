import type { ReactNode } from 'react';
import { FlexWidget, ImageWidget, SvgWidget, TextWidget, type HexColor } from 'react-native-android-widget';
import { HAND, LABEL, PRINT, TITLE, type WidgetColors, type WidgetLayout } from './widgetDesign';

export const hex = (color: string) => color as HexColor;

type Link = { uri: string; label: string };

export function WidgetCard({ colors, layout, title, meta, seal, open, action, status, statusLink, children }: {
  colors: WidgetColors;
  layout: WidgetLayout;
  title: string;
  meta?: string;
  seal?: string;
  open: Link;
  action?: Link & { text: string };
  status?: string;
  statusLink?: Link;
  children: ReactNode;
}) {
  const { compact, inset } = layout;
  const gap = compact ? 6 : 8;
  return (
    <FlexWidget style={{
      width: 'match_parent', height: 'match_parent', borderRadius: 22,
      backgroundColor: hex(colors.tooling), padding: 1, overflow: 'hidden',
    }}>
      <FlexWidget style={{
        width: 'match_parent', height: 'match_parent', flexDirection: 'column', borderRadius: 21,
        backgroundGradient: { from: hex(colors.highlight), to: hex(colors.edge), orientation: 'TL_BR' },
        paddingHorizontal: inset, paddingVertical: inset,
      }}>
        <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: open.uri }} accessibilityLabel={open.label}
          style={{ width: 'match_parent', height: 0, flex: 1, flexDirection: 'column', overflow: 'hidden' }}>
          <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', marginBottom: gap }}>
            {seal ? <SvgWidget svg={seal} style={{ width: compact ? 23 : 28, height: compact ? 23 : 28, marginRight: 7 }} /> : null}
            <FlexWidget style={{ width: 0, flex: 1, marginRight: meta ? 8 : 0 }}>
              <TextWidget text={title} maxLines={1} truncate="END"
                style={{ fontFamily: TITLE, fontSize: compact ? 22 : 26, color: hex(colors.ink) }} />
            </FlexWidget>
            {meta ? (
              <TextWidget text={meta} maxLines={1} truncate="END"
                style={{ fontFamily: PRINT, fontSize: 12, color: hex(colors.inkMuted), width: compact ? 80 : 96, textAlign: 'right' }} />
            ) : null}
          </FlexWidget>
          {children}
        </FlexWidget>
        <FlexWidget style={{
          width: 'match_parent', flexDirection: 'row', alignItems: 'center',
          borderTopWidth: 1, borderTopColor: hex(colors.tooling), marginTop: gap, paddingTop: gap - 2,
        }}>
          <FlexWidget style={{ width: 0, flex: 1, marginRight: status ? 8 : 0, flexDirection: 'row' }}
            clickAction="OPEN_URI" clickActionData={{ uri: (action ?? open).uri }} accessibilityLabel={(action ?? open).label}>
            <TextWidget text={action?.text ?? open.label} maxLines={1} truncate="END"
              style={{ fontFamily: LABEL, fontSize: 14, color: hex(colors.ink) }} />
            <SvgWidget svg={`<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><path d="M2 6h7M6 3l3 3-3 3" stroke="${colors.gilt}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
              style={{ width: 12, height: 12, marginLeft: 3, marginTop: 3 }} />
          </FlexWidget>
          {status ? (
            <TextWidget text={status} maxLines={1} truncate="END"
              clickAction={statusLink ? 'OPEN_URI' : undefined} clickActionData={statusLink ? { uri: statusLink.uri } : undefined} accessibilityLabel={statusLink?.label}
              style={{ width: Math.min(130, Math.floor(layout.contentWidth * 0.48)), fontFamily: PRINT, fontSize: 12,
                textAlign: 'right', color: hex(statusLink ? colors.gilt : colors.inkMuted) }} />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

export function WidgetPage({ colors, layout, words, caption }: {
  colors: WidgetColors; layout: WidgetLayout; words: string; caption?: string;
}) {
  const fontSize = layout.compact ? 18 : 21;
  const visibleCaption = !words || layout.contentHeight >= (fontSize + 21) * layout.scale + 10 ? caption : undefined;
  const available = layout.contentHeight - 10 - (visibleCaption ? 18 * layout.scale : 0);
  const lines = Math.max(1, Math.min(7, Math.floor(available / ((fontSize + 3) * layout.scale))));
  return (
    <FlexWidget style={{
      flex: 1, width: 'match_parent', height: 0, justifyContent: 'center',
      backgroundColor: hex(colors.page), borderRadius: 6, borderWidth: 1, borderColor: hex(colors.rule),
      borderLeftWidth: 3, borderLeftColor: hex(colors.filmEdge),
      paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden',
    }}>
      {words ? <TextWidget text={words} maxLines={lines} truncate="END"
        style={{ fontFamily: HAND, fontSize, color: hex(colors.pageInk) }} /> : null}
      {visibleCaption ? <TextWidget text={visibleCaption} maxLines={1} truncate="END"
        style={{ fontFamily: PRINT, fontSize: 12, color: hex(colors.pageMuted) }} /> : null}
    </FlexWidget>
  );
}

export function WidgetPhoto({ colors, layout, photo, words, caption }: {
  colors: WidgetColors; layout: WidgetLayout; photo: string; words: string; caption?: string;
}) {
  const visibleCaption = !words || layout.contentHeight >= 42 * layout.scale ? caption : undefined;
  const imageHeight = Math.max(28, Math.min(146, layout.contentHeight - 10));
  const imageWidth = Math.floor(Math.min(imageHeight * 1.28, layout.contentWidth * (words || caption ? 0.42 : 0.7)));
  return (
    <FlexWidget style={{ flex: 1, width: 'match_parent', height: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
      <FlexWidget style={{ padding: 4, paddingBottom: 6, borderRadius: 4, backgroundColor: hex(colors.film), borderWidth: 1, borderColor: hex(colors.filmEdge) }}>
        <ImageWidget image={photo as `data:image${string}`} imageWidth={imageWidth} imageHeight={imageHeight} resizeMode="cover" radius={2} />
      </FlexWidget>
      {words || caption ? (
        <FlexWidget style={{ width: 0, flex: 1, height: 'match_parent', justifyContent: 'center', marginLeft: 9, overflow: 'hidden' }}>
          {words ? <TextWidget text={words} maxLines={layout.contentHeight >= 105 ? 3 : 1} truncate="END"
            style={{ fontFamily: HAND, fontSize: layout.compact ? 18 : 21, color: hex(colors.ink) }} /> : null}
          {visibleCaption ? <TextWidget text={visibleCaption} maxLines={1} truncate="END"
            style={{ fontFamily: PRINT, fontSize: 12, color: hex(colors.inkMuted) }} /> : null}
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

export function WidgetTape({ colors, layout, svg, title, caption }: {
  colors: WidgetColors; layout: WidgetLayout; svg: string; title: string; caption?: string;
}) {
  const width = Math.floor(Math.min(210, layout.contentWidth * 0.55, (layout.contentHeight - 4) / 0.63));
  return (
    <FlexWidget style={{
      flex: 1, width: 'match_parent', height: 0, flexDirection: 'row', alignItems: 'center',
      backgroundColor: hex(colors.edge), borderRadius: 6, borderWidth: 1, borderColor: hex(colors.tooling),
      paddingHorizontal: 8, overflow: 'hidden',
    }}>
      <FlexWidget style={{ width: 0, flex: 1, justifyContent: 'center', marginRight: 5, height: 'match_parent', overflow: 'hidden' }}>
        <TextWidget text={title} maxLines={1} truncate="END"
          style={{ fontFamily: TITLE, fontSize: layout.compact ? 17 : 21, color: hex(colors.ink) }} />
        {caption && layout.contentHeight >= 42 * layout.scale ? <TextWidget text={caption} maxLines={layout.contentHeight >= 68 ? 2 : 1} truncate="END"
          style={{ fontFamily: PRINT, fontSize: 12, color: hex(colors.inkMuted) }} /> : null}
      </FlexWidget>
      <SvgWidget svg={svg} style={{ width, height: Math.round(width * 0.63) }} />
    </FlexWidget>
  );
}
