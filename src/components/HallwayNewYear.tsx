import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import { Fonts } from '@/constants/theme';

/**
 * The Friends hallway at New Year (see library/season): fireworks over a town out of the window, the new year in gold
 * above it, and balloons at the far end. The garland along the walls is Christmas's, in gold and silver. All plain
 * views, few of them, in the hallway's own units.
 */

export const NEW_YEAR_LIGHTS = ['#ffd77a', '#f4f6fa', '#e8b04a', '#cfd8e6', '#fff1c4'];

/** One round of the fireworks. */
const SHOW_MS = 7000;
/** The share of a round one burst takes to open and fade. */
const BURST = 0.46;

/** Where each burst opens (shares of the window), how wide, its colour, and when in the round. */
const BURSTS = [
  { x: 0.3, y: 0.24, size: 92, color: '#ffd77a', at: 0 },
  { x: 0.72, y: 0.36, size: 74, color: '#ff7f6b', at: 0.16 },
  { x: 0.5, y: 0.15, size: 84, color: '#a9d3ff', at: 0.38 },
  { x: 0.22, y: 0.44, size: 66, color: '#d6a4ff', at: 0.56 },
  { x: 0.76, y: 0.18, size: 88, color: '#fff1c4', at: 0.74 },
];
const RAYS = 10;

/** Two rings of streaks around a point, opening out quickly, then drooping a little as they fade. */
function Burst({ clock, height, x, y, size, color, at }: (typeof BURSTS)[number] & { clock: SharedValue<number>; height: number }) {
  const style = useAnimatedStyle(() => {
    // Started a little way in, so a still picture (reduced motion) has a burst or two in it.
    const t = ((clock.value + 0.28 - at + 1) % 1) / BURST;
    if (t >= 1) return { opacity: 0, transform: [{ translateY: 0 }, { scale: 0.05 }] };
    return { opacity: t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55, transform: [{ translateY: 7 * t * t }, { scale: 0.05 + 0.95 * (1 - (1 - t) ** 3) }] };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: `${x * 100}%`, top: y * height, width: 0, height: 0 }, style]}>
      <View style={[styles.flash, { backgroundColor: color }]} />
      {Array.from({ length: 2 * RAYS }, (_, i) => {
        const outer = i < RAYS;
        const angle = ((i + (outer ? 0 : 0.5)) / RAYS) * 2 * Math.PI;
        const r = (size / 2) * (outer ? 1 : 0.58);
        const long = outer ? 14 : 8;
        return (
          <View
            key={i}
            style={[styles.streak, { left: r * Math.cos(angle) - long / 2, top: r * Math.sin(angle) - 1.75, width: long, backgroundColor: outer ? color : '#fffaf0', transform: [{ rotate: `${angle}rad` }] }]}
          />
        );
      })}
    </Animated.View>
  );
}

/** Rooftops along the bottom of the window, left to right: width (share), height (share of the window), and a steeple or not. */
const HOUSES = [
  { w: 0.2, h: 0.2 },
  { w: 0.16, h: 0.27 },
  { w: 0.12, h: 0.36, steeple: true },
  { w: 0.2, h: 0.18 },
  { w: 0.14, h: 0.29 },
  { w: 0.18, h: 0.22 },
];

function Town({ height }: { height: number }) {
  return (
    <View style={styles.town}>
      {HOUSES.map((house, i) => (
        <View key={i} style={{ width: `${house.w * 100}%`, height: house.h * height }}>
          {house.steeple && <View style={styles.steeple} />}
          <View style={styles.house}>
            {[0, 1, 2, 3].map((n) => (
              <View key={n} style={[styles.lit, { left: n % 2 ? '60%' : '20%', top: 6 + 11 * (n >> 1), opacity: (i * 3 + n) % 4 ? 0.9 : 0.15 }]} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** What's out of the window at New Year: fireworks over the rooftops. `playing` false holds them still. */
export function NewYearWindow({ height, playing }: { height: number; playing: boolean }) {
  const clock = useSharedValue(0);
  useEffect(() => {
    if (!playing) {
      cancelAnimation(clock);
      return;
    }
    clock.set(0);
    clock.set(withRepeat(withTiming(1, { duration: SHOW_MS, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(clock);
  }, [playing, clock]);
  return (
    <>
      <LinearGradient colors={['#0b1026', '#1c2350', '#453a6b']} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />
      {BURSTS.map((b) => (
        <Burst key={b.at} {...b} clock={clock} height={height} />
      ))}
      <Town height={height} />
    </>
  );
}

/** The new year in gold, hung above the window. */
export function YearSign({ year }: { year: number }) {
  return <Text style={styles.yearText}>{year}</Text>;
}

/** Balloons at each side of the far wall, as [left, height off the floor, colour]. */
const BALLOONS: [number, number, string][] = [
  [28, 104, '#d9a441'],
  [52, 132, '#dfe3ea'],
  [76, 96, '#f0cf7d'],
  [240, 98, '#dfe3ea'],
  [264, 134, '#d9a441'],
  [288, 106, '#f7f1e2'],
];

export function Balloons() {
  return BALLOONS.map(([left, up, color]) => (
    <View key={left} style={[styles.balloon, { left, height: up }]}>
      <View style={[styles.balloonSkin, { backgroundColor: color }]}>
        <View style={styles.shine} />
      </View>
      <View style={styles.string} />
    </View>
  ));
}

const styles = StyleSheet.create({
  flash: { position: 'absolute', left: -5, top: -5, width: 10, height: 10, borderRadius: 5 },
  streak: { position: 'absolute', height: 3.5, borderRadius: 2 },
  town: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-end' },
  house: { flex: 1, backgroundColor: '#0c0d1c', overflow: 'hidden' },
  steeple: { position: 'absolute', left: 0, right: 0, top: -12, alignSelf: 'center', width: 0, height: 0, marginHorizontal: 'auto', borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 13, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#0c0d1c' },
  lit: { position: 'absolute', width: 3, height: 4, backgroundColor: '#ffcf70' },
  yearText: { color: '#f3cd72', fontFamily: Fonts.serif, fontSize: 40, lineHeight: 46, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 2 } },
  balloon: { position: 'absolute', bottom: 0, width: 26, alignItems: 'center' },
  balloonSkin: { width: 26, height: 32, borderRadius: 16 },
  shine: { position: 'absolute', left: 6, top: 5, width: 6, height: 10, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
  string: { flex: 1, width: 1, backgroundColor: 'rgba(255,240,210,0.45)' },
});
