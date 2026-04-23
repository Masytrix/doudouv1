"""Extract text and inline images from .doc using Microsoft Word COM (Windows)."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

try:
    import pythoncom
    import win32com.client
except ImportError:
    print("Missing pywin32", file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_extracted" / "media"


def slug(s: str, max_len: int = 60) -> str:
    s = re.sub(r"[^\w\s\u0400-\u04FF\-]", "", s, flags=re.UNICODE)
    s = re.sub(r"\s+", "_", s.strip())
    return (s[:max_len] or "doc").lower()


def extract_doc(doc_path: Path) -> dict:
    pythoncom.CoInitialize()
    word = win32com.client.Dispatch("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0
    out_dir = OUT / slug(doc_path.stem)
    out_dir.mkdir(parents=True, exist_ok=True)

    doc = word.Documents.Open(str(doc_path))
    paragraphs: list[str] = []
    try:
        text = doc.Content.Text
        # Split on paragraph marks Word uses \r or \v
        for block in re.split(r"[\r\x0b]+", text):
            b = block.strip()
            if b:
                paragraphs.append(b)

        images: list[dict] = []
        for i in range(1, doc.InlineShapes.Count + 1):
            ish = doc.InlineShapes(i)
            try:
                fname = f"inline_{i}.png"
                fpath = out_dir / fname
                ish.Range.Export(str(fpath), 2)  # 2 = wdExportFormatPNG
                images.append({"file": fname, "path": str(fpath.relative_to(ROOT))})
            except Exception as e:
                images.append({"file": f"inline_{i}_error.txt", "error": str(e)})
    finally:
        doc.Close(False)
        word.Quit()
        pythoncom.CoUninitialize()

    return {
        "source": doc_path.name,
        "type": "doc",
        "paragraphs": paragraphs,
        "images": images,
    }


def main() -> None:
    docs = list(ROOT.glob("*.doc")) + list(ROOT.glob("*.DOC"))
    seen: set[str] = set()
    results: list[dict] = []
    for p in docs:
        rp = str(p.resolve())
        if rp in seen:
            continue
        seen.add(rp)
        print("Extracting", p.name, flush=True)
        try:
            results.append(extract_doc(p))
        except Exception as e:
            results.append({"source": p.name, "error": str(e)})
    merged = ROOT / "_extracted" / "doc_com_extraction.json"
    merged.parent.mkdir(exist_ok=True)
    merged.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Wrote", merged)


if __name__ == "__main__":
    main()
