# MCP Workspace

Hi, I am Vamsi. I built this personal project to learn MCP (Model Context Protocol).

I made a simple notes app. React is the front page. .NET is the middle part. Python is the MCP server. Notes are saved in SQLite database.

Simple flow:

```text
React page -> .NET API -> Python MCP server -> SQLite notes
```

## What is inside?

- Sign in page with Email, GitHub, and one-time passcode options
- Those sign in options are only demo for now, they are not connected
- Skip sign-in button to enter the local demo
- Add notes, refresh notes, search notes, delete notes, export notes
- See all MCP tools and run any tool
- Copy result and clear result
- Local AI assistant demo, it works offline and no API key is needed
- Assistant can summarize notes, search notes, add a note, list tools, check servers, and explain MCP
- Server health check in the page

## MCP tools

- `get_my_notes` - get all saved notes
- `add_notes` - save a new note
- `search_notes` - search notes by keyword
- `delete_note` - delete one note by id

## Project folders

I aligned the project in simple folders so it is easy to see.

```text
MCP-Server/
  web/       React page, port 5173
  api/       .NET API, port 5098
  mcp/       Python MCP server, port 8000
  README.md
  .gitignore
```

## How to run

Open 3 terminals.

Terminal 1, Python MCP server:

```powershell
cd mcp
uv sync
uv run python main.py
```

Terminal 2, .NET API:

```powershell
dotnet run --project api/MCPWorkspace.Api.csproj --launch-profile http
```

Terminal 3, React page:

```powershell
cd web
npm install
npm run dev
```

Then open http://localhost:5173 and click **Skip sign-in**.

## Health check links

- React: http://localhost:5173
- .NET health: http://localhost:5098/api/health
- Python health: http://127.0.0.1:8000/health

## Screenshot

Screenshot will be added here soon.

## Future plan

- Add real Email / GitHub sign in
- Add real AI with my own API key from server side, never put key in code
- Add more MCP tools
- Deploy online safely with real login

## Note

This is my local demo project. Please do not put it on internet without real login first. Local `.env`, database, and build files are ignored by git, so they will not upload to GitHub.

Thank you for checking my project.
