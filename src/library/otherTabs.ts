import { Platform } from 'react-native';

/** Tells Bookie's other browser tabs what changed here, so they show it too. Does nothing on phones. */
export type TabNews = 'books' | 'account';

const channel = Platform.OS === 'web' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('bookie-news') : null;

export const tellOtherTabs = (news: TabNews) => channel?.postMessage(news);

/** Calls back when another tab changed something; if this tab is in the background, once it's looked at again. */
export function onOtherTab(news: TabNews, callback: () => void): () => void {
  if (!channel) return () => {};
  let missed = false;
  const heard = (event: MessageEvent) => {
    if (event.data !== news) return;
    if (document.visibilityState === 'hidden') missed = true;
    else callback();
  };
  const seen = () => {
    if (!missed || document.visibilityState === 'hidden') return;
    missed = false;
    callback();
  };
  channel.addEventListener('message', heard);
  document.addEventListener('visibilitychange', seen);
  return () => {
    channel.removeEventListener('message', heard);
    document.removeEventListener('visibilitychange', seen);
  };
}
