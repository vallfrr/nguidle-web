"""SQLite store for one browser save profile."""

import base64
from contextlib import closing
import hashlib
import json
import sqlite3
import sys
import time

KEYS = tuple(f"slots/slot-{i}.txt" for i in range(1, 6)) + (
    "NGUSaveSteam.txt", "NGUSave.txt", "autosave-slot.txt", "prefs.json", "achievements.json",
)
MAX_SAVE = 16 * 1024 * 1024
LEASE_SECONDS = 120
# A device that opens a save in use asks the other one to save and leave; past this, it takes the save anyway
# (the other device is asleep or offline and has nothing newer than its last autosave).
HANDOVER_SECONDS = 10
# A request stops counting when the asking device stops repeating it (its tab was closed).
HANDOVER_FRESH = 5
# One copy of the profile per period of BACKUP_HOURS with a change, the last BACKUPS of them.
BACKUP_HOURS = 6
BACKUPS = 56
# The autosave of the previous game, kept when another game takes the only autosave. Not sent to the pages.
PREVIOUS_AUTOSAVE = "before-load.txt"


class Rejected(ValueError):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def whole_save(value):
    """Whether a text is a complete save of the game: base64 of a .NET serialized object, from its header to its end mark."""
    try:
        data = base64.b64decode(value.strip(), validate=True)
    except ValueError:
        return False
    return data.startswith(b"\0\1\0\0\0\xff\xff\xff\xff") and data.endswith(b"\x0b")


class Profile:
    def __init__(self, location):
        location.mkdir(parents=True, exist_ok=True)
        self.database = location / "browser-profile.sqlite3"
        with closing(self.connect()) as db, db:
            db.execute("PRAGMA journal_mode = WAL")
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS files (name TEXT PRIMARY KEY, value TEXT)")
            if "modified" not in {row[1] for row in db.execute("PRAGMA table_info(files)")}:
                db.execute("ALTER TABLE files ADD COLUMN modified INTEGER NOT NULL DEFAULT 0")
            db.execute("CREATE TABLE IF NOT EXISTS leases (slot INTEGER PRIMARY KEY, owner TEXT, until REAL)")
            lease_columns = {row[1] for row in db.execute("PRAGMA table_info(leases)")}
            for column, kind in (("wanted", "TEXT"), ("wanted_since", "REAL"), ("wanted_seen", "REAL")):
                if column not in lease_columns:
                    db.execute(f"ALTER TABLE leases ADD COLUMN {column} {kind}")
            db.execute("CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY)")
            if db.execute("INSERT OR IGNORE INTO settings VALUES ('legacy-imported')").rowcount:
                legacy = [location / name for name in ("NGUSaveSteam.txt", "NGUSave.txt")]
                valid = [path for path in legacy if path.is_file() and not path.is_symlink() and path.stat().st_size <= MAX_SAVE]
                autosave = max(valid, key=lambda path: path.stat().st_mtime_ns, default=None)
                for name in KEYS:
                    path = location / name
                    if path in legacy and path != autosave:
                        continue
                    if path.is_file() and not path.is_symlink() and path.stat().st_size <= MAX_SAVE:
                        db.execute("INSERT INTO files VALUES (?, ?, ?)", (
                            name, path.read_bytes().decode("utf-8-sig"), path.stat().st_mtime_ns // 1_000_000,
                        ))

    def previous_autosave(self):
        with closing(self.connect()) as db:
            row = db.execute("SELECT value FROM files WHERE name = ?", (PREVIOUS_AUTOSAVE,)).fetchone()
        return row and row[0]

    def connect(self):
        db = sqlite3.connect(self.database, timeout=10)
        db.execute("PRAGMA synchronous = FULL")  # a power cut never loses a confirmed save
        return db

    def query(self, action, owner, request):
        if action in ("write", "autosave"):
            try:
                self.backup()  # before the period's first change, so a bad write stays recoverable
            except (OSError, sqlite3.Error) as error:
                print(f"Warning: save backup failed: {error}", file=sys.stderr, flush=True)
        return self._query(action, owner, request)

    def backup(self):
        """Keep a copy of the profile every BACKUP_HOURS hours, next to it."""
        folder = self.database.parent / "backups"
        now = time.localtime()
        target = folder / f"profile-{time.strftime('%Y-%m-%d', now)}-{now.tm_hour // BACKUP_HOURS * BACKUP_HOURS:02}h.sqlite3"
        if target.exists():
            return
        folder.mkdir(exist_ok=True)
        pending = target.with_suffix(".pending")
        with closing(self.connect()) as source, closing(sqlite3.connect(pending)) as copy:
            source.backup(copy)
        pending.replace(target)
        for old in sorted(folder.glob("profile-*.sqlite3"))[:-BACKUPS]:
            old.unlink()

    def _query(self, action, owner, request):
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            now = time.time()
            entries = dict(db.execute("SELECT name, value FROM files"))
            leases = {row[0]: row[1:] for row in db.execute(
                "SELECT slot, owner, until, wanted, wanted_since, wanted_seen FROM leases")}
            holders = {slot: lease[0] for slot, lease in leases.items() if lease[1] > now}
            auto = self.auto_slot(entries)
            auto, waiting = self._apply_action(db, action, owner, request, now, entries, leases, holders, auto)
            # Slots held here that another device is asking for: this device saves and leaves.
            handover = sorted(
                slot for slot, (holder, until, wanted, since, seen) in leases.items()
                if holder == owner and until > now and wanted not in (None, owner) and now - seen < HANDOVER_FRESH
            )
            entries.pop(PREVIOUS_AUTOSAVE, None)
            modified = {name: stamp or int(now * 1000) for name, stamp in db.execute("SELECT name, modified FROM files") if name in entries}
            version = hashlib.sha256(json.dumps(sorted(modified.items())).encode()).hexdigest()
            if waiting:
                result = None
            elif action == "status":
                result = {"locked": [], "handover": handover, "autoSlot": auto, "version": version}
            else:
                result = {
                    "locked": [], "handover": handover, "autoSlot": auto,
                    "files": entries,
                    "modified": modified, "version": version,
                    "revisions": {name: self.revision(value) for name, value in entries.items()},
                }
        if waiting:
            raise Rejected(425, "Closing the game on the other device...")
        return result

    def _apply_action(self, db, action, owner, request, now, entries, leases, holders, auto):
        if action in ("claim", "release", "renew", "write", "autosave"):
            slot = request.get("slot")
            if (action != "write" or slot is not None) and (type(slot) is not int or not 0 <= slot <= 5):
                raise ValueError("Choose a valid slot.")
            if action == "claim":
                # The autosave entry (slot 0) and the numbered slot it belongs to are the same game.
                linked = {slot} | ({auto} if slot == 0 and auto else set()) | ({0} if auto and slot == auto else set())
                others = [held for held in sorted(linked) if holders.get(held, owner) != owner]
                if any(not self._handed_over(db, leases[held], held, owner, now) for held in others):
                    return auto, True
                for held in others:
                    db.execute("DELETE FROM leases WHERE slot = ?", (held,))
                    holders.pop(held)
                db.execute("INSERT OR REPLACE INTO leases (slot, owner, until) VALUES (?, ?, ?)", (slot, owner, now + LEASE_SECONDS))
                holders[slot] = owner
            elif action == "release":
                if leases.get(slot, (None, 0))[0] == owner:
                    db.execute("DELETE FROM leases WHERE slot = ?", (slot,))
                    holders.pop(slot, None)
            elif action in ("renew", "autosave"):
                # A disconnected tab can renew after expiry if nobody else claimed the slot.
                previous_owner = leases.get(slot, (None, 0))[0]
                if (previous_owner if action == "renew" else holders.get(slot)) != owner:
                    raise Rejected(423, "This save was opened on another device.")
                db.execute("UPDATE leases SET until = ? WHERE slot = ?", (now + LEASE_SECONDS, slot))
                holders[slot] = owner
                if action == "autosave":
                    value = self.validate(request.get("save"))
                    if not value:
                        raise ValueError("Autosave is empty.")
                    if not whole_save(value):
                        raise ValueError("Damaged autosave refused: the previous one is kept.")
                    previous = entries.get("NGUSaveSteam.txt") or entries.get("NGUSave.txt")
                    if previous and auto != slot:
                        self.put(db, entries, PREVIOUS_AUTOSAVE, previous)
                    metadata = f"{slot}\n{hashlib.md5(value.encode()).hexdigest()}"
                    self.put(db, entries, "NGUSaveSteam.txt", value)
                    self.put(db, entries, "NGUSave.txt", None)
                    self.put(db, entries, "autosave-slot.txt", metadata)
                    auto = slot
            else:
                auto = self._write_changes(db, entries, holders, owner, request, slot, auto)
        return auto, False

    @staticmethod
    def _handed_over(db, lease, slot, owner, now):
        """Ask the device holding `slot` to save and leave. True once it is time to take the slot anyway."""
        wanted, since, seen = lease[2:]
        if wanted != owner or seen is None or now - seen >= HANDOVER_FRESH:
            since = now
        db.execute("UPDATE leases SET wanted = ?, wanted_since = ?, wanted_seen = ? WHERE slot = ?", (owner, since, now, slot))
        return now - since >= HANDOVER_SECONDS

    def _write_changes(self, db, entries, holders, owner, request, slot, auto):
        if slot is not None and holders.get(slot) != owner:
            raise Rejected(423, "The save lock expired or another device took it.")
        changes = request.get("changes")
        if not isinstance(changes, dict) or not changes or len(changes) > len(KEYS):
            raise ValueError("Invalid save changes.")
        for name, change in changes.items():
            if name not in KEYS or not isinstance(change, dict):
                raise ValueError("Invalid save file.")
            if name.startswith("slots/"):
                target = int(name[11])
                if holders.get(target, owner) != owner:
                    raise Rejected(423, "This save is in use on another device.")
            elif name not in ("prefs.json", "achievements.json"):
                raise ValueError("Use the autosave operation for the autosave.")
            current = entries.get(name)
            stale = change.get("revision") != self.revision(current)
            if stale and name == "prefs.json":
                continue
            if stale and name != "achievements.json":
                raise Rejected(409, "The save was changed on another device. Open the slot again.")
            value = self.validate(change.get("value"))
            if name.startswith("slots/") and value is not None and not whole_save(value):
                raise ValueError("Damaged save refused: the previous one is kept.")
            if name == "achievements.json":
                value = self.merge_achievements(current, value)
            self.put(db, entries, name, value)
            if name.startswith("slots/") and value is None and target == auto:
                save = entries.get("NGUSaveSteam.txt") or entries.get("NGUSave.txt")
                self.put(db, entries, "autosave-slot.txt", "0\n" + hashlib.md5(save.encode()).hexdigest())
                auto = 0
        return auto

    @staticmethod
    def auto_slot(entries):
        save = entries.get("NGUSaveSteam.txt") or entries.get("NGUSave.txt")
        if not save:
            return 0
        metadata = entries.get("autosave-slot.txt", "").splitlines()
        if len(metadata) == 2 and metadata[0] in "0 1 2 3 4 5".split():
            if metadata[1] == hashlib.md5(save.encode()).hexdigest():
                return int(metadata[0])
        return 0

    @staticmethod
    def validate(value):
        if value is not None and (not isinstance(value, str) or len(value.encode()) > MAX_SAVE):
            raise ValueError("Invalid save size.")
        return value

    @staticmethod
    def merge_achievements(previous, saved):
        ids = set()
        for raw in (previous, saved):
            if raw is None:
                continue
            values = json.loads(raw)
            if not isinstance(values, list) or any(type(value) is not int for value in values):
                raise ValueError("Invalid achievements file.")
            ids.update(values)
        return json.dumps(sorted(ids), separators=(",", ":"))

    @staticmethod
    def revision(value):
        return hashlib.sha256(value.encode()).hexdigest() if value is not None else None

    @staticmethod
    def put(db, entries, name, value):
        if value is None:
            db.execute("DELETE FROM files WHERE name = ?", (name,))
            entries.pop(name, None)
        else:
            db.execute("INSERT OR REPLACE INTO files VALUES (?, ?, ?)", (name, value, time.time_ns() // 1_000_000))
            entries[name] = value
