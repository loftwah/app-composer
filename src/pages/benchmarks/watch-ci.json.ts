import native from "../../../benchmarks/watch-ci/native.json";
import academy from "../../../benchmarks/watch-ci/academy.json";
import histories from "../../../benchmarks/watch-ci/observations.json";
import triage from "../../../benchmarks/watch-ci/triage.json";

export const GET = () => Response.json({ academy, histories, triage, native });
