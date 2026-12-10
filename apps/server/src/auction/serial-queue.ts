export class EventSerialQueue {
  private readonly chains = new Map<string, Promise<unknown>>();

  enqueue<T>(eventId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.chains.get(eventId) ?? Promise.resolve();
    const next = prev.then(task, task);
    const tail = next.then(
      () => undefined,
      () => undefined,
    );
    this.chains.set(eventId, tail);
    return next;
  }
}

export const globalEventQueue = new EventSerialQueue();
