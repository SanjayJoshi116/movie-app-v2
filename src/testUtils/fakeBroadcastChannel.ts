// An in-memory BroadcastChannel for Jest (jsdom has none): like the real one,
// a message reaches every other open channel with the same name, never the
// one that posted it, asynchronously.
type Listener = (event: MessageEvent) => void;

const channels = new Set<FakeBroadcastChannel>();

export class FakeBroadcastChannel {
  readonly name: string;
  private listeners = new Set<Listener>();
  private closed = false;

  constructor(name: string) {
    this.name = name;
    channels.add(this);
  }

  postMessage(data: unknown) {
    if (this.closed) throw new Error("InvalidStateError: channel closed");
    channels.forEach((other) => {
      if (other === this || other.name !== this.name || other.closed) return;
      // A promise, not queueMicrotask: Jest's fake timers fake that one.
      void Promise.resolve().then(() => other.listeners.forEach((l) => l({ data } as MessageEvent)));
    });
  }

  addEventListener(_type: "message", listener: Listener) { this.listeners.add(listener); }
  removeEventListener(_type: "message", listener: Listener) { this.listeners.delete(listener); }

  close() {
    this.closed = true;
    channels.delete(this);
  }
}

/** Installs it as the global BroadcastChannel; returns the uninstall. */
export function installFakeBroadcastChannel(): () => void {
  const g = globalThis as { BroadcastChannel?: unknown };
  const previous = g.BroadcastChannel;
  g.BroadcastChannel = FakeBroadcastChannel;
  return () => {
    channels.forEach((c) => c.close());
    g.BroadcastChannel = previous;
  };
}
