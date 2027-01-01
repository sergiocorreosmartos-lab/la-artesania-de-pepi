import json
import shutil
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(r"c:\Users\Familia Oca-Aguilera\Desktop\ANTIGRAVITY\la-artesania-de-pepi")
RAW = ROOT / "raw_attachments"
PUBLIC = ROOT / "public"
MEDIA = PUBLIC / "media"

for sub in ["fotos", "videos", "videos/posters", "colorear", "poema", "series/ojitos-nochebuena", "series/ojitos-mantel", "series/virgen-bordada", "series/virgen-ano-nuevo", "tarot"]:
    (MEDIA / sub).mkdir(parents=True, exist_ok=True)
(PUBLIC / "data").mkdir(parents=True, exist_ok=True)


def save_web_jpg(src: Path, dst: Path, max_dim: int = 1600, quality: int = 86):
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "P", "LA"):
            bg = Image.new("RGB", im.size, (251, 246, 236))
            if im.mode == "P":
                im = im.convert("RGBA")
            bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
            im = bg
        else:
            im = im.convert("RGB")
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        im.save(dst, "JPEG", quality=quality, optimize=True, progressive=True)
        return im.size


def save_coloring_png(src: Path, dst: Path, max_dim: int = 1800):
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        im.save(dst, "PNG", optimize=True)
        return im.size


def copy_video_and_poster(src: Path, dst_video: Path, dst_poster: Path):
    shutil.copy2(src, dst_video)
    subprocess.run(
        [
            "ffmpeg", "-y", "-ss", "00:00:01.0", "-i", str(dst_video),
            "-frames:v", "1", "-q:v", "3", str(dst_poster)
        ],
        capture_output=True,
        check=False,
    )
    if not dst_poster.exists() or dst_poster.stat().st_size == 0:
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(dst_video),
                "-frames:v", "1", "-q:v", "3", str(dst_poster)
            ],
            capture_output=True,
            check=False,
        )


def make_og_cover():
    # 1200x630 warm parchment cover combining Pepi's painting, crochet nativity, and macrame angel
    w, h = 1200, 630
    canvas = Image.new("RGB", (w, h), (249, 242, 228))
    draw = ImageDraw.Draw(canvas)
    # Double antique gold border
    draw.rectangle([18, 18, w - 18, h - 18], outline=(184, 146, 58), width=4)
    draw.rectangle([30, 30, w - 30, h - 30], outline=(212, 184, 122), width=2)

    thumbs = [
        (RAW / "01_fotos_iniciales/08 Postal de Navidad - Mi cuadro Pepi.jpg", (54, 110, 385, 550)),
        (RAW / "01_fotos_iniciales/09 Mi belen de ganchillo.jpg", (425, 110, 775, 550)),
        (RAW / "01_fotos_iniciales/05 El angel.jpg", (815, 110, 1146, 550)),
    ]
    for path, box in thumbs:
        bx1, by1, bx2, by2 = box
        tw, th = bx2 - bx1, by2 - by1
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            fitted = ImageOps.fit(im, (tw, th), Image.Resampling.LANCZOS)
            canvas.paste(fitted, (bx1, by1))
            draw.rectangle([bx1 - 4, by1 - 4, bx2 + 4, by2 + 4], outline=(184, 146, 58), width=4)

    # Top title banner
    font_candidates = [
        r"C:\Windows\Fonts\georgiab.ttf",
        r"C:\Windows\Fonts\timesbd.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ]
    font_title = None
    font_sub = None
    for fp in font_candidates:
        if Path(fp).exists():
            font_title = ImageFont.truetype(fp, 44)
            font_sub = ImageFont.truetype(fp.replace("b.ttf", ".ttf") if Path(fp.replace("b.ttf", ".ttf")).exists() else fp, 21)
            break
    if font_title is None:
        font_title = ImageFont.load_default()
        font_sub = ImageFont.load_default()

    title = "La artesanía de Pepi"
    bbox = draw.textbbox((0, 0), title, font=font_title)
    draw.text(((w - (bbox[2] - bbox[0])) // 2, 42), title, fill=(116, 36, 40), font=font_title)

    sub = "Bolillos · Macramé · Bordados · Costura · Pintura · Reciclaje · Recetas de la tierra · Poemas"
    sbbox = draw.textbbox((0, 0), sub, font=font_sub)
    draw.text(((w - (sbbox[2] - sbbox[0])) // 2, 568), sub, fill=(84, 64, 46), font=font_sub)

    canvas.save(MEDIA / "og-cover.jpg", "JPEG", quality=88, optimize=True)


# 1. Photos
photo_jobs = [
    ("belen-ganchillo", "01_fotos_iniciales/09 Mi belen de ganchillo.jpg", "Mi belén de ganchillo", "bolillos", "Nacimiento completo tejido a mano en ganchillo con María, San José, el Niño Jesús, el ángel y pequeños animalitos.", "21 dic 2026"),
    ("ojitos-chal", "01_fotos_iniciales/04 Ojitos.jpg", "Ojitos con su chal de ganchillo", "bolillos", "La entrañable figurita Ojitos luciendo un delicado chal blanco de encaje y ganchillo con borlas hecho a mano.", "21 dic 2026"),
    ("tres-felicitaciones", "01_fotos_iniciales/10 Mis tres felicitaciones.jpg", "Tríptico de felicitaciones navideñas", "bolillos", "Recopilación navideña con el cuadro firmado «Pepi», el belén de ganchillo y el cartel ilustrado «The Lace Nativity».", "21 dic 2026"),
    ("angel-macrame", "01_fotos_iniciales/05 El angel.jpg", "El ángel de macramé", "macrame", "Ángel artesanal elaborado en macramé con alas blancas tejidas, vestido rosa empolvado y un corazón de abalorios.", "21 dic 2026"),
    ("reloj-bordado", "07_reloj_ganchillo_bordado/reloj-punto-de-cruz-marco-dorado.jpg", "El reloj de ganchillo y punto de cruz", "bordados", "Reloj de pared trabajado primero en ganchillo y después bordado con detalles florales, números azules y abalorios, enmarcado en dorado.", "23 dic 2026"),
    ("patio-andaluz", "01_fotos_iniciales/06 El patio.jpg", "El patio y su Virgen enmarcada", "bordados", "Rincón andaluz lleno de plantas y azulejos presidido por la Virgen enmarcada en forja y pequeños cuadros florales.", "21 dic 2026"),
    ("cuadro-pepi", "01_fotos_iniciales/08 Postal de Navidad - Mi cuadro Pepi.jpg", "Mi cuadro floral firmado «Pepi»", "pintura", "Obra pictórica con flores en relieve, abalorios y color vibrante firmada por Pepi, convertida también en postal navideña.", "21 dic 2026"),
    ("el-belen", "01_fotos_iniciales/03 El belen.jpg", "El belén navideño", "pintura", "Montaje navideño tradicional del belén de casa, con sus figuras sobre tela celeste bordada y guirnaldas doradas.", "21 dic 2026"),
]

obras = []
for slug, rel, title, cat, desc, fecha in photo_jobs:
    dst = MEDIA / "fotos" / f"{slug}.jpg"
    save_web_jpg(RAW / rel, dst)
    obras.append({
        "id": f"foto-{slug}",
        "tipo": "foto",
        "titulo": title,
        "categoria": cat,
        "descripcion": desc,
        "fecha": fecha,
        "imagen": f"media/fotos/{slug}.jpg",
        "destacada": slug in ("cuadro-pepi", "belen-ganchillo", "angel-macrame", "reloj-bordado", "ojitos-chal"),
    })

# 2. Videos (excluding private family videos 01 Familia.mp4 & 06 La coleccion de la casa.mp4)
video_jobs = [
    ("belen-ganchillo", "02_videos_iniciales/08 Felicitacion de mi belen de ganchillo.mp4", "Felicitación: Mi belén de ganchillo", "bolillos", "Vídeo navideño dedicado al belén de ganchillo tejido a mano por Pepi.", "21 dic 2026"),
    ("cartel-navidad", "02_videos_iniciales/09 Felicitacion del cartel.mp4", "Felicitación: El cartel de encaje", "bolillos", "Animación del cartel «The Lace Nativity» inspirado en las figuras de ganchillo de Pepi.", "21 dic 2026"),
    ("ojitos", "02_videos_iniciales/03 Ojitos.mp4", "Ojitos cobra vida", "bolillos", "Pequeño vídeo animado con Ojitos y su chal blanco de ganchillo sobre el mantel de flores.", "21 dic 2026"),
    ("angel", "02_videos_iniciales/04 El angel.mp4", "El ángel de macramé en movimiento", "macrame", "El ángel de macramé con alas blancas y corazón brillante animado en vídeo.", "21 dic 2026"),
    ("reloj", "07_reloj_ganchillo_bordado/reloj-video-correo.mp4", "El reloj bordado: agujas en movimiento", "bordados", "El reloj de ganchillo y punto de cruz con sus agujas girando suavemente.", "23 dic 2026"),
    ("patio", "02_videos_iniciales/05 El patio.mp4", "Un paseo por el patio", "bordados", "Vídeo del patio andaluz con su Virgen y sus cuadros florales.", "21 dic 2026"),
    ("cuadro-pepi", "02_videos_iniciales/07 Mi cuadro Pepi.mp4", "Mi cuadro firmado «Pepi» animado", "pintura", "Las flores y colores del cuadro de Pepi cobran vida en este vídeo.", "21 dic 2026"),
    ("belen", "02_videos_iniciales/02 Felicitacion del belen.mp4", "Felicitación del belén", "pintura", "Vídeo felicitación del belén navideño de la casa.", "21 dic 2026"),
]

for slug, rel, title, cat, desc, fecha in video_jobs:
    dst_v = MEDIA / "videos" / f"{slug}.mp4"
    dst_p = MEDIA / "videos/posters" / f"{slug}.jpg"
    copy_video_and_poster(RAW / rel, dst_v, dst_p)
    obras.append({
        "id": f"video-{slug}",
        "tipo": "video",
        "titulo": title,
        "categoria": cat,
        "descripcion": desc,
        "fecha": fecha,
        "video": f"media/videos/{slug}.mp4",
        "imagen": f"media/videos/posters/{slug}.jpg",
        "destacada": slug in ("reloj", "belen-ganchillo", "cuadro-pepi"),
    })

# 3. Poem (text + audio + postcard)
poem_text = (RAW / "04_poema_texto/La ilusion que no se pierda - Josefa Fernandez Hidalgo.txt").read_text(encoding="utf-8").strip()
shutil.copy2(RAW / "05_poema_audio/poema-la-ilusion-que-no-se-pierda.mp3", MEDIA / "poema/la-ilusion-que-no-se-pierda.mp3")
save_web_jpg(RAW / "06_poema_postal/postal-poema-la-ilusion.jpg", MEDIA / "poema/postal-la-ilusion.jpg")

poemas = [
    {
        "id": "poema-la-ilusion",
        "titulo": "La ilusión que no se pierda",
        "autora": "Josefa Fernández Hidalgo",
        "fecha": "21 de diciembre de 2026",
        "texto": poem_text,
        "audio": "media/poema/la-ilusion-que-no-se-pierda.mp3",
        "postal": "media/poema/postal-la-ilusion.jpg",
    }
]

# Also add poem postcard into obras under "poemas" for filterable gallery
obras.append({
    "id": "poema-postal-ilusion",
    "tipo": "poema",
    "titulo": "Postal: «La ilusión que no se pierda»",
    "categoria": "poemas",
    "descripcion": "Poema original de Josefa Fernández Hidalgo acompañado de las flores de su cuadro y audio leído en voz alta.",
    "fecha": "21 dic 2026",
    "imagen": "media/poema/postal-la-ilusion.jpg",
    "audio": "media/poema/la-ilusion-que-no-se-pierda.mp3",
    "destacada": True,
})

# 4. Tarot cards
tarot_jobs = [
    ("01-flor-ilusion", "10_cartas_tarot/1 - La flor de la ilusion.jpg", "La Flor de la Ilusión", "Inspirada directamente en el retrato floral de Pepi: un canto a mantener viva la creatividad y la ilusión cada día."),
    ("02-ano-que-viene", "10_cartas_tarot/2 - El ano que viene.jpg", "El Año que Viene", "Mirada luminosa hacia el horizonte del Nuevo Año, entre uvas doradas, luz de amanecer y nuevos caminos abiertos."),
    ("03-la-familia", "10_cartas_tarot/3 - La familia.jpg", "La Familia", "Calidez del hogar, velas encendidas, recuerdos enmarcados y el amor compartido con los tuyos."),
    ("04-el-patio", "10_cartas_tarot/4 - El patio.jpg", "El Patio", "Claveles rojos, regadera, azulejos y la Virgen en el patio andaluz: raíces, calma y belleza cotidiana."),
]
tarot_cards = []
for slug, rel, title, desc in tarot_jobs:
    dst = MEDIA / "tarot" / f"{slug}.jpg"
    save_web_jpg(RAW / rel, dst)
    tarot_cards.append({
        "id": f"tarot-{slug}",
        "titulo": title,
        "descripcion": desc,
        "imagen": f"media/tarot/{slug}.jpg",
    })

save_web_jpg(RAW / "11_cuatro_cartas_deseo/tus-cuatro-cartas-ano-nuevo.jpg", MEDIA / "tarot/cuatro-cartas-deseo.jpg")

obras.append({
    "id": "tarot-cuatro-cartas",
    "tipo": "foto",
    "titulo": "Las cuatro cartas de tarot de Pepi",
    "categoria": "pintura",
    "descripcion": "Cuatro cartas ilustradas creadas a partir de su cuadro firmado «Pepi» con su deseo de Año Nuevo: «Que en vuestro Nuevo Año se cumplan vuestros sueños».",
    "fecha": "30 dic 2026",
    "imagen": "media/tarot/cuatro-cartas-deseo.jpg",
    "destacada": True,
})

# 5. Series (3 collections)
series = []

ojitos_nochebuena = [
    ("01", "08_serie_ojitos_nochebuena/Episodio 1 - La estrella en el velo.jpg", "Episodio 1 · La estrella en el velo"),
    ("02", "08_serie_ojitos_nochebuena/Episodio 2 - Claveles bajo la nieve.jpg", "Episodio 2 · Claveles bajo la nieve"),
    ("03", "08_serie_ojitos_nochebuena/Episodio 3 - Un clavel para el Nino.jpg", "Episodio 3 · Un clavel para el Niño"),
    ("04", "08_serie_ojitos_nochebuena/Episodio 4 - Villancico junto al reloj.jpg", "Episodio 4 · Villancico junto al reloj"),
    ("05", "08_serie_ojitos_nochebuena/Episodio 5 - Las doce en punto.jpg", "Episodio 5 · Las doce en punto"),
]
ep_list_1 = []
for num, rel, title in ojitos_nochebuena:
    dst = MEDIA / f"series/ojitos-nochebuena/ep-{num}.jpg"
    save_web_jpg(RAW / rel, dst)
    ep_list_1.append({"numero": int(num), "titulo": title, "imagen": f"media/series/ojitos-nochebuena/ep-{num}.jpg"})

series.append({
    "id": "ojitos-nochebuena",
    "titulo": "Ojitos y el velo de Nochebuena",
    "subtitulo": "Serie ilustrada · 5 episodios · 24 dic 2026",
    "categoria": "bolillos",
    "descripcion": "Cinco escenas mágicas protagonizadas por Ojitos y su delicado velo de encaje en una noche de Navidad.",
    "episodios": ep_list_1,
})

ojitos_mantel = [
    ("01", "09_serie_ojitos_mantel_flores/Episodio 1 - Petalos en el salon.jpg", "Episodio 1 · Pétalos en el salón"),
    ("02", "09_serie_ojitos_mantel_flores/Episodio 2 - Alas de ganchillo.jpg", "Episodio 2 · Alas de ganchillo"),
    ("03", "09_serie_ojitos_mantel_flores/Episodio 3 - Dos alas rosas.jpg", "Episodio 3 · Dos alas rosas"),
    ("04", "09_serie_ojitos_mantel_flores/Episodio 4 - La hora de las flores.jpg", "Episodio 4 · La hora de las flores"),
    ("05", "09_serie_ojitos_mantel_flores/Episodio 5 - Te al atardecer.jpg", "Episodio 5 · Té al atardecer"),
]
ep_list_2 = []
for num, rel, title in ojitos_mantel:
    dst = MEDIA / f"series/ojitos-mantel/ep-{num}.jpg"
    save_web_jpg(RAW / rel, dst)
    ep_list_2.append({"numero": int(num), "titulo": title, "imagen": f"media/series/ojitos-mantel/ep-{num}.jpg"})

series.append({
    "id": "ojitos-mantel",
    "titulo": "Ojitos y el mantel de flores",
    "subtitulo": "Serie ilustrada · 5 episodios · 26 dic 2026",
    "categoria": "bolillos",
    "descripcion": "Nueva aventura de Ojitos entre flores, alas de ganchillo y meriendas al atardecer.",
    "episodios": ep_list_2,
})

virgen_eps = [
    ("01", "12_serie_virgen_bordada/Episodio 1 - El bordado cobra vida.jpg", "13_virgen_bordada_ano_nuevo/Episodio 1 - El bordado cobra vida - Feliz Ano Nuevo.jpg", "Episodio 1 · El bordado cobra vida"),
    ("02", "12_serie_virgen_bordada/Episodio 2 - Rosas que brillan.jpg", "13_virgen_bordada_ano_nuevo/Episodio 2 - Rosas que brillan - Feliz Ano Nuevo.jpg", "Episodio 2 · Rosas que brillan"),
    ("03", "12_serie_virgen_bordada/Episodio 3 - Un clavel para el Nino.jpg", "13_virgen_bordada_ano_nuevo/Episodio 3 - Un clavel para el Nino - Feliz Ano Nuevo.jpg", "Episodio 3 · Un clavel para el Niño"),
    ("04", "12_serie_virgen_bordada/Episodio 4 - Nana de macrame.jpg", "13_virgen_bordada_ano_nuevo/Episodio 4 - Nana de macrame - Feliz Ano Nuevo.jpg", "Episodio 4 · Nana de macramé"),
    ("05", "12_serie_virgen_bordada/Episodio 5 - Dormidas junto al cuadro.jpg", "13_virgen_bordada_ano_nuevo/Episodio 5 - Dormidas junto al cuadro - Feliz Ano Nuevo.jpg", "Episodio 5 · Dormidas junto al cuadro"),
    ("06", "12_serie_virgen_bordada/Episodio 6 - Chocolate con churros.jpg", "13_virgen_bordada_ano_nuevo/Episodio 6 - Chocolate con churros - Feliz Ano Nuevo.jpg", "Episodio 6 · Chocolate con churros"),
]
ep_list_3 = []
for num, rel_orig, rel_ny, title in virgen_eps:
    dst_o = MEDIA / f"series/virgen-bordada/ep-{num}.jpg"
    dst_n = MEDIA / f"series/virgen-ano-nuevo/ep-{num}.jpg"
    save_web_jpg(RAW / rel_orig, dst_o)
    save_web_jpg(RAW / rel_ny, dst_n)
    ep_list_3.append({
        "numero": int(num),
        "titulo": title,
        "imagen": f"media/series/virgen-bordada/ep-{num}.jpg",
        "imagenAnoNuevo": f"media/series/virgen-ano-nuevo/ep-{num}.jpg",
    })

series.append({
    "id": "virgen-bordada",
    "titulo": "La Virgen bordada",
    "subtitulo": "Serie ilustrada · 6 episodios + Felicitaciones de Año Nuevo · 30 dic 2026",
    "categoria": "bordados",
    "descripcion": "Seis tiernos episodios nacidos del cuadro bordado de la Virgen con el Niño, disponibles también en versión postal de Año Nuevo.",
    "tieneVersionAnoNuevo": True,
    "episodios": ep_list_3,
})

# Add Nana de macramé and Virgen bordada highlights into gallery too
obras.append({
    "id": "virgen-bordada-ep1",
    "tipo": "foto",
    "titulo": "La Virgen bordada (serie ilustrada)",
    "categoria": "bordados",
    "descripcion": "Cuadro bordado de la Virgen con el Niño convertido en una serie de 6 episodios y felicitaciones de Año Nuevo.",
    "fecha": "30 dic 2026",
    "imagen": "media/series/virgen-bordada/ep-01.jpg",
    "destacada": True,
})
obras.append({
    "id": "nana-macrame",
    "tipo": "foto",
    "titulo": "Nana de macramé",
    "categoria": "macrame",
    "descripcion": "Ilustración dedicada al macramé dentro de la serie «La Virgen bordada».",
    "fecha": "30 dic 2026",
    "imagen": "media/series/virgen-bordada/ep-04.jpg",
    "destacada": False,
})

# 6. Coloring Book (8 pages!)
colorear_jobs = [
    ("01-figurita-chal", "03_libro_colorear/01 La figurita con su chal.webp", "La figurita con su chal"),
    ("02-patio-claveles", "03_libro_colorear/02 La figurita en el patio con claveles.webp", "En el patio con claveles"),
    ("03-flores-cuadro", "03_libro_colorear/03 La figurita entre las flores de mi cuadro.webp", "Entre las flores de mi cuadro"),
    ("04-con-ojitos", "03_libro_colorear/04 La figurita con Ojitos.webp", "Con Ojitos"),
    ("05-con-el-angel", "03_libro_colorear/05 La figurita con el angel.webp", "Con el ángel de macramé"),
    ("06-tejiendo", "03_libro_colorear/06 La figurita tejiendo.webp", "Tejiendo con ovillos"),
    ("07-regando-claveles", "03_libro_colorear/07 La figurita regando los claveles.webp", "Regando los claveles"),
    ("08-reloj-bordado", "07_reloj_ganchillo_bordado/media-generation-convierte-la-primera-foto-en-u-0-4f90f89d-c022-4c16-8304-b39974bfa7bd.webp", "El reloj de ganchillo bordado"),
]
colorear = []
for slug, rel, title in colorear_jobs:
    dst = MEDIA / "colorear" / f"{slug}.png"
    save_coloring_png(RAW / rel, dst)
    colorear.append({
        "id": f"colorear-{slug}",
        "titulo": title,
        "imagen": f"media/colorear/{slug}.png",
    })

make_og_cover()

categorias = [
    {"id": "bolillos", "nombre": "Bolillos", "subtitulo": "Encaje de bolillos, ganchillo y labores de hilo", "icono": "🧵"},
    {"id": "macrame", "nombre": "Macramé", "subtitulo": "Nudos artesanales, alas y decoración tejida", "icono": "🪢"},
    {"id": "bordados", "nombre": "Bordados", "subtitulo": "Punto de cruz, cuadros bordados y filigranas", "icono": "🪡"},
    {"id": "costura", "nombre": "Costura", "subtitulo": "Manteles, prendas y costura hecha con mimo", "icono": "✂️"},
    {"id": "pintura", "nombre": "Pintura", "subtitulo": "Cuadros florales, relieve y creaciones artísticas", "icono": "🎨"},
    {"id": "reciclaje", "nombre": "Reciclaje", "subtitulo": "Segunda vida creativa para objetos cotidianos", "icono": "♻️"},
    {"id": "recetas", "nombre": "Recetas de la tierra", "subtitulo": "Cocina casera, dulces y sabores de siempre", "icono": "🍲"},
    {"id": "poemas", "nombre": "Poemas", "subtitulo": "Versos, postales y lecturas en voz alta", "icono": "✍️"},
]

catalog = {
    "sitio": {
        "nombre": "La artesanía de Pepi",
        "autora": "Josefa Fernández Hidalgo",
        "lema": "«Y la ilusión nunca pierdas»",
        "deseo": "«Que en vuestro Nuevo Año se cumplan vuestros sueños»",
        "actualizado": "Enero 2027",
    },
    "categorias": categorias,
    "obras": obras,
    "poemas": poemas,
    "series": series,
    "tarot": {
        "titulo": "Las cuatro cartas de tarot de Pepi",
        "deseo": "Que en vuestro Nuevo Año se cumplan vuestros sueños",
        "laminaCompleta": "media/tarot/cuatro-cartas-deseo.jpg",
        "cartas": tarot_cards,
    },
    "colorear": colorear,
    "recetas": [],
}

(PUBLIC / "data/catalogo.json").write_text(json.dumps(catalog, indent=2, ensure_ascii=False), encoding="utf-8")

# Report total size of public/media
total_bytes = sum(p.stat().st_size for p in MEDIA.rglob("*") if p.is_file())
file_count = sum(1 for p in MEDIA.rglob("*") if p.is_file())
print(f"OK! Generated {file_count} optimized media files ({total_bytes/1024/1024:.2f} MB) + catalogo.json")
