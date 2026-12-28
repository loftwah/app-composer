import type { APIRoute } from "astro";
import mark from "../../miniapps/questions/public/mark.svg?raw";
import model from "../../miniapps/questions/public/model.mjs?raw";
import app from "../../miniapps/questions/public/questions.mjs?raw";
import css from "../../miniapps/questions/public/style.css?raw";
const assets = new Map([
  ["mark.svg", [mark, "image/svg+xml"]],
  ["style.css", [css, "text/css"]],
  ["model.mjs", [model, "text/javascript"]],
  ["questions.mjs", [app, "text/javascript"]],
]);
export const GET: APIRoute = ({ params }) => {
  const asset = assets.get(params.asset ?? "");
  if (!asset) return new Response(null, { status: 404 });
  return new Response(asset[0], {
    headers: {
      "Content-Type": asset[1] + "; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
    },
  });
};
