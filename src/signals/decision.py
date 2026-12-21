"""Entry studies and context, kept downstream of the unchanged sentiment composite."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from signals import model as M


def starts(mask, gap=M.EPISODE_GAP):
    """First qualifying session after more than gap sessions since the last visit."""
    mask = np.asarray(mask, dtype=bool)
    selected = np.zeros(len(mask), dtype=bool)
    pos = np.flatnonzero(mask)
    if len(pos):
        selected[pos[np.r_[True, np.diff(pos) > gap]]] = True
    return selected


def next_entry(px, date):
    """Only report fully observed windows, including for the six-month low."""
    i = px.index.get_loc(date) + 1
    row = {"date": px.index[i].date().isoformat() if i < len(px) else None}
    for h, key in M.HORIZONS.items():
        row[key] = round(float(px.iloc[i + h] / px.iloc[i] - 1) * 100, 2) if i + h < len(px) else None
    row["worst"] = (round(float(px.iloc[i:i + 127].min() / px.iloc[i] - 1) * 100, 2)
                    if i + 126 < len(px) else None)
    return row


def summarize(y, lows):
    """Terminal return and lowest closing value relative to initial capital, in percent."""
    y, lows = np.asarray(y, float), np.asarray(lows, float)
    valid = np.isfinite(y) & np.isfinite(lows)
    y, lows = y[valid], lows[valid]
    if not len(y):
        return None
    return {"n": len(y), "mean": round(float(y.mean()), 2), "median": round(float(np.median(y)), 2),
            "hit": round(float((y > 0).mean() * 100), 1),
            "p10": round(float(np.quantile(y, .1)), 2), "p90": round(float(np.quantile(y, .9)), 2),
            "low": round(float(np.median(lows)), 2), "worst": round(float(lows.min()), 2),
            "down10": int((lows <= -10 + 1e-9).sum()), "down20": int((lows <= -20 + 1e-9).sum())}


def outcomes(px):
    """Align future outcomes to signal dates. First executable close is t+1."""
    entry = px.shift(-1)
    result = {}
    for h, label in M.HORIZONS.items():
        low = px.rolling(h + 1).min().shift(-h - 1)
        result[label] = ((px.shift(-h - 1) / entry - 1).to_numpy() * 100,
                         (low / entry - 1).to_numpy() * 100)
    return result


def study(mask, paths, ix, eligible, direction=0):
    mask = np.asarray(mask) & eligible
    data = {h: summarize(y[mask], low[mask]) for h, (y, low) in paths.items()}
    if direction and data["3m"]:
        y = paths["3m"][0]
        ok = np.isfinite(y) & eligible
        row = data["3m"]
        row["p"] = M.shift_p(mask[ok], y[ok], direction)
        for period, selected in (("pre", ix < M.SPLIT), ("post", ix >= M.SPLIT)):
            sample = ok & selected
            vals = y[mask & sample]
            row[period] = {"n": len(vals), "excess": round(float(vals.mean() - y[sample].mean()), 2)
                           if len(vals) >= 5 else None}
    return data


def stage(signals, cal, etf, rate, asset):
    """Compare matched 63-session paths, parking uninvested tranches in cash."""
    if etf is None or rate is None or rate.dropna().empty:
        return None
    p = etf.dropna().reindex(cal)
    r = rate.dropna().sort_index().reindex(cal, method="ffill", tolerance=pd.Timedelta(days=7)).shift(2)
    accrual = 1 + r * cal.to_series().diff().dt.days / 36000
    lump, phased, dates = [], [], []
    for date in signals:
        i = cal.get_indexer([date])[0] + 1
        if i <= 0 or i + 63 >= len(cal):
            continue
        x = p.iloc[i:i + 64].to_numpy(dtype=float)
        carry = accrual.iloc[i + 1:i + 21].to_numpy(dtype=float)
        if not np.isfinite(x).all() or (x <= 0).any() or not np.isfinite(carry).all():
            continue
        bank = np.r_[1., carry.cumprod()]
        legs = [np.r_[bank[:k], bank[k] * x[k:] / x[k]] for k in (0, 10, 20)]
        lump.append(legs[0])
        phased.append(np.mean(legs, axis=0))
        dates.append(date.date().isoformat())
    if not dates:
        return None
    a, b = (np.asarray(v) * 100 - 100 for v in (lump, phased))
    return {"asset": asset, "since": dates[0], "last": dates[-1],
            "immediate": summarize(a[:, -1], a.min(axis=1)),
            "staged": summarize(b[:, -1], b.min(axis=1)),
            "wins": int((b[:, -1] > a[:, -1]).sum())}


def market_context(px, curve=None, credit=None):
    """Weekly data only after week end. Credit and curve readings carry source dates."""
    last = px.index[-1]
    weekly = px.resample("W-FRI").last().loc[:last]
    trend = weekly / weekly.rolling(40).mean() - 1
    result = {"trend": None, "curve": None, "credit": None}
    if len(trend) and pd.notna(trend.iloc[-1]):
        result["trend"] = {"date": trend.index[-1].date().isoformat(),
                           "distance": round(float(trend.iloc[-1]) * 100, 2)}
    for name, values in (("curve", curve), ("credit", credit)):
        if values is None:
            continue
        v = values.dropna().sort_index().loc[:last]
        if v.empty:
            continue
        t = v.index[-1]
        row = {"date": t.date().isoformat(), "value": round(float(v.iloc[-1]), 2),
               "stale": (last - t).days > 7}
        if name == "credit":
            change = v.diff(63)
            rank = M.expanding_pct(change).dropna()
            if rank.empty:
                continue
            row.update(change=round(float(change.iloc[-1]), 2), rank=float(rank.iloc[-1] * 100))
        result[name] = row
    return result


def credit_split(credit, dates, entries, paths):
    """Lag spread data by three calendar days and omit missing observations."""
    if credit is None:
        return None
    rank = M.expanding_pct(credit.dropna().sort_index().diff(63))
    if rank.empty:
        return None
    rank.index = rank.index + pd.Timedelta(days=3)
    rank = rank.reindex(dates, method="ffill", tolerance=pd.Timedelta(days=8))
    y, low = paths["3m"]
    result = {}
    for key, mask in (("high", rank >= .9), ("normal", rank < .9)):
        include = entries & mask.to_numpy()
        result[key] = summarize(y[include], low[include])
    return result


def trial_forecasts(score, px, vix, trial):
    """Freeze weekly predictions for subsequent evaluation. No change to the dial."""
    if vix is None:
        return None
    w = pd.DataFrame({"price": px, "score": score, "vix": vix.reindex(px.index)}).loc[score.index[0]:]
    # Keep observations on the same session if Friday's VIX or score is missing.
    w = w.groupby(w.index.to_period("W-FRI")).tail(1)
    w.index = w.index.to_period("W-FRI").end_time.normalize()
    w = w.asfreq("W-FRI").loc[:px.index[-1]]
    if len(w) < 400:
        return None
    z = w.score
    x = pd.DataFrame({"fear": (50 - z) / 50, "low": (z <= 10).astype(float), "high": (z >= 90).astype(float),
                      "vix": M.expanding_pct(w.vix, 104) - .5,
                      "trend": M.expanding_pct(w.price / w.price.rolling(40).mean() - 1, 104) - .5})
    y = (w.price.shift(-14) / w.price.shift(-1) - 1) * 100
    keys = ["fear", "low", "high"]
    specs = {"gauge": keys, "vix": ["vix"]}
    if trial:
        specs["trend"] = keys + ["trend"]
    good = x.drop(columns=[] if trial else ["trend"]).notna().all(axis=1) & z.notna()
    use = good & y.notna()
    if not good.iloc[-1] or use.sum() < 260:
        return None
    pred = {}
    for name, cols in specs.items():
        design = np.c_[np.ones(len(x)), x[cols].values]
        coeff = np.linalg.lstsq(design[use], y[use].values, rcond=None)[0]
        pred[name] = round(float(design[-1] @ coeff), 4)
    return {"week": w.index[-1].date().isoformat(), "predictions": pred}


def analyze(score, px, full, *, thresholds=None, asset=None, etf=None, rate=None, curve=None,
            credit=None, vix=None, trial=False):
    """Counterfactual index paths with frozen thresholds and full-coverage comparisons."""
    thresholds = thresholds or {"below": 10, "above": 90}
    s = score.reindex(px.index)
    ix = px.index
    known = s.notna().to_numpy()
    all_inputs = full.reindex(ix, fill_value=False).to_numpy(dtype=bool) & known
    paths = outcomes(px)
    modes = {key: {} for key in ("first", "cross", "days", "full")}
    for key, _, lo, hi in M.ZONES:
        visits = M.zone_mask(s, key, lo, hi).to_numpy()
        first = starts(visits)
        sign = {"buy": 1, "caution": -1}.get(key, 0)
        for mode, mask in (("first", first), ("cross", starts(visits, 1)), ("days", visits), ("full", first)):
            modes[mode][key] = study(mask, paths, ix, all_inputs if mode == "full" else known, sign)
    bases = {"all": study(known, paths, ix, known), "full": study(all_inputs, paths, ix, all_inputs)}
    active = {}
    for side, m in (("below", s <= thresholds["below"]), ("above", s >= thresholds["above"])):
        if m.iloc[-1]:
            events = starts(m)
            active = {"side": side, "start": ix[events][-1].date().isoformat(),
                      "stats": study(events, paths, ix, known)["3m"]}
    return {"modes": modes, "base": bases, "alert": active,
            "full_since": ix[all_inputs][0].date().isoformat() if all_inputs.any() else None,
            "context": market_context(px, curve, credit),
            "credit_split": credit_split(credit, ix, starts(s <= 10), paths),
            "stage": stage(ix[starts(s <= 10)], ix, etf, rate, asset),
            "trial": trial_forecasts(score, px, vix, trial)}


def track_risk(book, day, px):
    """Evaluate frozen 63-session loss frequencies on new alert episodes only."""
    events = book.setdefault("risk", {})
    entry = book["days"][day]
    stats = entry.get("risk")
    if stats and day not in events:
        # Stop recording a late build before even the earliest US close on the
        # next business day. Skipping a holiday retry is conservative.
        deadline = pd.Timestamp(day, tz="America/New_York") + pd.offsets.BDay(1) + pd.Timedelta(hours=13)
        if pd.Timestamp(entry["published"]) < deadline:
            events[day] = {"side": entry["alert"], "sample": stats["n"],
                           "p10": stats["down10"] / stats["n"], "p20": stats["down20"] / stats["n"]}
    for date, event in events.items():
        if "low" in event:
            continue
        pos = px.index.get_indexer([pd.Timestamp(date)])[0]
        if pos < 0 or pos + 64 >= len(px):
            continue
        path = px.iloc[pos + 1:pos + 65]
        if path.notna().all():
            event["low"] = float((path.min() / path.iloc[0] - 1) * 100)
            event["return"] = float((path.iloc[-1] / path.iloc[0] - 1) * 100)
    summary = {}
    for side in ("below", "above"):
        selected = [v for v in events.values() if v["side"] == side]
        done = [v for v in selected if "low" in v]
        row = {"logged": len(selected), "n": len(done)}
        for threshold in (10, 20):
            if done:
                row[str(threshold)] = {
                    "expected": round(float(np.mean([e[f"p{threshold}"] for e in done])) * 100, 1),
                    "actual": sum(e["low"] <= -threshold + 1e-9 for e in done)}
        summary[side] = row
    return summary


def record_snapshot(path: Path, build, prices):
    """Persist the first daily publication, separately from retrospectively rebuilt scores."""
    log = json.loads(path.read_text()) if path.exists() else {}
    for gid, g in build["gauges"].items():
        book = log.setdefault(gid, {"days": {}, "weeks": {}})
        decision = g["decision"]
        alert = decision["alert"]
        book["days"].setdefault(g["as_of"], {
            "published": build["generated_at"], "score": g["score"], "alert": decision["alert"].get("side"),
            "risk": alert.get("stats") if alert.get("start") == g["as_of"] else None,
            "inputs": {r["id"]: [r["value"], r["as_of"]] for r in g["indicators"] if r["role"] == "scored"},
            "thresholds": build["alerts"]["thresholds"][gid], "context": decision["context"]})
        trial = decision["trial"]
        weeks = book["weeks"]
        px = prices[gid]
        # Only log a week for which the observation is actually a Friday close.
        # A late retry cannot backfill an earlier week's prediction.
        if trial and trial["week"] == g["as_of"] and build["generated_at"][:10] <= (
                pd.Timestamp(trial["week"]) + pd.Timedelta(days=2)).date().isoformat():
            weeks.setdefault(trial["week"], {"predictions": trial["predictions"], "published": build["generated_at"]})
        weekly = px.resample("W-FRI").last().loc[:px.index[-1]]
        for week, row in weeks.items():
            if "actual" in row:
                continue
            t = pd.Timestamp(week)
            a, b = weekly.get(t + pd.Timedelta(weeks=1)), weekly.get(t + pd.Timedelta(weeks=14))
            if pd.notna(a) and pd.notna(b):
                row["actual"] = round(float((b / a - 1) * 100), 4)
        complete = [r for r in weeks.values() if "actual" in r]
        keys = ("gauge", "vix", "trend") if gid == "ai" else ("gauge", "vix")
        decision["forward"] = {
            "risk": track_risk(book, g["as_of"], px),
            "n": len(complete), "logged": len(weeks), "since": min(weeks, default=None),
            "rmse": {k: round(float(np.mean([(r["predictions"][k] - r["actual"])**2
                                              for r in complete])**.5), 2) for k in keys} if complete else {}}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(M.clean(log), allow_nan=False, indent=1) + "\n")
