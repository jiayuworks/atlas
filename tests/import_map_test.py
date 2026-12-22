"""Run from the repository root with the optional importer dependencies installed."""
from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
import tempfile
from unittest import TestCase, main
from uuid import uuid4

import numpy as np
from PIL import Image
import rasterio

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
from example_map import create


class MapTest(TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)/'input'
        create(self.folder)
        self.name = 'check-'+uuid4().hex
        self.dest = ROOT/'data'/self.name
        self.addCleanup(shutil.rmtree, self.dest, True)
        self.addCleanup(shutil.rmtree, ROOT/'build-local'/self.name, True)

    def run_import(self, *args, error=None):
        result = subprocess.run([sys.executable, 'tools/import_map.py', self.name,
                                 self.folder/'areas.geojson', self.folder/'dem.tif', *args],
                                cwd=ROOT, capture_output=True, text=True)
        if error:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(error, result.stderr)
        else:
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_projection_and_pick(self):
        self.run_import()
        self.run_import(error='already exists')
        pack = json.loads((self.dest/'atlas.json').read_text())
        self.assertEqual([r['id'] for r in pack['regions']], ['west', 'east'])
        z = np.asarray(Image.open(self.dest/'z.png'))
        self.assertEqual(z.shape,(751,1001))
        y,x = np.unravel_index(z.argmax(),z.shape)
        # The synthetic peak is at the center of the main eastern island.
        np.testing.assert_allclose([x*4,y*4],pack['regions'][1]['point'],atol=12)
        subprocess.run(['node','node_modules/vite/bin/vite.js','build','--mode','offline'],
                       cwd=ROOT,env=dict(os.environ,ATLAS_PACK=self.name),check=True)
        subprocess.run(['node','tests/import-ui.mjs',self.name],cwd=ROOT,check=True)

    def test_incomplete_dem(self):
        with rasterio.open(self.folder/'dem.tif','r+') as src:
            arr = src.read(1)
            arr[:,:500] = src.nodata
            src.write(arr,1)
        self.run_import(error='DEM covers only')
        self.assertFalse(self.dest.exists())

    def test_template(self):
        f = self.folder/'atlas.json'
        self.run_import('--template',ROOT/'data/demo/atlas.json',error='Missing feature')
        self.assertFalse(self.dest.exists())
        pack = json.loads((ROOT/'data/demo/atlas.json').read_text())
        pack['regions'] = pack['regions'][:2]
        east, west = pack['regions']
        east.update(id='east',children=[])
        west.update(id='west',children=[dict(id=i,name=i) for i in ['south','north']])
        pack['organizations'] = [dict(id='org',name='Study',regionId='west')]
        pack['people'] = [dict(id='member',name='A',role='B',bio='C',organizationId='org',
                               history=[dict(year=100,regionId='east',label='D')])]
        f.write_text(json.dumps(pack))
        self.run_import('--template',f)
        result = json.loads((self.dest/'atlas.json').read_text())
        self.assertEqual(result['people'],pack['people'])
        self.assertEqual(result['regions'][1]['gdp'],west['gdp'])
        self.assertGreater(result['regions'][0]['point'][0],2000)
        self.assertGreater(result['regions'][1]['children'][0]['point'][1],1450)


if __name__=='__main__':
    main()
