# Can a four-byte edit disappear?

Run this check before trusting a saved file in [the Oyster recovery trial](https://github.com/loftwah/app-composer/issues/2484). You need Node 24 or later, tar, Docker with the local node:24-bookworm-slim image and a scratch directory. From the repository root run

```sh
scratch=$(mktemp -d)
npm pack @fungi.computer/oyster@0.108.1 --ignore-scripts --pack-destination "$scratch"
node labs/oyster-recovery/check.mjs "$scratch/fungi.computer-oyster-0.108.1.tgz"
```

The runner checks the registry archive against a fixed SHA-512 and checks the local COPY inputs of the packaged Computer Dockerfile. It replaces the daemon launch with a probe and runs the bundled file synchronisation code in an offline container with an empty anonymous volume. Only the packaged code and the probe travel over stdin. The production service and attached folders stay untouched.

On 1 January 2027 Node 24.24.0 reported Linux filesystem type 9123683e (Btrfs). The disk and the SQLite-backed virtual store agreed after ten rapid overwrites with the original modification time, a backdated edit and an edit with the JavaScript clock set back one minute. A committed database change kept the file at 8192 bytes. A new connection to a copy from the store read the updated value. Removing a store entry while the old file was still on disk left both sides empty after reconciliation.

**Wait for the writer to finish.** A save between writes returned the first four bytes. The final eight appeared only after the next check. An empty error list cannot certify a finished export. Keep slow writes unqualified. The trial leaves ext4, writable memory mappings, upstream reconnects, actual attached-folder conflicts and full host recovery open.
