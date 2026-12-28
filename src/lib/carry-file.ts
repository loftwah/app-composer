// Keep this wire format in step with Carry / forward's encryptTransfer.
// Only the offline client can authenticate the envelope or inspect its contents.
export const transferLimit = 134000;
export function carryFile(raw: unknown) {
  if (typeof raw !== "string" || raw.length > transferLimit) return null;
  try {
    const { slot, revision, salt, iv, ciphertext } = JSON.parse(raw);
    const binary = (value: unknown, min: number, max = min) => {
      if (typeof value !== "string" || value.length > Math.ceil(max / 3) * 4)
        return false;
      const bytes = atob(value);
      return (
        bytes.length >= min && bytes.length <= max && btoa(bytes) === value
      );
    };
    if (
      typeof slot !== "string" ||
      !/^[a-f0-9]{32}$/.test(slot) ||
      !Number.isInteger(revision) ||
      revision < 1 ||
      revision > 2147483647 ||
      !binary(salt, 16) ||
      !binary(iv, 12) ||
      !binary(ciphertext, 17, 100000)
    )
      return null;
    const header = {
      version: 2,
      synthetic: true,
      format: "yaml-json-subset",
      cipher: "AES-256-GCM",
      kdf: "PBKDF2-SHA256",
      iterations: 600000,
      slot,
      revision,
      salt,
      iv,
      ciphertext,
    };
    return raw === JSON.stringify(header)
      ? { slot: slot as string, revision: revision as number }
      : null;
  } catch {
    return null;
  }
}
