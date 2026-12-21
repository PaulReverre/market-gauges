import json

import numpy as np
import pandas as pd
import pytest

from signals import alerts, decision as D, model as M, gauges as G


def series(n=1700):
    ix = pd.bdate_range("2005-01-03", periods=n)
    return pd.Series(100 + np.arange(n, dtype=float), index=ix)


def test_bands_are_inclusive_and_disjoint():
    v = np.array([0, 9.99, 10, 10.0001, 25, 75, 89.999, 90, 100])
    masks = [M.zone_mask(v, k, lo, hi) for k, _, lo, hi in M.ZONES]
    assert np.sum(masks, axis=0).tolist() == [1]*len(v)
    assert [M.zone_of(z)["key"] for z in v] == ["buy","buy","buy","fear","neutral","calm","calm","caution","caution"]


def test_returns_enter_later_and_do_not_complete_early():
    p = series(65)
    p.iloc[0] = 500
    p.iloc[1] = 100
    p.iloc[2] = 90
    p.iloc[64] = 120
    row = D.next_entry(p, p.index[0])
    assert row["3m"] == 20 and row["6m"] is None and row["worst"] is None
    assert D.next_entry(p, p.index[-1])["date"] is None
    y, low = D.outcomes(p)["3m"]
    s = D.summarize(y, low)
    assert s["n"] == 1 and s["mean"] == 20 and s["down10"] == 1 and s["worst"] == -10
    assert np.isnan(y[1:]).all()


def test_entry_modes_and_coverage():
    p = series(400)
    s = pd.Series(50., p.index)
    s.iloc[[0,1,22,44,90,395]] = 10
    available = pd.Series(True, p.index)
    available.iloc[:25] = False
    result = D.analyze(s, p, available)
    for mode, n in {"days":5,"first":3,"cross":4,"full":2}.items():
        assert result["modes"][mode]["buy"]["3m"]["n"] == n
    assert result["base"]["all"]["3m"]["n"] == 336
    assert result["base"]["full"]["3m"]["n"] == 311
    assert result["modes"]["first"]["caution"]["3m"] is None
    assert result["stage"] is None


def test_full_shift_distribution_matches_brute_force():
    rng = np.random.default_rng(77)
    y = rng.normal(size=1501)
    mask = rng.random(len(y)) < .05
    for sign in [-1, 1]:
        diffs = np.array([y[np.roll(mask, i)].mean() for i in range(len(y))])
        assert M.shift_p(mask,y,sign) == pytest.approx((sign*diffs >= sign*diffs[0]).mean())
    assert M.shift_p(mask, y*0, 1) == 1
    assert M.grade({"p":.001,"h":{"3m":{"pre":None,"post":2,"excess":2}}},"above") == "weak"


def test_staging_same_exit_and_excludes_partial_paths():
    p = series(100)
    r = pd.Series(0., p.index)
    q = D.stage(p.index[[3,50]],p.index,p,r,"SPY")
    assert q["immediate"]["n"] == q["staged"]["n"] == 1
    assert q["immediate"]["mean"] == round((167/104-1)*100,2)
    assert q["staged"]["mean"] == round(((167/104+167/114+167/124)/3-1)*100,2)
    assert q["staged"]["worst"] == 0
    assert D.stage(p.index[[3]],p.index,p,None,"SPY") is None
    p.iloc[19] = np.nan
    assert D.stage(p.index[[3]],p.index,p,r,"SPY") is None


def test_context_uses_only_finished_weeks_and_dated_values():
    p = series(1700)
    credit = p*.001
    end = p.index[-1]
    assert end.weekday() == 4
    m = D.market_context(p.iloc[:-2], p.iloc[:-30], credit)
    assert m["trend"]["date"] == p.index[-6].date().isoformat()
    assert m["credit"]["date"] == p.index[-3].date().isoformat()
    assert m["curve"]["stale"]
    assert D.market_context(p)["curve"] is None


def test_first_publication_and_maturity(tmp_path):
    p = series(3000)
    z = pd.Series((np.arange(len(p)) % 100).astype(float),p.index)
    v = pd.Series(20+np.sin(np.arange(len(p))),p.index)
    cut = p.iloc[:-70]
    pred = D.trial_forecasts(z.loc[cut.index],cut,v,True)
    assert set(pred["predictions"]) == {"gauge","vix","trend"}
    g = {"as_of":pred["week"], "score":8., "indicators":[],
         "decision":{"context":{}, "alert":{}, "trial":pred}}
    o = {"gauges":{"ai":g},"alerts":{"thresholds":{"ai":alerts.DEFAULTS}},
         "generated_at":pred["week"]+"T22:00:00Z"}
    path = tmp_path/"log.json"
    D.record_snapshot(path, o, {"ai":cut})
    assert g["decision"]["forward"]["n"] == 0
    g["score"] = 7.
    D.record_snapshot(path, o, {"ai":p.iloc[:-1]})
    assert g["decision"]["forward"]["n"] == 0
    D.record_snapshot(path, o, {"ai":p})
    assert g["decision"]["forward"]["n"] == 1
    assert json.loads(path.read_text())["ai"]["days"][pred["week"]]["score"] == 8


def test_raw_alert_threshold_and_reentry_dedupe():
    g = {"id":"spx","score":10.01,"name":"S&P","decision":{"alert":{"side":"below","start":"2025-01-10"}}}
    gs = {"spx":g}
    cfg = {"spx":alerts.DEFAULTS}
    assert alerts.evaluate(gs,cfg)["active"] == []
    g["score"]=10.
    prev = alerts.next_state({},gs,cfg)
    assert prev["spx"]["active"] == "below"
    g["score"]=40.
    prev = alerts.next_state(prev,gs,cfg)
    g["score"]=7.
    assert alerts.transitions(prev,gs,cfg) == []
    assert alerts.transitions(prev,gs,{**cfg,"notify_reentries":True})
    g["decision"]["alert"]["start"] = "2025-05-16"
    assert alerts.transitions(prev,gs,cfg)[0]["now"] == "below"


def test_real_gauge_build_preserves_scores_and_json():
    p=series(3000)
    a=pd.Series(np.random.default_rng(17).normal(size=len(p)),p.index)
    b=a.shift(20)
    inds=[G.Ind(k,k,"","high","scored","description","why",series=ser) for k,ser in [("a",a),("b",b)]]
    pillars={"pair":["a","b"],"missing":["unknown"]}
    gauge,h=G.build_gauge("test","Test","Index",inds,p,pillars)
    expected=M.composite(pd.DataFrame({"a":M.expanding_pct(a),"b":M.expanding_pct(b)}),pillars,p.index)
    assert gauge["score"] == expected.score.iloc[-1] == h["score"][-1]
    assert gauge["decision"]["full_since"] is None
    json.dumps(M.clean(gauge), allow_nan=False)


def test_risk_freezes_only_timely_entry_forecasts():
    p = series(65)
    p.iloc[1:3] = [100, 80]
    start = str(p.index[0].date())
    stats = {"n": 10, "down10": 4, "down20": 1}
    entry = {"alert": "below", "risk": stats, "published": start + "T23:00:00Z"}
    book = {"days": {start: entry}}
    assert D.track_risk(book, start, p.iloc[:-1])["below"]["n"] == 0
    stats["down20"] = 9
    answer = D.track_risk(book, start, p)["below"]
    assert answer["20"] == {"expected": 10., "actual": 1}
    assert answer["10"] == {"expected": 40., "actual": 1}
    entry["published"] = str(p.index[1].date()) + "T23:00:00Z"
    assert D.track_risk({"days": {start: entry}}, start, p)["below"]["logged"] == 0


def test_reentry_gap_includes_unscored_sessions():
    p = series(40)
    scores = pd.Series(5., index=p.index[[0, 22]])
    rows = M.episodes(scores, p, 10)
    assert len(rows) == 2


def test_credit_uses_lagged_rank_and_drops_unknowns():
    p = series(1200)
    credit = pd.Series(1., p.index)
    credit.iloc[820] = 9.
    ix = p.index
    t = ix.searchsorted(ix[820] + pd.Timedelta(days=3))
    selected = ix.isin(ix[[25, 820, t]])
    result = D.credit_split(credit, ix, selected, D.outcomes(p))
    assert result["high"]["n"] == result["normal"]["n"] == 1


def test_friday_comparison_skips_a_missing_quote():
    p = series(3000)
    vix = p.copy()
    vix.iloc[-1] = np.nan
    assert D.trial_forecasts(p % 100, p, vix, True) is None
