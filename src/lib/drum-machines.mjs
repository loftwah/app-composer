export const drums = {
  path: "/articles/drum-machines",
  title: "One beat, two drum machines",
  description: "Hear four bars at 92 BPM on the Loft MP-16 in Spawn and the Loftwah FM SP-16 in Spin. Then play the beat yourself.",
  cover: "/drum-machines/cover.jpg",
  published: "2026-12-27",
  keywords: "loftwah mp16 mp 16 sp16 sp 16 finger drumming drum machine sampler pads keyboards beats shiit fungi dusty 12 spare change",
};

export const machines = [
  {
    id: "mp16", name: "Loft MP-16", host: "Spawn", project: "loft-mp-16",
    play: "https://www.spawn.co/@loftwah/loft-mp-16",
    kit: "Dusty 12", skin: "Studio", keys: ["Z", "C", "A", "D", "V"],
    detail: "Watch the amber lights on the grey pads. The second pad on the bottom row is another kick. The snare sits one pad further over.",
  },
  {
    id: "sp16", name: "Loftwah FM SP-16", host: "Spin", project: "spin",
    play: "https://spin.loftwah.com/?sp16=1&skin=shiit&groove=0",
    kit: "Spare Change", skin: "SHIIT", keys: ["Z", "X", "C", "V", "S"],
    detail: "The bottom row of the mushroom artwork holds the kick, snare and both hats. Watch the mint flashes climb a row for the rim in the fill.",
  },
].map(machine => ({
  ...machine,
  href: drums.path + "#" + machine.id,
  image: "/drum-machines/" + machine.id + ".jpg",
  film: "/drum-machines/" + machine.id + ".mp4",
  captions: "/drum-machines/" + machine.id + ".vtt",
}));
