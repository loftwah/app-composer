export const bulk = (s) =>
  s == null ? "$-1\r\n" : "$" + s.length + "\r\n" + s + "\r\n";
export const frame = (parts) =>
  "*" + parts.length + "\r\n" + parts.map(bulk).join("");
export function workload({ key, size, phase }) {
  const x = "x".repeat(size);
  const set = ["SET", key, x],
    get = ["GET", key],
    inc = ["INCR", key + "n"],
    nx = ["SET", key + "d", "token", "NX"],
    ttl = ["GET", key + "t"];
  const board = ["ZRANGE", key + "b", "0", "-1"];
  switch (phase) {
    case "race":
      return [[nx], [inc]];
    case "warm":
      return [
        [set, "OK"],
        [get, x],
        [inc, 1],
        [inc, 2],
      ];
    case "before":
      return [
        [set, "OK"],
        [inc, 1],
        [nx, "OK"],
        [nx, null],
        [["SET", key + "t", "short", "PX", "1000"], "OK"],
        [ttl, "short"],
        [["ZADD", key + "b", "2", "B", "1", "C", "1", "A"], 3],
        [board, ["A", "C", "B"]],
      ];
    case "after":
      return [
        [get, x],
        [nx, null],
        [inc, 2],
        [ttl, null],
        [board, ["A", "C", "B"]],
      ];
    default:
      throw Error("unknown operation");
  }
}
