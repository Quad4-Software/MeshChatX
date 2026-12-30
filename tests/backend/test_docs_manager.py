# SPDX-License-Identifier: 0BSD

import os
import shutil
import zipfile
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from meshchatx.src.backend.docs_manager import (
    DOCS_STORAGE_FAILED_MESSAGE,
    DOCS_UPLOAD_FAILED_MESSAGE,
    MAX_DOCS_SEARCH_RESULTS,
    DocsManager,
)


@pytest.fixture
def temp_dirs(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    docs_dir = public_dir / "reticulum-docs"
    docs_dir.mkdir()
    return str(public_dir), str(docs_dir)


@pytest.fixture
def docs_manager(temp_dirs):
    public_dir, _ = temp_dirs
    config = MagicMock()
    return DocsManager(config, public_dir)


def test_docs_manager_initialization(docs_manager, temp_dirs):
    _, docs_dir = temp_dirs
    assert docs_manager.docs_dir == os.path.join(docs_dir, "current")
    assert os.path.exists(docs_dir)
    assert docs_manager.upload_status == "idle"


def test_docs_manager_storage_dir_fallback(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(storage_dir))

    assert dm.docs_dir == os.path.join(str(storage_dir), "reticulum-docs", "current")
    assert dm.meshchatx_docs_dir == os.path.join(str(storage_dir), "meshchatx-docs")
    assert dm.bundled_docs_dir == os.path.join(
        str(public_dir),
        "reticulum-docs-bundled",
        "current",
    )
    assert os.path.exists(dm.docs_base_dir)
    assert os.path.exists(dm.meshchatx_docs_dir)


def test_has_bundled_docs_falls_back_to_public(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html></html>")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(storage_dir))

    assert dm.has_bundled_docs() is True
    assert dm.has_user_docs() is False
    assert dm.has_docs() is True

    resolved = dm.find_docs_file("index.html")
    assert resolved == os.path.realpath(str(bundled / "index.html"))


def test_user_docs_take_precedence_over_bundled(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html>bundled</html>")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(storage_dir))
    user_index = os.path.join(dm.docs_dir, "index.html")
    os.makedirs(dm.docs_dir, exist_ok=True)
    with open(user_index, "w") as f:
        f.write("<html>user</html>")

    resolved = dm.find_docs_file("index.html")
    assert resolved == os.path.realpath(user_index)


def test_find_docs_file_rejects_traversal(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html></html>")
    (tmp_path / "secret.txt").write_text("nope")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    assert dm.find_docs_file("../../secret.txt") is None
    assert dm.find_docs_file("..") is None
    assert dm.find_docs_file("missing.html") is None
    if os.name != "nt":
        link = bundled / "escape.html"
        os.symlink(tmp_path / "secret.txt", link)
        assert dm.find_docs_file("escape.html") is None


def test_docs_manager_readonly_public_dir_handling(tmp_path):
    public_dir = tmp_path / "readonly_public"
    public_dir.mkdir()

    os.chmod(public_dir, 0o550)

    config = MagicMock()
    from unittest.mock import patch

    with patch("os.makedirs", side_effect=OSError("Read-only file system")):
        dm = DocsManager(config, str(public_dir))
        assert dm.last_error == DOCS_STORAGE_FAILED_MESSAGE

    os.chmod(public_dir, 0o755)


def test_has_docs(docs_manager, temp_dirs):
    _, docs_dir = temp_dirs
    assert docs_manager.has_docs() is False

    current_dir = os.path.join(docs_dir, "current")
    os.makedirs(current_dir, exist_ok=True)
    index_path = os.path.join(current_dir, "index.html")
    with open(index_path, "w") as f:
        f.write("<html></html>")

    assert docs_manager.has_docs() is True


def test_get_status_reports_bundled_and_user_flags(docs_manager):
    status = docs_manager.get_status()
    assert status["status"] == "idle"
    assert status["progress"] == 0
    assert status["has_docs"] is False
    assert status["has_bundled_docs"] is False
    assert status["has_user_docs"] is False


def test_upload_zip_accepts_explicit_directory_entries(docs_manager):
    import io

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("reticulum_website-main/", "")
        zf.writestr("reticulum_website-main/docs/", "")
        zf.writestr(
            "reticulum_website-main/docs/index.html",
            "<html>uploaded</html>",
        )

    assert docs_manager.upload_zip(buf.getvalue(), "v-dirs") is True
    resolved = docs_manager.find_docs_file("index.html")
    assert resolved is not None
    with open(resolved) as fh:
        assert "uploaded" in fh.read()


def _walk_files(root):
    found = set()
    if not os.path.isdir(root):
        return found
    for base, _dirs, files in os.walk(root):
        for name in files:
            found.add(os.path.realpath(os.path.join(base, name)))
    return found


def test_upload_zip_never_writes_outside_extraction(docs_manager, temp_dirs, tmp_path):
    import io

    storage_root, _docs_dir = temp_dirs
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("reticulum_website-main/docs/index.html", "<html>ok</html>")
        zf.writestr("reticulum_website-main/docs/../../evil-traversal.txt", "nope")
        zf.writestr("reticulum_website-main/../evil-sibling.txt", "nope")
        link = zipfile.ZipInfo("reticulum_website-main/docs/evil-link")
        link.external_attr = 0o120777 << 16
        zf.writestr(link, "/etc/passwd")

    before = set()
    for base, _dirs, files in os.walk(storage_root):
        for f in files:
            before.add(os.path.join(base, f))

    docs_manager.upload_zip(buf.getvalue(), "v-adversarial")

    written = set()
    for base, _dirs, files in os.walk(storage_root):
        for f in files:
            written.add(os.path.join(base, f))
    new_files = written - before
    assert not any("evil-traversal" in f for f in new_files)
    assert not any("evil-sibling" in f for f in new_files)
    assert not any("evil-link" in f for f in new_files)

    parent = os.path.dirname(str(tmp_path))
    search_roots = [str(tmp_path), parent]
    extract_root = docs_manager.docs_base_dir
    extract_real = os.path.realpath(extract_root)
    prefix = extract_real + os.sep
    for search_root in search_roots:
        for path in _walk_files(search_root):
            name = os.path.basename(path)
            if name in ("evil-traversal.txt", "evil-sibling.txt"):
                assert path.startswith(prefix), path


def test_upload_zip_extracts_and_switches_version(docs_manager):
    payload = _make_docs_zip(
        files={
            "reticulum_website-main/docs/index.html": "<html>uploaded</html>",
            "reticulum_website-main/docs/manual.html": "<html>manual</html>",
        },
    )

    assert docs_manager.upload_zip(payload, "v-test") is True
    assert docs_manager.upload_status == "completed"
    assert "v-test" in docs_manager.get_available_versions()
    resolved = docs_manager.find_docs_file("index.html")
    assert resolved is not None
    with open(resolved) as fh:
        assert "uploaded" in fh.read()


def test_clear_reticulum_docs_does_not_touch_bundled(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html>bundled</html>")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(storage_dir))

    payload = _make_docs_zip(
        files={"reticulum_website-main/docs/index.html": "<html>uploaded</html>"},
    )
    dm.upload_zip(payload, "v1")
    assert dm.has_user_docs() is True

    assert dm.clear_reticulum_docs() is True
    assert dm.has_bundled_docs() is True


def test_export_reticulum_docs_returns_none_when_empty(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(tmp_path / "storage"))
    assert dm.export_reticulum_docs() is None


def test_export_reticulum_docs_uses_upload_compatible_layout(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html>bundled</html>")
    (bundled / "manual").mkdir()
    (bundled / "manual" / "index.html").write_text("<html>chapter</html>")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), storage_dir=str(tmp_path / "storage"))

    payload = dm.export_reticulum_docs(root_folder="reticulum_manual")
    assert payload is not None

    import io as _io

    with zipfile.ZipFile(_io.BytesIO(payload)) as zf:
        names = sorted(zf.namelist())
    assert "reticulum_manual/docs/index.html" in names
    assert "reticulum_manual/docs/manual/index.html" in names
    for n in names:
        assert n.startswith("reticulum_manual/docs/")


def test_export_reticulum_docs_round_trips_through_upload(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    bundled = public_dir / "reticulum-docs-bundled" / "current"
    bundled.mkdir(parents=True)
    (bundled / "index.html").write_text("<html>shared</html>")

    config = MagicMock()
    src = DocsManager(config, str(public_dir), storage_dir=str(tmp_path / "src"))
    payload = src.export_reticulum_docs()
    assert payload is not None

    other_public = tmp_path / "other_public"
    other_public.mkdir()
    other = DocsManager(
        config,
        str(other_public),
        storage_dir=str(tmp_path / "other_storage"),
    )
    assert other.upload_zip(payload, "shared-from-peer") is True
    assert "shared-from-peer" in other.get_available_versions()
    resolved = other.find_docs_file("index.html")
    assert resolved is not None
    with open(resolved) as fh:
        assert "shared" in fh.read()


def _make_docs_zip(files: dict[str, str]) -> bytes:
    import io

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        for path, content in files.items():
            zf.writestr(path, content)
    return buf.getvalue()


def create_mock_zip(zip_path, file_list):
    with zipfile.ZipFile(zip_path, "w") as zf:
        for file_path in file_list:
            zf.writestr(file_path, "test content")


def _assert_extract_stayed_in_tree(docs_manager, tmp_path, before):
    extract_real = os.path.realpath(docs_manager.docs_base_dir)
    prefix = extract_real + os.sep
    after = _walk_files(str(tmp_path))
    escaped = []
    for path in after - before:
        if path == extract_real or path.startswith(prefix):
            continue
        escaped.append(path)
    assert escaped == []


@settings(
    deadline=None,
    suppress_health_check=[
        HealthCheck.filter_too_much,
        HealthCheck.function_scoped_fixture,
    ],
)
@given(
    root_folder_name=st.text(min_size=1, max_size=50).filter(
        lambda x: "/" not in x and "\x00" not in x and x not in [".", ".."],
    ),
    docs_file=st.text(min_size=1, max_size=50).filter(
        lambda x: "/" not in x and "\x00" not in x,
    ),
)
def test_extract_docs_fuzzing(
    docs_manager,
    temp_dirs,
    tmp_path,
    root_folder_name,
    docs_file,
):
    _, docs_dir = temp_dirs
    zip_path = os.path.join(docs_dir, "test.zip")

    zip_files = [
        f"{root_folder_name}/",
        f"{root_folder_name}/docs/",
        f"{root_folder_name}/docs/{docs_file}",
    ]

    create_mock_zip(zip_path, zip_files)
    before = _walk_files(str(tmp_path))

    try:
        docs_manager._extract_docs(zip_path, "fuzz")
    except (ValueError, OSError, zipfile.BadZipFile, IndexError):
        extracted = os.path.join(docs_manager.versions_dir, "fuzz")
        assert not os.path.isdir(extracted) or not os.listdir(extracted)
    else:
        extracted = os.path.join(docs_manager.versions_dir, "fuzz")
        assert os.path.isdir(extracted)
    _assert_extract_stayed_in_tree(docs_manager, tmp_path, before)
    if os.path.exists(zip_path):
        os.remove(zip_path)
    for item in os.listdir(docs_dir):
        item_path = os.path.join(docs_dir, item)
        if os.path.isdir(item_path):
            shutil.rmtree(item_path)
        else:
            os.remove(item_path)


def test_extract_docs_malformed_zip(docs_manager, temp_dirs, tmp_path):
    _, docs_dir = temp_dirs
    zip_path = os.path.join(docs_dir, "malformed.zip")

    create_mock_zip(zip_path, ["file_at_root.txt"])
    before = _walk_files(str(tmp_path))
    docs_manager._extract_docs(zip_path, "malformed-1")
    extracted = os.path.join(docs_manager.versions_dir, "malformed-1")
    assert os.path.isfile(os.path.join(extracted, "file_at_root.txt"))
    _assert_extract_stayed_in_tree(docs_manager, tmp_path, before)
    if os.path.exists(zip_path):
        os.remove(zip_path)

    create_mock_zip(zip_path, ["root/not_docs/file.txt"])
    before = _walk_files(str(tmp_path))
    docs_manager._extract_docs(zip_path, "malformed-2")
    extracted = os.path.join(docs_manager.versions_dir, "malformed-2", "not_docs")
    assert os.path.isfile(os.path.join(extracted, "file.txt"))
    _assert_extract_stayed_in_tree(docs_manager, tmp_path, before)
    if os.path.exists(zip_path):
        os.remove(zip_path)


def test_populate_meshchatx_docs_generates_index_html(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    docs_dir = tmp_path / "docs"
    docs_dir.mkdir()
    en_dir = docs_dir / "en"
    en_dir.mkdir()
    (en_dir / "intro.md").write_text("# Hello\nWorld")
    (docs_dir / "manifest.json").write_text(
        '{"version":1,"default_language":"en","languages":[{"code":"en","name":"English"}],'
        '"sections":[{"id":"main","order":1,"title":{"en":"Main"},"items":'
        '[{"path":"en/intro.md","lang":"en","title":{"en":"Intro"}}]}]}',
    )

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), project_root=str(tmp_path))
    dm.populate_meshchatx_docs()

    index_path = os.path.join(dm.meshchatx_docs_dir, "index.html")
    assert os.path.exists(index_path)
    content = Path(index_path).read_text(encoding="utf-8")
    assert "MeshChatX Documentation" in content
    assert "en/intro.html" in content
    assert "Intro" in content


def test_get_meshchatx_docs_list_with_manifest(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    mesh_docs = public_dir / "meshchatx-docs"
    en_dir = mesh_docs / "en"
    en_dir.mkdir(parents=True)
    (en_dir / "intro.md").write_text("# Intro\n")
    (mesh_docs / "manifest.json").write_text(
        '{"version":1,"default_language":"en","languages":[{"code":"en","name":"English"}],'
        '"sections":[{"id":"main","order":1,"title":{"en":"Overview"},"items":'
        '[{"path":"en/intro.md","lang":"en","title":{"en":"Introduction"}}]}]}',
    )

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))
    dm.meshchatx_docs_dir = str(mesh_docs)

    listing = dm.get_meshchatx_docs_list("en")
    assert listing["default_language"] == "en"
    assert len(listing["docs"]) == 1
    assert listing["sections"][0]["items"][0]["title"] == "Introduction"
    assert dm.get_doc_content("en/intro.md")["type"] == "markdown"


def test_get_doc_content_rejects_directory_path(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    # Ensure meshchatx_docs_dir exists as a directory
    os.makedirs(dm.meshchatx_docs_dir, exist_ok=True)

    # Passing "." should resolve to the directory itself, not a file
    assert dm.get_doc_content(".") is None
    assert dm.get_doc_content("..") is None
    assert dm.get_doc_content("") is None


def test_is_safe_doc_path_rejects_unsafe_values():
    assert DocsManager._is_safe_doc_path("en/guide.md") is True
    assert DocsManager._is_safe_doc_path("../secret.md") is False
    assert DocsManager._is_safe_doc_path("/etc/passwd") is False
    assert DocsManager._is_safe_doc_path("en/../secret.md") is False
    assert DocsManager._is_safe_doc_path("") is False
    assert DocsManager._is_safe_doc_path("en/guide\0.md") is False


def test_has_meshchatx_docs_finds_nested_files(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    mesh_docs = public_dir / "meshchatx-docs" / "en"
    mesh_docs.mkdir(parents=True)
    (mesh_docs / "guide.md").write_text("# Guide\n")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))
    dm.meshchatx_docs_dir = str(public_dir / "meshchatx-docs")

    assert dm.has_meshchatx_docs() is True


def test_get_doc_content_rejects_unsafe_paths(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    config = MagicMock()
    dm = DocsManager(config, str(public_dir))
    os.makedirs(dm.meshchatx_docs_dir, exist_ok=True)

    assert dm.get_doc_content("../outside.md") is None
    assert dm.get_doc_content("/etc/passwd") is None


def test_get_doc_content_nested_path(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    en_dir = public_dir / "meshchatx-docs" / "en"
    en_dir.mkdir(parents=True)
    (en_dir / "guide.md").write_text("# Title\nBody")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    content = dm.get_doc_content("en/guide.md")
    assert content is not None
    assert content["type"] == "markdown"
    assert "Title" in content["html"]


def test_invalid_manifest_returns_error_and_flat_fallback(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    mesh_docs = public_dir / "meshchatx-docs" / "en"
    mesh_docs.mkdir(parents=True)
    (mesh_docs / "orphan.md").write_text("# Orphan\n")
    (public_dir / "meshchatx-docs" / "manifest.json").write_text("{ not json")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    listing = dm.get_meshchatx_docs_list("en")
    assert listing["manifest_error"] == "Invalid manifest JSON"
    assert len(listing["docs"]) == 1
    assert listing["sections"][0]["id"] == "all"


def test_manifest_skips_missing_files(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    mesh_docs = public_dir / "meshchatx-docs"
    en_dir = mesh_docs / "en"
    en_dir.mkdir(parents=True)
    (en_dir / "present.md").write_text("# Present\n")
    (mesh_docs / "manifest.json").write_text(
        '{"version":1,"default_language":"en","languages":[{"code":"en","name":"English"}],'
        '"sections":[{"id":"main","order":1,"title":{"en":"Main"},"items":'
        '[{"path":"en/missing.md","lang":"en","title":{"en":"Missing"}},'
        '{"path":"en/present.md","lang":"en","title":{"en":"Present"}}]}]}',
    )

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    listing = dm.get_meshchatx_docs_list("en")
    assert len(listing["sections"]) == 1
    assert len(listing["sections"][0]["items"]) == 1
    assert listing["sections"][0]["items"][0]["path"] == "en/present.md"


def test_search_finds_nested_meshchatx_docs(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    en_dir = public_dir / "meshchatx-docs" / "en"
    en_dir.mkdir(parents=True)
    (en_dir / "guide.md").write_text("unique-nested-token-alpha\n")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    results = dm.search("unique-nested-token-alpha", "en")
    assert any(r["source"] == "MeshChatX" for r in results)
    assert any("en/guide.md" in r["path"] for r in results)


def test_get_doc_content_returns_none_on_read_error(tmp_path, monkeypatch):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    en_dir = public_dir / "meshchatx-docs" / "en"
    en_dir.mkdir(parents=True)
    doc_path = en_dir / "guide.md"
    doc_path.write_text("# Guide\n")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))

    def fail_open(*_args, **_kwargs):
        raise OSError("Permission denied")

    monkeypatch.setattr("builtins.open", fail_open)
    assert dm.get_doc_content("en/guide.md") is None


def test_sync_docs_tree_copies_asset_suffixes(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    docs_dir = tmp_path / "docs"
    docs_dir.mkdir()
    en_dir = docs_dir / "en"
    en_dir.mkdir()
    assets_dir = docs_dir / "assets"
    assets_dir.mkdir()
    (en_dir / "intro.md").write_text("# Hello\n")
    (assets_dir / "shot.webp").write_bytes(b"RIFFxxxxWEBP")
    (assets_dir / "note.bin").write_bytes(b"nope")
    (docs_dir / "manifest.json").write_text(
        '{"version":1,"default_language":"en","languages":[{"code":"en","name":"English"}],'
        '"sections":[{"id":"main","order":1,"title":{"en":"Main"},"items":'
        '[{"path":"en/intro.md","lang":"en","title":{"en":"Intro"}}]}]}',
    )

    config = MagicMock()
    dm = DocsManager(config, str(public_dir), project_root=str(tmp_path))
    dm.populate_meshchatx_docs()

    synced = dm.meshchatx_docs_dir
    assert os.path.isfile(os.path.join(synced, "assets", "shot.webp"))
    assert not os.path.exists(os.path.join(synced, "assets", "note.bin"))


def test_get_doc_content_rewrites_relative_image_src(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    en_dir = public_dir / "meshchatx-docs" / "en"
    en_dir.mkdir(parents=True)
    (en_dir / "guide.md").write_text("![shot](../assets/guides/g/x.webp)\n")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))
    out = dm.get_doc_content("en/guide.md")
    assert out is not None
    assert 'src="/meshchatx-docs/en/../assets/guides/g/x.webp"' in out["html"]


def test_standalone_html_shell_has_no_browser_tailwind_runtime():
    html = DocsManager._standalone_html_shell("Example", "<p>hi</p>")
    assert "tailwind-v3.4.3" not in html
    assert "cdn.tailwindcss.com" not in html
    assert "<script src=" not in html
    assert "max-width: 56rem" in html
    assert "<p>hi</p>" in html


def test_extract_docs_creates_temp_root_before_member_jail(
    docs_manager, temp_dirs, tmp_path
):
    _, docs_dir = temp_dirs
    zip_path = os.path.join(docs_dir, "ok.zip")
    create_mock_zip(
        zip_path,
        ["root/docs/index.html", "root/docs/readme.md"],
    )
    before = _walk_files(str(tmp_path))
    docs_manager._extract_docs(zip_path, "v-ok")
    extracted = os.path.join(docs_manager.versions_dir, "v-ok")
    assert os.path.isfile(os.path.join(extracted, "index.html"))
    _assert_extract_stayed_in_tree(docs_manager, tmp_path, before)
    assert not os.path.exists(os.path.join(docs_manager.docs_base_dir, "temp_extract"))


def test_extract_docs_refuses_missing_temp_root(docs_manager, temp_dirs):
    _, docs_dir = temp_dirs
    zip_path = os.path.join(docs_dir, "ok.zip")
    create_mock_zip(
        zip_path,
        ["root/docs/index.html"],
    )
    real_makedirs = os.makedirs

    def skip_temp_extract(path, *args, **kwargs):
        if os.path.basename(path) == "temp_extract":
            return None
        return real_makedirs(path, *args, **kwargs)

    with (
        patch("os.makedirs", side_effect=skip_temp_extract),
        pytest.raises(ValueError, match="docs extract root is missing"),
    ):
        docs_manager._extract_docs(zip_path, "v-missing-root")
    assert not os.path.isdir(os.path.join(docs_manager.docs_base_dir, "temp_extract"))
    assert not os.path.exists(os.path.join(docs_manager.versions_dir, "v-missing-root"))


def test_upload_zip_rejects_unsafe_root_folder(docs_manager, temp_dirs):
    storage_root, _ = temp_dirs
    evil_name = "evil-traversal-outside.txt"
    outside = os.path.join(os.path.dirname(storage_root), evil_name)
    buf = _make_docs_zip(
        files={
            "../x/docs/index.html": "<html>nope</html>",
        },
    )
    assert docs_manager.upload_zip(buf, "v-evil-root") is False
    assert docs_manager.last_error == DOCS_UPLOAD_FAILED_MESSAGE
    assert "v-evil-root" not in docs_manager.get_available_versions()
    assert not os.path.exists(os.path.join(docs_manager.versions_dir, "v-evil-root"))
    assert not os.path.exists(os.path.join(docs_manager.docs_base_dir, "temp_extract"))
    assert not os.path.exists(os.path.join(docs_manager.docs_base_dir, "uploaded.zip"))
    assert not os.path.isfile(outside)


def test_switch_version_rejects_version_without_extract_marker(docs_manager):
    incomplete = os.path.join(docs_manager.versions_dir, "partial-only")
    os.makedirs(incomplete, exist_ok=True)
    with open(os.path.join(incomplete, "index.html"), "w") as handle:
        handle.write("<html>partial</html>")
    assert "partial-only" not in docs_manager.get_available_versions()
    assert docs_manager.switch_version("partial-only") is False


def test_upload_status_last_error_omits_absolute_paths_on_failure(docs_manager):
    assert docs_manager.upload_zip(b"not-a-zip", "v-bad-bytes") is False
    assert docs_manager.last_error == DOCS_UPLOAD_FAILED_MESSAGE
    assert "/" not in docs_manager.last_error
    assert "\\" not in docs_manager.last_error


def test_docs_search_result_count_bounded(tmp_path):
    public_dir = tmp_path / "public"
    public_dir.mkdir()
    mesh_root = public_dir / "meshchatx-docs"
    for i in range(40):
        path = mesh_root / f"hit-{i}.md"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("shared-search-token\n")

    config = MagicMock()
    dm = DocsManager(config, str(public_dir))
    results = dm.search("shared-search-token", "en")
    assert len(results) <= MAX_DOCS_SEARCH_RESULTS


@pytest.mark.asyncio
@pytest.mark.usefixtures("require_loopback_tcp")
async def test_meshchatx_docs_http_traversal_returns_404(tmp_path):
    from aiohttp import web
    from aiohttp.test_utils import TestClient, TestServer

    from meshchatx.src.backend.meshchat_http_lifecycle import (
        ReticulumMeshChatHttpLifecycleMixin,
    )

    docs_root = tmp_path / "meshchatx-docs-http"
    en = docs_root / "en"
    en.mkdir(parents=True)
    (en / "guide.md").write_text("# guide")

    outside = tmp_path / "outside-secret.txt"
    outside.write_text("secret")

    class _DocsHttpHost:
        def __init__(self, docs_dir):
            self.docs_manager = MagicMock()
            self.docs_manager.meshchatx_docs_dir = docs_dir

        meshchatx_docs_handler = (
            ReticulumMeshChatHttpLifecycleMixin.meshchatx_docs_handler
        )

    host = _DocsHttpHost(str(docs_root))
    app = web.Application()
    app.router.add_get(
        "/meshchatx-docs/{filename:.*}",
        host.meshchatx_docs_handler,
    )

    async with TestClient(TestServer(app)) as client:
        ok = await client.get("/meshchatx-docs/en/guide.md")
        assert ok.status == 200
        body = await ok.text()
        assert "guide" in body
        assert "secret" not in body

        for path in (
            "../outside-secret.txt",
            "..%2foutside-secret.txt",
            "%2e%2e/outside-secret.txt",
        ):
            blocked = await client.get(f"/meshchatx-docs/{path}")
            assert blocked.status == 404
            blocked_body = await blocked.text()
            assert "secret" not in blocked_body

        if os.name != "nt":
            link = en / "escape.md"
            if link.exists():
                link.unlink()
            os.symlink(outside, link)
            escaped = await client.get("/meshchatx-docs/en/escape.md")
            assert escaped.status == 404
            escaped_body = await escaped.text()
            assert "secret" not in escaped_body
