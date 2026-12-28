import handoff from "../../../../benchmarks/code-mode/handoff-receipt.json";
import editing from "../../../../benchmarks/code-mode/edit-attempt.json";

export const GET = () => Response.json({ handoff, editing });
