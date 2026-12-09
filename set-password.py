#!/usr/bin/env python3
"""Set (or change) the BCG HQ team password.
Run from this folder:  python3 set-password.py
The password is typed privately and never saved. Only a scrambled version (a salted PBKDF2 hash) goes into config.js.
Then publish:  git commit -am "Update team password" && git push"""
import base64, getpass, hashlib, os, re, sys

pw = getpass.getpass("New team password: ")
if len(pw) < 10:
    sys.exit("Use at least 10 characters. Nothing was changed.")
if getpass.getpass("Type it again: ") != pw:
    sys.exit("Those didn't match. Nothing was changed.")
iters = 600_000
salt = os.urandom(16)
digest = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, iters)
value = f"pbkdf2-sha256${iters}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.js")
src = open(path, encoding="utf-8").read()
new, n = re.subn(r'PASSWORD_HASH:\s*"[^"]*"', f'PASSWORD_HASH: "{value}"', src)
if n != 1:
    sys.exit("Couldn't find PASSWORD_HASH in config.js. Nothing was changed.")
open(path, "w", encoding="utf-8").write(new)
print("Password set in config.js. Everyone will need to enter the new one.")
