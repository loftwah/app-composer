import body from "../../../../benchmarks/editorial-discretion/fixture.json?raw";

export const GET = () => new Response(body, {headers: {"Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff"}});
