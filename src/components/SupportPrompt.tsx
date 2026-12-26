import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';

import { SupportNote } from '@/components/SupportNote';
import { supportPromptShown } from '@/library/supportPrompt';

/**
 * "Help Bookie grow", sliding up over the bottom of the shelf now and then (see `supportPromptDue`). The shelf behind
 * it still works, and it goes with one tap.
 */
export function SupportPrompt({ bottomInset, onClose }: { bottomInset: number; onClose: () => void }) {
  useEffect(() => {
    supportPromptShown().catch(() => {});
  }, []);
  return (
    <Animated.View entering={SlideInDown.duration(350)} style={[styles.prompt, { bottom: bottomInset + 12 }]}>
      <SupportNote onClose={onClose} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  prompt: {
    position: 'absolute',
    left: 12,
    right: 12,
    maxWidth: 480,
    marginHorizontal: 'auto',
    borderRadius: 14,
    boxShadow: '0 6px 24px rgba(0,0,0,0.6)',
  },
});
