export function sampleFrames() {
  let start: number | undefined;
  let previous = 0;
  let longest = 0;
  const buckets = Array<number>(60).fill(0);
  const delays: number[] = [];
  let pending: number | undefined;
  return {
    input(at: number) {
      pending ??= at;
    },
    frame(at: number) {
      if (start === undefined) start = previous = at;
      longest = Math.max(longest, at - previous);
      previous = at;
      if (pending !== undefined && at >= pending) {
        delays.push(at - pending);
        pending = undefined;
      }
      const second = Math.floor((at - start) / 1000);
      if (second < buckets.length) {
        buckets[second]++;
        return;
      }
      return {
        average:
          buckets.reduce((sum, value) => sum + value, 0) / buckets.length,
        minimum: Math.min(...buckets),
        slow: buckets.filter((value) => value < 30).length,
        longest,
        inputs: delays.length,
        delay: delays.length ? Math.max(...delays) : null,
      };
    },
  };
}
