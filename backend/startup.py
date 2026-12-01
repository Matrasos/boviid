"""One Compose command prepares a fresh installation and starts the web server."""
import os
from pathlib import Path
import secrets
import subprocess
import sys


def run(*args):
    subprocess.run([sys.executable, "manage.py", *args], check=True)


runtime = Path(os.getenv("BOVIID_RUNTIME_DIR", "/app/runtime"))
runtime.mkdir(parents=True, exist_ok=True)
if not os.getenv("SECRET_KEY"):
    key_file = runtime / "secret-key"
    if not key_file.exists():
        try:
            with key_file.open("x", encoding="utf-8") as stream:
                stream.write(secrets.token_urlsafe(48))
            key_file.chmod(0o600)
        except FileExistsError:
            pass
    os.environ["SECRET_KEY"] = key_file.read_text(encoding="utf-8").strip()
os.environ.setdefault("BOVIID_ACCESS_FILE", str(runtime / "local-access.txt"))
run("migrate", "--noinput")
# Mark only a genuinely fresh local database, before creating the initial users.
run("initialize_review")
bootstrap_args = ["bootstrap"]
if os.getenv("BOVIID_REVIEW_MODE") == "1":
    bootstrap_args.append("--sample-names")
run(*bootstrap_args)
run("collectstatic", "--noinput")
os.execvp("waitress-serve", ["waitress-serve", "--listen=0.0.0.0:8000", "config.wsgi:application"])
