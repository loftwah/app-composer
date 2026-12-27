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

test("chat messages survive newlines and punctuation and reject truncated or padded quizzes", async () => {
  const { quizMessage, readQuizMessage } = await import("../src/lib/this-or-that.ts");
  for (const count of [5, 9, 11]) {
    const rows = Array.from({length: count}, (_, i) => [`Trip ${i} 🌊`, "A | B", "<b>coffee</b>"]);
    const message = quizMessage(rows, "https://example.org");
    assert.deepEqual(readQuizMessage(message.replaceAll("\n", "\r\n")), rows);
    assert.deepEqual(readQuizMessage(message.slice(message.indexOf("\n"))), rows);
    assert.equal(readQuizMessage(message.replace("A | B", "<b>coffee</b>")), null);
    assert.equal(readQuizMessage(message.replace("A | B", "a".repeat(80))), null);
    assert.equal(readQuizMessage(message + "\nB. Injected"), null);
    assert.equal(readQuizMessage(message.split("\n").slice(0, -4).join("\n")), null);
  }
});
