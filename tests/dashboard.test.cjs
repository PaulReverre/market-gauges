// Run with node --test tests/dashboard.test.cjs, optionally setting GAUGE_DATA
// to a directory with a rebuilt pair of JSON files.
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const assert = require("node:assert/strict");
const {test} = require("node:test");

function setup() {
  const root = path.resolve(__dirname, "..");
  const dir = process.env.GAUGE_DATA || path.join(root, "data");
  const read = f => fs.readFileSync(f, "utf8");
  const source = f => read(path.join(root, "dashboard", f));
  const selectors = new Map();
  function element(key) {
    if (!selectors.has(key)) selectors.set(key, {
      style:{}, dataset:{}, append(){}, focus(){}, scrollIntoView(){},
      querySelector: element, querySelectorAll: () => [], innerHTML:""
    });
    return selectors.get(key);
  }
  const document = {querySelector: element, querySelectorAll: () => [], addEventListener(){},
                    createElement: () => element(Symbol())};
  const ctx = vm.createContext({document, window:{}, addEventListener(){}, setInterval(){},
    data: JSON.parse(read(path.join(dir, "signals.json"))),
    historyData: JSON.parse(read(path.join(dir, "signals_history.json")))});
  const run = code => vm.runInContext(code,ctx);
  run(source("reference.js"));
  run(source("decisions.js"));
  const script = source("index.html").split("<script>").at(-1).split("</script>")[0];
  run(script.replace(/load\(false\);\s*$/, "D=data; H=historyData; renderMeta(); renderTiles();"));
  return {element,run,data:ctx.data};
}

test("threshold labels do not round across boundaries", () => {
  const {run} = setup();
  assert.equal(run("scoreText(10.01)"), ">10");
  assert.equal(run("scoreText(89.99)"), "<90");
  assert.equal(run("scoreText(10)"), "10.0");
});

test("render both indexes, sampling methods, staging and fundamentals", async () => {
  const {run,element,data} = setup();
  assert.match(element("#tiles").innerHTML, /next close|index days · signal close/);
  for (const k of ["spx","ai"]) {
    await run(`view="${k}"; renderDetail()`);
    const detail = element("#detail").innerHTML;
    assert.ok(detail.includes("40-week trend"));
    assert.doesNotMatch(detail,/undefined|NaN/);
    const g = data.gauges[k];
    if (g.decision) assert.match(detail, /Forward test/);
    for (const m of g.decision ? ["first","cross","full","days"] : ["first","signal","days"]) {
      for (const h of ["1m","3m","6m","12m"]) {
        const html=run(`mode="${m}"; horizon="${h}"; firstEntryTable(D.gauges[view])`);
        assert.match(html, /Any day/);
        assert.ok(html.includes(`data-mode="${m}" aria-pressed="true"`));
        assert.ok(html.includes(`data-horizon="${h}" aria-pressed="true"`));
        assert.doesNotMatch(html, /undefined|NaN/);
      }
    }
    if (detail.includes('id="amount"')) {
      const input=element("#amount");
      input.valueAsNumber=25000; input.oninput();
      assert.match(element("#example").innerHTML, /\$25,000/);
      input.valueAsNumber=-1; input.oninput();
      assert.match(element("#example").textContent, /Enter an amount/);
    }
    await run("openInd=D.gauges[view].indicators[0].id;renderDetail();");
    assert.match(element("#detail").innerHTML,/indchart/);
    run("openInd=null");
  }
  if (data.fundamentals) {
    await run('view="fund"; renderDetail()');
    assert.match(element("#detail").innerHTML,/Forecast uncertainty/);
    assert.doesNotMatch(element("#detail").innerHTML,/undefined|NaN/);
  }
});

test("older neutral readings label all days without inventing ETF entries", () => {
  const {run,element,data}=setup();
  const g=data.gauges.spx;
  delete g.decision;
  g.zone=g.odds.zones.find(z=>z.key==="neutral");
  run("renderTiles()");
  assert.match(element("#tiles").innerHTML,/index days · signal close/);
});

test("weekly context skips the unfinished week on archived data", () => {
  const {run}=setup();
  run(`H.test={dates:[],price:[]};
    for(let i=0;i<40;i++) {
      H.test.dates.push(new Date(Date.UTC(2025,0,3+7*i)).toISOString().slice(0,10));
      H.test.price.push(i===39?200:100);
    }
    H.test.dates.push("2025-10-06");
    H.test.price.push(250);`);
  const t=run('archivedTrend({id:"test",as_of:"2025-10-06"})');
  assert.equal(t.date,"2025-10-03");
  assert.ok(Math.abs(t.distance-100*(200/102.5-1))<1e-6);
});
