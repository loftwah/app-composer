import json
from pathlib import Path
import run
import sys

run.PROTOCOL = json.loads(Path(__file__).with_suffix(".json").read_text())
run.treatment_file = lambda name: Path(name).suffix.lower() in run.PROSE or Path(name).name.lower() in run.DIRECTIVES

original = ".agents/skills/promote-this-release/scripts/compare-periods.mjs"
target = "benchmarks/meta-ads/compare-periods.mjs"
archive, git = run.archive, run.git


def prepare_source(repo, base, dest):
    archive(repo, base, dest)
    (dest / original).rename(dest / target)


def source_paths(repo, *args):
    data = git(repo, *args)
    return data.replace(original.encode(), target.encode()) if "--name-only" in args else data


run.archive, run.git = prepare_source, source_paths

if __name__ == "__main__":
    if sys.argv[1:2] in (["prepare"], ["launch"]):
        run.main()
    else:
        import score
        score.main()
