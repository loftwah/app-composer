import assert from "node:assert/strict";
import test from "node:test";
import {parseQuestionList} from "../src/lib/this-or-that.ts";
import {thisOrThatPacks} from "../src/lib/share-experiences.ts";
test("mixed pair and spreadsheet rows retain order",()=>{
  assert.deepEqual(parseQuestionList("Tea | Coffee\r\n\nTime?\tDay\tNight").rows,[
    ["Which would you pick?","Tea","Coffee"],["Time?","Day","Night"]
  ]);
});
test("reject the entire import before losing or truncating text",()=>{
  for(const invalid of ["","A | a","One | | Two","A | B | C | D","a".repeat(46)+"|b","a|b\n".repeat(12)]){
    assert(parseQuestionList(invalid).error);
  }
});
test("every starter fits the editable fields",()=>{
  for(const {questions} of Object.values(thisOrThatPacks)){
    assert.deepEqual(parseQuestionList(questions.map(row=>row.join("\t")).join("\n")).rows,questions);
  }
});
