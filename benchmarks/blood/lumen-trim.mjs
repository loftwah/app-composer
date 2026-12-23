// Test trim at both ends of a string for every BMP code unit.
for (let n = 0; n <= 0xffff; n++) {
  const c = String.fromCharCode(n);
  const space =
    (n >= 9 && n <= 13) ||
    (n >= 0x2000 && n <= 0x200a) ||
    [32, 0xa0, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff].includes(
      n,
    );
  const sample = c + "a" + c;
  if (
    sample.trim() !== (space ? "a" : sample) ||
    sample.trimStart() !== (space ? "a" + c : sample) ||
    sample.trimEnd() !== (space ? c + "a" : sample)
  ) {
    console.log("Mismatch at U+" + n.toString(16).padStart(4, "0"));
    process.exitCode = 1;
  }
}
