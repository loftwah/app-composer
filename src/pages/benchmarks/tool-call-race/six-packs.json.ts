import receipt from "../../../../benchmarks/code-mode/six-pack-pilot.json?raw";

export const GET = () =>
  new Response(receipt, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
