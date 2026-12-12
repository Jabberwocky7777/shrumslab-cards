// Limits how often a slider calls Home Assistant: the first value goes out at once, then at most
// one per interval, and the last value always arrives.
export interface Throttled<T> { (value: T): void; flush(): void; cancel(): void }

export function throttle<T>(fn: (value: T) => void, interval: number, now: () => number = Date.now): Throttled<T> {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { value: T } | undefined;
  const send = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return;
    const { value } = pending;
    pending = undefined;
    last = now();
    fn(value);
  };
  const run = ((value: T) => {
    pending = { value };
    const wait = interval - (now() - last);
    if (wait <= 0) send();
    else if (!timer) timer = setTimeout(send, wait);
  }) as Throttled<T>;
  run.flush = send;
  run.cancel = () => { clearTimeout(timer); timer = undefined; pending = undefined; };
  return run;
}
