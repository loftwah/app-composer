import { readFile } from "node:fs/promises";
export const prerender = false;
export const GET = async () =>
  new Response(await readFile(process.env.EXIT_DATA + "/mark"), {
    headers: { "Content-Type": "image/png" },
  });
