"""In-process WebSocket hub for Team Rooms.

Render's free plan runs a single instance, so an in-memory hub is enough for the pilot.
With several instances this becomes Redis Pub/Sub (TZ section 10) behind the same interface.
"""
import logging
import uuid
from collections import defaultdict

from fastapi import WebSocket

log = logging.getLogger("realtime")


class TeamHub:
    def __init__(self) -> None:
        self.rooms: dict[uuid.UUID, set[WebSocket]] = defaultdict(set)

    def add(self, team_id: uuid.UUID, ws: WebSocket) -> None:
        self.rooms[team_id].add(ws)

    def remove(self, team_id: uuid.UUID, ws: WebSocket) -> None:
        self.rooms[team_id].discard(ws)
        if not self.rooms[team_id]:
            self.rooms.pop(team_id, None)

    async def broadcast(self, team_id: uuid.UUID, event: dict) -> None:
        for ws in list(self.rooms.get(team_id, ())):
            try:
                await ws.send_json(event)
            except Exception:  # client went away
                self.remove(team_id, ws)


hub = TeamHub()
