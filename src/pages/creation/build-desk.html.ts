import desk from "../../../examples/build-desk/Build-Desk.html?raw";

export function GET() {
  return new Response(desk, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Build-Desk.html"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
