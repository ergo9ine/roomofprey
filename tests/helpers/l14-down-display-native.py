"""Execute the checkout APK's DEX projection and ARM options boundaries."""
import contextlib
import io
import json
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
with contextlib.redirect_stdout(io.StringIO()):
    helper = runpy.run_path(str(ROOT / 'tests/helpers/rop1-menu-projection-native.py'))

# FixedRenderGeometry constructor0x3c62c, touchX/Y0x3c4f8/0x3c548;
# OptionMenu_checkTouchPoint0x5a814 executes the real cancel/list tests.
cases = []
for width, height, x, y in [(393, 873, 197, 331), (393, 873, 328, 711),
                            (1179, 2556, 400, 1043), (1179, 2556, 400, 880),
                            (1179, 2556, 400, 875)]:
    geometry, point = helper['projection'](width, height, x, y)
    cases.append(dict(buffer=[width, height], physical=[x, y], point=point,
                      geometry=geometry, options=helper['options'](*point, 154),
                      ingame=helper['options'](*point, 120)))
print(json.dumps(cases))
