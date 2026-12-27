import test from "node:test";
import assert from "node:assert/strict";
import {contentPattern,contentPatternSample} from "../lib/content-model/patterns.mjs";
import {isProgramme,programmeFile,readProgramme} from "../src/lib/programme-transfer.mjs";

test("the programme file keeps the gig and order without the hidden link or model",()=>{
  const input=contentPatternSample("programmes");
  input.ticketed=false;
  input.sets.reverse();
  const saved=programmeFile(input);
  assert.equal(saved.format,"composer-programme/v1");
  assert(!Object.hasOwn(saved.values,"tickets"));
  assert(input.tickets);
  const next=readProgramme(JSON.stringify(saved));
  assert.deepEqual(next.sets,input.sets);
  assert.deepEqual(programmeFile(next),saved);
  assert(isProgramme(contentPattern("programmes")));
  assert(!isProgramme({...contentPattern("programmes"),label:"Changed"}));
});

test("unknown formats, incomplete data and new fields cannot silently replace a programme",()=>{
  const saved=programmeFile(contentPatternSample("programmes"));
  for(const bad of [{},null,{...saved,format:"composer-programme/v2"},{...saved,private:"notes"},
    {...saved,values:{...saved.values,sets:[]}}, {...saved,values:{...saved.values,gig_date:"2029-02-29"}}])
    assert.throws(()=>readProgramme(JSON.stringify(bad)));
  assert.throws(()=>readProgramme(" ".repeat(131073)+JSON.stringify(saved)));
  assert.throws(()=>readProgramme("{"));
});
