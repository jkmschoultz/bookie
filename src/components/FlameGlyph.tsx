import { Image } from 'expo-image';

/** The usual "trending" flame: "fire" from Bootstrap Icons (MIT), as a small image. */
export function FlameGlyph() {
  return <Image source={require('../../assets/images/flame.png')} style={{ width: 18, height: 18 }} accessible={false} />;
}
