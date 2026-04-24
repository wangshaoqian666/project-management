import argparse
import sys

from werkzeug.security import generate_password_hash

from app import create_app, db
from app.models.user import User
from config import Config


def parse_args(argv):
  p = argparse.ArgumentParser(prog='reset_user_password.py')
  p.add_argument('--username', required=True)
  g = p.add_mutually_exclusive_group(required=True)
  g.add_argument('--password')
  g.add_argument('--use-default', action='store_true')
  return p.parse_args(argv)


def main(argv=None):
  args = parse_args(argv or sys.argv[1:])
  new_password = Config.DEFAULT_RESET_PASSWORD if args.use_default else args.password
  if not new_password:
    print('error: missing password', file=sys.stderr)
    return 2

  app = create_app()
  with app.app_context():
    user = User.query.filter_by(username=args.username).first()
    if not user:
      print(f"error: user not found: {args.username}", file=sys.stderr)
      return 1

    user.password_hash = generate_password_hash(new_password)
    db.session.commit()

  print(f"ok: password updated for user: {args.username}")
  return 0


if __name__ == '__main__':
  raise SystemExit(main())

