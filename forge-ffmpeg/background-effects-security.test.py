"""Exercise pre-render rejection without native libraries or any media work."""
import argparse
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import types
import unittest

blur_sizes = []
sys.modules['cv2'] = types.SimpleNamespace(GaussianBlur=lambda frame, size, sigma: blur_sizes.append(size))
sys.modules['mediapipe'] = types.SimpleNamespace()
sys.modules['numpy'] = types.SimpleNamespace()
renderer = runpy.run_path(str(Path(__file__).with_name('background-effects-render.py')))

class SecurityBoundary(unittest.TestCase):
    def test_payload_cannot_select_model_files(self):
        with tempfile.TemporaryDirectory() as folder:
            plan = Path(folder) / 'plan.json'
            for value in ['/dev/zero', '/etc/passwd', r'C:\Windows\system.ini']:
                plan.write_text(json.dumps({'export_authority': {'model_path': value}}))
                with self.assertRaisesRegex(ValueError, 'model_path_forbidden'):
                    renderer['render'](argparse.Namespace(plan=str(plan)))

    def test_configured_model_must_be_a_bounded_regular_file(self):
        with tempfile.TemporaryDirectory() as folder:
            plan = Path(folder) / 'plan.json'
            plan.write_text(json.dumps({'export_authority': {}}))
            previous = os.environ.get('FORGE_SEGMENTATION_MODEL_PATH')
            os.environ['FORGE_SEGMENTATION_MODEL_PATH'] = folder
            try:
                with self.assertRaisesRegex(ValueError, 'model_file_invalid'):
                    renderer['render'](argparse.Namespace(plan=str(plan)))
            finally:
                if previous is None:
                    os.environ.pop('FORGE_SEGMENTATION_MODEL_PATH')
                else:
                    os.environ['FORGE_SEGMENTATION_MODEL_PATH'] = previous

    def test_blur_is_bounded_and_ordinary_blur_is_preserved(self):
        renderer['background'](None, 'blur', {'blur_px': 8}, None)
        renderer['background'](None, 'blur', {'blur_px': 10**12}, None)
        self.assertEqual(blur_sizes, [(17, 17), (129, 129)])

if __name__ == '__main__':
    unittest.main()
