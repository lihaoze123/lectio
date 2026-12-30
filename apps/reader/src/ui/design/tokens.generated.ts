// 由 python3 scripts/design-tokens.py 从 docs/design/lectio.tokens.json 生成，请勿手改。
export const tokens = {
  "space": {
    0: 0,
    4: 4,
    8: 8,
    12: 12,
    16: 16,
    24: 24,
    32: 32,
    48: 48
  },
  "gap": {
    "label": 4,
    "inline": 8,
    "caption": 8,
    "intro": 12,
    "paragraph": 16,
    "action": 16,
    "block": 24,
    "section": 32,
    "assessment": 48
  },
  "font": {
    "sans": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
    "latin": "Geist, sans-serif",
    "code": "Geist Mono, Noto Sans Mono CJK SC, Microsoft YaHei UI, monospace"
  },
  "weight": {
    "regular": 400,
    "medium": 500,
    "strong": 600,
    "bold": 700
  },
  "type": {
    "caption": {
      "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
      "fontSize": 13,
      "fontWeight": 400,
      "lineHeight": 20,
      "letterSpacing": 0
    },
    "control": {
      "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
      "fontSize": 14,
      "fontWeight": 500,
      "lineHeight": 20,
      "letterSpacing": 0
    },
    "nav": {
      "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
      "fontSize": 14,
      "fontWeight": 400,
      "lineHeight": 20,
      "letterSpacing": 0
    },
    "navSelected": {
      "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
      "fontSize": 14,
      "fontWeight": 600,
      "lineHeight": 20,
      "letterSpacing": 0
    },
    "compact": {
      "title": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 25,
        "fontWeight": 700,
        "lineHeight": 36,
        "letterSpacing": 0
      },
      "heading": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 20,
        "fontWeight": 700,
        "lineHeight": 32,
        "letterSpacing": 0
      },
      "body": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 16,
        "fontWeight": 400,
        "lineHeight": 28,
        "letterSpacing": 0
      }
    },
    "regular": {
      "title": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 36,
        "fontWeight": 700,
        "lineHeight": 52,
        "letterSpacing": 0
      },
      "heading": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 23,
        "fontWeight": 700,
        "lineHeight": 36,
        "letterSpacing": 0
      },
      "body": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 17,
        "fontWeight": 400,
        "lineHeight": 32,
        "letterSpacing": 0
      }
    },
    "code": {
      "fontFamily": "Geist Mono, Noto Sans Mono CJK SC, Microsoft YaHei UI, monospace",
      "fontSize": 16,
      "fontWeight": 400,
      "lineHeight": 28,
      "letterSpacing": 0
    },
    "figure": {
      "fontFamily": "Geist, sans-serif",
      "fontSize": 16,
      "fontWeight": 600,
      "lineHeight": 24,
      "letterSpacing": 0
    }
  },
  "color": {
    "light": {
      "canvas": "#FFFFFF",
      "sidebar": "#F8F9FB",
      "experiment": "#F5F7FB",
      "floating": "#FFFFFF",
      "title": "#191B23",
      "body": "#343943",
      "secondary": "#646B7A",
      "action": "#3455DE",
      "onAction": "#FFFFFF",
      "selected": "#E9EEFF",
      "onSelected": "#2544C0",
      "hover": "#EEF0F4",
      "pressed": "#DFE3EA",
      "outline": "#818797",
      "focus": "#3455DE",
      "success": "#10725A",
      "error": "#B73626",
      "actionPressed": "#2A46C1",
      "actionEdge": "#203CAC",
      "correctSurface": "#ECF7F1",
      "actionGlint": "#7091FC",
      "actionTop": "#4867E5"
    },
    "dark": {
      "canvas": "#191A1E",
      "sidebar": "#1E1F25",
      "experiment": "#23252D",
      "floating": "#2A2D35",
      "title": "#F4F5F8",
      "body": "#D8DBE5",
      "secondary": "#ADB2C1",
      "action": "#A4B7FF",
      "onAction": "#0E1944",
      "selected": "#303D63",
      "onSelected": "#BECFFF",
      "hover": "#33363F",
      "pressed": "#393D47",
      "outline": "#8A93A7",
      "focus": "#ADC3FF",
      "success": "#6AE1B9",
      "error": "#FFAB9B",
      "actionPressed": "#90A4F2",
      "actionEdge": "#627BCB",
      "correctSurface": "#1D342E",
      "actionGlint": "#CEDAFF",
      "actionTop": "#B1C2FF"
    }
  },
  "finish": {
    "sheen": "#FFFFFF13",
    "clear": "#FFFFFF00",
    "shade": "#1021650E"
  },
  "fifo": {
    "pages": {
      1: {
        "paper": "#DCE7F8",
        "ink": "#2B5086",
        "darkPaper": "#2B3B54",
        "darkInk": "#BED6FF"
      },
      2: {
        "paper": "#E9E2F1",
        "ink": "#614881",
        "darkPaper": "#40364D",
        "darkInk": "#DBC6F6"
      },
      3: {
        "paper": "#D9EBE5",
        "ink": "#225F51",
        "darkPaper": "#263F3A",
        "darkInk": "#ABDECE"
      },
      4: {
        "paper": "#F4E6CF",
        "ink": "#824D19",
        "darkPaper": "#493B2C",
        "darkInk": "#F3D19C"
      },
      5: {
        "paper": "#F4DFDD",
        "ink": "#913E48",
        "darkPaper": "#4D323A",
        "darkInk": "#F9C1C6"
      }
    },
    "paper": {
      "light": {
        "lit": "#FFFFFF4D",
        "shade": "#21304D0F",
        "shadow": "0px 1px 2px 0px #21304D2B, 1px 4px 8px -3px #21304D1D"
      },
      "dark": {
        "lit": "#FFFFFF1B",
        "shade": "#070B131A",
        "shadow": "0px 1px 2px 0px #070B1366, 1px 4px 8px -3px #070B1357"
      }
    },
    "width": 72,
    "height": 88,
    "compareWidth": 64,
    "cursor": 2
  },
  "radius": {
    "flat": 0,
    "small": 4,
    "control": 8,
    "panel": 12,
    "experiment": 16,
    "dock": 20
  },
  "shadow": {
    "light": {
      "none": "0px 0px 0px 0px #12192900",
      "menu": "0px 4px 16px -4px #12192924",
      "sheet": "0px 8px 32px -8px #12192932"
    },
    "dark": {
      "none": "0px 0px 0px 0px #00000000",
      "menu": "0px 4px 16px -4px #0000005C",
      "sheet": "0px 8px 32px -8px #00000081"
    }
  },
  "window": {
    "medium": 600,
    "expanded": 840,
    "large": 1200,
    "short": 480
  },
  "grid": {
    "compact": {
      "columns": 4,
      "margin": 16,
      "gutter": 12
    },
    "medium": {
      "columns": 8,
      "margin": 24,
      "gutter": 16
    },
    "expanded": {
      "columns": 12,
      "margin": 32,
      "gutter": 24
    }
  },
  "reader": {
    "measure": 688,
    "side": 264,
    "compactInset": 16,
    "wideInset": 32
  },
  "container": {
    "compare": 620,
    "sequence": 576
  },
  "hit": {
    "ios": 44,
    "android": 48,
    "touch": 48
  },
  "component": {
    "toolbar": {
      "height": 56
    },
    "button": {
      "height": 36,
      "gap": 8
    },
    "primary": {
      "height": 40,
      "padX": 16,
      "corner": 8,
      "edge": 2,
      "travel": 1,
      "highlight": 1
    },
    "nav": {
      "scrim": "#13172466",
      "coverWidth": 32,
      "coverHeight": 40,
      "height": 40,
      "corner": 8
    },
    "option": {
      "height": 48,
      "corner": 8
    },
    "icon": {
      "size": 20,
      "inline": 16
    },
    "focus": {
      "width": 2
    },
    "control": {
      "padX": 12
    },
    "experiment": {
      "corner": 16
    },
    "sheet": {
      "corner": 12
    },
    "panel": {
      "inset": 16
    }
  },
  "motion": {
    "fast": 100,
    "normal": 180,
    "reduced": 0,
    "pressIn": 64,
    "release": 100,
    "unnoticed": 300,
    "readable": 600
  },
  "state": {
    "disabledOpacity": 0.5
  },
  "shape": {
    "exponent": 4
  },
  "optical": {
    "step": 1,
    "limit": 2
  },
  "pilot": {
    "color": {
      "light": {
        "frosted": "#FFFFFFCC",
        "sidebar": "#F9F9F9",
        "experiment": "#F5F5F4",
        "title": "#1C1C1E",
        "body": "#4A4A4C",
        "secondary": "#5A5A5E",
        "hover": "#00000010",
        "pressed": "#00000017",
        "outline": "#87878A",
        "disabled": "#8A8A8F",
        "scrim": "#00000066",
        "thumb": "#FFFFFF",
        "divider": "#0000001C",
        "tile": "#FFFFFF",
        "well": "#0000000E",
        "marker": "#FBE7A1",
        "danger": "#B73626",
        "dangerTop": "#C54534",
        "dangerPressed": "#9C2B1D",
        "dangerEdge": "#84210F",
        "dangerGlint": "#E48472",
        "onDanger": "#FFFFFF",
        "shapeRed": "#C0392B",
        "shapeBlack": "#1C1C1E",
        "onShape": "#FFFFFF",
        "series1": "#3455DE",
        "series2": "#C2571A",
        "series3": "#0F8A6D",
        "series4": "#8A4FBF"
      },
      "dark": {
        "canvas": "#161617",
        "floating": "#2C2C2F",
        "frosted": "#2C2C2FDB",
        "sidebar": "#1D1D1F",
        "experiment": "#242426",
        "title": "#F5F5F6",
        "body": "#CECED1",
        "secondary": "#B9B9BE",
        "hover": "#FFFFFF0E",
        "pressed": "#FFFFFF17",
        "outline": "#8E8E93",
        "disabled": "#7E7E84",
        "scrim": "#00000099",
        "thumb": "#38383B",
        "divider": "#FFFFFF2B",
        "tile": "#38383B",
        "well": "#00000048",
        "marker": "#66562A",
        "danger": "#FFAB9B",
        "dangerTop": "#FFBAAD",
        "dangerPressed": "#F29784",
        "dangerEdge": "#C76C5A",
        "dangerGlint": "#FFD9D1",
        "onDanger": "#3B0D06",
        "shapeRed": "#C8473A",
        "shapeBlack": "#0C0C0D",
        "onShape": "#FFFFFF",
        "series1": "#7C93F5",
        "series2": "#D9773A",
        "series3": "#2FA486",
        "series4": "#B47BE0"
      }
    },
    "shadow": {
      "light": {
        "rest": "0px 1px 2px 0px #00000024, 0px 3px 6px -3px #0000001A",
        "lift": "0px 2px 4px 0px #0000001F, 0px 14px 24px -8px #0000003D",
        "float": "0px 1px 3px 0px #00000014, 0px 8px 24px -6px #00000033"
      },
      "dark": {
        "rest": "0px 1px 2px 0px #00000066, 0px 3px 6px -3px #00000057",
        "lift": "0px 2px 4px 0px #00000066, 0px 14px 24px -8px #00000099",
        "float": "0px 1px 3px 0px #00000066, 0px 8px 24px -6px #00000099"
      }
    },
    "lift": 6,
    "tilt": 6,
    "motion": {
      "respond": {
        "press": 64,
        "rest": 100
      },
      "place": 180,
      "refuse": {
        "shift": 4,
        "swing": 140,
        "ratio": 0.15,
        "after": 240
      },
      "bounce": {
        "soft": 0.25,
        "lively": 0.4
      },
      "spring": {
        "over": 8,
        "release": {
          "stiffness": 520,
          "ratio": 0.7
        },
        "small": {
          "stiffness": 1400,
          "ratio": 0.9
        },
        "medium": {
          "stiffness": 700,
          "ratio": 0.85
        },
        "large": {
          "stiffness": 380,
          "ratio": 0.9
        },
        "land": {
          "stiffness": 600,
          "ratio": 0.6
        }
      },
      "teach": {
        "single": 180,
        "total": 300,
        "morph": 600,
        "between": 240,
        "flow": 2000,
        "rapid": 100,
        "leave": 100,
        "shiftAt": 60,
        "arriveAt": 140,
        "beat": 160,
        "come": 320,
        "push": 460,
        "hop": 420,
        "stagger": 40,
        "wave": 40
      },
      "enter": {
        "tip": 100,
        "content": 100,
        "menu": 150,
        "scale": 0.97,
        "shift": 4
      },
      "exit": 100
    },
    "nav": {
      "height": 32
    },
    "weight": {
      "heading": 500
    },
    "gap": {
      "tool": 32,
      "section": 64
    },
    "page": {
      "dock": 1048,
      "clear": 24,
      "top": {
        "wide": 48,
        "medium": 24,
        "compact": 16
      },
      "end": 64
    },
    "raise": {
      "edge": 3,
      "travel": 2
    },
    "block": {
      "edge": 4,
      "sink": 3,
      "hop": 12,
      "light": {
        "quiet": {
          "face": "#F5F5F3",
          "edge": "#D6D6D3",
          "ink": "#1C1C1E"
        },
        "plain": {
          "face": "#FFFFFF",
          "edge": "#D6D6D3",
          "ink": "#1C1C1E"
        },
        1: {
          "face": "#CBDDFA",
          "edge": "#9ABAEC",
          "ink": "#234A82"
        },
        2: {
          "face": "#E4D6F7",
          "edge": "#C1A8E3",
          "ink": "#573C7C"
        },
        3: {
          "face": "#C5E9DD",
          "edge": "#8ECAB7",
          "ink": "#1B5446"
        },
        4: {
          "face": "#FBE0AE",
          "edge": "#E2B869",
          "ink": "#74420F"
        },
        5: {
          "face": "#FAD3D0",
          "edge": "#E6A5A1",
          "ink": "#85323D"
        }
      },
      "dark": {
        "quiet": {
          "face": "#343438",
          "edge": "#222225",
          "ink": "#F5F5F6"
        },
        "plain": {
          "face": "#48484C",
          "edge": "#2F2F33",
          "ink": "#F5F5F6"
        },
        1: {
          "face": "#34507C",
          "edge": "#1F3352",
          "ink": "#D3E2FF"
        },
        2: {
          "face": "#523F6B",
          "edge": "#352846",
          "ink": "#E6D5FB"
        },
        3: {
          "face": "#28574B",
          "edge": "#18382F",
          "ink": "#BEEBDC"
        },
        4: {
          "face": "#6A5026",
          "edge": "#443215",
          "ink": "#FBE0AE"
        },
        5: {
          "face": "#6C3D45",
          "edge": "#45262C",
          "ink": "#FCD0D2"
        }
      }
    },
    "frost": {
      "blur": 20
    },
    "stage": {
      "inset": 24,
      "compactInset": 16,
      "corner": 24,
      "compactCorner": 16
    },
    "type": {
      "nav": {
        "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
        "fontSize": 13,
        "fontWeight": 400,
        "lineHeight": 20,
        "letterSpacing": 0
      },
      "tool": {
        "prompt": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 16,
          "fontWeight": 500,
          "lineHeight": 28,
          "letterSpacing": 0
        },
        "content": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 16,
          "fontWeight": 400,
          "lineHeight": 24,
          "letterSpacing": 0
        },
        "digit": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 28,
          "fontWeight": 600,
          "lineHeight": 40,
          "letterSpacing": 0
        },
        "digitSmall": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 24,
          "fontWeight": 600,
          "lineHeight": 34,
          "letterSpacing": 0
        }
      },
      "regular": {
        "title": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 28,
          "fontWeight": 500,
          "lineHeight": 40,
          "letterSpacing": 0
        },
        "heading": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 20,
          "fontWeight": 500,
          "lineHeight": 30,
          "letterSpacing": 0
        }
      },
      "compact": {
        "title": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 24,
          "fontWeight": 500,
          "lineHeight": 34,
          "letterSpacing": 0
        },
        "heading": {
          "fontFamily": "Geist, Source Han Sans SC, Noto Sans CJK SC, Microsoft YaHei UI, sans-serif",
          "fontSize": 19,
          "fontWeight": 500,
          "lineHeight": 28,
          "letterSpacing": 0
        }
      }
    }
  }
} as const;
