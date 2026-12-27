export const prerender = false;
export const GET = ({
  redirect,
}: {
  redirect: (path: string, status: 301) => Response;
}) => redirect("/", 301);
