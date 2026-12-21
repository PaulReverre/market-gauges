"use strict";
let mode = "first", horizon = "3m", amount = 10000;
const modes = {signal:"Signal close",first:"First entry",cross:"Every crossing",days:"All days",full:"Full coverage"};
const dec = n => n == null ? "N/A" : n.toFixed(1) + "%";
const fmt = n => n == null ? "N/A" : sgn(n,2);
const usd = n => n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
const shortDate = d => fdate(d,{month:"short",day:"numeric",year:"2-digit"});
const scoreText = n => {
  const rounded = Number(n.toFixed(1));
  if ([10,25,75,90].includes(rounded) && rounded !== n) return (n < rounded ? "<" : ">") + rounded;
  return rounded.toFixed(1);
};

// Old exports have exact daily episode starts but only weekly older chart points.
// Do not infer daily crossings or next-close prices from thinned history.
function archivedTrend(g) {
  const h=H?.[g.id];
  if(!h || h.dates.at(-1)!==g.as_of) return null;
  const closes=new Map();
  for(let i=Math.max(0,h.dates.length-300);i<h.dates.length;i++){
    const day=new Date(h.dates[i]+"T00:00:00Z");
    day.setUTCDate(day.getUTCDate()+5-day.getUTCDay());
    const friday=day.toISOString().slice(0,10);
    if(friday<=g.as_of && Number.isFinite(h.price[i])) closes.set(friday,h.price[i]);
  }
  const last=[...closes].slice(-40);
  if(last.length!==40 || Date.parse(last[39][0])-Date.parse(last[0][0])!==39*7*86400000) return null;
  const average=last.reduce((sum,[,price])=>sum+price,0)/40;
  return {date:last[39][0],distance:100*(last[39][1]/average-1)};
}

function legacyStudy(g) {
  const first = {};
  for (const [key, rows] of Object.entries(g.episodes)) {
    first[key] = {};
    for (const h of HZ) {
      const vals = rows.map(r => r[h]).filter(Number.isFinite).sort((a,b)=>a-b);
      const n = vals.length;
      if (!n) continue;
      const lows = h === "6m" ? rows.filter(r=>r[h]!=null && r.worst!=null).map(r=>r.worst).sort((a,b)=>a-b) : [];
      const median = xs => (xs[Math.floor(xs.length/2)]+xs[Math.ceil(xs.length/2)-1])/2;
      first[key][h] = {n,mean:vals.reduce((a,b)=>a+b,0)/n,median:median(vals),hit:100*vals.filter(v=>v>0).length/n,
        ...(lows.length===n ? {low:median(lows),worst:lows[0],down10:lows.filter(x=>x<=-10).length,down20:lows.filter(x=>x<=-20).length}: {})};
    }
  }
  const ref=executionStudy[g.id];
  const ctx=ref.context_as_of===g.as_of?ref.context:{trend:archivedTrend(g)};
  // Use the dated study only for the two thresholds actually tested.
  const days=Object.fromEntries(g.odds.zones.map(z=>[z.key,z.h]));
  return {legacy:true,reference:ref,modes:{first:ref.first,signal:first,days},base:{all:ref.all},stage:ref.stage,context:ctx};
}

function studyFor(g) {
  return g.decision || legacyStudy(g);
}

function actionLabel(z) {
  return z.key==="buy" ? "Review entry" : z.key==="caution" ? "Review exposure" : "No alert zone";
}

function creditComparison(d) {
  if(!d.credit_split) return "";
  const result = s => s ? `${fmt(s.mean)} mean, ${fmt(s.worst)} worst low (${s.n} entries)` : "No completed entries";
  return `<p><b>Credit at the first extreme-fear reading</b><br>
    Elevated stress · ${result(d.credit_split.high)}<br>
    Below trigger · ${result(d.credit_split.normal)}</p>
    <p>These are 63-session index returns from the next close. This split lags credit observations by three calendar days and excludes unknowns. Today’s credit tile shows the latest dated reading. The split is exploratory.</p>`;
}

function decisionSummary(g) {
  const d=studyFor(g), c=d.context, a=c.trend, b=c.credit, y=c.curve;
  const fallback=g.indicators.find(i=>i.id==="ma200"||i.id==="sox_ma200");
  const prior=D.gauges.spx.checks?.find(x=>x.id==="credit");
  const current = d.modes.first[g.zone.key]?.["6m"];
  const guide = g.zone.key==="buy" ? "Compare immediate and staged entries. Fear can persist while prices fall."
    : g.zone.key==="caution" ? "Check position sizes and concentration. Complacency alone is a weak exit signal."
    : "The score is between the two extreme zones. Review the trend and the range of historical outcomes.";
  const cell=(title,value,desc)=>`<div><span>${title}</span><b>${value}</b><small>${desc}</small></div>`;
  const dateLabel=r=>r?`${r.stale?"Stale · ":""}${shortDate(r.date)}`:"Awaiting data";
  return `<section class="decision" aria-label="Market context">
    <div class="context-grid">
    ${cell(!a&&d.legacy?"200-day trend":"40-week trend",a?fmt(a.distance):d.legacy?fmt(fallback?.value):"N/A",a ? `${a.distance>=0?"Above":"Below"} average · ${shortDate(a.date)}`:d.legacy?"Archived trend":"No complete week")}
    ${cell("Credit stress",(!b&&d.legacy&&prior)?(prior.flag?"Elevated":"Below trigger"):!b||b.stale?"N/A":b.rank>=90?"Elevated":"Below trigger",b?`${sgn(b.change,2," pts")} · ${dateLabel(b)}`:d.legacy&&prior?"Archived credit check":dateLabel(b))}
    ${cell("10Y less 3M",y&&!y.stale?sgn(y.value,2," pts"):"N/A",y&&!y.stale?`${y.value<0?"Inverted":y.value===0?"Flat":"Positive"} · ${shortDate(y.date)}`:dateLabel(y))}
    ${cell("S&P valuation",D.fundamentals?esc(D.fundamentals.zone.label):"N/A",D.fundamentals?`${sgn(D.fundamentals.expected.mid)} a year · 10Y`:"Awaiting data")}
    ${cell("Median 6M low",fmt(current?.low),current?.low!=null?`${current.n} first entries · ${d.legacy?d.reference.asset+" · ":""}next close`:"Awaiting data")}
    </div>
    <p class="guidance">${guide}</p>
    <details class="method"><summary>How to read these measures</summary>${d.legacy&&!a?"<p>This snapshot uses the archived 200-day trend until the next build.</p>":""}
    <p>Trend compares the benchmark’s last completed weekly close with its 40-week average. Credit stress flags a 63-observation widening in the Baa corporate spread in the highest 10% of its history. The Treasury curve is the 10-year yield less the three-month yield. A negative spread indicates an inverted curve. Valuation is a separate ten-year S&amp;P view.</p>
    <p>The median low uses each completed six-month path’s lowest daily close, relative to entry. These measures do not change the dial. The risk figures describe the displayed zone, even if you set different notification thresholds.</p>${creditComparison(d)}</details></section>`;
}

function firstEntryTable(g) {
  const d=studyFor(g);
  if(!d.modes[mode]) mode="first";
  const etf=d.legacy&&mode==="first";
  const dataset=d.modes[mode], base=(d.legacy&&!etf?g.odds.base:d.base[mode==="full"?"full":"all"])?.[horizon];
  const current=dataset[g.zone.key]?.[horizon];
  const label = mode==="days"?"days":mode==="cross"?"crossings":"entries";
  const select = (group,opts,value)=>`<div class="seg" role="group" aria-label="${group==="mode"?"Sampling method":"Holding period"}">${Object.entries(opts).map(([k,v])=>`<button type="button" data-${group}="${k}" aria-pressed="${k===value}">${v}</button>`).join("")}</div>`;
  const row=(z,s)=>`<tr class="${!z?"allrow":z.key===g.zone.key?"now":""}" style="--zc:var(${ZC[z?.key]||"--ink"})">
    <td>${z?`<span class="zl">${sw(z.key)}${esc(z.label)}</span>${z.key===g.zone.key?'<span class="badge">now</span>':""}`:"Any day"}</td>
    ${s?`<td>${s.n.toLocaleString()}</td><td>${fmt(s.mean)}</td><td>${fmt(s.median)}</td><td>${dec(s.hit)}</td><td>${fmt(s.low)}</td><td>${fmt(s.worst)}</td>`:`<td colspan="6" class="muted">No completed observations</td>`}</tr>`;
  const risk=current?.low!=null?`<p class="riskline"><b>${current.down10} of ${current.n}</b> ${label} in the ${esc(g.zone.label.toLowerCase())} zone fell at least 10% below entry. <b>${current.down20}</b> fell at least 20%.${current.n<20?" This is a small sample.":""}</p>`:"";
  const detail={signal:"Index returns from the first close in each episode.",first:"A new episode starts when two visits are more than 21 sessions apart.",cross:"Each move into a zone counts, even within one episode.",days:"Every session in a zone counts. Longer episodes have more influence.",full:`Only first entries with all ranked inputs available count. ${d.full_since?"Coverage starts "+fdate(d.full_since)+".":"No full coverage yet."}`};
  const shifted = (z,title)=>{
    const s=dataset[z]?.["3m"];
    if(!s?.pre) return "";
    const part=p=>p.excess==null?`insufficient data (n=${p.n})`:`${sgn(p.excess,2," pts")} (n=${p.n})`;
    return `<div class="card evc"><h4>${title}</h4>Before 2010 · ${part(s.pre)}<br>Since 2010 · ${part(s.post)}<br>One-sided shift p-value · <b>${s.p==null?"insufficient data":s.p<.001?"&lt;0.001":s.p.toFixed(3)}</b></div>`;
  };
  const shift=horizon==="3m"?shifted("buy","Extreme fear vs any day")+shifted("caution","Complacency vs any day"):"";
  return `<div class="toolbar">${select("mode",Object.fromEntries(Object.keys(d.modes).map(k=>[k,d.legacy&&k==="first"?d.reference.asset+" first entry":modes[k]])),mode)}
    ${select("horizon",Object.fromEntries(HZ.map(h=>[h,h.toUpperCase()])),horizon)}</div>
    <div class="card scroll"><table aria-label="Historical outcomes"><thead><tr><th>Zone</th><th>Completed</th><th>Mean</th><th>Median</th><th>Positive</th><th>Median low</th><th>Worst low</th></tr></thead>
    <tbody>${g.odds.zones.filter(z=>dataset[z.key]).map(z=>row(z,dataset[z.key][horizon])).join("")}${row(null,base)}</tbody></table></div>
    ${risk}<p class="note">${etf?d.reference.asset+" total returns from "+fdate(d.reference.since)+" to "+fdate(d.reference.through):esc(g.benchmark)+" price returns"} over ${HNAME[horizon]} from the ${d.legacy&&!etf?"signal close":"next trading close"}. ${detail[mode]} Lows are measured from entry. Overlapping windows can share the same market move.</p>
    ${d.legacy?'<p class="note">Archived study. The ETF tab covers the two extreme zones. Signal close and All days show the original index history. The next daily build adds index crossings and full input coverage.</p>':""}
    ${shift?`<details class="method"><summary>How stable were these 3-month results?</summary><div class="ev">${shift}</div><p>Each number compares the mean with all eligible days in its own period. The test shifts the event dates across the entire return history. It looks for higher returns after fear and lower returns after complacency. Results are exploratory and unadjusted for previous model selection.</p></details>`:""}`;
}

function capitalExample(s) {
  const calc = p => usd(amount*(1+p/100));
  return `At the historical median, ${usd(amount)} finished at <b>${calc(s.immediate.median)}</b> with immediate entry and <b>${calc(s.staged.median)}</b> with staged entry.`;
}

function stagePanel(g) {
  const s=studyFor(g).stage;
  if(!s) return '<p class="note">No matched ETF and cash history available for this build.</p>';
  const line=(name,r)=>`<tr><td>${name}</td><td>${fmt(r.mean)}</td><td>${fmt(r.median)}</td><td>${dec(r.hit)}</td><td>${fmt(r.low)}</td><td>${fmt(r.worst)}</td></tr>`;
  return `<div class="bh"><span class="sub">${esc(s.asset)} · ${s.staged.n} first fear entries · ${fdate(s.since)} to ${fdate(s.last)}</span></div>
    <div class="card scroll"><table aria-label="Entry strategies"><thead><tr><th>Timing</th><th>Mean</th><th>Median</th><th>Positive</th><th>Median low</th><th>Worst low</th></tr></thead>
    <tbody>${line("All at next close",s.immediate)}${line("Three equal purchases",s.staged)}</tbody></table></div>
    <div class="money"><label>Example amount (USD) <input type="number" id="amount" value="${amount}" min="1" max="100000000" step="any" inputmode="decimal"></label><span id="example" aria-live="polite">${capitalExample(s)}</span></div>
    <p class="note">Staging beat immediate entry ${s.wins} of ${s.staged.n} times. One third is invested at the next close and the rest 10 and 20 sessions later. Both exit 63 sessions after the first purchase. Adjusted ETF returns include distributions. Cash earns the effective federal funds rate lagged two sessions. Taxes, fees and currency changes are excluded.${g.id==="ai"?" SOXX is a proxy for SOX.":""}</p>`;
}

function trialPanel(g) {
  const f=g.decision?.forward;
  if(!f) return "";
  const score=f.n?Object.entries(f.rmse).map(([k,v])=>`${({gauge:"Gauge",vix:"VIX only",trend:"Gauge plus trend"})[k]} · ${v.toFixed(2)} pts`).join(" &nbsp; | &nbsp; "):"Waiting for completed 13-week outcomes.";
  const risk=Object.entries(f.risk||{}).map(([side,r])=>{
    const label=side==="below"?"Fear":"Exposure review";
    const metric=k=>`${k}% decline · ${r[k].actual} of ${r.n} observed vs ${dec(r[k].expected)} expected`;
    return `<p><b>${label}</b> · ${r.n} completed of ${r.logged} new episodes${r.n?"<br>"+metric(10)+"<br>"+metric(20):""}</p>`;
  }).join("");
  return `<details class="fold" data-fold="trial"><summary>Forward test <span class="sub">${f.n} completed of ${f.logged} weekly forecasts</span></summary>
    <div class="inner"><b>${score}</b><p class="note">Friday forecasts compare the gauge with VIX alone${g.id==="ai"?" and with the gauge plus the 40-week trend":""}. Each is saved before entry at the following week’s close. Lower root mean squared error is better. This test never changes the score or triggers an alert. Weekly outcomes overlap.</p>
    <h4>Losses after new alerts</h4>${risk}
    <p class="note">Each first alert freezes the historical loss frequencies at its threshold. After 63 sessions the test checks how often the benchmark closed at least 10% or 20% below its next-close entry. Only completed episodes count toward both comparisons.</p></div></details>`;
}

function bindStudy(g) {
  const el=$("#study");
  if(!el) return;
  function refresh() {
    el.innerHTML=firstEntryTable(g);
    el.querySelectorAll("[data-mode],[data-horizon]").forEach(b=>b.onclick=()=>{
      if(b.dataset.mode) mode=b.dataset.mode;
      if(b.dataset.horizon) horizon=b.dataset.horizon;
      const selector=b.dataset.mode?`[data-mode="${mode}"]`:`[data-horizon="${horizon}"]`;
      refresh();
      el.querySelector(selector).focus({preventScroll:true});
    });
  }
  refresh();
  const input=$("#amount");
  if(input) input.oninput=()=>{
    const n=input.valueAsNumber;
    if(!Number.isFinite(n)||n<1||n>100000000) {$("#example").textContent="Enter an amount between $1 and $100,000,000.";return;}
    amount=n;$("#example").innerHTML=capitalExample(studyFor(g).stage);
  };
}

// Compact offline view when the chart library cannot load.
function offlineCharts(g) {
  function line(el, labels, values, title, color) {
    if (!el || !labels || !values) return;
    const points=values.map((v,i)=>[i,v]).filter(([,v])=>Number.isFinite(v));
    if(points.length<2) return;
    const nums=points.map(p=>p[1]), lo=Math.min(...nums), hi=Math.max(...nums);
    const x=i=>60+720*i/Math.max(values.length-1,1), y=v=>135-108*(v-lo)/(hi-lo||1);
    const strip=document.createElement("div");
    const label=v=>v.toLocaleString("en-US",{maximumFractionDigits:2});
    const path=points.map(([i,v])=>x(i).toFixed(1)+","+y(v).toFixed(1)).join(" ");
    strip.innerHTML='<small>'+esc(title)+' · '+esc(shortDate(labels[points[0][0]]))+' to '+esc(shortDate(labels[points.at(-1)[0]]))+'</small>'+
      '<svg role="img" aria-label="'+esc(title)+'" width="100%" viewBox="0 0 800 150">'+
      [lo,(lo+hi)/2,hi].map(v=>'<text x="54" text-anchor="end" y="'+(y(v)+4)+'" font-size="11" fill="currentColor">'+label(v)+'</text><path d="M60 '+y(v)+' H780" stroke="var(--grid)"/>').join("")+
      '<polyline points="'+path+'" fill="none" stroke="'+color+'" stroke-width="1.8" vector-effect="non-scaling-stroke"/></svg>';
    el.style.height="auto"; el.style.padding="10px 15px"; el.append(strip);
  }
  if(!H) return;
  const fund=view==="fund", h=fund?H.fundamentals?._gauge:H[view];
  if(!h) return;
  const start=fund||!cutoff()?0:Math.max(0,h.dates.findIndex(d=>d>=cutoff()));
  const plot=(vals,title,color)=>line($("#hist"),h.dates.slice(start),vals?.slice(start),title,color);
  plot(h.score,"Score","var(--ink)");
  if(fund) {
    plot(h.estimate,"Estimated annual return (%)","var(--s1)");
    plot(h.realized,"Realized annual return (%)","var(--s2)");
  } else plot(h.price,g.benchmark,"var(--s1)");
  if(openInd) {
    const i=fund?H.fundamentals[openInd]:h;
    line($("#indchart"),i?.dates,fund?i?.value:h.ind[openInd],openInd,"var(--s1)");
  }
  const gpu=D.ai_context?.gpu_spot;
  line($("#gpuchart"),gpu?.dates,gpu?.index,"GPU price index","var(--s1)");
  document.querySelectorAll(".legend").forEach(n=>n.hidden=true);
}
