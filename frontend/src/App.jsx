import { useCallback, useEffect, useState } from "react";
import "./App.css";

const API_BASE = "http://localhost:5098";

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.detail || data?.title || data?.message || `Request failed (${response.status}).`);
  }
  return data;
}

function extractToolText(result) {
  if (!result) return "";
  if (Array.isArray(result.content)) {
    return result.content.map((block) => block?.text).filter(Boolean).join("\n");
  }
  return typeof result === "string" ? result : "";
}

function defaultArgumentsFor(toolName) {
  if (toolName === "add_notes") return JSON.stringify({ content: "" }, null, 2);
  if (toolName === "search_notes") return JSON.stringify({ query: "" }, null, 2);
  if (toolName === "delete_note") return JSON.stringify({ note_id: 1 }, null, 2);
  return "{}";
}

export default function App() {
  const [entered, setEntered] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [tools, setTools] = useState([]);
  const [selectedTool, setSelectedTool] = useState("");
  const [argumentsText, setArgumentsText] = useState("{}");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [noteText, setNoteText] = useState("");
  const [notesText, setNotesText] = useState("");
  const [notesLoading, setNotesLoading] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteMessage, setNoteMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantMessages, setAssistantMessages] = useState([{ role: "assistant", text: "Hi! I can summarize notes, search notes, add a note, list tools, check servers, or explain MCP. Try a quick prompt." }]);

  const checkHealth = useCallback(async () => {
    try {
      const data = await apiRequest("/api/health");
      setHealth(data);
      setHealthError(data.status === "healthy" ? "" : "Python MCP server is not responding yet.");
      return data;
    } catch (err) {
      setHealth(null);
      setHealthError(err.message || "The .NET API is not responding.");
      return null;
    }
  }, []);

  useEffect(() => { checkHealth(); }, [checkHealth]);

  const callTool = useCallback((name, args) => apiRequest("/api/mcp/tools/call", {
    method: "POST",
    body: JSON.stringify({ name, arguments: args }),
  }), []);

  const loadTools = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await checkHealth();
      const data = await apiRequest("/api/mcp/tools");
      const availableTools = Array.isArray(data) ? data : [];
      setTools(availableTools);
      if (availableTools.length > 0) {
        setSelectedTool((current) => {
          const next = availableTools.some((t) => t.name === current) ? current : availableTools[0].name;
          setArgumentsText(defaultArgumentsFor(next));
          return next;
        });
      }
    } catch (err) {
      setTools([]);
      setError(err.message || "Could not load MCP tools.");
    } finally {
      setLoading(false);
    }
  }, [checkHealth]);

  const loadNotes = useCallback(async () => {
    setNotesLoading(true);
    try {
      const data = await callTool("get_my_notes", {});
      if (data?.isError) throw new Error(extractToolText(data) || "Could not load notes.");
      setNotesText(extractToolText(data) || "No notes found.");
    } catch (err) {
      setNoteMessage(err.message || "Could not load notes.");
    } finally {
      setNotesLoading(false);
    }
  }, [callTool]);

  useEffect(() => {
    if (entered) { loadTools(); loadNotes(); }
  }, [entered, loadNotes, loadTools]);

  async function executeTool() {
    setError("");
    setResult(null);
    let args;
    try { args = JSON.parse(argumentsText); } catch { setError("Arguments must be valid JSON."); return; }
    if (!args || Array.isArray(args) || typeof args !== "object") { setError("Arguments must be a JSON object."); return; }
    if (!selectedTool) { setError("Select an MCP tool first."); return; }
    setExecuting(true);
    try {
      const response = await callTool(selectedTool, args);
      setResult(response);
      if ((selectedTool === "add_notes" || selectedTool === "delete_note") && !response?.isError) await loadNotes();
      setCopyMessage("");
    } catch (err) {
      setError(err.message || "Tool execution failed.");
    } finally {
      setExecuting(false);
    }
  }

  async function saveNote() {
    setNoteMessage("");
    if (!noteText.trim()) { setNoteMessage("Write a note first."); return; }
    setNoteSaving(true);
    try {
      const response = await callTool("add_notes", { content: noteText });
      if (response?.isError) throw new Error(extractToolText(response) || "Could not save the note.");
      setNoteText("");
      setNoteMessage(extractToolText(response) || "Note saved.");
      await loadNotes();
    } catch (err) {
      setNoteMessage(err.message || "Could not save the note.");
    } finally {
      setNoteSaving(false);
    }
  }

  async function searchNotes() {
    if (!searchText.trim()) { await loadNotes(); return; }
    setNotesLoading(true);
    try {
      const data = await callTool("search_notes", { query: searchText });
      if (data?.isError) throw new Error(extractToolText(data) || "Search failed.");
      setNotesText(extractToolText(data) || "No matching notes found.");
    } catch (err) { setNoteMessage(err.message || "Search failed."); } finally { setNotesLoading(false); }
  }

  async function deleteNote(noteId) {
    try {
      const data = await callTool("delete_note", { note_id: noteId });
      if (data?.isError) throw new Error(extractToolText(data) || "Delete failed.");
      setNoteMessage(extractToolText(data) || "Note deleted.");
      await loadNotes();
    } catch (err) { setNoteMessage(err.message || "Delete failed."); }
  }

  function exportNotes() {
    const blob = new Blob([notesText || "No notes found."], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "mcp-notes.txt"; link.click();
    URL.revokeObjectURL(url);
    setNoteMessage("Notes exported as mcp-notes.txt.");
  }

  async function copyResult() {
    try { await navigator.clipboard.writeText(extractToolText(result)); setCopyMessage("Result copied."); }
    catch { setCopyMessage("Copy failed in this browser."); }
  }

  async function askAssistant(promptText) {
    const prompt = (promptText ?? assistantInput).trim();
    if (!prompt) return;
    setAssistantInput("");
    setAssistantMessages((m) => [...m, { role: "user", text: prompt }]);
    const lower = prompt.toLowerCase();
    let reply = "I can help with: summarize notes, search <keyword>, add note <text>, list tools, check servers, explain MCP.";
    try {
      if (lower.includes("summar") || lower.includes("my notes")) {
        const data = await callTool("get_my_notes", {});
        const text = extractToolText(data);
        const lines = text && text !== "No notes found." ? text.split("\n").filter(Boolean) : [];
        reply = lines.length ? `You have ${lines.length} note(s): ${lines.map((l) => l.replace(/^\d+:\s*/, "")).join(" | ")}` : "No notes yet. Add your first note above.";
      } else if (lower.startsWith("search")) {
        const query = prompt.replace(/^search( notes)?( for)?/i, "").trim();
        if (!query) reply = "Type: search <keyword>";
        else { const data = await callTool("search_notes", { query }); reply = extractToolText(data) || "No matching notes found."; }
      } else if (lower.startsWith("add note")) {
        const content = prompt.replace(/^add note:?/i, "").trim();
        if (!content) reply = "Type: add note <your text>";
        else { const data = await callTool("add_notes", { content }); reply = extractToolText(data) || "Note saved."; await loadNotes(); }
      } else if (lower.includes("tool")) {
        reply = tools.length ? `Available MCP tools: ${tools.map((t) => t.name).join(", ")}.` : "No tools loaded yet. Click Refresh tools.";
      } else if (lower.includes("server") || lower.includes("health")) {
        const data = await checkHealth();
        reply = data?.status === "healthy" ? ".NET API and Python MCP server are responding." : "Servers are not fully responding yet.";
      } else if (lower.includes("mcp")) {
        reply = "MCP (Model Context Protocol) lets an app discover and call tools from a server. Here React calls .NET, and .NET calls Python MCP tools like get_my_notes.";
      }
    } catch (err) { reply = err.message || "Assistant could not finish that."; }
    setAssistantMessages((m) => [...m, { role: "assistant", text: reply }]);
  }

  function signOut() {
    setEntered(false);
    setTools([]);
    setSelectedTool("");
    setResult(null);
    setNotesText("");
    setError("");
  }

  const selected = tools.find((tool) => tool.name === selectedTool);
  const healthy = health?.status === "healthy" && !healthError;
  const noteLines = notesText && notesText !== "No notes found." ? notesText.split("\n").filter(Boolean) : [];

  if (!entered) {
    return (
      <main className="mcp-workspace">
        <header className="mcp-header">
          <div>
            <p className="mcp-eyebrow">PERSONAL PROJECT</p>
            <h1>MCP Workspace</h1>
            <p>A local notes workspace powered by React, .NET, and a Python MCP server.</p>
          </div>
          <button className="mcp-button secondary" onClick={checkHealth}>Check servers</button>
        </header>
        <section className="mcp-status" aria-live="polite">
          <span className={healthy ? "status-dot" : "status-dot error"} />
          {healthy ? ".NET API and Python MCP server are responding" : healthError || "Checking servers..."}
        </section>
        <section className="mcp-panel mcp-login-panel">
          <h2>Sign in</h2>
          <p className="mcp-empty">Choose a sign-in option, or skip and use the local demo workspace.</p>
          <div className="mcp-signin-options">
            <button className="mcp-button secondary" onClick={() => setAuthMessage("Email sign-in is not configured in this local demo yet. Use Skip sign-in to enter.")}>Continue with email</button>
            <button className="mcp-button secondary" onClick={() => setAuthMessage("GitHub sign-in is not configured in this local demo yet. Use Skip sign-in to enter.")}>Continue with GitHub</button>
            <button className="mcp-button secondary" onClick={() => setAuthMessage("One-time passcode is not configured in this local demo yet. Use Skip sign-in to enter.")}>Use one-time passcode</button>
            <button className="mcp-button primary" onClick={() => setEntered(true)}>Skip sign-in</button>
          </div>
          {authMessage && <p className="mcp-note-message" role="status">{authMessage}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="mcp-workspace">
      <header className="mcp-header">
        <div>
          <p className="mcp-eyebrow">PERSONAL PROJECT</p>
          <h1>MCP Workspace</h1>
          <p>Discover and execute tools from your local MCP server.</p>
          <p className="mcp-user">Local demo session</p>
        </div>
        <div className="mcp-header-actions">
          <button className="mcp-button secondary" onClick={loadTools} disabled={loading}>{loading ? "Loading..." : "Refresh tools"}</button>
          <button className="mcp-button secondary" onClick={signOut}>Sign out</button>
        </div>
      </header>

      <section className="mcp-status" aria-live="polite">
        <span className={error || healthError ? "status-dot error" : "status-dot"} />
        {loading ? "Connecting to MCP server..." : error ? "Connection or request error" : healthError || `${tools.length} MCP tools available`}
      </section>
      {error && <div className="mcp-error" role="alert">{error}</div>}

      <section className="mcp-panel">
        <div className="mcp-panel-heading">
          <h2>My notes</h2>
          <button className="mcp-button secondary" onClick={loadNotes} disabled={notesLoading}>{notesLoading ? "Loading..." : "Refresh notes"}</button>
        </div>
        <label htmlFor="new-note">New note</label>
        <textarea id="new-note" className="mcp-editor mcp-note-editor" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Write a note..." rows={3} />
        <button className="mcp-button primary" onClick={saveNote} disabled={noteSaving || notesLoading}>{noteSaving ? "Saving..." : "Add note"}</button>
        {noteMessage && <p className="mcp-note-message" role="status">{noteMessage}</p>}
        <label htmlFor="search-notes">Search notes</label>
        <div className="mcp-inline-actions">
          <input id="search-notes" className="mcp-search" value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Keyword..." />
          <button className="mcp-button secondary" onClick={searchNotes}>Search notes</button>
          <button className="mcp-button secondary" onClick={() => { setSearchText(""); loadNotes(); }}>Clear search</button>
          <button className="mcp-button secondary" onClick={exportNotes}>Export notes</button>
        </div>
        <h3 className="mcp-subheading">Saved notes ({noteLines.length})</h3>
        {notesLoading ? <p className="mcp-empty">Loading notes...</p> : noteLines.length === 0 ? <p className="mcp-empty">No notes yet. Add your first note above.</p> : (
          <ul className="mcp-notes-list">{noteLines.map((line) => { const id = Number(line.match(/^(\d+):/)?.[1]); return <li key={line}><span>{line.replace(/^\d+:\s*/, "")}</span>{id > 0 && <button className="mcp-button secondary mcp-small" aria-label={`Delete note ${id}`} onClick={() => deleteNote(id)}>Delete</button>}</li>; })}</ul>
        )}
      </section>

      <section className="mcp-panel">
        <h2>AI assistant</h2>
        <p className="mcp-empty">Local demo assistant — works offline with your MCP tools. Connect your own AI API key later for real AI.</p>
        <div className="mcp-inline-actions">
          {["Summarize my notes", "List tools", "Check servers", "Explain MCP"].map((p) => <button key={p} className="mcp-button secondary" onClick={() => askAssistant(p)}>{p}</button>)}
        </div>
        <div className="mcp-assistant-messages" aria-live="polite">
          {assistantMessages.map((m, i) => <p key={i} className={m.role === "user" ? "mcp-assistant-user" : "mcp-assistant-reply"}><strong>{m.role === "user" ? "You: " : "Assistant: "}</strong>{m.text}</p>)}
        </div>
        <label htmlFor="assistant-input">Ask assistant</label>
        <div className="mcp-inline-actions">
          <input id="assistant-input" className="mcp-search" value={assistantInput} onChange={(e) => setAssistantInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") askAssistant(); }} placeholder="search skip / add note hello" />
          <button className="mcp-button primary" onClick={() => askAssistant()}>Ask</button>
          <button className="mcp-button secondary" onClick={() => setAssistantMessages([])}>Clear chat</button>
        </div>
      </section>

      <section className="mcp-panel">
        <div className="mcp-panel-heading"><h2>Available tools</h2><span>{tools.length} tools</span></div>
        {tools.length === 0 && !loading ? <p className="mcp-empty">No tools available. Check the servers, then refresh tools.</p> : (
          <div className="mcp-tool-list">
            {tools.map((tool) => (
              <button key={tool.name} className={`mcp-tool ${selectedTool === tool.name ? "selected" : ""}`} aria-pressed={selectedTool === tool.name} onClick={() => { setSelectedTool(tool.name); setResult(null); setError(""); setArgumentsText(defaultArgumentsFor(tool.name)); }}>
                <strong>{tool.name}</strong><span>{tool.description || "No description provided."}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="mcp-panel">
        <h2>Execute tool</h2>
        {selected ? (<>
          <div className="mcp-selected-tool"><strong>{selected.name}</strong><p>{selected.description || "No description available."}</p></div>
          <label htmlFor="mcp-arguments">Arguments (JSON)</label>
          <textarea id="mcp-arguments" className="mcp-editor" value={argumentsText} onChange={(e) => setArgumentsText(e.target.value)} spellCheck="false" rows={5} />
          <button className="mcp-button primary" onClick={executeTool} disabled={executing || loading}>{executing ? "Executing..." : "Run tool"}</button>
        </>) : <p className="mcp-empty">Select a tool to execute it.</p>}
      </section>

      {result !== null && (
        <section className="mcp-panel">
          <div className="mcp-panel-heading"><h2>Result</h2><div className="mcp-inline-actions"><button className="mcp-button secondary" onClick={copyResult}>Copy result</button><button className="mcp-button secondary" onClick={() => { setResult(null); setCopyMessage(""); }}>Clear result</button></div></div>
          {copyMessage && <p className="mcp-note-message" role="status">{copyMessage}</p>}
          <p className="mcp-result-text">{extractToolText(result) || "Tool finished with no text output."}</p>
          <details className="mcp-raw"><summary>Raw response</summary><pre className="mcp-result">{JSON.stringify(result, null, 2)}</pre></details>
        </section>
      )}
    </main>
  );
}
