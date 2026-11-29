import assert from "node:assert/strict";
import test from "node:test";
import {minimumContracts,rankPolicies,targetURL} from "../docs/lib/fridayservice-target.js";

test("Friday minimums round exact percentages up, with safe count boundaries",()=>{
  const total=65536;
  for(let n=0;n<=total;n++){
    assert.equal(minimumContracts(String(n),"count",total),n);
    assert.equal(minimumContracts(String(n*100/total),"percent",total),n);
  }
  assert.equal(minimumContracts("99.999999999999999999","percent",total),total);
  assert.equal(minimumContracts("50.000000000000000001","percent",total),32769);
  assert.equal(minimumContracts(".0000001","percent",total),1);
  for(const value of ["-1","65537","1.5","1e2","","NaN"])assert.equal(minimumContracts(value,"count",total),null);
  for(const value of ["-2","100.00000000000000000001","1e2",""])assert.equal(minimumContracts(value,"percent",total),null);
});
test("Friday target eligibility includes exact ties and never invents a winning dispatcher",()=>{
  const rows=[{id:"a",netCredits:7,fridayTotal:1},{id:"b",netCredits:4,fridayTotal:3},{id:"c",netCredits:4,fridayTotal:4}];
  assert.deepEqual(rankPolicies(rows,0).leaders,[rows[0]]);
  assert.deepEqual(rankPolicies(rows,3).leaders,[rows[2],rows[1]]);
  assert.deepEqual(rankPolicies(rows,4).qualifying,[rows[2]]);
  assert.deepEqual(rankPolicies(rows,5).leaders,[]);
  const link=new URL(targetURL("https://arhaan2.github.io/evalsim-dispatch/fridayservice.html?source=1#card=private",42));
  assert.equal(link.search,"?minFriday=42");assert.equal(link.hash,"#challenge");
});
