export const emblems = ['Bolt', 'Gem', 'Heart', 'Star'];
export const initialMatch = () => ({ row: [0, 1, 2], hold: -1, pulls: 0, steps: 0 });
/** @param {ReturnType<typeof initialMatch>} state */
export const matched = ({ row }) => row.every((value) => value === row[0]);
/** @param {ReturnType<typeof initialMatch>} state @param {number} i */
export const held = ({ row, hold }, i) => row[i] === hold;

/** @param {ReturnType<typeof initialMatch>} state */
export function nextMatch(state, random = () => crypto.getRandomValues(new Uint8Array(1))[0] % 4, column = -1) {
  if (matched(state)) return state;
  if (state.pulls < 2) {
    const row = state.row.map((value, i) => (held(state, i) ? value : random()));
    const pair = row.find((value, i) => row.indexOf(value) !== i);
    return { row, hold: pair ?? (state.hold < 0 ? row[0] : state.hold), pulls: state.pulls + 1, steps: 0 };
  }
  const i = column < 0 ? state.row.findIndex((value) => value !== state.hold) : column;
  if (i > 2 || held(state, i)) return state;
  const row = state.row.slice();
  row[i] = (row[i] + 1) % emblems.length;
  return { ...state, row, steps: state.steps + 1 };
}
