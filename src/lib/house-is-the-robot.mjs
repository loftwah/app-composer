export const houseRobot = {
  name: "Project Cass",
  title: "The House Is the Robot",
  description:
    "Why we stopped dreaming of a bipedal butler, gave a ceiling rail a personality, and let three hours of arithmetic break our design before spending a single dollar.",
  path: "/articles/house-is-the-robot",
  cover: "/articles/house-is-the-robot/cover.jpg",
  film: "/media-studio/watch/house-robot-master-840cc974.mp4",
  vertical: "/media-studio/watch/house-robot-vertical-67b917ff.mp4",
  published: "2026-12-25",
};

export const cassIdentity = {
  dials: [
    { key: "honesty", label: "Honesty", value: 0.95 },
    { key: "pushback", label: "Pushback", value: 0.85 },
    { key: "humour", label: "Humour", value: 0.75 },
    { key: "patience", label: "Patience", value: 0.8 },
    { key: "ego", label: "Ego", value: 0.25 },
    { key: "attention", label: "Attention need", value: 0.15 },
  ],
  modes: [
    {
      id: "workshop",
      label: "Workshop",
      text: "Sharp, collaborative, proactive. Debates designs and spots flaws early.",
    },
    {
      id: "hangout",
      label: "Hangout",
      text: "Low-key, plays good music, chimes in only when it adds something.",
    },
    {
      id: "focus",
      label: "Focus",
      text: "Protects your concentration. Holds non-urgent thoughts for later.",
    },
    {
      id: "watchdog",
      label: "Watchdog",
      text: "Zero jokes. Crisp, factual, alert.",
    },
    {
      id: "maintenance",
      label: "Maintenance",
      text: "Mildly grumpy about whatever sensor, battery, or script needs attention.",
    },
  ],
  signature: [
    "Alright, hear me out.",
    "Yeah, nah, that's overcooked.",
    "We can do that, or we can do it properly.",
    "Give me a second, thinking.",
  ],
  banned: [
    "As an AI",
    "Certainly!",
    "Great question!",
    "I'd be happy to help with that",
    "Let's dive in",
    "In conclusion",
  ],
};

export const cassLab = {
  reach: {
    carriageZ: 2.55,
    railY: 0.4,
    railX: [0, 3],
    counterZ: 0.92,
    counterY: [0, 0.65],
    floorZ: 0.05,
    floorY: [0, 0.8],
    armReach: 0.626,
    halfWidth: 0.4,
    counterMinDrop: 1.148,
    floorMinDrop: 2.018,
  },
  rail: {
    E: 69e9,
    dynamicFactor: 2.5,
    yieldStress: 145e6,
    capMm: 1.5,
    profiles: {
      "4040": { label: "40×40", I: 8.3e-8, massPerM: 1.608, depth: 0.04 },
      "8080": { label: "80×80", I: 100.6e-8, massPerM: 3.9, depth: 0.08 },
    },
  },
  power: {
    rho: 0.0175,
    power: 600,
    maxDropPct: 3,
    voltages: [24, 48],
    gauges: [2.5, 4.0],
  },
  mujoco: {
    rawPdMm: 46.81,
    compensatedMm: 0.28,
    worst1p2CompensatedMm: 0.56,
    worst2p0CompensatedMm: 0.71,
    m1p2FloorReachable: false,
    m2p0FloorReachable: true,
  },
  mast: {
    limitMm: 2.0,
    loads: [
      { id: "so101_05", label: "SO-101 + 0.5 kg at 0.45 m" },
      { id: "piper_10", label: "PiPER + 1.0 kg at 0.65 m" },
      { id: "piper_15", label: "PiPER + 1.5 kg at 0.626 m" },
    ],
    configs: [
      { id: "A", label: "40×40 mast + 40×40 rail · 0.6 m mounts" },
      { id: "B", label: "40×40 mast + 40×40 rail · 1.2 m mounts" },
      { id: "C", label: "80×80 mast + 40×40 rail · 0.6 m mounts" },
      { id: "D", label: "Twin 40×40 mast + 40×40 rail · 0.6 m mounts" },
      { id: "E", label: "80×80 mast + 80×80 rail · 1.2 m mounts" },
      { id: "F", label: "80×80 mast + twin 40×40 rails · 0.6 m mounts" },
      { id: "G", label: "80×80 mast + twin 80×80 rails · 1.2 m mounts" },
      { id: "H", label: "80×80 mast + twin 40×40 rails · 1.2 m mounts" },
    ],
    values: {
      so101_05: { A: 0.96, B: 1.18, C: 0.28, D: 0.22, E: 0.1, F: 0.22, G: 0.11, H: 1.34 },
      piper_10: { A: 4.77, B: 5.7, C: 1.25, D: 0.96, E: 0.47, F: 1.0, G: 0.52, H: 5.83 },
      piper_15: { A: 5.87, B: 7.04, C: 1.56, D: 1.21, E: 0.58, F: 1.25, G: 0.64, H: 7.28 },
    },
  },
};
