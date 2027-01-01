// Local Init and sandbox imports only. Handlers and agents still require an exact current spec.
// Each row is a complete pair from composition.lock.json. Never infer a pair
// from two separately known commits, or from a digest supplied by a file.
import { selectedSources } from "./app-settings.mjs";
import { validateSpec } from "./spec.mjs";

const pairs = [
  // Installed together in composition cff55e51f9d3632900349300ebf3d2fc792f44be234c7ef4b77a0a8bb6f475c5.
  ["501a25d4655dcf5065ab3fbf70946e13448d5141", "422776a22a53a91fdc2e75f8b88ef73c24e49852"],
  // Installed together in composition 1022f870c9738846beda34aa65f662ebedb26b975c1e3ca755b27c4f374a2db4.
  ["eb59b1b6a2c7be1476fdc75ac89ce5c474a843ef", "8ec5db8409c73aa7f2e818595be5e6fc28af1719"],
  // Installed together in composition 73c3d0a1e067cedbf67e651fd2d10dcc8a551312aa57a01259c8597d608f66dd.
  ["d5d0a9688267f2e3fb54acdbf5af06293f60101a", "f92f55bc643813a7868021979c1a92b70c060a26"],
  // Installed together in composition 2db4a05d00cd8058fbc5aa14a58041c67cf14e259067f88abde171641092d565.
  ["c4c54675e4dd2dfe5c3c110aece3a270bd407570", "f92f55bc643813a7868021979c1a92b70c060a26"],
  // Installed together in composition 38c53096d7f39b43ae002dfe8032352ffaa29fbd30de030e9b456a4fb0f36caf.
  ["6929f8177b885540593cfdbe76f28555c0e9c846", "f92f55bc643813a7868021979c1a92b70c060a26"],
  // Installed together in composition 4d3735a02142cca5aa5e0bec71aaec30f5f7ec03e5328ce14ef581e3a56dbdd7.
  ["d0e1ee9e0fd41b2341f25a80abef82535661cd44", "0cd797ab46c0e84edcf666280b64f77cdfcff1d5"],
  // Installed together in composition eff98369105e0e5bcdab63f486f51ab579ce1f1356ce13f1e42b36ace5427dbe.
  ["152db235f6faf21a9e3b0f3f166cf1cef9bebff7", "cdefc685689319a993d8e2325a6ea5da33b5ccf1"],
  // Installed together in composition 548d6b6a0fde9cf35c270bf7892b0f8d7de06fae70bc32c824bc68b776a189b5.
  ["152db235f6faf21a9e3b0f3f166cf1cef9bebff7", "eb347c002f152809ebaa006126ca91c74d029808"],
  // Installed together at 334eb47d.
  ["f1c415f06d940e9c1954eb02abcea78366b32db9", "1d2dcd271354987a41ac463cf4c9c96495561cea"],
  // Installed together at d865a8b5.
  ["a332a106a8193a1b7381c8c871d0c165e21f3199", "3e0a44223e57c54541b8cd535b4684350acacc22"],
  // Installed together at ea0c7294.
  ["a332a106a8193a1b7381c8c871d0c165e21f3199", "8b8ff40211844451cb1eabae4a53a5e2b41b0261"],
  // Installed together at cea4dc15.
  ["a332a106a8193a1b7381c8c871d0c165e21f3199", "4e50acd9654ded0b296bdb91adf17294417b5f20"],
  // Installed together at 7b455e56.
  ["f550d44c3bde4491631d14a57cab46a19881ab07", "6277948a22b82b9760ee6b9a53e49240ec2a1bd2"],
  // Installed together at 0e2e6e1b.
  ["bf065b4378fd6a31e73316449534c639cd4acec5", "6277948a22b82b9760ee6b9a53e49240ec2a1bd2"],
  // Installed together at d594a2f4.
  ["16871d2bdeddeccafb879a4028a97544ab809d2e", "4940f6924b2de4b2fab6cef3a3c398652c031acd"],
  // Installed together at 9e6556d0.
  ["16871d2bdeddeccafb879a4028a97544ab809d2e", "83c47a870b05f49b9f228c9121e40a0442e4b31c"],
  // Installed together at 25533fd1.
  ["16871d2bdeddeccafb879a4028a97544ab809d2e", "8867bb4eaf4420c3abd9c47341c84badab667c24"],
  // Installed together at 92306147.
  ["37cb799d2b7b6171168eb502b3f647ce21e71225", "e118c3a581df3a8d08acdae4daf200969671eae8"],
  // Installed together at 53051b23.
  ["37cb799d2b7b6171168eb502b3f647ce21e71225", "661c886ba2322bd0dfc3a57b49f707fd471119cf"],
  // Installed together at 26355221.
  ["37cb799d2b7b6171168eb502b3f647ce21e71225", "b4059e55a6a5038d89d2bb246d8c0e0d55a00ecd"],
  // Installed together at 3aa7c06c.
  ["b205a558b6d463ad15f539c796939e4d2c4a4b78", "030a776d6ababb8dd59c249c4162fd8eb8c8592a"],
  // 3e1f64e9, 0cbd713c, 5fd78ccf, f7ddb3ea and d96af683 respectively.
  [
    "0709b77a4d78699d70eec90114d9c377793f0515",
    "ee60f8574e545606712919bbb57f4ba742ff4388",
  ],
  [
    "0709b77a4d78699d70eec90114d9c377793f0515",
    "d871cba6cc21f6c0ae8ab29ac8cf7f1f2bf1d15d",
  ],
  [
    "0709b77a4d78699d70eec90114d9c377793f0515",
    "47ccb9aa6a4e310ccdeb0645b4ac9ea834805890",
  ],
  [
    "40b4b3b92cbad04b781983091544005a742de3a4",
    "e3169dc0bea5076560cc8916efdd28fd744323c8",
  ],
  [
    "40b4b3b92cbad04b781983091544005a742de3a4",
    "93d59c86db86c83e2e68eaf0339ebef458991ff5",
  ],
  // 1d7a39db and 3ec970c0
  ["3544c8bdfd7264ebce2ec592a15176eea088440b", "a65c7e6db2afce7ed749ecf0aa2569818fc7c2ff"],
  ["cbb6534c01f462dfaad89fbafc40ed2eb0269d07", "714ff923db0d19e33a8ca9fa69b59f1728a18e15"],
  // fe36d762 and 1135e953
  ["c95cacdbf75278180fba0aef6bd214fd88e55c44", "da250c878ba104d2fbe089f2356d96344beb3171"],
  ["b205a558b6d463ad15f539c796939e4d2c4a4b78", "1c10a84bc4b3d42865a7e0719a7a6117db30c200"],
];
const contracts = [
  [
    "https://github.com/loftwah/app-composer-guestbook",
    "sha256:bb3292ac7df558fc76d674e47779c9f69fbb6bf4b89b5628d70ae1a97b1a169b",
  ],
  [
    "https://github.com/loftwah/app-composer-showcase",
    "sha256:265eeb8cf4c81b01d7a5b41c8282847c176ff0e785d2c08d1209ac876612f02c",
  ],
];

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function sameData(a, b) {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(
      (k) =>
        Object.hasOwn(b, k) && sameData(Reflect.get(a, k), Reflect.get(b, k)),
    )
  );
}

/** @param {unknown} input */
export function reviewPairUpgrade(input) {
  if (
    typeof input !== "object" ||
    input === null ||
    !("preset" in input) ||
    !("version" in input) ||
    !("sources" in input) ||
    input.preset !== "composition" ||
    input.version !== 2 ||
    !Array.isArray(input.sources)
  )
    return null;
  const current = selectedSources(["guestbook", "showcase"]);
  if (
    current.length !== 2 ||
    current.some(
      (s, i) =>
        s.repository !== contracts[i][0] ||
        s.manifestDigest !== contracts[i][1],
    )
  )
    return null;
  const prior = pairs.find((pair) =>
    sameData(
      input.sources,
      current.map((s, i) => ({ ...s, commit: pair[i] })),
    ),
  );
  if (!prior || prior.every((sha, i) => sha === current[i].commit)) return null;
  const candidate = validateSpec({ ...input, sources: current });
  // Only pins may change. Reject unknown fields and any lossy conversion.
  if (!sameData(input, { ...candidate, sources: input.sources })) return null;
  return {
    candidate,
    changes: current.map((s, i) => ({ ...s, from: prior[i] })),
  };
}
