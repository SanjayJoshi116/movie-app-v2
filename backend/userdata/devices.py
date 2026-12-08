"""A coarse device label for a session, from the browser's user agent.

Only names from the fixed lists below ever leave this module, so a crafted
user agent can't put its own text in the token or the UI. Order matters,
because user agents nest: Edge, Opera and Samsung Internet all say "Chrome",
Chrome says "Safari", and Android says "Linux".
"""

GENERIC_BROWSER = "Browser"
GENERIC_SYSTEM = "Unknown system"

_BROWSERS = (
    ("Edge", ("Edg/", "EdgA/", "EdgiOS/", "Edge/")),
    ("Opera", ("OPR/", "Opera", "OPT/")),
    ("Samsung Internet", ("SamsungBrowser/",)),
    ("Firefox", ("Firefox/", "FxiOS/")),
    ("Chrome", ("Chrome/", "CriOS/", "Chromium/")),
    ("Safari", ("Safari/",)),
)

_SYSTEMS = (
    ("Windows", ("Windows",)),
    ("Android", ("Android",)),
    ("iOS", ("iPhone", "iPad", "iPod")),
    ("macOS", ("Macintosh", "Mac OS X")),
    ("ChromeOS", ("CrOS",)),
    ("Linux", ("Linux", "X11")),
)


def _first(user_agent, table, fallback):
    for name, markers in table:
        if any(marker in user_agent for marker in markers):
            return name
    return fallback


def device_label(user_agent):
    """"Chrome on Windows"; generic names for a blank or unknown agent."""
    ua = user_agent if isinstance(user_agent, str) else ""
    return f"{_first(ua, _BROWSERS, GENERIC_BROWSER)} on {_first(ua, _SYSTEMS, GENERIC_SYSTEM)}"
