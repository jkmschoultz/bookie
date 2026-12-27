import { dismissNotificationsNote, notificationsNoteDismissed, shouldOfferNotifications } from '../notificationsNote';

const mockStore = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
  },
}));

describe('shouldOfferNotifications', () => {
  const offer = { signedIn: true, device: 'off', dismissed: false, moved: false } as const;

  it('offers them to someone signed in who hasn’t got them on', () => {
    expect(shouldOfferNotifications(offer)).toBe(true);
    expect(shouldOfferNotifications({ ...offer, signedIn: false })).toBe(false);
    expect(shouldOfferNotifications({ ...offer, device: 'on' })).toBe(false);
  });

  it('only where a tap can turn them on', () => {
    for (const device of ['homeScreenFirst', 'blocked', 'unsupported'] as const) expect(shouldOfferNotifications({ ...offer, device })).toBe(false);
  });

  it('waits until it knows', () => {
    expect(shouldOfferNotifications({ ...offer, device: null })).toBe(false);
    expect(shouldOfferNotifications({ ...offer, dismissed: null })).toBe(false);
  });

  it('leaves the space to the "Bookie has moved" banner', () => {
    expect(shouldOfferNotifications({ ...offer, moved: true })).toBe(false);
  });
});

it('stays away once dismissed', async () => {
  expect(await notificationsNoteDismissed()).toBe(false);
  await dismissNotificationsNote();
  expect(await notificationsNoteDismissed()).toBe(true);
  expect(shouldOfferNotifications({ signedIn: true, device: 'off', dismissed: true, moved: false })).toBe(false);
});
