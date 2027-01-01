"""Run one fixed BLOOD-01 operation. No user-controlled paths or queries."""
import hashlib, json, os, resource, subprocess, sys, time
from pathlib import Path
root = Path('/workspace/finish50-2395')
assert Path.cwd() == root
scenario = sys.argv[1]
assert scenario in ['analyse','missing','timeout','cancel']
binary = root.parent / 'finish50-2394/bin/bjq'
path = root / 'jobs.ndjson'
if not path.exists():
    with path.open('x') as out:
        for j in range(32768):
            row = dict(id=f'job-{j:05}', status='ok' if j % 37 else 'failed', project='Café 東京')
            print(json.dumps(row, ensure_ascii=False, separators=(',',':')),file=out)
digest = lambda b: hashlib.sha256(b).hexdigest()
assert digest(path.read_bytes()) == '0aa15c6991b966a6c9e320118bb5bc69511d4d27e6d5e8dc6dd071a2975d0f82'
info={'executable':digest(binary.read_bytes()),'arch':os.uname().machine}
start=time.perf_counter()
try:
    tool = root/'absent-bjq' if scenario=='missing' else binary
    command = [tool,'-r','select(.status=="failed")|.id']
    if scenario=='analyse': command.append(path)
    with subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as child:
        if scenario in ['cancel','timeout']:
            if scenario=='cancel':
                child.terminate()
                info.update(state='cancelled')
            else:
                try:
                    child.wait(timeout=.05)
                    raise ValueError('Expected deadline')
                except subprocess.TimeoutExpired:
                    child.kill()
                    info.update(state='timeout')
            child.wait(timeout=2)
            assert child.returncode < 0
        else:
            try:
                data,_=child.communicate(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                raise
            assert child.returncode==0
            expected=''.join(f'job-{i:05}\n' for i in range(0,32768,37)).encode()
            assert data==expected
            info.update(state='complete',count=len(data.splitlines()),digest=digest(data))
except FileNotFoundError:
    if scenario!='missing':raise
    info.update(state='missing')
info.update(ms=round((time.perf_counter()-start)*1000,3),rssKiB=resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)
print(json.dumps(info))
