import test from "node:test";
import assert from "node:assert/strict";
import {searchable,searchChoices} from "../public/assets/choice-search.js";

test("only long, enabled, single-choice dropdowns use search",()=>{
  const select={options:Array(8),multiple:false,size:0,matches:()=>false};
  assert.ok(searchable(select));
  for(const change of [{options:Array(7)},{multiple:true},{size:4},{matches:()=>true}])
    assert.ok(!searchable({...select,...change}));
});
test("rank prefixes first, preserve source values, and support accents and multiple terms",()=>{
  const items=["South Sudan","Sudan","Côte d’Ivoire","Speech dataset collection","日本語"].map((label,value)=>({label,value}));
  assert.deepEqual(searchChoices(items,"sud"),[items[1],items[0]]);
  assert.deepEqual(searchChoices(items,"  cote  IVOIRE "),[items[2]]);
  assert.equal(searchChoices(items,"collect SPEECH")[0].value,3);
  assert.deepEqual(searchChoices(items,"日本"),[items[4]]);
  assert.deepEqual(searchChoices(items,"xyz"),[]);
  assert.deepEqual(searchChoices(items,""),items);
});
