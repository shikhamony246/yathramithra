import firebase_admin
from firebase_admin import credentials, firestore, storage
from config import Config

_app = None


def init_firebase():
    global _app
    if _app is None:
        cred = credentials.Certificate(Config.FIREBASE_CREDENTIALS)
        opts = {"storageBucket": Config.FIREBASE_STORAGE_BUCKET} if Config.FIREBASE_STORAGE_BUCKET else {}
        _app = firebase_admin.initialize_app(cred, opts)
    return _app


def db():
    init_firebase()
    return firestore.client()


def bucket():
    init_firebase()
    return storage.bucket()
