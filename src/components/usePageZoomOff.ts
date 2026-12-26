import { useEffect } from 'react';
import { Platform } from 'react-native';

/** How many parts of the app want the page kept at its normal size right now. */
let holders = 0;
let release = () => {};

const block = (e: Event) => e.preventDefault();
// Pinching a trackpad comes in as scrolling with Ctrl held.
const blockPinch = (e: WheelEvent) => {
  if (e.ctrlKey) e.preventDefault();
};

function hold() {
  // This also takes a page that's already zoomed in back to its normal size, and is what Android goes by.
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const before = viewport?.content;
  if (viewport) viewport.content = `${before}, maximum-scale=1`;
  // Safari lets people pinch whatever the page says, unless the gesture itself is stopped.
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('wheel', blockPinch, { passive: false });
  return () => {
    if (viewport && before != null) viewport.content = before;
    document.removeEventListener('gesturestart', block);
    document.removeEventListener('wheel', blockPinch);
  };
}

/**
 * On the web, stops pinching from zooming the page while `off`. For screens with so many layers that drawing them all
 * again at a bigger size can use up a phone's memory, which makes the browser close the page.
 */
export function usePageZoomOff(off: boolean) {
  useEffect(() => {
    if (Platform.OS !== 'web' || !off) return;
    if (holders++ === 0) release = hold();
    return () => {
      if (--holders === 0) release();
    };
  }, [off]);
}
