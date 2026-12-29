import { synth } from "../../public/sp16/library.js";
import { writeFileSync } from "node:fs";
const bank = [];
const ctx = {
  sampleRate: 48000,
  createBuffer(_, length) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  },
};
for (const kit of [0, 1])
  for (let i = 0; i < 16; i++) {
    const a = synth(ctx, `sp${kit}-${i}`).getChannelData(0);
    bank.push(
      Buffer.from(Uint32Array.of(a.length).buffer),
      Buffer.from(a.buffer),
    );
  }
writeFileSync(process.argv[2], Buffer.concat(bank));
