"""CyflexWave Studio — Server locale & compilatore automatico .XXL -> .PGM via WinXiso."""
import json
import os
import re
import subprocess
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
EXPORT_DIR = BASE_DIR / "export"
WINXISO_PATH = Path(r"C:\Scm Group\Xilog Plus\Bin\WinXiso.exe")


def safe_stem(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_\-]", "_", name or "wave_cyflex").strip("_")
    return cleaned or "wave_cyflex"


class CyflexHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/api/export":
            self.send_error(404, "Endpoint sconosciuto")
            return

        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            self._send_json(400, {"ok": False, "message": f"JSON non valido: {exc}"})
            return

        stem = safe_stem(payload.get("name", "wave_cyflex"))
        xxl_text = payload.get("xxl", "")
        if not xxl_text.strip():
            self._send_json(400, {"ok": False, "message": "Codice XXL vuoto"})
            return

        EXPORT_DIR.mkdir(parents=True, exist_ok=True)
        lines = [ln for ln in xxl_text.splitlines() if ln.strip()]
        header_lines = [ln for ln in lines[:3] if ln.startswith("H ") or ln.startswith(";")]
        body_lines = [ln for ln in lines if ln not in header_lines]

        # Split automatically around 550 instructions (staying safely under Xilog's XILK=64KB binary limit)
        # Splitting only on CHANNELX or G0 lines so a G0+G1 pass stays together.
        MAX_LINES_PER_PGM = 550
        chunks = []
        cur = []
        for ln in body_lines:
            is_pass_start = ln.startswith("CHANNELX") or ln.startswith("G0 ")
            if len(cur) >= MAX_LINES_PER_PGM and is_pass_start:
                chunks.append(cur)
                cur = []
            cur.append(ln)
        if cur:
            chunks.append(cur)
        if not chunks:
            chunks = [body_lines]

        xxl_paths = []
        pgm_paths = []
        errors = []
        for idx, chunk in enumerate(chunks, start=1):
            suffix = "" if len(chunks) == 1 else f"_p{idx}"
            xxl_path = EXPORT_DIR / f"{stem}{suffix}.xxl"
            pgm_path = EXPORT_DIR / f"{stem}{suffix}.pgm"
            full_text = "\r\n".join(header_lines + chunk) + "\r\n"
            xxl_path.write_text(full_text, encoding="ascii", errors="replace")
            xxl_paths.append(str(xxl_path))

            if WINXISO_PATH.exists():
                if pgm_path.exists():
                    pgm_path.unlink()
                proc = subprocess.run(
                    [str(WINXISO_PATH), str(xxl_path), "-s"],
                    cwd=str(WINXISO_PATH.parent),
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                if pgm_path.exists() and pgm_path.stat().st_size > 0:
                    pgm_paths.append(str(pgm_path))
                else:
                    errors.append(f"Parte {idx}: WinXiso exit={proc.returncode} {proc.stderr.strip()}")
            else:
                errors.append(f"WinXiso non trovato in {WINXISO_PATH}")

        pgm_created = len(pgm_paths) == len(chunks) and len(pgm_paths) > 0
        self._send_json(
            200,
            {
                "ok": True,
                "pgmCreated": pgm_created,
                "parts": len(chunks),
                "xxlPath": xxl_paths[0],
                "pgmPath": pgm_paths[0] if pgm_paths else "",
                "xxlPaths": xxl_paths,
                "pgmPaths": pgm_paths,
                "message": " | ".join(errors),
            },
        )

    def _send_json(self, code: int, data: dict):
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = ThreadingHTTPServer(("127.0.0.1", port), CyflexHandler)
    print(f"CyflexWave Studio attivo su http://127.0.0.1:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
