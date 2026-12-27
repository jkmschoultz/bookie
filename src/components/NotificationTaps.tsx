import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Opens the page a tapped notification is about (see public/sw.js). When Bookie was closed it starts at /?open=<page>
 * (which public/index.html leaves in window.bookieOpen), so the bookshelf is underneath to go back to; when it was open,
 * the service worker says which page. Web only.
 */
export function NotificationTaps() {
  const path = usePathname();
  const here = useRef(path);
  useEffect(() => {
    here.current = path;
  }, [path]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return;
    const open = (url: unknown) => {
      // Only pages of Bookie's own.
      if (typeof url !== 'string' || !/^\/(?!\/)/.test(url)) return;
      // Already there: open it afresh, so it shows the news.
      if (here.current === url) router.replace(url as Href);
      else router.push(url as Href);
    };
    const launch = window as { bookieOpen?: string };
    if (launch.bookieOpen) {
      open(launch.bookieOpen);
      launch.bookieOpen = undefined;
    }
    const heard = (e: MessageEvent) => {
      if (e.data?.type === 'open') open(e.data.url);
    };
    navigator.serviceWorker.addEventListener('message', heard);
    navigator.serviceWorker.startMessages();
    return () => navigator.serviceWorker.removeEventListener('message', heard);
  }, []);

  return null;
}
