import json
import struct
import unittest

from routing_audit import paired, tensor_bytes


class AuditTests(unittest.TestCase):
    def test_flips_and_ties(self):
        rows = [{"A": .5, "B": .5}] * 4
        self.assertEqual(paired(rows, "AABB", .5, "ABAB"), {
            "standaloneMisses": 0, "replyMisses": 2, "fixed": 1, "broke": 1, "rankAuc": .5})

    def test_reversed_rank(self):
        rows = [{"A": .1, "B": .9}, {"A": .8, "B": .2}]
        self.assertEqual(paired(rows, "AB", .5, "AB")["rankAuc"], 0)
        self.assertEqual(paired(rows, "BA", .5, "AB")["rankAuc"], 1)

    def test_invalid_inputs(self):
        for item in ({"A": .2, "B": .3}, {"A": -1, "B": 2}, {"A": float("nan"), "B": .2}):
            with self.assertRaises(ValueError):
                paired([item, item], "AB", .5, "AB")

    def test_payload(self):
        header = json.dumps({"w": {"dtype": "F16", "shape": [2], "data_offsets": [0, 4]}}).encode()
        blob = struct.pack("<Q", len(header)) + header + bytes(4)
        self.assertEqual(tensor_bytes(blob), 4)
        for broken in (blob[:-1], blob + b"x"):
            with self.assertRaises(ValueError):
                tensor_bytes(broken)


if __name__ == "__main__":
    unittest.main()
