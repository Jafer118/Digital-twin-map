from pathlib import Path

from flask import Flask, jsonify, render_template, request
import sqlite3


BASE_DIR = Path(__file__).resolve().parent
DATABASE = BASE_DIR / "instance" / "digital_twin.db"

app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "digital twin"),
    static_folder=str(BASE_DIR / "static"),
)


def get_db():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection


def init_db():
    with get_db() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS meldingen (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                type TEXT NOT NULL,
                status TEXT NOT NULL,
                priority TEXT NOT NULL,
                location TEXT,
                description TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/dashboard")
def dashboard():
    return render_template("dashboard.html")


@app.route("/stats")
def stats():
    return render_template("stats.html")


@app.route("/voorzieningen")
def voorzieningen():
    return render_template("voor.html")


@app.route("/api/meldingen", methods=["GET", "POST"])
def reports():
    if request.method == "GET":
        with get_db() as connection:
            rows = connection.execute(
                """
                SELECT id, title, type, status, priority, location, description, created_at
                FROM meldingen
                ORDER BY created_at DESC, id DESC
                """
            ).fetchall()
        return jsonify([dict(row) for row in rows])

    data = request.get_json(silent=True) or {}
    fields = ("title", "type", "status", "priority", "description")

    if any(not str(data.get(field, "")).strip() for field in fields):
        return jsonify(error="Vul alle verplichte velden in."), 400

    allowed_types = {"Melding", "Rapportage", "Voorziening"}
    allowed_statuses = {"Nieuw", "In behandeling", "Afgerond"}
    allowed_priorities = {"Laag", "Normaal", "Hoog", "Urgent"}

    if data["type"] not in allowed_types:
        return jsonify(error="Ongeldig type."), 400
    if data["status"] not in allowed_statuses:
        return jsonify(error="Ongeldige status."), 400
    if data["priority"] not in allowed_priorities:
        return jsonify(error="Ongeldige prioriteit."), 400

    with get_db() as connection:
        cursor = connection.execute(
            """
            INSERT INTO meldingen (title, type, status, priority, location, description)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                data["title"].strip(),
                data["type"],
                data["status"],
                data["priority"],
                str(data.get("location", "")).strip(),
                data["description"].strip(),
            ),
        )

    return jsonify(id=cursor.lastrowid, message="Melding opgeslagen."), 201


@app.route("/api/locaties")
def locations():
    return jsonify([])


init_db()


if __name__ == "__main__":
    app.run(debug=True)
