import json
import os
import re
import threading
import time
from datetime import datetime, timezone
from urllib.parse import quote, urljoin
from urllib.request import Request, urlopen

from arango import ArangoClient
from flask import Flask, jsonify, redirect, render_template, request, url_for
from flask_cors import CORS

app = Flask(__name__, template_folder="digital twin")
CORS(app)

ARANGO_HOST = os.environ.get("ARANGO_HOST", "http://127.0.0.1:8529")
ARANGO_DB = os.environ.get("ARANGO_DB", "digital_twin_melick")
ARANGO_USER = os.environ.get("ARANGO_USER", "root")
ARANGO_PASS = os.environ.get("ARANGO_PASS", "yJ8f70pRS!")

client = ArangoClient(hosts=ARANGO_HOST)
db = client.db(ARANGO_DB, username=ARANGO_USER, password=ARANGO_PASS)

ALLOWED_COLLECTIONS = {
    "Activiteit",
    "Locatie",
    "meldingen",
    "Organisatie",
    "routes",
    "statistieken_huidig",
    "voorzieningen",
    "groen",
    "leefbaarheid",
}

# Voeg hier je openbare bronnen toe; elk record krijgt _bron (naam, url, opgehaald_op)
OPENBARE_BRONNEN = [
    {
        "naam": "PDOK BAG Verblijfsobjecten / Huizen (Melick)",
        "url": "https://api.pdok.nl/kadaster/bag/ogc/v2/collections/verblijfsobject/items?bbox=5.995,51.145,6.040,51.175&f=json",
        "collectie": "Locatie",
        "id_veld": "identificatie",
        "alleen_melick": True,
    },
    {
        "naam": "CBS Kerncijfers Wijken en Buurten (Roerdalen / Melick)",
        "url": "https://opendata.cbs.nl/ODataApi/odata/85984NED/TypedDataSet?$filter=startswith(WijkenEnBuurten,'WK1669')&$format=json",
        "collectie": "voorzieningen",
        "id_veld": "WijkenEnBuurten",
    },
    {
        "naam": "OSM Winkels & Voorzieningen (Melick)",
        "url": "https://overpass-api.de/api/interpreter?data=%5Bout%3Ajson%5D%5Btimeout%3A25%5D%3B%28node%5B%22shop%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3Bway%5B%22shop%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3B%29%3Bout%20center%3B",
        "collectie": "voorzieningen",
        "id_veld": "id",
    },
    {
        "naam": "OSM Organisaties, Sport & Clubs (Melick)",
        "url": "https://overpass-api.de/api/interpreter?data=%5Bout%3Ajson%5D%5Btimeout%3A25%5D%3B%28node%5B%22club%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3Bway%5B%22club%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3Bnode%5B%22leisure%22%3D%22sports_centre%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3Bway%5B%22leisure%22%3D%22sports_centre%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3Bway%5B%22leisure%22%3D%22pitch%22%5D%5B%22sport%22%3D%22soccer%22%5D%2851.145%2C5.995%2C51.175%2C6.040%29%3B%29%3Bout%20center%3B",
        "collectie": "Organisatie",
        "id_veld": "id",
    },
    {
        "naam": "PDOK BAG Verblijfsobjecten / Huizen (Melick)",
        "url": (
            "https://api.pdok.nl/kadaster/bag/ogc/v2/collections/verblijfsobject/items"
            "?bbox=5.99,51.14,6.04,51.17&limit=1000"
        ),
        "collectie": "Locatie",
        "id_veld": "identificatie",
        "alleen_melick": True,
    },
    {
        "naam": "CBS Kerncijfers Wijken en Buurten (Roerdalen / Melick)",
        "url": (
            "https://opendata.cbs.nl/ODataApi/odata/85984NED/TypedDataSet"
            "?$filter=startswith(WijkenEnBuurten,'BU1669')%20or%20startswith(WijkenEnBuurten,'WK1669')"
        ),
        "collectie": "voorzieningen",
        "id_veld": "WijkenEnBuurten",
    },
    {
        "naam": "OSM Winkels & Voorzieningen (Melick)",
        "url": (
            "https://overpass-api.de/api/interpreter?data="
            + quote(
                '[out:json][timeout:25];(nwr["shop"](51.14,5.99,51.17,6.04);'
                'nwr["amenity"](51.14,5.99,51.17,6.04););out center;'
            )
        ),
        "collectie": "voorzieningen",
        "id_veld": "id",
    },
    {
        "naam": "OSM Organisaties, Sport & Clubs (Melick)",
        "url": (
            "https://overpass-api.de/api/interpreter?data="
            + quote(
                '[out:json][timeout:25];(nwr["leisure"](51.14,5.99,51.17,6.04);'
                'nwr["club"](51.14,5.99,51.17,6.04););out center;'
            )
        ),
        "collectie": "Organisatie",
        "id_veld": "id",
    },
    # --- Extra bronnen voor de overige tegels & trendindicator ---
    {
        "naam": "CBS Kerncijfers 2025 (Trend & Groei)",
        "url": (
            "https://opendata.cbs.nl/ODataApi/odata/86165NED/TypedDataSet"
            "?$filter=startswith(WijkenEnBuurten,'BU1669')%20or%20startswith(WijkenEnBuurten,'WK1669')"
        ),
        "collectie": "statistieken_huidig",
        "id_veld": "WijkenEnBuurten",
    },
    {
        "naam": "PDOK BGT Begroeid Terreindeel (Groen Melick)",
        "url": (
            "https://api.pdok.nl/lv/bgt/ogc/v1/collections/begroeidterreindeel/items"
            "?bbox=5.99,51.14,6.04,51.17&limit=1000"
        ),
        "collectie": "groen",
        "id_veld": "identificatie",
    },
    {
        "naam": "Leefbaarometer WFS (Melick)",
        "url": (
            "https://geo.leefbaarometer.nl/lbm3/ows?service=WFS&version=2.0.0"
            "&request=GetFeature&typeNames=lbm3:lbm_buurt&outputFormat=application/json"
            "&CQL_FILTER=bu_code='BU16690000'"
        ),
        "collectie": "leefbaarheid",
        "id_veld": "bu_code",
    },
]

SYNC_INTERVAL_SECONDEN = 3600  # elk uur
laatste_sync_status = []
sync_lock = threading.Lock()


def _clean_key(val) -> str:
    if val is None:
        return ""
    return re.sub(r"[^a-zA-Z0-9_-]", "_", str(val).strip())


def _haal_items_op(url: str) -> list[dict]:
    items: list[dict] = []
    volgende_url: str | None = url
    bezochte_urls: set[str] = set()

    while volgende_url and volgende_url not in bezochte_urls:
        bezochte_urls.add(volgende_url)
        req = Request(volgende_url, headers={"User-Agent": "MelickDigitalTwin/1.0"})
        with urlopen(req, timeout=45) as resp:
            raw_text = resp.read().decode("utf-8")

        parsed = json.loads(raw_text)
        if isinstance(parsed, list):
            items.extend(x for x in parsed if isinstance(x, dict))
            break

        if not isinstance(parsed, dict):
            break

        batch = (
            parsed.get("items")
            or parsed.get("features")
            or parsed.get("data")
            or parsed.get("value")
            or parsed.get("elements")
            or []
        )
        items.extend(x for x in batch if isinstance(x, dict))

        next_href = None
        for link in parsed.get("links") or []:
            if isinstance(link, dict) and link.get("rel") == "next" and link.get("href"):
                next_href = urljoin(volgende_url, str(link["href"]))
                break
        volgende_url = next_href

    return items


def _extract_lat_lng_uit_coords(coords) -> tuple[float | None, float | None]:
    punten = []

    def _verzamel(node):
        if not isinstance(node, (list, tuple)) or not node:
            return
        if (
            len(node) >= 2
            and isinstance(node[0], (int, float))
            and isinstance(node[1], (int, float))
        ):
            lng, lat = float(node[0]), float(node[1])
            if -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0:
                punten.append((lat, lng))
            return
        for sub in node:
            _verzamel(sub)

    _verzamel(coords)
    if not punten:
        return None, None

    gem_lat = sum(p[0] for p in punten) / len(punten)
    gem_lng = sum(p[1] for p in punten) / len(punten)
    return round(gem_lat, 6), round(gem_lng, 6)


def _bepaal_lat_lng(item: dict) -> tuple[float | None, float | None]:
    props = item.get("properties") if isinstance(item.get("properties"), dict) else {}
    center = item.get("center") if isinstance(item.get("center"), dict) else {}
    geom = item.get("geometry") if isinstance(item.get("geometry"), dict) else {}

    for bron_dict in (item, props, center):
        lat_val = bron_dict.get("lat") if bron_dict.get("lat") is not None else bron_dict.get("latitude")
        lng_val = (
            bron_dict.get("lng")
            if bron_dict.get("lng") is not None
            else (bron_dict.get("lon") if bron_dict.get("lon") is not None else bron_dict.get("longitude"))
        )
        if lat_val is not None and lng_val is not None:
            try:
                lat_f, lng_f = float(lat_val), float(lng_val)
                if -90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0:
                    return round(lat_f, 6), round(lng_f, 6)
            except (TypeError, ValueError):
                pass

    if geom.get("coordinates") is not None:
        return _extract_lat_lng_uit_coords(geom.get("coordinates"))

    if item.get("coordinates") is not None:
        return _extract_lat_lng_uit_coords(item.get("coordinates"))

    return None, None


def _is_in_melick(doc: dict) -> bool:
    woonplaats = str(
        doc.get("woonplaats_naam")
        or doc.get("woonplaats")
        or doc.get("plaats")
        or doc.get("city")
        or ""
    ).strip().lower()
    if not woonplaats:
        return True
    return "melick" in woonplaats


def _verrijk_locatie_velden(doc: dict) -> dict:
    tags = doc.get("tags") if isinstance(doc.get("tags"), dict) else {}
    props = doc.get("properties") if isinstance(doc.get("properties"), dict) else {}

    straat = str(
        doc.get("openbare_ruimte_naam")
        or doc.get("straatnaam")
        or doc.get("straat")
        or props.get("openbare_ruimte_naam")
        or tags.get("addr:street")
        or ""
    ).strip()

    huisnr = str(
        doc.get("huisnummer")
        or props.get("huisnummer")
        or tags.get("addr:housenumber")
        or ""
    ).strip()

    letter = str(
        doc.get("huisletter")
        or props.get("huisletter")
        or ""
    ).strip()

    toev = str(
        doc.get("toevoeging")
        or props.get("toevoeging")
        or ""
    ).strip()

    postcode = str(
        doc.get("postcode")
        or props.get("postcode")
        or tags.get("addr:postcode")
        or ""
    ).strip()

    woonplaats = str(
        doc.get("woonplaats_naam")
        or doc.get("woonplaats")
        or props.get("woonplaats_naam")
        or tags.get("addr:city")
        or "Melick"
    ).strip()

    huisdeel = " ".join(x for x in [huisnr + letter, toev] if x).strip()
    straat_en_nr = " ".join(x for x in [straat, huisdeel] if x).strip()
    volledig_adres = ", ".join(x for x in [straat_en_nr, postcode, woonplaats] if x).strip()

    eigen_naam = str(
        doc.get("naam")
        or doc.get("name")
        or doc.get("pandnaam")
        or props.get("naam")
        or tags.get("name")
        or ""
    ).strip()

    if volledig_adres and not doc.get("adres"):
        doc["adres"] = volledig_adres

    doc["naam"] = (
        eigen_naam
        or straat_en_nr
        or str(doc.get("identificatie") or "").strip()
        or "Huis in Melick"
    )
    return doc


def sync_bronnen_eenmalig() -> list[dict]:
    global laatste_sync_status
    nu = datetime.now(timezone.utc).isoformat()
    resultaten = []

    with sync_lock:
        for bron in OPENBARE_BRONNEN:
            naam = bron.get("naam", "Onbekende bron")
            url = bron.get("url", "")
            collectie = bron.get("collectie", "")
            id_veld = bron.get("id_veld", "id")
            alleen_melick = bool(bron.get("alleen_melick", False))

            try:
                if collectie not in ALLOWED_COLLECTIONS:
                    raise ValueError(f"Niet-toegestane collectie: {collectie}")
                if not url:
                    raise ValueError("Geen URL opgegeven")

                if not db.has_collection(collectie):
                    db.create_collection(collectie)

                items = _haal_items_op(url)
                docs = []
                for item in items:
                    props = item.get("properties") if isinstance(item.get("properties"), dict) else {}
                    raw_id = (
                        item.get(id_veld)
                        or props.get(id_veld)
                        or item.get("_key")
                        or item.get("id")
                        or item.get("code")
                    )
                    key = _clean_key(raw_id)
                    if not key:
                        continue

                    doc = dict(item)
                    for k, v in props.items():
                        doc.setdefault(k, v)

                    if alleen_melick and not _is_in_melick(doc):
                        continue

                    lat, lng = _bepaal_lat_lng(doc)
                    if lat is not None and lng is not None:
                        doc["lat"] = lat
                        doc["lng"] = lng

                    doc = _verrijk_locatie_velden(doc)
                    doc["_key"] = key
                    doc["_bron"] = {
                        "naam": naam,
                        "url": url,
                        "opgehaald_op": nu,
                    }
                    docs.append(doc)

                if docs:
                    aql = f"""
                        FOR doc IN @docs
                            UPSERT {{ _key: doc._key }}
                            INSERT doc
                            UPDATE doc
                            IN `{collectie}`
                    """
                    db.aql.execute(aql, bind_vars={"docs": docs})

                resultaten.append({
                    "bron": naam,
                    "url": url,
                    "collectie": collectie,
                    "aantal": len(docs),
                    "opgehaald_op": nu,
                    "status": "ok",
                })
            except Exception as exc:
                resultaten.append({
                    "bron": naam,
                    "url": url,
                    "collectie": collectie,
                    "aantal": 0,
                    "opgehaald_op": nu,
                    "status": f"fout: {exc}",
                })

        laatste_sync_status = resultaten
    return resultaten


def _uurlijkse_sync_loop():
    while True:
        sync_bronnen_eenmalig()
        time.sleep(SYNC_INTERVAL_SECONDEN)


@app.route("/", methods=["GET"])
def home():
    return render_template("index.html")


@app.route("/dashboard", methods=["GET"])
def dashboard():
    return render_template("dashboard.html")


@app.route("/stats", methods=["GET"])
def stats():
    return render_template("stats.html")


@app.route("/api/dashboard", methods=["GET"])
def api_dashboard():
    def collectie_docs(naam):
        if not db.has_collection(naam):
            return []
        return list(db.aql.execute(f"FOR doc IN `{naam}` RETURN doc"))

    def getal(doc, *veldnamen):
        for veldnaam in veldnamen:
            for key, value in doc.items():
                if key == veldnaam or key.startswith(f"{veldnaam}_"):
                    if isinstance(value, (int, float)) and not isinstance(value, bool):
                        return float(value)
        return None

    def som(docs, veldnaam):
        waarden = [getal(doc, veldnaam) for doc in docs]
        waarden = [waarde for waarde in waarden if waarde is not None]
        return sum(waarden) if waarden else None

    try:
        cbs_docs = collectie_docs("statistieken_huidig")
        buurt_docs = [
            doc for doc in cbs_docs
            if str(doc.get("WijkenEnBuurten", "")).strip().startswith("BU1669")
        ]
        wijk_docs = [
            doc for doc in cbs_docs
            if str(doc.get("WijkenEnBuurten", "")).strip().startswith("WK1669")
        ]
        statistiek_docs = buurt_docs or wijk_docs

        huishoudens = [
            (getal(doc, "GemiddeldeHuishoudensgrootte"), getal(doc, "HuishoudensTotaal"))
            for doc in statistiek_docs
        ]
        huishoudens = [
            (gemiddelde, aantal)
            for gemiddelde, aantal in huishoudens
            if gemiddelde is not None and aantal is not None and aantal > 0
        ]
        gemiddelde_huishoudensgrootte = (
            sum(gemiddelde * aantal for gemiddelde, aantal in huishoudens)
            / sum(aantal for _, aantal in huishoudens)
            if huishoudens else None
        )

        elektriciteit = [
            (getal(doc, "GemiddeldeElektriciteitslevering"), getal(doc, "Woningvoorraad"))
            for doc in statistiek_docs
        ]
        elektriciteit = [
            (verbruik, woningen)
            for verbruik, woningen in elektriciteit
            if verbruik is not None and woningen is not None and woningen > 0
        ]
        gemiddeld_elektriciteitsverbruik = (
            sum(verbruik * woningen for verbruik, woningen in elektriciteit)
            / sum(woningen for _, woningen in elektriciteit)
            if elektriciteit else None
        )

        leeftijdsscore = next(
            (
                getal(doc, "GemiddeldeLeeftijd")
                for doc in statistiek_docs
                if getal(doc, "GemiddeldeLeeftijd") is not None
            ),
            None,
        )
        stadsniveau = next(
            (
                getal(doc, "MateVanStedelijkheid")
                for doc in statistiek_docs
                if getal(doc, "MateVanStedelijkheid") is not None
            ),
            None,
        )
        leefbaarheid_docs = collectie_docs("leefbaarheid")
        leefbaarheidsscore = next(
            (
                getal(doc, "score", "leefbaarheidsscore")
                for doc in leefbaarheid_docs
                if getal(doc, "score", "leefbaarheidsscore") is not None
            ),
            None,
        )

        return jsonify({
            "onderwerpen": {
                "woningbezetting_huishoudens": {
                    "gemiddelde_huishoudensgrootte": gemiddelde_huishoudensgrootte,
                    "woningvoorraad": som(statistiek_docs, "Woningvoorraad"),
                },
                "energiebalans": {
                    "gemiddeld_elektriciteitsverbruik_totaal": gemiddeld_elektriciteitsverbruik,
                    "woningen_met_zonnepanelen": None,
                },
                "groen_en_ruimte": {
                    "groen_percentage": None,
                    "groen_oppervlakte_m2": None,
                },
                "leefbaarheidsscore_tevredenheid": {
                    "score": leefbaarheidsscore,
                },
            },
            "huidige_statistieken": {
                "gemiddelde_leeftijd": leeftijdsscore,
                "leeftijd_van_de_stad": None,
                "stadsniveau": stadsniveau,
                "aantal_inwoners": som(statistiek_docs, "AantalInwoners"),
                "aantal_huizen": som(statistiek_docs, "Woningvoorraad"),
                "bevolkings_groei_pct": None,
                "aantal_wijken": len({
                    str(doc.get("WijkenEnBuurten", "")).strip()
                    for doc in wijk_docs
                    if doc.get("WijkenEnBuurten")
                }) or None,
                "groen_percentage": None,
            },
            "weergave_van_de_cijfers": {
                "trendindicator_inwoners": None,
            },
        })
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/meldingen", methods=["GET"])
def meldingen():
    return render_template("dashboard.html")


@app.route("/meldingen/opslaan", methods=["POST"])
def melding_opslaan():
    try:
        titel = request.form.get("titel")
        beschrijving = request.form.get("beschrijving")
        melding_type = request.form.get("type")
        status = request.form.get("status")
        prioriteit = request.form.get("prioriteit")

        if not db.has_collection("meldingen"):
            db.create_collection("meldingen")

        col = db.collection("meldingen")
        col.insert({
            "titel": titel,
            "beschrijving": beschrijving,
            "type": melding_type,
            "status": status,
            "prioriteit": prioriteit,
            "datum": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        })
        return redirect(url_for("dashboard"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/meldingen/behandeling/<melding_id>", methods=["POST"])
def melding_behandeling(melding_id):
    try:
        col = db.collection("meldingen")
        doc = col.get(melding_id)
        if doc:
            doc["status"] = "In behandeling"
            col.update(doc)
        return redirect(url_for("dashboard"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/meldingen/afronden/<melding_id>", methods=["POST"])
def melding_afronden(melding_id):
    try:
        col = db.collection("meldingen")
        doc = col.get(melding_id)
        if doc:
            doc["status"] = "Afgerond"
            col.update(doc)
        return redirect(url_for("dashboard"))
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/meldingen", methods=["GET"])
def api_meldingen():
    try:
        if not db.has_collection("meldingen"):
            return jsonify([])
        docs = list(db.aql.execute("FOR doc IN `meldingen` SORT doc.datum DESC RETURN doc"))
        for d in docs:
            d.setdefault("id", d.get("_key"))
        return jsonify(docs)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/locaties", methods=["GET"])
def api_locaties():
    try:
        if not db.has_collection("Locatie"):
            return jsonify([])
        docs = list(db.aql.execute("FOR doc IN `Locatie` RETURN doc"))
        return jsonify(docs)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/voorzieningen")
def voorzieningen():
    return render_template("voor.html")


@app.route("/api/kaartdata", methods=["GET"])
def api_kaartdata():
    try:
        items = []
        for col_name in ["Locatie", "voorzieningen", "Organisatie", "meldingen", "Activiteit", "routes"]:
            if db.has_collection(col_name):
                docs = list(db.aql.execute(f"FOR doc IN `{col_name}` RETURN doc"))
                for doc in docs:
                    doc["_collectie"] = col_name
                    items.append(doc)
        return jsonify(items)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/sync/status", methods=["GET"])
def api_sync_status():
    return jsonify({
        "interval_seconden": SYNC_INTERVAL_SECONDEN,
        "bronnen_geconfigureerd": len(OPENBARE_BRONNEN),
        "resultaten": laatste_sync_status,
    })


@app.route("/api/sync/nu", methods=["POST"])
def api_sync_nu():
    resultaten = sync_bronnen_eenmalig()
    return jsonify({"status": "klaar", "resultaten": resultaten})


if os.environ.get("WERKZEUG_RUN_MAIN") == "true" or not app.debug:
    sync_thread = threading.Thread(target=_uurlijkse_sync_loop, daemon=True)
    sync_thread.start()


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=3001, debug=True)