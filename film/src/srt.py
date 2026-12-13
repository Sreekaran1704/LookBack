"""captions.srt from the one list of lines the picture is lettered from (so they can never drift apart)."""
import sys

sys.argv = sys.argv[:1]
from scenes import LINES  # noqa: E402
from common import ROOT  # noqa: E402


def ts(f):
    ms = round(f * 1000 / 24)
    h, ms = divmod(ms, 3600000); m, ms = divmod(ms, 60000); s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


cues = []
for k, (a, b, txt, _) in enumerate(LINES, 1):
    assert "—" not in txt
    cues.append(f"{k}\n{ts(a)} --> {ts(b)}\n{txt}\n")
(ROOT / "reports/captions.srt").write_text("\n".join(cues))
print(len(cues), "cues,", sum(len(t.split()) for _, _, t, _ in LINES), "words")
