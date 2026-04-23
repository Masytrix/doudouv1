"""Extract text and embedded images from Word docs in workspace."""
from __future__ import annotations

import io
import json
import re
import shutil
import zipfile
from pathlib import Path

from docx import Document

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_extracted"


def slug(s: str, max_len: int = 80) -> str:
    s = re.sub(r"[^\w\s\u0400-\u04FF\-]", "", s, flags=re.UNICODE)
    s = re.sub(r"\s+", "_", s.strip())
    return (s[:max_len] or "block").lower()


def extract_docx_media(docx_path: Path, media_dir: Path) -> list[dict]:
    """Copy images from docx zip to media_dir; return metadata."""
    media_dir.mkdir(parents=True, exist_ok=True)
    saved: list[dict] = []
    with zipfile.ZipFile(docx_path, "r") as zf:
        for name in zf.namelist():
            if name.startswith("word/media/") and not name.endswith("/"):
                data = zf.read(name)
                stem = Path(name).name
                dest = media_dir / stem
                dest.write_bytes(data)
                saved.append({"file": stem, "path": str(dest.relative_to(ROOT))})
    return saved


def paragraphs_from_docx(docx_path: Path) -> list[str]:
    doc = Document(docx_path)
    return [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]


def try_read_old_doc(doc_path: Path) -> tuple[list[str], list[dict]]:
    """Best-effort: olefile streams or skip."""
    texts: list[str] = []
    images: list[dict] = []
    try:
        import olefile

        if not olefile.isOleFile(doc_path):
            return texts, images
        ole = olefile.OleFileIO(doc_path)
        # WordDocument stream exists in .doc; extracting clean text is complex.
        # Try WordDocument + raw decode for snippets (lossy).
        if ole.exists("WordDocument"):
            data = ole.openstream("WordDocument").read()
            # crude: extract unicode-like runs
            chunks = re.findall(rb"[\x20-\x7e\u0400-\u04ff]{4,}", data)
            for c in chunks[:200]:
                try:
                    t = c.decode("utf-16-le", errors="ignore")
                    if len(t) > 20:
                        texts.append(t)
                except Exception:
                    pass
        ole.close()
    except Exception as e:
        texts.append(f"[olefile error: {e}]")
    return texts, images


def main() -> None:
    OUT.mkdir(exist_ok=True)
    report: dict = {"files": []}

    for pattern in ("*.docx", "*.DOCX"):
        for docx_path in ROOT.glob(pattern):
            base = slug(docx_path.stem)
            media_dir = OUT / "media" / base
            paras = paragraphs_from_docx(docx_path)
            images = extract_docx_media(docx_path, media_dir)
            report["files"].append(
                {
                    "source": docx_path.name,
                    "type": "docx",
                    "paragraphs": paras,
                    "images": images,
                }
            )

    for pattern in ("*.doc", "*.DOC"):
        for doc_path in ROOT.glob(pattern):
            base = slug(doc_path.stem)
            paras, imgs = try_read_old_doc(doc_path)
            report["files"].append(
                {
                    "source": doc_path.name,
                    "type": "doc",
                    "paragraphs": paras,
                    "images": imgs,
                    "note": "old .doc — text extraction is partial; prefer re-saving as .docx for full content",
                }
            )

    (OUT / "raw_extraction.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps({"out": str(OUT), "file_count": len(report["files"])}, indent=2))


if __name__ == "__main__":
    main()
