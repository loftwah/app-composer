import { defineMiddleware } from "astro:middleware";
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname.includes("/setup/dev-"))
    return new Response(null, { status: 403 });
  const response = await next();
  const result = new Response(response.body, response);
  result.headers.set("x-composer-isolated-lab", process.env.EXIT_LAB!);
  return result;
});
