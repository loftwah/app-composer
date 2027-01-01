// Copy this route together with the original guide recovered from WordPress.
import guide from "../../lib/weekender-fictional-guide.txt?raw";

export function GET() {
  return new Response(guide, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
