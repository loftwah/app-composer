export const skins = {
  arcade: { wheel: ['#ffca00', '#00d7a7', '#a982ff', '#4bb9ff', '#ff78b5', '#ff8b46'] },
  reef: {
    wheel: ['#59ede0', '#77c5ff', '#ff966e', '#4bbcec', '#68eca3', '#fff086'],
    burst: ['#09bdae', '#164385'],
    body: ['#8affdb', '#18cdc8', '#047ba1', '#183260', '#0c1847'],
  },
  sunset: {
    wheel: ['#ffb979', '#fe78ae', '#ffec90', '#ff856c', '#efa7ff', '#ffda69'],
    burst: ['#ff7b38', '#ae1650'],
    body: ['#ffde89', '#ff883e', '#f72f67', '#a21165', '#430e4c'],
  },
  rave: {
    wheel: ['#ccff15', '#ff60e7', '#15ffef', '#b59aff', '#ffec19', '#58ff80'],
    burst: ['#ff19bd', '#5713dc'],
    body: ['#7effee', '#7744ff', '#cc26ff', '#5010bc', '#160737'],
  },
};
/** @type {{wheel:string[], burst?:string[], body?:string[]}} */
export let skin = skins.arcade;
/** @param {string} key */
export function setSkin(key) {
  skin = Object.hasOwn(skins, key) ? skins[/** @type {keyof typeof skins} */ (key)] : skins.arcade;
}
