// Frozen execution study from audited ETF paths. Curve source https://fred.stlouisfed.org/data/T10Y3M.txt
const executionStudy = {
  "spx": {
    "asset": "SPY",
    "since": "2000-01-03",
    "through": "2026-10-14",
    "first": {
      "buy": {
        "1m": {
          "n": 36,
          "mean": 0.28,
          "median": 1.43,
          "hit": 58.3,
          "p10": -8.21,
          "p90": 8.59,
          "low": -3.26,
          "worst": -25.59,
          "down10": 5,
          "down20": 2
        },
        "3m": {
          "n": 36,
          "mean": 3.76,
          "median": 4.46,
          "hit": 72.2,
          "p10": -4.51,
          "p90": 11.94,
          "low": -5.04,
          "worst": -36.56,
          "down10": 10,
          "down20": 3,
          "p": 0.1125599520383693,
          "pre": {
            "n": 15,
            "excess": -0.86
          },
          "post": {
            "n": 21,
            "excess": 3.26
          }
        },
        "6m": {
          "n": 36,
          "mean": 5.87,
          "median": 5.85,
          "hit": 69.4,
          "p10": -8.72,
          "p90": 18.71,
          "low": -5.75,
          "worst": -42.26,
          "down10": 14,
          "down20": 3
        },
        "12m": {
          "n": 35,
          "mean": 10.7,
          "median": 17.45,
          "hit": 71.4,
          "p10": -15.92,
          "p90": 35.26,
          "low": -9.99,
          "worst": -45.41,
          "down10": 17,
          "down20": 9
        }
      },
      "caution": {
        "1m": {
          "n": 52,
          "mean": 0.23,
          "median": 0.93,
          "hit": 59.6,
          "p10": -3.82,
          "p90": 3.55,
          "low": -1.37,
          "worst": -10.87,
          "down10": 1,
          "down20": 0
        },
        "3m": {
          "n": 51,
          "mean": 2.02,
          "median": 3.77,
          "hit": 72.5,
          "p10": -7.54,
          "p90": 7.86,
          "low": -1.96,
          "worst": -19.0,
          "down10": 6,
          "down20": 0,
          "p": 0.3586630695443645,
          "pre": {
            "n": 14,
            "excess": 1.26
          },
          "post": {
            "n": 37,
            "excess": -1.41
          }
        },
        "6m": {
          "n": 50,
          "mean": 4.26,
          "median": 6.1,
          "hit": 74.0,
          "p10": -6.72,
          "p90": 12.02,
          "low": -3.54,
          "worst": -30.49,
          "down10": 10,
          "down20": 4
        },
        "12m": {
          "n": 48,
          "mean": 9.91,
          "median": 12.66,
          "hit": 85.4,
          "p10": -3.88,
          "p90": 20.51,
          "low": -4.23,
          "worst": -31.79,
          "down10": 16,
          "down20": 7
        }
      }
    },
    "all": {
      "1m": {
        "n": 6714,
        "mean": 0.79,
        "median": 1.36,
        "hit": 64.6,
        "p10": -4.85,
        "p90": 5.55,
        "low": -1.74,
        "worst": -32.73,
        "down10": 328,
        "down20": 46
      },
      "3m": {
        "n": 6672,
        "mean": 2.35,
        "median": 3.5,
        "hit": 69.2,
        "p10": -7.55,
        "p90": 10.29,
        "low": -3.22,
        "worst": -41.72,
        "down10": 1096,
        "down20": 224
      },
      "6m": {
        "n": 6609,
        "mean": 4.77,
        "median": 6.42,
        "hit": 72.6,
        "p10": -9.01,
        "p90": 16.66,
        "low": -4.25,
        "worst": -45.83,
        "down10": 1740,
        "down20": 537
      },
      "12m": {
        "n": 6483,
        "mean": 9.84,
        "median": 13.14,
        "hit": 77.6,
        "p10": -15.55,
        "p90": 27.8,
        "low": -5.75,
        "worst": -51.49,
        "down10": 2431,
        "down20": 1162
      }
    },
    "stage": {
      "asset": "SPY",
      "since": "2000-01-04",
      "last": "2026-03-20",
      "immediate": {
        "n": 36,
        "mean": 3.76,
        "median": 4.46,
        "hit": 72.2,
        "p10": -4.51,
        "p90": 11.94,
        "low": -5.04,
        "worst": -36.56,
        "down10": 10,
        "down20": 3
      },
      "staged": {
        "n": 36,
        "mean": 3.83,
        "median": 5.33,
        "hit": 77.8,
        "p10": -6.05,
        "p90": 9.79,
        "low": -4.35,
        "worst": -25.28,
        "down10": 7,
        "down20": 1
      },
      "wins": 15
    },
    "context": {
      "trend": {
        "date": "2026-11-20",
        "distance": -5.93
      },
      "curve": {
        "date": "2026-11-20",
        "value": 0.6,
        "stale": false
      },
      "credit": {
        "date": "2026-11-19",
        "value": 1.56,
        "stale": false,
        "change": -0.08,
        "rank": 41.84386690293365
      }
    },
    "context_as_of": "2026-11-20"
  },
  "ai": {
    "asset": "SOXX",
    "since": "2001-07-13",
    "through": "2026-10-14",
    "first": {
      "buy": {
        "1m": {
          "n": 13,
          "mean": 5.47,
          "median": 3.61,
          "hit": 69.2,
          "p10": -10.1,
          "p90": 21.59,
          "low": -6.95,
          "worst": -25.54,
          "down10": 5,
          "down20": 2
        },
        "3m": {
          "n": 13,
          "mean": 12.13,
          "median": 8.46,
          "hit": 61.5,
          "p10": -14.56,
          "p90": 30.42,
          "low": -8.58,
          "worst": -45.4,
          "down10": 6,
          "down20": 3,
          "p": 0.052171146810879594,
          "pre": {
            "n": 4,
            "excess": null
          },
          "post": {
            "n": 9,
            "excess": 12.21
          }
        },
        "6m": {
          "n": 13,
          "mean": 17.35,
          "median": 21.41,
          "hit": 76.9,
          "p10": -15.5,
          "p90": 37.87,
          "low": -18.58,
          "worst": -45.4,
          "down10": 7,
          "down20": 5
        },
        "12m": {
          "n": 12,
          "mean": 33.28,
          "median": 35.4,
          "hit": 75.0,
          "p10": -10.77,
          "p90": 80.56,
          "low": -23.92,
          "worst": -51.81,
          "down10": 9,
          "down20": 7
        }
      },
      "caution": {
        "1m": {
          "n": 19,
          "mean": 1.05,
          "median": 2.53,
          "hit": 57.9,
          "p10": -4.52,
          "p90": 7.04,
          "low": -4.37,
          "worst": -16.19,
          "down10": 2,
          "down20": 0
        },
        "3m": {
          "n": 19,
          "mean": 0.28,
          "median": 2.66,
          "hit": 63.2,
          "p10": -13.17,
          "p90": 10.09,
          "low": -6.27,
          "worst": -33.93,
          "down10": 4,
          "down20": 1,
          "p": 0.08159694607921107,
          "pre": {
            "n": 4,
            "excess": null
          },
          "post": {
            "n": 15,
            "excess": -4.68
          }
        },
        "6m": {
          "n": 19,
          "mean": 6.91,
          "median": 11.57,
          "hit": 63.2,
          "p10": -16.75,
          "p90": 23.82,
          "low": -6.66,
          "worst": -50.67,
          "down10": 8,
          "down20": 5
        },
        "12m": {
          "n": 19,
          "mean": 19.61,
          "median": 24.24,
          "hit": 73.7,
          "p10": -11.01,
          "p90": 51.19,
          "low": -7.09,
          "worst": -62.2,
          "down10": 9,
          "down20": 5
        }
      }
    },
    "all": {
      "1m": {
        "n": 6329,
        "mean": 1.49,
        "median": 1.84,
        "hit": 59.3,
        "p10": -8.7,
        "p90": 11.31,
        "low": -3.63,
        "worst": -39.09,
        "down10": 1024,
        "down20": 174
      },
      "3m": {
        "n": 6287,
        "mean": 4.61,
        "median": 5.24,
        "hit": 65.8,
        "p10": -13.58,
        "p90": 21.8,
        "low": -6.02,
        "worst": -53.65,
        "down10": 2097,
        "down20": 702
      },
      "6m": {
        "n": 6224,
        "mean": 9.6,
        "median": 9.86,
        "hit": 68.2,
        "p10": -17.72,
        "p90": 37.85,
        "low": -7.89,
        "worst": -64.56,
        "down10": 2701,
        "down20": 1340
      },
      "12m": {
        "n": 6098,
        "mean": 19.35,
        "median": 17.7,
        "hit": 68.9,
        "p10": -21.49,
        "p90": 59.95,
        "low": -12.03,
        "worst": -65.94,
        "down10": 3385,
        "down20": 1966
      }
    },
    "stage": {
      "asset": "SOXX",
      "since": "2001-10-05",
      "last": "2026-03-27",
      "immediate": {
        "n": 13,
        "mean": 12.13,
        "median": 8.46,
        "hit": 61.5,
        "p10": -14.56,
        "p90": 30.42,
        "low": -8.58,
        "worst": -45.4,
        "down10": 6,
        "down20": 3
      },
      "staged": {
        "n": 13,
        "mean": 8.82,
        "median": 1.75,
        "hit": 53.8,
        "p10": -13.23,
        "p90": 25.16,
        "low": -5.61,
        "worst": -38.04,
        "down10": 6,
        "down20": 2
      },
      "wins": 7
    },
    "context": {
      "trend": {
        "date": "2026-11-20",
        "distance": -23.27
      },
      "curve": {
        "date": "2026-11-20",
        "value": 0.6,
        "stale": false
      },
      "credit": {
        "date": "2026-11-19",
        "value": 1.56,
        "stale": false,
        "change": -0.08,
        "rank": 41.84386690293365
      }
    },
    "context_as_of": "2026-11-20"
  }
};
