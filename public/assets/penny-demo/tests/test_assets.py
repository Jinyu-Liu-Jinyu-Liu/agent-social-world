"""Production assets: transparent, distinct frames; paired scenery; no lost references."""
import hashlib
import unittest
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'assets'

class Assets(unittest.TestCase):
    def test_every_skin_has_distinct_walk_frames(self):
        for skin in range(9):
            frames = [Image.open(ASSETS / 'animation' / f'pet-{skin}-walk-{i}.png') for i in range(4)]
            self.assertTrue(all(im.size == (128, 96) and im.mode == 'RGBA' for im in frames))
            self.assertEqual(len({hashlib.sha256(im.tobytes()).digest() for im in frames}), 4)
            for im in frames:
                self.assertEqual(im.getpixel((0, 0))[3], 0)
                self.assertIsNotNone(im.getchannel('A').getbbox())

    def test_all_idle_sleep_and_flight_frames_exist(self):
        for skin in range(9):
            for state in ['idle', 'sleep'] + ([f'fly-{i}' for i in range(3)] if skin >= 6 else []):
                with Image.open(ASSETS / 'animation' / f'pet-{skin}-{state}.png') as im:
                    self.assertEqual(im.size, (128, 96))
                    self.assertEqual(im.mode, 'RGBA')

    def test_clean_scene_pairs_have_identical_geometry(self):
        for room in ['sofa', 'kitchen', 'storage']:
            with Image.open(ASSETS / f'{room}-v3-day.webp') as day, Image.open(ASSETS / f'{room}-v3-night.webp') as night:
                self.assertEqual(day.size, night.size)
                self.assertEqual(day.width / day.height, 1.5)

    def test_props_really_have_transparent_backgrounds(self):
        for prop in ['cup', 'teapot', 'book', 'blanket', 'blanket-lift', 'drawer']:
            with Image.open(ASSETS / 'props' / f'{prop}.png') as im:
                self.assertEqual(im.mode, 'RGBA')
                alpha = im.getchannel('A')
                self.assertEqual(alpha.getextrema()[0], 0)
                self.assertGreater(alpha.getextrema()[1], 240)
                self.assertGreater(sum(a == 0 for a in alpha.getdata()), 0)

    def test_boarding_frames_and_contact_baselines(self):
        for skin in range(9):
            with Image.open(ASSETS / 'animation' / f'pet-{skin}-idle.png') as im:
                box = im.getchannel('A').point(lambda a: 255 if a > 180 else 0).getbbox()
                self.assertLessEqual(abs((box[3] - 1) - 91), 1)
            if skin < 6:
                frames = [Image.open(ASSETS / 'animation' / f'pet-{skin}-board-{i}.png') for i in range(4)]
                self.assertEqual(len({hashlib.sha256(im.tobytes()).digest() for im in frames}), 4)
                self.assertTrue(all(im.size == (128, 96) for im in frames))

    def test_new_places_have_paired_backgrounds(self):
        for place in ['library', 'outdoors']:
            with Image.open(ASSETS / f'{place}-day.webp') as day, Image.open(ASSETS / f'{place}-night.webp') as night:
                self.assertEqual(day.size, night.size)
                self.assertEqual(day.width / day.height, 1.5)

    def test_no_background_rectangle_lifting_remains(self):
        code = (ASSETS.parent / 'app.js').read_text()
        start, end = code.index('function liftObject('), code.index('async function run(')
        self.assertNotIn('clipPath', code[start:end])
        self.assertNotIn('sceneAsset()', code[start:end])
        self.assertIn('blanket-lift.png', code[start:end])

if __name__ == '__main__':
    unittest.main()
