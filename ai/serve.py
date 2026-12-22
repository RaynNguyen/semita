"""mlx-vlm's server lets any website call it and reads image files by path. Answer only Semita's own page."""
from urllib.parse import urlsplit

from mlx_vlm.server import app
from mlx_vlm.server.cli import main
from starlette.responses import PlainTextResponse

LOCAL = {"localhost", "127.0.0.1"}


class LocalOnly:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.app(scope, receive, send)
        headers = {k.decode("latin-1"): v.decode("latin-1") for k, v in scope["headers"]}
        # The Host check stops a website that points its own name at 127.0.0.1.
        hosts = [urlsplit("//" + headers.get("host", "")).hostname]
        if "origin" in headers:
            hosts.append(urlsplit(headers["origin"]).hostname)
        # Another port on this Mac has a local Origin too, but the browser marks it as not the same site and port.
        if not LOCAL.issuperset(hosts) or headers.get("sec-fetch-site", "none") not in ("none", "same-origin"):
            if scope["type"] == "websocket":
                return await send({"type": "websocket.close", "code": 1008})
            return await PlainTextResponse("This server only answers Semita.", 403)(scope, receive, send)
        await self.app(scope, receive, send)


app.add_middleware(LocalOnly)

if __name__ == "__main__":
    main()
