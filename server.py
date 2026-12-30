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

        # Split using real measured WinXiso.exe byte weights (XILK = 65536 B limit)
        # Never splitting inside an F1 + G0 + G1 block!
        MAX_EST_BYTES = 54_000
        MAX_PGM_BYTES = 58_000

        def est_bytes(ln: str) -> int:
            if ln.startswith("XBO ") or ln.startswith("XB "):
                return 148
            if ln.startswith("LONG "):
                return 64
            if ln.startswith("G1 "):
                return 72
            if ln.startswith("G0 "):
                return 96
            if ln == "F1":
                return 24
            return 110

        blocks = []
        cur = []
        for idx_ln, ln in enumerate(body_lines):
            prev = body_lines[idx_ln - 1] if idx_ln > 0 else ""
            is_pass_start = (
                ln.startswith("LONG ")
                or ln == "F1"
                or (ln.startswith("G0 ") and prev != "F1")
                or ln.startswith("CHANNELX")
                or ln.startswith("XBO ")
                or ln.startswith("XB ")
            )
            if is_pass_start and cur:
                blocks.append(cur)
                cur = []
            cur.append(ln)
        if cur:
            blocks.append(cur)
        chunks = []
        chunk = []
        chunk_bytes = 600
        for blk in blocks:
            blk_bytes = sum(est_bytes(x) for x in blk)
            if chunk and chunk_bytes + blk_bytes > MAX_EST_BYTES:
                chunks.append(chunk)
                chunk = []
                chunk_bytes = 600
            chunk.extend(blk)
            chunk_bytes += blk_bytes
        if chunk:
            chunks.append(chunk)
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
            xxl_path.write_text(full_text, encoding="ascii", errors="replace", newline="")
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
                    if pgm_path.stat().st_size > 65_536:
                        errors.append(f"Parte {idx}: .PGM supera 64 KB ({pgm_path.stat().st_size} B)")
                    elif pgm_path.stat().st_size > MAX_PGM_BYTES:
                        errors.append(f"Parte {idx}: .PGM vicino a 64 KB ({pgm_path.stat().st_size} B)")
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
