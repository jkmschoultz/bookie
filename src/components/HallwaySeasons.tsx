import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Triangle, Falling, Tree, Wreath } from '@/components/HallwayChristmas';

/**
 * The Friends hallway through the ordinary year (see library/season): what's out of the window in winter, spring,
 * summer and autumn, and what stands at the far end, with a little extra at Easter, Midsummer and Halloween. All plain
 * views, few of them, in the hallway's own units.
 */

interface WindowProps {
  height: number;
  playing: boolean;
}

const Sky = ({ colors }: { colors: readonly [string, string, string] }) => <LinearGradient colors={colors} locations={[0, 0.6, 1]} style={StyleSheet.absoluteFill} />;

/** Rolling ground along the bottom of the window: a hill behind and the ground in front. */
const Ground = ({ back, front }: { back: string; front: string }) => (
  <>
    <View style={[styles.hill, { backgroundColor: back }]} />
    <View style={[styles.ground, { backgroundColor: front }]} />
  </>
);

/** Clumps that make a tree's crown: [x, y, size] as shares of the tree's height. */
const CROWN: [number, number, number][] = [
  [0.02, 0.2, 0.42],
  [0.36, 0.2, 0.44],
  [0.18, 0, 0.46],
  [0.2, 0.3, 0.42],
];

/** A round-crowned tree `h` tall, in a few shades. */
function LeafyTree({ h, colors, trunk = '#4a3626' }: { h: number; colors: string[]; trunk?: string }) {
  return (
    <View style={{ width: h * 0.82, height: h }}>
      <View style={{ position: 'absolute', bottom: 0, left: h * 0.375, width: h * 0.07, height: h * 0.45, backgroundColor: trunk }} />
      {CROWN.map(([x, y, size], i) => (
        <View key={i} style={{ position: 'absolute', left: x * h, top: y * h, width: size * h, height: size * h, borderRadius: size * h, backgroundColor: colors[i % colors.length] }} />
      ))}
    </View>
  );
}

const standing = (height: number, left: `${number}%`, up: number) => ({ position: 'absolute', left, bottom: height * up }) as const;

/** A frosty afternoon: snowy firs and falling snow. */
export function WinterWindow({ height, playing }: WindowProps) {
  return (
    <>
      <Sky colors={['#4f6a90', '#93a9c4', '#d5dce6']} />
      <Ground back="#b9c7d8" front="#eef3f8" />
      <View style={standing(height, '52%', 0.13)}>
        <Tree h={height * 0.24} snow lights={0} star={false} />
      </View>
      <View style={standing(height, '4%', 0.1)}>
        <Tree h={height * 0.36} snow lights={0} star={false} />
      </View>
      <Falling height={height} playing={playing} />
    </>
  );
}

/** Blossom on a mild day, with petals drifting down. */
export function SpringWindow({ height, playing }: WindowProps) {
  return (
    <>
      <Sky colors={['#6fa3cf', '#a9cbe2', '#dfeadb']} />
      <View style={[styles.cloud, { top: height * 0.13, left: 8, width: 34 }]} />
      <View style={[styles.cloud, { top: height * 0.24, right: 6, width: 26 }]} />
      <Ground back="#8db574" front="#6a9d54" />
      <View style={standing(height, '10%', 0.09)}>
        <LeafyTree h={height * 0.35} colors={['#eeb0c6', '#f5c9d8', '#f9dbe5', '#e79ab6']} />
      </View>
      <Falling height={height} playing={playing} colors={['#f7c9d8', '#fbe3ea']} ms={13000} scale={1.4} />
    </>
  );
}

/** A long light evening over a meadow with a red cottage; at Midsummer, with a maypole. */
export function SummerWindow({ height, maypole }: WindowProps & { maypole?: boolean }) {
  return (
    <>
      <Sky colors={['#5f8fc0', '#f0c79a', '#f8dfae']} />
      <View style={[styles.sun, { bottom: height * 0.24 }]} />
      <Ground back="#6f9e52" front="#558a3f" />
      <View style={[standing(height, maypole ? '58%' : '14%', 0.13), styles.cottage]}>
        <Triangle w={36} h={13} color="#4a3a34" />
        <View style={styles.cottageWall}>
          <View style={styles.cottageWindow} />
          <View style={styles.cottageDoor} />
          <View style={styles.cottageWindow} />
        </View>
      </View>
      {maypole && <Maypole height={height * 0.52} style={standing(height, '2%', 0.08)} />}
      {[12, 26, 41, 57, 70, 80].map((left, i) => (
        <View key={left} style={[styles.meadowFlower, { left, bottom: 3 + ((i * 7) % 11), backgroundColor: ['#fffaf0', '#ffd75e', '#e98ba6'][i % 3] }]} />
      ))}
    </>
  );
}

/** A Swedish maypole: a leafy pole and crossbar, with a ring hanging from each end. */
function Maypole({ height, style }: { height: number; style: object }) {
  return (
    <View style={[{ width: 44, height }, style]}>
      <View style={[styles.leafy, { left: 20, top: 0, width: 4, height }]} />
      <View style={[styles.leafy, { left: 3, top: height * 0.2, width: 38, height: 4 }]} />
      <View style={[styles.ring, { left: -1, top: height * 0.22 }]} />
      <View style={[styles.ring, { right: -1, top: height * 0.22 }]} />
      <View style={[styles.meadowFlower, { left: 19.5, top: -3, width: 5, height: 5, backgroundColor: '#ffd75e' }]} />
    </View>
  );
}

const LEAVES = ['#e08a2e', '#c9542a', '#e9b13c'];

/** Golden trees and falling leaves; at Halloween, the same by moonlight with bats about. */
export function AutumnWindow({ height, playing, night }: WindowProps & { night?: boolean }) {
  return (
    <>
      <Sky colors={night ? ['#17122b', '#3a2550', '#7a3f4a'] : ['#8a9cad', '#e3b67c', '#f2d09a']} />
      {night && <View style={[styles.fullMoon, { top: height * 0.12 }]} />}
      <Ground back={night ? '#2c2430' : '#a9793a'} front={night ? '#1d1822' : '#8a5a2c'} />
      <View style={standing(height, '48%', 0.13)}>
        <LeafyTree h={height * 0.3} colors={night ? ['#5a3428', '#6b3d24'] : ['#d9762b', '#e39a37']} trunk="#2e2119" />
      </View>
      <View style={standing(height, '2%', 0.09)}>
        <LeafyTree h={height * 0.34} colors={night ? ['#4b2a2a', '#5f3526'] : ['#c65a28', '#dd8a30', '#e8ad3e']} trunk="#2e2119" />
      </View>
      {night && BATS.map(([left, top, w]) => <Bat key={left} w={w} style={{ position: 'absolute', left, top: top * height }} />)}
      <Falling height={height} playing={playing} colors={LEAVES} ms={11000} scale={1.9} />
    </>
  );
}
const BATS: [number, number, number][] = [
  [51, 0.13, 26],
  [8, 0.24, 24],
  [50, 0.33, 18],
];

/** Two wings with hanging tips, and a small body between them. */
function Bat({ w, style }: { w: number; style: object }) {
  const wing = { width: 0, height: 0, borderTopWidth: w * 0.42, borderTopColor: BAT } as const;
  return (
    <View style={[{ flexDirection: 'row' }, style]}>
      <View style={[wing, { borderRightWidth: w * 0.5, borderRightColor: 'transparent' }]} />
      <View style={{ position: 'absolute', left: w * 0.41, top: w * 0.04, width: w * 0.18, height: w * 0.36, borderRadius: w * 0.09, backgroundColor: BAT }} />
      <View style={[wing, { borderLeftWidth: w * 0.5, borderLeftColor: 'transparent' }]} />
    </View>
  );
}
const BAT = '#07050c';

/** Something at the foot of the far wall, on each side of the runner. */
const FarEnd = ({ left, right }: { left: ReactNode; right: ReactNode }) => (
  <>
    <View style={[styles.farEnd, { left: 34 }]}>{left}</View>
    <View style={[styles.farEnd, { right: 34 }]}>{right}</View>
  </>
);

/** A terracotta pot of flowers on stems. `tall` ones for summer, cups (tulips) for spring. */
function FlowerPot({ colors, tall, cup }: { colors: string[]; tall?: boolean; cup?: boolean }) {
  return (
    <View style={styles.pot}>
      <View style={styles.stems}>
        {colors.map((c, i) => (
          <View key={i} style={{ alignItems: 'center' }}>
            <View style={[cup ? styles.tulip : styles.daisy, { backgroundColor: c }]}>{!cup && <View style={styles.daisyEye} />}</View>
            <View style={{ width: 2.5, height: (tall ? 34 : 18) + (i % 2 ? 11 : 0), backgroundColor: '#4f8240' }} />
          </View>
        ))}
      </View>
      <View style={styles.potRim} />
      <View style={styles.potBody} />
    </View>
  );
}

const Eggs = ({ colors }: { colors: [string, string][] }) => (
  <View style={styles.row}>
    {colors.map(([shell, stripe], i) => (
      <View key={i} style={[styles.egg, { backgroundColor: shell }]}>
        <View style={{ height: 3.5, backgroundColor: stripe }} />
        <View style={{ height: 3.5, marginTop: 4, backgroundColor: stripe }} />
      </View>
    ))}
  </View>
);

/** Pumpkins as [width]; with `lit`, a carved face glowing. */
const Pumpkins = ({ sizes, lit }: { sizes: number[]; lit?: boolean }) => (
  <View style={styles.row}>
    {sizes.map((w, i) => (
      <View key={i} style={{ width: w, alignItems: 'center' }}>
        <View style={{ width: w * 0.12, height: w * 0.16, backgroundColor: '#5b6b33' }} />
        <View style={[styles.pumpkin, { width: w, height: w * 0.76, borderRadius: w * 0.38 }]}>
          <View style={[styles.pumpkinRib, { width: w * 0.5, borderRadius: w * 0.3 }]} />
          {lit && (
            <>
              <View style={[styles.row, { position: 'absolute', top: w * 0.2, gap: w * 0.18 }]}>
                <Triangle w={w * 0.18} h={w * 0.15} color="#ffe08a" />
                <Triangle w={w * 0.18} h={w * 0.15} color="#ffe08a" />
              </View>
              <View style={{ position: 'absolute', top: w * 0.45, width: w * 0.46, height: w * 0.14, borderBottomLeftRadius: w * 0.2, borderBottomRightRadius: w * 0.2, backgroundColor: '#ffe08a' }} />
            </>
          )}
        </View>
      </View>
    ))}
  </View>
);

const TULIPS = <FlowerPot cup colors={['#d9485f', '#f0b43c', '#e27aa0']} />;
export const SpringFarEnd = () => <FarEnd left={TULIPS} right={<FlowerPot cup colors={['#f0b43c', '#f4ead8', '#d9485f']} />} />;
export const EasterFarEnd = () => (
  <FarEnd
    left={
      <View style={styles.row}>
        {TULIPS}
        <Eggs colors={[['#8fc1e3', '#fdf6e3'], ['#f3cf5b', '#d9485f']]} />
      </View>
    }
    right={<Eggs colors={[['#e79ab6', '#fdf6e3'], ['#9ccb86', '#f3cf5b'], ['#f4ead8', '#8a7cc0']]} />}
  />
);
export const SummerFarEnd = () => <FarEnd left={<FlowerPot tall colors={['#fffaf0', '#fffaf0', '#fffaf0']} />} right={<FlowerPot tall colors={['#f6c33b', '#f6c33b', '#f6c33b']} />} />;
export const AutumnFarEnd = () => <FarEnd left={<Pumpkins sizes={[34, 24]} />} right={<FlowerPot colors={['#c9542a', '#e9b13c', '#c9542a']} />} />;
export const HalloweenFarEnd = () => <FarEnd left={<Pumpkins sizes={[46, 30]} lit />} right={<Pumpkins sizes={[28, 42]} lit />} />;

/** The wreath of flowers over the window at Midsummer. */
export const FlowerWreath = () => <Wreath size={44} green="#5b8f45" berries={['#fffaf0', '#ffd75e', '#e98ba6', '#8fb4e6']} berry={8} bow={null} />;

/** The garland along the walls: its colour, and the flowers or leaves on it. */
export const GARLANDS = {
  spring: { green: '#5b8f45', lights: ['#f2a9c0', '#fdf0f4', '#f3cf5b', '#f2a9c0', '#e27aa0'], dot: 9 },
  summer: { green: '#4f8a3c', lights: ['#fffaf0', '#ffd75e', '#fffaf0', '#8fb4e6', '#e98ba6'], dot: 10 },
  autumn: { green: '#8a5a2c', lights: ['#e08a2e', '#c9542a', '#e9b13c', '#a8402a', '#d9762b'], dot: 10 },
  halloween: { green: '#4a3560', lights: ['#ff9a2e', '#ffcf70', '#ff9a2e', '#b58ae0', '#ff9a2e'], dot: 8 },
};

const styles = StyleSheet.create({
  hill: { position: 'absolute', left: '-30%', right: '-10%', bottom: '4%', height: '22%', borderRadius: 999 },
  ground: { position: 'absolute', left: '-20%', right: '-20%', bottom: '-8%', height: '22%', borderRadius: 999 },
  cloud: { position: 'absolute', height: 9, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.75)' },
  sun: { position: 'absolute', right: 10, width: 26, height: 26, borderRadius: 13, backgroundColor: '#fff0b8' },
  cottage: { alignItems: 'center' },
  cottageWall: { width: 30, height: 16, backgroundColor: '#a5342a', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
  cottageWindow: { width: 5, height: 6, backgroundColor: '#fff3cf' },
  cottageDoor: { width: 5, height: 11, marginTop: 5, backgroundColor: '#f4ead8' },
  meadowFlower: { position: 'absolute', width: 3.5, height: 3.5, borderRadius: 3 },
  leafy: { position: 'absolute', borderRadius: 2, backgroundColor: '#2f6a2c' },
  ring: { position: 'absolute', width: 15, height: 15, borderRadius: 8, borderWidth: 3, borderColor: '#2f6a2c' },
  fullMoon: { position: 'absolute', right: 12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#f6e6b4' },
  farEnd: { position: 'absolute', bottom: 0 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 5 },
  pot: { alignItems: 'center', width: 44 },
  stems: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  tulip: { width: 11, height: 13, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  daisy: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  daisyEye: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#8a5a1e' },
  potRim: { width: 32, height: 5, borderRadius: 1, backgroundColor: '#c97a50' },
  potBody: { width: 27, height: 19, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: '#b0623c' },
  egg: { width: 17, height: 22, borderRadius: 9, overflow: 'hidden', paddingTop: 6 },
  pumpkin: { alignItems: 'center', backgroundColor: '#d9702a' },
  pumpkinRib: { height: '100%', backgroundColor: 'rgba(255,190,110,0.28)' },
});
