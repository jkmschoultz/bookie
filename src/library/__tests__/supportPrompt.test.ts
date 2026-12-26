import { ASK_AFTER_DAYS, supportAnswered, supportPromptDue, supportPromptShown } from '../supportPrompt';

const mockStore = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
  },
}));

const START = Date.UTC(2026, 11, 26);
const after = (days: number) => START + days * 24 * 60 * 60 * 1000;

beforeEach(() => mockStore.clear());

it('waits a week from the first open', async () => {
  expect(await supportPromptDue(START)).toBe(false);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.first - 1))).toBe(false);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.first))).toBe(true);
});

it('comes back every other month after being shown', async () => {
  await supportPromptShown(START);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.closed - 1))).toBe(false);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.closed))).toBe(true);
});

it('leaves someone who answered alone for half a year', async () => {
  await supportPromptShown(START);
  await supportAnswered(START);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.closed))).toBe(false);
  expect(await supportPromptDue(after(ASK_AFTER_DAYS.answered))).toBe(true);
});
