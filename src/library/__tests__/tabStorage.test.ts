import { TabStorage } from '../tabStorage';

/** The files only one worker can have open, and the lock, shared by the tabs in a test. */
function browser() {
  const tabs: TabStorage[] = [];
  let holder: FakeWorker | null = null;
  let tail = Promise.resolve();
  const log: string[] = [];

  class FakeWorker {
    listener: (e: unknown) => void = () => {};
    dead = false;
    dbs = new Set<number>();
    constructor(readonly tab: number) {}
    addEventListener(type: string, l: (e: unknown) => void) {
      if (type === 'message') this.listener = l;
    }
    terminate() {
      this.dead = true;
      // The browser frees the files a little later.
      setTimeout(() => holder === this && (holder = null), 20);
    }
    postMessage({ type, id, data }: { type: string; id: number; data: { nativeDatabaseId: number; source?: string } }) {
      setTimeout(() => {
        if (this.dead) return;
        let error: string | undefined;
        if (holder && holder !== this) error = 'Access Handles cannot be created';
        else holder = this;
        if (!error && type === 'open') this.dbs.add(data.nativeDatabaseId);
        else if (!error && !this.dbs.has(data.nativeDatabaseId)) error = 'Database not found';
        if (!error && type === 'exec') log.push(`${this.tab}:${data.source}`);
        this.listener({ data: { id, error, result: null } });
      }, 1);
    }
  }

  const newTab = () => {
    const n = tabs.length + 1;
    const state = { hidden: false, workers: 0 };
    const tab: TabStorage = new TabStorage({
      createWorker: () => (state.workers++, new FakeWorker(n) as unknown as Worker),
      lock: () => {
        let release!: () => void;
        const mine = tail.then(() => release);
        tail = Promise.all([tail, new Promise<void>((r) => (release = r))]).then(() => {});
        return mine;
      },
      askForStorage: () => tabs.forEach((t) => t !== tab && t.giveWhenIdle()),
      hidden: () => state.hidden,
    });
    tabs.push(tab);
    let next = 0;
    const waiting = new Map<number, { resolve: () => void; reject: (e: Error) => void }>();
    tab.addEventListener('message', ({ data }) => {
      const w = waiting.get(data.id)!;
      if (data.error) w.reject(new Error(data.error));
      else w.resolve();
    });
    const call = (type: string, data: object = {}) =>
      new Promise<void>((resolve, reject) => {
        waiting.set(next, { resolve, reject });
        tab.postMessage({ type, id: next++, data: { nativeDatabaseId: 0, ...data } });
      });
    return { tab, state, call, exec: (source: string) => call('exec', { source }) };
  };
  return { newTab, log };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('several tabs', () => {
  it('take turns with the storage, keeping their databases open', async () => {
    const { newTab, log } = browser();
    const [a, b] = [newTab(), newTab()];
    await a.call('open');
    await a.exec('a1');
    await b.call('open');
    await b.exec('b1');
    await a.exec('a2');
    await b.exec('b2');
    expect(log).toEqual(['1:a1', '2:b1', '1:a2', '2:b2']);
  });

  it('never get in the middle of a transaction', async () => {
    const { newTab, log } = browser();
    const [a, b] = [newTab(), newTab()];
    await a.call('open');
    await a.exec('BEGIN');
    const other = b.call('open').then(() => b.exec('b1'));
    await sleep(120);
    await a.exec('a1');
    await a.exec('COMMIT');
    await other;
    expect(log).toEqual(['1:BEGIN', '1:a1', '1:COMMIT', '2:b1']);
  });

  it('wait for a statement to be finished with', async () => {
    const { newTab, log } = browser();
    const [a, b] = [newTab(), newTab()];
    await a.call('open');
    await a.call('prepare', { nativeStatementId: 7 });
    const other = b.call('open').then(() => b.exec('b1'));
    await sleep(120);
    expect(log).toEqual([]);
    await a.call('finalize', { nativeStatementId: 7 });
    await other;
    expect(log).toEqual(['2:b1']);
  });

  it('all get everything done when they are busy at once', async () => {
    const { newTab, log } = browser();
    const tabs = [newTab(), newTab(), newTab()];
    await Promise.all(
      tabs.map(async (t) => {
        await t.call('open');
        for (let i = 0; i < 5; i++) {
          await t.exec('BEGIN');
          await t.exec(`w${i}`);
          await t.exec('COMMIT');
          await sleep(15);
        }
      }),
    );
    expect(log).toHaveLength(45);
    for (let i = 0; i < 45; i += 3) expect(new Set(log.slice(i, i + 3).map((l) => l[0])).size).toBe(1);
  });
});

describe('one tab', () => {
  it('keeps the storage while it’s looked at, and lets go in the background', async () => {
    const { newTab, log } = browser();
    const a = newTab();
    await a.call('open');
    await sleep(80);
    await a.exec('a1');
    expect(a.state.workers).toBe(1);
    a.state.hidden = true;
    a.tab.onHidden();
    await sleep(80);
    a.state.hidden = false;
    await a.exec('a2');
    expect(a.state.workers).toBeGreaterThan(1);
    expect(log).toEqual(['1:a1', '1:a2']);
  });

  it('passes on why the library can’t open, and tries again on the next request', async () => {
    let works = false;
    const { newTab } = browser();
    const a = newTab();
    const deps = (a.tab as unknown as { deps: { lock: () => Promise<() => void> } }).deps;
    const lock = deps.lock;
    deps.lock = () => (works ? lock() : Promise.reject(new Error('not now')));
    await expect(a.call('open')).rejects.toThrow('not now');
    works = true;
    await expect(a.call('open')).resolves.toBeUndefined();
  });
});
