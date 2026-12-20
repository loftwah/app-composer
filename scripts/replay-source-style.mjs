// Recovery only. Reapply a committed style customisation in private storage.
// Never substitute a fork for an approved upstream revision.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const files = {showcase:"src/creator-style.ts", guestbook:"public/brand/navigation.css"};
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const invalid = () => { throw Error("Style replay requires a clean, committed style change on the installed pin. Keep other edits separate."); };

export function replayStyle({directory, git, id, base, head}) {
  const path = files[id];
  const local = git("rev-parse","HEAD").trim();
  if (!path || !/^[a-f0-9]{40}$/.test(local) || head === base ||
      git("merge-base",local,head).trim() !== base ||
      git("diff","--no-ext-diff","--no-textconv","--no-renames","--name-only","-z",base,local,"--") !== path+"\0" ||
      git("status","--porcelain=v1","-z","--untracked-files=all")) invalid();
  const inputs = {};
  for (const [name,revision] of Object.entries({base,local,upstream:head})) {
    const entry = git("ls-tree",revision,"--",path);
    if (!/^100644 blob [0-9a-f]{40}\t/.test(entry)) invalid();
    const text = git("cat-file","blob",revision+":"+path);
    if (text.includes("\0") || text.includes("\ufffd") || Buffer.byteLength(text)>524288) invalid();
    inputs[name] = text;
  }
  const key = {version:1,id,path,base,local,head};
  const folder = "style-"+hash(JSON.stringify(key));
  const output = join(directory,folder);
  try {
    if (!lstatSync(output).isDirectory()) invalid();
    const read = name => {
      const file = join(output,name);
      const info = lstatSync(file);
      if (!info.isFile() || info.nlink !== 1 || info.size > 2097152) invalid();
      return readFileSync(file);
    };
    const summary = JSON.parse(read("review.json"));
    const result = read("result");
    for (const [name,text] of Object.entries(inputs)) if (!read(name).equals(Buffer.from(text))) invalid();
    if (!["conflict","merged"].includes(summary.status) ||
        JSON.stringify(summary) !== JSON.stringify({...key,status:summary.status,sha256:hash(result)})) invalid();
    return {folder,status:summary.status,sha256:summary.sha256};
  } catch (error) {
    if (error.code !== "ENOENT") throw Error("Preserve the existing private style review and inspect it before retrying.");
  }
  const temporary = mkdtempSync(join(directory,".style-"));
  try {
    const save = (name,data) => writeFileSync(join(temporary,name),data,{mode:0o600,flag:"wx"});
    for (const [name,text] of Object.entries(inputs)) save(name,text);
    const merge = spawnSync("git",["merge-file","--stdout","--diff3","-L","Local","-L","Installed","-L","Upstream",
      "local","base","upstream"],{cwd:temporary,maxBuffer:2097152,timeout:5000});
    if (merge.error || merge.signal || merge.status === null || merge.status < 0 || merge.status > 127 || merge.stderr.length)
      throw Error("Could not merge style versions. Keep the original checkout.");
    if (git("rev-parse","HEAD").trim() !== local || git("rev-parse","refs/remotes/origin/main").trim() !== head) invalid();
    const status = merge.status === 0 ? "merged" : "conflict";
    const sha256 = hash(merge.stdout);
    save("result",merge.stdout);
    save("review.json",JSON.stringify({...key,status,sha256},null,2)+"\n");
    renameSync(temporary,output);
    return {folder,status,sha256};
  } catch {
    throw Error("Could not save a private style replay. Inspect local storage and repeat the check.");
  } finally {
    rmSync(temporary,{recursive:true,force:true});
  }
}
