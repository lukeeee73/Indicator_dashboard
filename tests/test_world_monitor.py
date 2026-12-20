import io
import json
import unittest
import zipfile

from scripts.world_monitor import OUT, read_bis, read_wdi, validate


class WorldMonitorTests(unittest.TestCase):
    def test_monthly_change_only_and_no_gap_filling(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as z:
            z.writestr('bis.csv', 'FREQ,Frequency,REF_AREA,Area,UNIT_MEASURE,2025-01,2025-02\n'
                       'M,Monthly,KR,Korea,771,0,NaN\n'
                       'M,Monthly,KR,Korea,628,100,110\n'
                       'A,Annual,US,USA,771,5,6\n')
        self.assertEqual(list(read_bis(buf.getvalue(), 'cpi')), [('KR', '2025-01', 0)])

    def test_reject_partial_download(self):
        with self.assertRaises(ValueError):
            list(read_wdi('[{"pages":2,"sourceid":"2"},[]]'))

    def test_reject_incomplete_panel(self):
        panel = json.loads(OUT.read_text())
        validate(panel, {})
        with self.assertRaises(ValueError):
            validate({'KR': panel['KR']}, panel)
