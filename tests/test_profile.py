import base64
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from profile_store import HANDOVER_FRESH, HANDOVER_SECONDS, LEASE_SECONDS, Profile, Rejected, whole_save
from server import PUBLIC, STATIC, is_loopback, trusted_host


class BindingTests(unittest.TestCase):
    def test_only_loopback_addresses_are_treated_as_local(self):
        for address in ("localhost", "127.0.0.1", "[::1]"):
            self.assertTrue(is_loopback(address), address)
        for address in ("0.0.0.0", "192.168.0.20", "[::]", "example.test"):
            self.assertFalse(is_loopback(address), address)

    def test_every_page_file_and_the_icons_of_the_installed_game_are_served(self):
        for name in STATIC.values():
            self.assertTrue((PUBLIC / name).is_file(), name)
        manifest = json.loads((PUBLIC / "manifest.webmanifest").read_text(encoding="utf-8"))
        for icon in manifest["icons"]:
            self.assertIn(icon["src"], STATIC)

    def test_foreign_domains_cannot_reach_the_server(self):
        for host in ("localhost:8080", "127.0.0.1", "192.168.1.5:8080", "[::1]:8080", "nas", "game.localhost", "play.example.com"):
            self.assertTrue(trusted_host(host, "play.example.com"), host)
        for host in ("", "evil.example", "192.168.1.5.evil.example", "play.example.com.evil"):
            self.assertFalse(trusted_host(host, "play.example.com"), host)


class ProfileTests(unittest.TestCase):
    def setUp(self):
        scratch = Path(__file__).resolve().parents[1] / "out"
        scratch.mkdir(exist_ok=True)
        folder = TemporaryDirectory(dir=scratch)
        self.addCleanup(folder.cleanup)
        self.location = Path(folder.name)
        self.profile = Profile(self.location)
        # These tests are about who may write and what is kept: short readable texts stand for the saves.
        whole = patch("profile_store.whole_save", return_value=True)
        whole.start()
        self.addCleanup(whole.stop)

    def query(self, operation, owner="desktop", **request):
        return self.profile.query(operation, owner, request)

    def write(self, value, revision=None, owner="desktop", slot=None):
        return self.query("write", owner, slot=slot, changes={
            "slots/slot-1.txt": {"value": value, "revision": revision},
        })

    def test_a_new_device_takes_the_save_once_the_other_one_leaves(self):
        with patch("profile_store.time.time", return_value=100):
            self.query("claim", slot=1)
            with self.assertRaises(Rejected) as waiting:
                self.query("claim", "phone", slot=1)
            self.assertEqual(waiting.exception.status, 425)
            self.assertEqual(self.query("status", "phone")["locked"], [])
            # The desktop is told, saves and leaves; the phone gets the slot at once.
            self.assertEqual(self.query("status")["handover"], [1])
            self.write("desktop progress", slot=1)
            self.query("release", slot=1)
            mine = self.query("claim", "phone", slot=1)
        self.assertEqual(mine["files"]["slots/slot-1.txt"], "desktop progress")
        self.assertEqual(mine["handover"], [])
        with self.assertRaises(Rejected) as late:
            self.query("renew", slot=1)
        self.assertEqual(late.exception.status, 423)

    def test_a_silent_device_loses_the_save_after_the_handover_delay(self):
        with patch("profile_store.time.time", return_value=100):
            self.query("claim", slot=2)
            with self.assertRaises(Rejected):
                self.query("claim", "phone", slot=2)
        for second in range(1, HANDOVER_SECONDS):
            with patch("profile_store.time.time", return_value=100 + second), self.assertRaises(Rejected):
                self.query("claim", "phone", slot=2)
        with patch("profile_store.time.time", return_value=100 + HANDOVER_SECONDS):
            self.query("claim", "phone", slot=2)
            with self.assertRaises(Rejected) as fenced:
                self.query("autosave", slot=2, save="late")
            self.assertEqual(fenced.exception.status, 423)

    def test_an_abandoned_request_does_not_send_the_other_device_away(self):
        with patch("profile_store.time.time", return_value=100):
            self.query("claim", slot=3)
            with self.assertRaises(Rejected):
                self.query("claim", "phone", slot=3)
        with patch("profile_store.time.time", return_value=100 + HANDOVER_FRESH):
            self.assertEqual(self.query("renew", slot=3)["handover"], [])
        # Asking again later starts a new delay.
        with patch("profile_store.time.time", return_value=200), self.assertRaises(Rejected):
            self.query("claim", "phone", slot=3)

    def test_the_autosave_entry_and_its_slot_are_one_game(self):
        with patch("profile_store.time.time", return_value=100):
            self.query("claim", slot=4)
            self.query("autosave", slot=4, save="first")
            with self.assertRaises(Rejected):
                self.query("claim", "phone", slot=0)
            self.assertEqual(self.query("status")["handover"], [4])
            self.query("release", slot=4)
            self.query("claim", "phone", slot=0)

    def test_autosave_tracks_owner_and_lease_expiry_fences_old_browser(self):
        with patch("profile_store.time.time", return_value=200):
            self.query("claim", slot=3)
            self.query("autosave", slot=3, save="first")
            with self.assertRaises(Rejected):
                self.query("autosave", "phone", slot=3, save="unsaved")
        with patch("profile_store.time.time", return_value=200 + LEASE_SECONDS + 1):
            self.query("claim", "phone", slot=3)
            with self.assertRaises(Rejected):
                self.query("autosave", slot=3, save="late")
            latest = self.query("autosave", "phone", slot=3, save="newer")
        self.assertEqual(latest["autoSlot"], 3)
        self.assertEqual(latest["files"]["NGUSaveSteam.txt"], "newer")

    def test_stale_changes_never_replace_a_slot(self):
        old = self.write("first")["revisions"]["slots/slot-1.txt"]
        latest = self.write("newest", revision=old, owner="phone")
        with self.assertRaises(Rejected) as conflict:
            self.write("old", revision=old)
        self.assertEqual(conflict.exception.status, 409)
        self.assertEqual(self.query("profile")["files"], latest["files"])

    def test_same_browser_can_renew_after_outage_if_slot_was_not_claimed(self):
        with patch("profile_store.time.time", return_value=200):
            self.query("claim", slot=5)
        with patch("profile_store.time.time", return_value=200 + LEASE_SECONDS + 1):
            self.query("renew", slot=5)
            with self.assertRaises(Rejected):
                self.query("claim", "phone", slot=5)

    def test_platform_achievements_merge_without_touching_slot_revisions(self):
        self.query("write", changes={"achievements.json": {"value": "[1]"}})
        merged = self.query("write", "phone", changes={
            "achievements.json": {"value": "[2]", "revision": None},
            "slots/slot-4.txt": {"value": "save on phone", "revision": None},
        })
        self.assertEqual(merged["files"]["achievements.json"], "[1,2]")
        self.assertEqual(merged["files"]["slots/slot-4.txt"], "save on phone")

    def test_delete_releases_number_but_keeps_existing_autosave(self):
        self.query("claim", slot=1)
        current = self.write("manual", slot=1)
        self.query("autosave", slot=1, save="autosaved")
        self.query("release", slot=1)
        after = self.write(None, revision=current["revisions"]["slots/slot-1.txt"])
        self.assertEqual(after["files"]["NGUSaveSteam.txt"], "autosaved")
        self.assertNotIn("slots/slot-1.txt", after["files"])
        self.assertEqual(after["autoSlot"], 0)

    def test_flat_file_migrates_once_and_survives_restart(self):
        with TemporaryDirectory(dir=self.location) as folder:
            location = Path(folder)
            (location / "slots").mkdir()
            source = location / "slots/slot-1.txt"
            source.write_text("desktop save", encoding="utf-8")
            self.profile = Profile(location)
            imported = self.query("profile")
            self.assertEqual(imported["files"]["slots/slot-1.txt"], "desktop save")
            self.assertGreater(imported["modified"]["slots/slot-1.txt"], 0)
            self.write(None, revision=imported["revisions"]["slots/slot-1.txt"])
            self.profile = Profile(location)
            self.assertEqual(self.query("profile")["files"], {})
            self.assertEqual(source.read_text(encoding="utf-8"), "desktop save")

    def test_a_save_comes_back_identical_to_the_byte(self):
        # A save is a text file in the game's own format: the server stores and returns it as is (D5).
        # Realistic size (125 KB of base64), with the line endings and spaces a hand-edited file might carry.
        body = base64.b64encode(os.urandom(93_000)).decode()
        saves = (body, body + "\n", body + "\r\n", " " + body + " ")
        for slot, save in enumerate(saves, start=1):
            self.query("claim", slot=slot)
            written = self.query("write", slot=slot, changes={f"slots/slot-{slot}.txt": {"value": save, "revision": None}})
            self.assertEqual(written["files"][f"slots/slot-{slot}.txt"].encode(), save.encode())
        self.query("claim", slot=5)
        self.query("autosave", slot=5, save=body + "\n")
        self.profile = Profile(self.location)  # restart: everything is read back from SQLite
        files = self.query("profile")["files"]
        for slot, save in enumerate(saves, start=1):
            self.assertEqual(files[f"slots/slot-{slot}.txt"].encode(), save.encode())
        self.assertEqual(files["NGUSaveSteam.txt"].encode(), (body + "\n").encode())

    def test_a_flat_file_migrates_to_the_byte_even_with_windows_line_endings(self):
        with TemporaryDirectory(dir=self.location) as folder:
            location = Path(folder)
            (location / "slots").mkdir()
            (location / "slots/slot-1.txt").write_bytes(b"first\r\nsecond\r\n")
            self.profile = Profile(location)
            self.assertEqual(self.query("profile")["files"]["slots/slot-1.txt"].encode(), b"first\r\nsecond\r\n")

    def test_a_damaged_save_never_replaces_a_good_one(self):
        good = base64.b64encode(b"\0\1\0\0\0\xff\xff\xff\xff" + b"save" * 750 + b"\x0b").decode()
        self.query("claim", slot=1)
        with patch("profile_store.whole_save", whole_save):
            self.query("autosave", slot=1, save=good + "\n")
            slot = self.write(good, slot=1)["revisions"]["slots/slot-1.txt"]
            for bad in (good[:-8], good[:1000], good[4:], "undefined", "<html>502</html>", " "):
                with self.assertRaises(ValueError, msg=bad[:20]):
                    self.query("autosave", slot=1, save=bad)
                with self.assertRaises(ValueError, msg=bad[:20]):
                    self.write(bad, slot, slot=1)
            files = self.query("profile")["files"]
        self.assertEqual((files["NGUSaveSteam.txt"], files["slots/slot-1.txt"]), (good + "\n", good))

    def test_loading_another_game_keeps_the_autosave_it_replaces(self):
        self.query("claim", slot=2)
        self.query("autosave", slot=2, save="long game")
        self.assertIsNone(self.profile.previous_autosave())
        self.query("release", slot=2)
        self.query("claim", slot=3)
        self.query("autosave", slot=3, save="other game")
        latest = self.query("autosave", slot=3, save="other game, later")
        self.assertEqual(self.profile.previous_autosave(), "long game")
        self.assertEqual(latest["files"]["NGUSaveSteam.txt"], "other game, later")
        self.assertNotIn("before-load.txt", latest["files"])

    def test_the_periods_first_write_keeps_the_previous_profile_and_old_copies_expire(self):
        backups = self.location / "backups"
        backups.mkdir()
        for day in range(1, 60):
            (backups / f"profile-2025-{day // 28 + 1:02}-{day % 28 + 1:02}-06h.sqlite3").write_bytes(b"")
        self.write("before")
        revision = self.query("profile")["revisions"]["slots/slot-1.txt"]
        self.write("after", revision)  # same period: the copy is not replaced
        copies = sorted(backups.glob("profile-*.sqlite3"))
        self.assertEqual(len(copies), 56)
        restored = Profile.__new__(Profile)
        restored.database = copies[-1]
        self.assertNotIn("slots/slot-1.txt", restored._query("profile", "desktop", {})["files"])


if __name__ == "__main__":
    unittest.main()
