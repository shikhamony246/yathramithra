from flask import Flask, jsonify
from flask_cors import CORS

from config import Config
from firebase_client import init_firebase
from routes import auth, explore, favorites, safety, trips


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)
    app.config["MAX_CONTENT_LENGTH"] = (Config.MAX_UPLOAD_MB + 1) * 1024 * 1024
    CORS(app, origins=Config.ALLOWED_ORIGINS, supports_credentials=False)
    init_firebase()

    for m in (auth, trips, explore, safety, favorites):
        app.register_blueprint(m.bp)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "app": "Yathramithra"})

    @app.errorhandler(404)
    def nf(_):
        return jsonify({"error": "Not found"}), 404

    @app.errorhandler(500)
    def err(_):
        return jsonify({"error": "Internal server error"}), 500

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
