import importlib.util
import io
import pathlib
import tarfile
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("archive_check", pathlib.Path(__file__).parents[1] / "deploy/linux/archive-check.py")
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


class ArchiveTests(unittest.TestCase):
    def check_members(self, names, mode="release", accepted=False):
        with tempfile.TemporaryDirectory() as directory:
            path = pathlib.Path(directory) / "test.tar.gz"
            with tarfile.open(path, "w:gz") as archive:
                for name, kind in names:
                    info = tarfile.TarInfo(name)
                    info.type = kind
                    if kind in (tarfile.SYMTYPE, tarfile.LNKTYPE):
                        info.linkname = "../../outside"
                    archive.addfile(info, io.BytesIO(b"") if info.isfile() else None)
            if accepted:
                checker.validate(path, mode)
            else:
                with self.assertRaises(ValueError):
                    checker.validate(path, mode)

    def test_nextjs_auth_ellipsis_is_accepted(self):
        self.check_members([("./src/app/api/auth/[...nextauth]/route.ts", tarfile.REGTYPE)], accepted=True)

    def test_traversal_absolute_and_backslash_are_rejected(self):
        for name in ("src/../private", "/absolute", "src/./file", "src\\..\\private", "../escape"):
            with self.subTest(name=name):
                self.check_members([(name, tarfile.REGTYPE)])

    def test_symlinks_hardlinks_special_and_duplicate_rejected(self):
        for kind in (tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.CHRTYPE):
            with self.subTest(kind=kind):
                self.check_members([("src/file", kind)])
        self.check_members([("src/file", tarfile.REGTYPE), ("./src/file", tarfile.REGTYPE)])

    def test_forbidden_paths_and_backup_validation(self):
        for name in ("src/.env.local", "src/app/dev/page.tsx", "scripts/seed.ts", "secrets.json", "node_modules/a"):
            with self.subTest(name=name):
                self.check_members([(name, tarfile.REGTYPE)])
        self.check_members([("database.dump", tarfile.REGTYPE), ("photos/image..jpg", tarfile.REGTYPE)], "backup", True)
        self.check_members([("photos/../database.dump", tarfile.REGTYPE)], "backup")
        self.check_members([("photos/link", tarfile.SYMTYPE)], "backup")


if __name__ == "__main__":
    unittest.main()
