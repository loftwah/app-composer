import json
from pathlib import Path
import run

run.PROTOCOL = json.loads(Path(__file__).with_suffix(".json").read_text())
run.treatment_file = lambda name: Path(name).suffix.lower() in run.PROSE or Path(name).name.lower() in run.DIRECTIVES

if __name__ == "__main__":
    run.main()
