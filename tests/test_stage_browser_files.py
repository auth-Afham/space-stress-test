from api.main import BROWSER_FILES
from tools import stage_browser_files as stage


def test_staging_list_matches_what_the_api_serves():
    assert stage.browser_files() == set(BROWSER_FILES)


def test_staged_files_exist_in_the_repo():
    for name in BROWSER_FILES:
        assert (stage.ROOT / name).is_file(), name


def test_worker_and_stage_script_use_the_same_pyodide_version():
    worker = (stage.ROOT / "web" / "assets" / "runner.worker.js").read_text(encoding="utf-8")
    assert f'PYODIDE_VERSION = "{stage.PYODIDE_VERSION}"' in worker
