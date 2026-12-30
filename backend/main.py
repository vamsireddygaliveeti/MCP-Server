"""Local MCP notes server.

This is a personal/demo project: it runs on localhost with a single
local demo user and no external login service. Do not expose it to
the internet without adding real authentication first.
"""

from fastmcp import FastMCP
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from database import NoteRepository

DEMO_USER_ID = "demo-user"

mcp = FastMCP(name="MCP Workspace")


@mcp.tool()
def get_my_notes() -> str:
    """Retrieve all notes saved in the local workspace."""
    notes = NoteRepository.get_notes_by_user(user_id=DEMO_USER_ID)
    if not notes:
        return "No notes found."
    return "\n".join(f"{note.id}: {note.content}" for note in notes)


@mcp.tool()
def add_notes(content: str) -> str:
    """Save a note to the local workspace."""
    if not content or not content.strip():
        raise ValueError("Note content cannot be empty.")
    note = NoteRepository.create_note(user_id=DEMO_USER_ID, content=content.strip())
    return f"Saved note {note.id}."


@mcp.tool()
def search_notes(query: str) -> str:
    """Search saved notes by keyword."""
    if not query or not query.strip():
        raise ValueError("Search query cannot be empty.")
    notes = NoteRepository.search_notes(user_id=DEMO_USER_ID, query=query.strip())
    if not notes:
        return "No matching notes found."
    return "\n".join(f"{note.id}: {note.content}" for note in notes)


@mcp.tool()
def delete_note(note_id: int) -> str:
    """Delete one saved note by its id."""
    deleted = NoteRepository.delete_note(user_id=DEMO_USER_ID, note_id=note_id)
    if not deleted:
        raise ValueError(f"Note {note_id} was not found.")
    return f"Deleted note {note_id}."


@mcp.custom_route("/health", methods=["GET"])
def health(request: Request) -> JSONResponse:
    return JSONResponse(
        {
            "status": "healthy",
            "service": "MCP Workspace Python MCP server",
            "tools": ["get_my_notes", "add_notes", "search_notes", "delete_note"],
        }
    )


if __name__ == "__main__":
    mcp.run(
        transport="http",
        host="127.0.0.1",
        port=8000,
        middleware=[
            Middleware(
                CORSMiddleware,
                allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                allow_credentials=True,
                allow_methods=["*"],
                allow_headers=["*"],
            )
        ],
    )
