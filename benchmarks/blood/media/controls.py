import json,sys,copy
from decision import measurements
for filename in sys.argv[1:]:
 d=json.load(open(filename));print(filename)
 for name,r in measurements(d).items():print(name,*r.values())
 for mutation in ('missing','wrong','samples','fixture','rss'):
  w=copy.deepcopy(d)
  if mutation=='missing':del w['cases']['rg-empty']
  if mutation=='wrong':w['cases']['jq-malformed']['correct']=False
  if mutation=='samples':w['cases']['bjq-failed']['warm'].pop()
  if mutation=='fixture':w['fixture']['failed']=0
  if mutation=='rss':w['cases']['fd-tree']['warm'][0]['rssBytes']=0
  try:measurements(w)
  except ValueError:continue
  raise Exception(mutation)
 print('5 controls passed')
