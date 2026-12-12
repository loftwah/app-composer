import unittest

from score import blind_patch


class Blinding(unittest.TestCase):
    def test_long_campaign_ids_stay_distinct_when_git_metadata_is_removed(self):
        patch = """diff --git a/check.mjs b/check.mjs
index 89a123f..bc913aa 100644
+const ids = ['9007199254740995','9007199254740996'];
+const source = 'acbd1234fedc5678';
"""
        cleaned = blind_patch(patch)
        self.assertIn("['9007199254740995','9007199254740996']", cleaned)
        self.assertNotIn("index ", cleaned)
        self.assertNotIn("acbd1234", cleaned)
