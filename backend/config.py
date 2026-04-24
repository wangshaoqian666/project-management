import os
from datetime import timedelta

basedir = os.path.abspath(os.path.dirname(__file__))

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'you-will-never-guess'
    # Default to SQLite for quick start/demo, but allow override via env var for MySQL
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or \
        'sqlite:///' + os.path.join(basedir, 'app.db')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    JWT_SECRET_KEY = os.environ.get('JWT_SECRET_KEY') or 'super-secret'
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(days=7)
    DEFAULT_RESET_PASSWORD = os.environ.get('DEFAULT_RESET_PASSWORD') or 'Sany318318'
    ADMIN_PROMOTE_KEY = os.environ.get('ADMIN_PROMOTE_KEY') or 'sjysj31888'
    ADMIN_DEMOTE_KEY = os.environ.get('ADMIN_DEMOTE_KEY') or 'sjyjj31888'
    MAX_ADMINS = int(os.environ.get('MAX_ADMINS') or 5)
    EXPORT_TEMPLATE_PATH = os.environ.get('EXPORT_TEMPLATE_PATH') or os.path.join(
        os.path.dirname(basedir),
        'module',
        '导出模板.xlsx'
    )
