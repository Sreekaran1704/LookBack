import { createRef, type ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

// Only the two tab roots own these refs. A modal can measure the landing
// point even while the pager underneath it is moving.
export const portraitTarget = createRef<ComponentRef<typeof View>>();
export const cupboardTarget = createRef<ComponentRef<typeof View>>();
export const diaryTarget = createRef<ComponentRef<typeof View>>();
/** This month's charm on Home's Stamps card, and whether it is out of its place (1) while the sealing moment holds it (`CharmUpgrade`). */
export const charmSpot = createRef<ComponentRef<typeof View>>();
export const charmAway = makeMutable(0);
export const homeScroll = createRef<ComponentRef<typeof ScrollView>>();
export const yearsScroll = createRef<ComponentRef<typeof ScrollView>>();
export const keepsakeTargets = { portrait: portraitTarget, cupboard: cupboardTarget, diary: diaryTarget };
