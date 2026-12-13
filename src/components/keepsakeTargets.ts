import { createRef, type ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

// Only the two tab roots own these refs. A modal can measure the landing
// point even while the pager underneath it is moving.
export const portraitTarget = createRef<ComponentRef<typeof View>>();
export const cupboardTarget = createRef<ComponentRef<typeof View>>();
export const diaryTarget = createRef<ComponentRef<typeof View>>();
export const homeScroll = createRef<ComponentRef<typeof ScrollView>>();
export const yearsScroll = createRef<ComponentRef<typeof ScrollView>>();
export const keepsakeTargets = { portrait: portraitTarget, cupboard: cupboardTarget, diary: diaryTarget };
