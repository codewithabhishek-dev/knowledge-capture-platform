"""Identity rules for browser extensions allowed to use the extension authorization flow.

`EXTENSION_CLIENTS` stays the explicit allow-list: these helpers only decide which *kind* of
client an id is, and which redirect host that kind may use. Nothing here admits an extension
that is not in the allow-list.
"""

import re

# Chrome-family extension ids are 32 letters a-p (Chrome, Edge, Brave, Opera, Vivaldi).
_CHROME_ID = re.compile(r"[a-p]{32}")
# Firefox add-on ids are either "name@domain" or "{uuid}". 64 characters is the schema limit
# on client_id, so the two parts below add up to at most that.
_GECKO_ID = re.compile(
    r"[A-Za-z0-9._+-]{1,40}@[A-Za-z0-9.-]{1,23}"
    r"|\{[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\}"
)
# Firefox derives the redirect host from a hash of the add-on id, so one label under this suffix.
_GECKO_REDIRECT_HOST = re.compile(r"[a-z0-9]{1,63}\.extensions\.allizom\.org")
# The browser-assigned origin of an installed Firefox extension (a random uuid per install).
_GECKO_ORIGIN = re.compile(r"moz-extension://[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


def is_chrome_client_id(client_id: str) -> bool:
    return _CHROME_ID.fullmatch(client_id) is not None


def is_gecko_client_id(client_id: str) -> bool:
    return _GECKO_ID.fullmatch(client_id) is not None


def redirect_host_matches_client(client_id: str, hostname: str | None) -> bool:
    """Whether `hostname` is the redirect host this kind of client id may use."""
    if hostname is None:
        return False
    if is_chrome_client_id(client_id):
        return hostname == f"{client_id}.chromiumapp.org"
    if is_gecko_client_id(client_id):
        return _GECKO_REDIRECT_HOST.fullmatch(hostname) is not None
    return False


def is_gecko_extension_origin(origin: str) -> bool:
    return _GECKO_ORIGIN.fullmatch(origin) is not None
