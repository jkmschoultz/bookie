/**
 * Lets several browser tabs use the library at once. On the web, expo-sqlite keeps the databases in files that only
 * one tab can have open, and holds them for as long as the tab lives, so a second tab couldn't open Bookie at all.
 *
 * This stands in for expo-sqlite's worker (see installTabStorage.web). It starts the real worker under a lock shared
 * by all tabs, and when another tab asks for the storage, or this one goes to the background, stops the worker as soon
 * as nothing is going on: no request, open statement or transaction, and a moment's quiet, so a run of related queries
 * isn't split up. The next request gets the lock and a fresh worker, with the same databases open, and carries on.
 */

/** expo-sqlite's messages to its worker; answers carry the same id. */
interface Message {
  type: string;
  id: number;
  data: { nativeDatabaseId?: number; nativeStatementId?: number; source?: string; databasePath?: string; [key: string]: unknown };
}

export interface TabStorageDeps {
  createWorker: () => Worker;
  /** Waits for the lock all tabs share, up to a limit. Resolves to a function that lets go of it. */
  lock: () => Promise<() => void>;
  /** Asks the tab holding the storage for it. */
  askForStorage: () => void;
  hidden: () => boolean;
}

/** Shown by StorageError when another tab has the storage and isn't answering. */
export const OTHER_TAB = 'Bookie is open in another tab that isn’t answering.';

const QUIET_MS = 40;
const ASK_AGAIN_MS = 100;
/** A stopped worker's files are free a moment later, so opening them is tried again until this has passed. */
const OPEN_FOR_MS = 3000;
const RETRY_MS = 50;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class TabStorage {
  private worker: Worker | null = null;
  private unlock: (() => void) | null = null;
  private starting = false;
  private configure: unknown = null;
  /** Waiting for a worker. */
  private queue: Message[] = [];
  /** Sent, and not answered yet. */
  private pending = new Map<number, Message>();
  /** The databases to open again in a new worker, by id. */
  private open = new Map<number, Message>();
  private statements = new Set<number>();
  private transactions = new Set<number>();
  private listeners = new Set<(event: MessageEvent) => void>();
  private wanted = false;
  private lastUsed = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** This class's own requests count down, expo-sqlite's count up from 0. */
  private ownId = -1;
  private ownAnswers = new Map<number, (error: string | null) => void>();

  constructor(private deps: TabStorageDeps) {}

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (type === 'message') this.listeners.add(listener);
  }

  removeEventListener(_type: string, listener: (event: MessageEvent) => void) {
    this.listeners.delete(listener);
  }

  postMessage(message: Message) {
    if (message.type === 'configure') {
      this.configure = message;
      this.worker?.postMessage(message);
      return;
    }
    if (this.worker && !this.starting) this.send(message);
    else {
      this.queue.push(message);
      this.start();
    }
  }

  terminate() {
    this.queue = [];
    this.stop();
  }

  /** Another tab wants the storage. */
  giveWhenIdle() {
    this.wanted = true;
    this.maybeStop();
  }

  /** This tab went to the background, where the browser may freeze it: don't hold the storage there. */
  onHidden() {
    this.maybeStop();
  }

  private send(message: Message) {
    this.lastUsed = Date.now();
    this.pending.set(message.id, message);
    const { nativeDatabaseId: db, nativeStatementId: statement, source } = message.data;
    if (message.type === 'prepare' && statement != null) this.statements.add(statement);
    if (message.type === 'exec' && db != null && /^\s*BEGIN\b/i.test(source ?? '')) this.transactions.add(db);
    this.worker!.postMessage(message);
  }

  private receive = (event: MessageEvent) => {
    const { id, error } = (event.data ?? {}) as { id?: number; error?: string };
    const own = id === undefined ? undefined : this.ownAnswers.get(id);
    if (own) {
      this.ownAnswers.delete(id!);
      own(error ?? null);
      return;
    }
    const message = id === undefined ? undefined : this.pending.get(id);
    if (message) {
      this.pending.delete(id!);
      this.settle(message, !!error);
      this.lastUsed = Date.now();
    }
    for (const l of this.listeners) l(event);
    this.maybeStop();
  };

  /** Keeps track of what's open, from a request that has been answered. */
  private settle({ type, data, ...rest }: Message, failed: boolean) {
    const { nativeDatabaseId: db, nativeStatementId: statement, source } = data;
    if (type === 'open' && !failed) this.open.set(db!, { type, data, ...rest });
    if (type === 'close' && !failed) {
      this.open.delete(db!);
      this.transactions.delete(db!);
    }
    if (type === 'finalize' || (type === 'prepare' && failed)) this.statements.delete(statement!);
    if (type !== 'exec') return;
    // A failed COMMIT is followed by a ROLLBACK, which ends the transaction even when it fails (SQLite already had).
    if (/^\s*ROLLBACK\b/i.test(source ?? '') || (!failed && /^\s*(COMMIT|END)\b/i.test(source ?? '')) || (failed && /^\s*BEGIN\b/i.test(source ?? '')))
      this.transactions.delete(db!);
  }

  private maybeStop() {
    clearTimeout(this.timer);
    if (!this.worker || this.starting || !(this.wanted || this.deps.hidden())) return;
    if (this.pending.size || this.queue.length || this.statements.size || this.transactions.size) return;
    const left = QUIET_MS - (Date.now() - this.lastUsed);
    if (left > 0) this.timer = setTimeout(() => this.maybeStop(), left);
    else this.stop();
  }

  private stop() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = null;
    this.wanted = false;
    this.unlock?.();
    this.unlock = null;
  }

  private async start() {
    if (this.starting) return;
    this.starting = true;
    const asking = setInterval(this.deps.askForStorage, ASK_AGAIN_MS);
    let problem: string | null = null;
    try {
      this.deps.askForStorage();
      this.unlock = await this.deps.lock();
      clearInterval(asking);
      problem = await this.openWorker();
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
    clearInterval(asking);
    this.starting = false;
    const waiting = this.queue;
    this.queue = [];
    if (problem == null) {
      for (const message of waiting) this.send(message);
      return;
    }
    this.stop();
    // The next request tries again.
    for (const { id } of waiting) for (const l of this.listeners) l({ data: { id, error: problem } } as MessageEvent);
  }

  /** Starts a worker and opens the databases this tab had open. Returns what went wrong, if it did. */
  private async openWorker(): Promise<string | null> {
    const until = Date.now() + OPEN_FOR_MS;
    for (;;) {
      const worker = this.deps.createWorker();
      this.worker = worker;
      worker.addEventListener('message', this.receive);
      let broken: (error: string) => void;
      const failed = new Promise<string>((resolve) => (broken = resolve));
      worker.addEventListener('error', (e) => broken(e.message || 'The library couldn’t start.'));
      if (this.configure) worker.postMessage(this.configure);
      // An in-memory database first: opening any database is what opens the files, and a worker that failed to stays broken.
      const probe = { nativeDatabaseId: -1, databasePath: ':memory:', options: {} };
      let error = await Promise.race([this.ask('open', probe), failed]);
      if (error == null) error = await Promise.race([this.ask('close', { nativeDatabaseId: -1 }), failed]);
      for (const { data } of this.open.values()) if (error == null) error = await Promise.race([this.ask('open', data), failed]);
      if (error == null) return null;
      this.ownAnswers.clear();
      worker.terminate();
      this.worker = null;
      if (Date.now() >= until) return error;
      await wait(RETRY_MS);
    }
  }

  private ask(type: string, data: Message['data']): Promise<string | null> {
    const id = this.ownId--;
    return new Promise((resolve) => {
      this.ownAnswers.set(id, resolve);
      this.worker!.postMessage({ type, id, data, isSync: false });
    });
  }
}
