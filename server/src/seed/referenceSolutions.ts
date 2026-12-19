/**
 * Reference solutions for our own S02 items and their variants. Used by tests and by the end-to-end
 * script to prove every task can be solved. Never served to learners.
 */
export const REFERENCE_SOLUTIONS: Record<string, string> = {
  sumEven: 'function sumEven(nums){ return nums.filter(n=>n%2===0).reduce((a,b)=>a+b,0); }',
  sumOdd: 'function sumOdd(nums){ return nums.filter(n=>Math.abs(n)%2===1).reduce((a,b)=>a+b,0); }',
  sumThrees: 'function sumThrees(nums){ return nums.filter(n=>n%3===0).reduce((a,b)=>a+b,0); }',
  groupBy: 'function groupBy(items,key){ const o={}; for(const i of items){ (o[i[key]] ||= []).push(i);} return o; }',
  countBy: 'function countBy(items,key){ const o={}; for(const i of items){ o[i[key]] = (o[i[key]]||0)+1;} return o; }',
  flatten: 'function flatten(l){ return l.reduce((a,x)=>a.concat(Array.isArray(x)?flatten(x):[x]),[]); }',
  sumNested: 'function sumNested(l){ return l.reduce((a,x)=>a+(Array.isArray(x)?sumNested(x):x),0); }',
  fetchTotals: 'async function fetchTotals(ids){ const r = await Promise.all(ids.map((id)=>getPrice(id).catch(()=>0))); return r.reduce((a,b)=>a+b,0); }',
  retry: 'async function retry(task,tries){ let ms=100,last; for(let i=0;i<tries;i++){ try{ return await task(); }catch(e){ last=e; if(i<tries-1){ await wait(ms); ms*=2; } } } throw last; }'
};
