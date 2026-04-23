#!/usr/bin/env python3
"""Build knowledge.json + copy extracted media into knowledge-site/."""
from __future__ import annotations

import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXT = ROOT / "_extracted"
SITE = ROOT / "knowledge-site"
MEDIA_OUT = SITE / "media"


def clean_word_text(s: str) -> str:
    s = s.replace("\u0007", "").replace("\x01", "").strip()
    s = re.sub(r"\s+", " ", s)
    return s


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def copy_docx_media() -> list[str]:
    """Copy docx-extracted images to media/docx/image_XX.ext; return relative URLs."""
    raw = load_json(EXT / "raw_extraction.json")
    docx_entry = next((f for f in raw["files"] if f.get("type") == "docx"), None)
    if not docx_entry or not docx_entry.get("images"):
        return []
    dest_dir = MEDIA_OUT / "docx"
    dest_dir.mkdir(parents=True, exist_ok=True)
    urls: list[str] = []
    for i, im in enumerate(docx_entry["images"], start=1):
        src = ROOT / im["path"].replace("\\", "/")
        if not src.exists():
            continue
        suf = src.suffix.lower() or ".png"
        name = f"image_{i:02d}{suf}"
        shutil.copy2(src, dest_dir / name)
        urls.append(f"media/docx/{name}")
    return urls


def paragraphs_kleine() -> tuple[list[str], list[str]]:
    """Return (all_cleaned_paragraphs, split index hints). Loads first doc from doc_com."""
    data = load_json(EXT / "doc_com_extraction.json")
    doc = data[0]
    raw = [clean_word_text(p) for p in doc["paragraphs"]]
    paras = [p for p in raw if p and p not in {"1", "Видео", "Картина", "Bild", "Video"}]
    return paras, raw


def split_kleine_paragraphs(paras: list[str]) -> tuple[list[str], list[str]]:
    """Separate Russian technical lines from German screenplay."""
    gi = next(
        (
            i
            for i, p in enumerate(paras)
            if "FÜNFTES BILD" in p or (p.startswith("Der Berg Kunlun.") and i + 1 < len(paras) and "FÜNFTES" in paras[i + 1])
        ),
        None,
    )
    if gi is None:
        return paras, []
    ru = paras[:gi]
    de_only = paras[gi:]
    return ru, de_only


def extract_urls(text_list: list[str]) -> list[str]:
    blob = "\n".join(text_list)
    blob = re.sub(
        r"(https?://(?:www\.)?youtube\.)\s*\n\s*(com/watch[^\s\)\]]+)",
        r"\1\2",
        blob,
        flags=re.IGNORECASE | re.MULTILINE,
    )
    urls: list[str] = []
    for m in re.finditer(r"https?://[^\s\)\]\"]+", blob):
        u = m.group(0).rstrip(".,;")
        if u not in urls:
            urls.append(u)
    return urls


def main() -> None:
    SITE.mkdir(exist_ok=True)
    MEDIA_OUT.mkdir(exist_ok=True)
    (SITE / "data").mkdir(exist_ok=True)

    docx_paras = load_json(EXT / "raw_extraction.json")["files"][0]["paragraphs"]
    docx_images = copy_docx_media()

    kleine_paras, _ = paragraphs_kleine()
    ru_kleine, de_screenplay = split_kleine_paragraphs(kleine_paras)

    video_doc_urls = [
        "https://www.youtube.com/watch?v=44wmlsyQ3-M&list=RD44wmlsyQ3-M&start_radio=1",
        "https://www.youtube.com/watch?v=xZNOFEtr_qQ&list=RDxZNOFEtr_qQ&start_radio=1",
        "https://www.youtube.com/watch?v=n96jR4yaY1g&list=RDn96jR4yaY1g&start_radio=1",
        "https://www.youtube.com/watch?v=KY86qAr_Gz0",
        "https://www.youtube.com/watch?v=AbXixQSaW3Q&list=RDAbXixQSaW3Q&start_radio=1",
        "https://www.youtube.com/watch?v=T1fM9Mfxc3U&list=RDT1fM9Mfxc3U&start_radio=1",
        "https://www.youtube.com/watch?v=RULBPfCJr8c",
        "https://www.youtube.com/watch?v=O9tJEtvXFbA",
        "https://www.youtube.com/watch?v=BmgDdVtvDVs",
        "https://www.youtube.com/watch?v=ZDOPuWCosNE",
        "https://www.youtube.com/watch?v=4ODfkVQY-1U",
    ]

    dance_block_ru = "\n".join(
        f"• {clean_word_text(p)}"
        for p in docx_paras[1:18]
        if clean_word_text(p) and not clean_word_text(p).startswith("http")
    )
    dance_block_de = (
        "• Marionetten (ganzer Block)\n"
        "• Blume, Kopf tiefer, Hocken\n• Herauslaufen\n• Tanz auf der Bühne\n"
        "• Düsterer Fächertanz (komplett)\n• Tanz mit Fächern\n• Tanz hinter den Rücken\n"
        "• Fröhlicher Tanz (komplett)\n• Tanz der Frauen (zwei Quadrate 4×4)\n"
        "• Tanz der Roma (zwei Quadrate 4×4)\n• Tanz mit Stoffen (Schatten, erster Teil)\n"
        "• Mit Akkord: Tanz auf der Bühne\n• Gesättigter Teil mit Drehungen\n"
        "• Letzte Drehungen und Übergang zu Lei Xiang\n• Schneller Abschlusstanz mit allen Requisiten"
    )

    docx_urls = extract_urls(docx_paras)

    products: list[dict] = []

    blocks_docx: list[dict] = [
        {
            "id": "dd-dance-order",
            "titleRu": "Список танцев и сцен (USB / сценоряд)",
            "titleDe": "Tanz- und Szenenliste",
            "bodyRu": dance_block_ru,
            "bodyDe": dance_block_de,
            "videoRefs": [u for u in docx_urls if "youtube" in u][:4],
            "images": [{"src": u, "captionRu": "", "captionDe": ""} for u in docx_images[:5]],
            "promptImage": "Стадия: многофигурный танцевальный спектакль Dou Dou; укажи костюмы, свет и хореографию по пунктам списка; стиль — сказочный китайский фольклор, театральная глубина сцены.",
            "promptVideo": "Создай раскадровку 16:9 по списку танцев; для каждого номера — 3–5 кадров, движение камеры, реквизит; тон — драматичный, яркий, синхрон с музыкой.",
            "futureMedia": [],
        },
        {
            "id": "dd-video-refs-docx",
            "titleRu": "Видеореференсы из DOCX",
            "titleDe": "Videoreferenzen (DOCX)",
            "bodyRu": "Ссылки на YouTube и китайские гала-номера из исходного документа.",
            "bodyDe": "YouTube- und Gala-Referenzen aus dem DOCX-Material.",
            "videoRefs": docx_urls,
            "images": [{"src": u, "captionRu": "", "captionDe": ""} for u in docx_images[5:8]],
            "promptImage": "Ключевые визуальные мотивы: весенний гала-шоу, Wing Chun-стилистика, классический сценический танец «Красный камень / 12 красавиц»; уточни яркость костюмов и фона.",
            "promptVideo": "Монтаж-референс: для каждой ссылки опиши ритм, палитру, масштаб сцены; 20–40 с слов на ролик.",
            "futureMedia": [],
        },
        {
            "id": "dd-kaimin-encyclopedia",
            "titleRu": "Кайминшоу (开明兽) — справка из DOCX",
            "titleDe": "Kaiminshou — Kurz-Lexikon (aus DOCX)",
            "bodyRu": "\n\n".join(
                clean_word_text(p)
                for p in docx_paras[docx_paras.index("Кайминшоу") :]
                if len(clean_word_text(p)) > 30
            )[:8000],
            "bodyDe": (
                "Mythologische Kreatur aus dem Shanhaijing: tigerartiger Körper, neun menschliche Gesichter; "
                "Wächter der neun Tore des Kunlun; Verbindung zu Xi Wangmu; später Spiel- und Popkultur-Tier."
            ),
            "videoRefs": [],
            "images": [{"src": u, "captionRu": "", "captionDe": ""} for u in docx_images[8:]],
            "promptImage": "Кайминшоу: тигр с девятью человеческими головами, священный характер Куньлуня; неон или классическая тушь — выбери один стиль и держись его.",
            "promptVideo": "Короткий клип: появление стража у врат; камера от подножия к лицам; голос хором или по очереди.",
            "futureMedia": [],
        },
    ]

    products.append(
        {
            "id": "dou-docx-core",
            "titleRu": "Документ «Сценряд дракончик с видео»",
            "titleDe": "Quelle: Szenenliste Drachenkind (DOCX)",
            "blocks": blocks_docx,
        }
    )

    screenplay_chunks = []
    if de_screenplay:
        chunk_markers = [
            m.start() for m in re.finditer(r"(FÜNFTES BILD|NEUNTES BILD|DREIZEHNTES BILD)\.", "\n".join(de_screenplay))
        ]
        if not chunk_markers:
            screenplay_chunks = ["\n\n".join(de_screenplay)]
        else:
            lines = de_screenplay
            idx_f = next((i for i, p in enumerate(lines) if "FÜNFTES BILD" in p), 0)
            idx_n = next((i for i, p in enumerate(lines) if "NEUNTES BILD" in p), len(lines))
            idx_d = next((i for i, p in enumerate(lines) if "DREIZEHNTES BILD" in p), len(lines))
            idx_tail = next(
                (i for i, p in enumerate(lines) if p.startswith("Innenraum des Hauses der bösen Tante")),
                len(lines),
            )
            tail_lines = lines[idx_tail:]
            tail_lines = [
                p
                for p in tail_lines
                if not (
                    "Если хотите" in p
                    or "литературно-гладкую" in p
                )
            ]
            screenplay_chunks = [
                "\n\n".join(lines[idx_f:idx_n]),
                "\n\n".join(lines[idx_n:idx_d]),
                "\n\n".join(lines[idx_d:idx_tail]),
                "\n\n".join(tail_lines),
            ]

    titles_ru = [
        "5-й образ: страж Кайминшоу и бирна Shatan",
        "9-й образ: чудовище Тулоу и трава Хуань",
        "13-й образ: Небесный император и эликсир",
        "Перевод декораций: только картинки / только видео (DE)",
    ]
    titles_de = [
        "Fünftes Bild: Wächter Kaiminshou & Shatan-Birne",
        "Neuntes Bild: Tulou-Ungeheuer & Huan-Gras",
        "Dreizehntes Bild: Himmelskaiser & Elixier",
        "Übersetzte Dekoliste (Bild vs. Video)",
    ]

    blocks_kleine: list[dict] = []
    for i, ch in enumerate(screenplay_chunks):
        if not ch.strip():
            continue
        blocks_kleine.append(
            {
                "id": f"kd-screen-{i+1}",
                "titleRu": titles_ru[min(i, len(titles_ru) - 1)] if i < len(titles_ru) else f"Сцена DE {i+1}",
                "titleDe": titles_de[min(i, len(titles_de) - 1)] if i < len(titles_de) else f"Szene {i+1}",
                "bodyRu": "В полной русской версии см. первую часть DOC «Kleine Drachen…» — блоки «Видеодекорации». Ниже — немецкий сценарный текст из того же файла.",
                "bodyDe": ch[:12000],
                "videoRefs": extract_urls([ch]),
                "images": [],
                "promptImage": "Illustrierte Szene wie beschrieben: Kunlun-Berg, Jadebäume, Perlblumen; Figuren Dou Dou & Lei Xiang; dramatisches Licht.",
                "promptVideo": "Cinematic sequence following German screenplay beat-by-beat; dialogue as voice-over or subtitles.",
                "futureMedia": [],
            }
        )

    ru_technical_joined = "\n".join(f"• {p}" for p in ru_kleine[:120] if len(p) > 3)
    blocks_kleine.insert(
        0,
        {
            "id": "kd-ru-decor-brief",
            "titleRu": "Видеодекорации (русские пометки, первые блоки DOC)",
            "titleDe": "Video-Dekorationen — russische Kurzbriefings",
            "bodyRu": ru_technical_joined[:9000],
            "bodyDe": "Technische russische Notizen zum gleichen Dokument; für Inszenierung parallel zu den späteren deutschsprachigen Übersetzungen verwenden.",
            "videoRefs": extract_urls(ru_kleine),
            "images": [],
            "promptImage": "Нарисуй ключевые локации: дом злой тётушки, дом феи, лес дракончика, гора камней, сад с прудом, Куньлунь.",
            "promptVideo": "LED-Wand oder Projektion: beschriebene Bewegungen (Fall der Steine, Salut, Tanz).",
            "futureMedia": [],
        },
    )

    products.append(
        {
            "id": "kleine-drachen-doc",
            "titleRu": "«Маленький Дракон Dou Dou» — видео и референсы",
            "titleDe": "Kleine Drachen Dou Dou — Video & Referenzen",
            "blocks": blocks_kleine,
        }
    )

    blocks_links: list[dict] = []
    for i, url in enumerate(video_doc_urls):
        blocks_links.append(
            {
                "id": f"vid-ref-{i+1}",
                "titleRu": f"Подборка видео #{i+1}",
                "titleDe": f"Video-Link #{i+1}",
                "bodyRu": url,
                "bodyDe": url,
                "videoRefs": [url],
                "images": [],
                "promptImage": f"Стоп-кадр стиля из ролика: {url}",
                "promptVideo": f"Разбор монтажа и темпа по ссылке: {url}",
                "futureMedia": [],
            }
        )

    products.append(
        {
            "id": "video-kartinki",
            "titleRu": "Файл «video kartinki referenzen»",
            "titleDe": "Datei „video kartinki referenzen“",
            "blocks": blocks_links,
        }
    )

    out = {
        "meta": {
            "title": "Dou Dou Knowledge Manager",
            "generated": datetime.now(timezone.utc).isoformat(),
            "notes": "Изображения взяты из DOCX (14 файлов). Встроенные рисунки в старых .doc без COM-Export — при необходимости пересохраните DOCX.",
        },
        "products": products,
    }

    (SITE / "data" / "knowledge.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("Wrote", SITE / "data" / "knowledge.json")


if __name__ == "__main__":
    main()
