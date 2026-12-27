import "./App.css";
import { Editor } from "@monaco-editor/react";
import { MonacoBinding } from "y-monaco";
import { useRef, useMemo, useState, useEffect } from "react";
import * as Y from "yjs";
import { SocketIOProvider } from "y-socket.io";
import { THEMES, THEME_LIST } from "./themes";

const LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

function generateRoomId() {
  return Math.random().toString(36).substring(2, 10);
}

function extractRoomId(input) {
  const value = input.trim();
  if (!value) return "";

  try {
    const url = new URL(value);
    return url.searchParams.get("room")?.trim() || "";
  } catch {
    return value;
  }
}

function App() {
  const editorRef = useRef(null);
  const [editorReady, setEditorReady] = useState(false);

  const [username, setUsername] = useState(() => {
    return new URLSearchParams(window.location.search).get("username") || "";
  });
  const [roomId, setRoomId] = useState(() => {
    return new URLSearchParams(window.location.search).get("room") || "";
  });
  const [isCreator, setIsCreator] = useState(() => {
    return new URLSearchParams(window.location.search).get("host") === "true";
  });

  const [nameInput, setNameInput] = useState(username);
  const [roomInput, setRoomInput] = useState(roomId);
  const [copied, setCopied] = useState(false);
  const [users, setUsers] = useState([]);
  const [language, setLanguage] = useState("javascript");
  const [notification, setNotification] = useState("");
  const notificationTimerRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [aiReply, setAiReply] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [runOutput, setRunOutput] = useState("");
  const [runError, setRunError] = useState("");
  const [runLoading, setRunLoading] = useState(false);
  const [themeId, setThemeId] = useState("graphite");
  const theme = THEMES[themeId] || THEMES.graphite;

  const [owner, setOwner] = useState("");
  const [kickedUsers, setKickedUsers] = useState([]);
  const [bannedChatUsers, setBannedChatUsers] = useState([]);
  const [kickRequests, setKickRequests] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [exitMessage, setExitMessage] = useState("");

  const ydoc = useMemo(() => new Y.Doc(), [roomId]);
  const ytext = useMemo(() => ydoc.getText("monaco"), [ydoc]);
  const ysettings = useMemo(() => ydoc.getMap("settings"), [ydoc]);
  const ychat = useMemo(() => ydoc.getArray("chat"), [ydoc]);
  const yrequests = useMemo(() => ydoc.getArray("kickRequests"), [ydoc]);

  const isOwner = Boolean(owner && owner === username);
  const isChatBanned = bannedChatUsers.includes(username);

  const handleMount = (editor) => {
    editorRef.current = editor;
    setEditorReady(true);
  };

  const enterRoom = (user, room, asCreator = false) => {
    setExitMessage("");
    setUsername(user);
    setRoomId(room);
    setIsCreator(asCreator);
    const hostParam = asCreator ? "&host=true" : "";
    window.history.pushState(
      {},
      "",
      `?room=${encodeURIComponent(room)}&username=${encodeURIComponent(user)}${hostParam}`
    );
  };

  const leaveToLanding = (message = "") => {
    setExitMessage(message);
    setUsername("");
    setRoomId("");
    setIsCreator(false);
    setOwner("");
    setKickedUsers([]);
    setBannedChatUsers([]);
    setKickRequests([]);
    setSelectedUser(null);
    setUsers([]);
    setMessages([]);
    setEditorReady(false);
    setRoomInput("");
    window.history.pushState({}, "", window.location.pathname);
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const cleanRoom = extractRoomId(roomInput);
    if (!cleanName || !cleanRoom) return;

    enterRoom(cleanName, cleanRoom, false);
  };

  const handleCreateRoom = () => {
    const cleanName = nameInput.trim();
    if (!cleanName) return;

    const newRoomId = generateRoomId();
    enterRoom(cleanName, newRoomId, true);
  };

  const handleCopyLink = () => {
    const shareLink = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
    navigator.clipboard.writeText(shareLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLanguageChange = (e) => {
    const newLanguage = e.target.value;
    ysettings.set("language", newLanguage);
    ysettings.set("changedBy", username);
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (isChatBanned) return;
    const text = chatInput.trim();
    if (!text) return;

    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    ychat.push([{ username, text, time }]);
    setChatInput("");
  };

  const handleKickUser = (targetName) => {
    if (!isOwner || targetName === username) return;
    const current = ysettings.get("kickedUsers") || [];
    if (!current.includes(targetName)) {
      ysettings.set("kickedUsers", [...current, targetName]);
    }
    setSelectedUser(null);
  };

  const handleToggleBanChat = (targetName) => {
    if (!isOwner || targetName === username) return;
    const current = ysettings.get("bannedChatUsers") || [];
    const updated = current.includes(targetName)
      ? current.filter((name) => name !== targetName)
      : [...current, targetName];
    ysettings.set("bannedChatUsers", updated);
    setSelectedUser(null);
  };

  const handleRequestRemove = (targetName) => {
    if (targetName === username || targetName === owner) return;
    const exists = yrequests
      .toArray()
      .some((req) => req.target === targetName && req.requestedBy === username);
    if (!exists) {
      yrequests.push([{ target: targetName, requestedBy: username }]);
    }
    setSelectedUser(null);
  };

  const handleDismissRequest = (index) => {
    yrequests.delete(index, 1);
  };

  const handleCloseRoom = () => {
    if (!isOwner) return;
    ysettings.set("closed", true);
    setTimeout(() => {
      leaveToLanding("You closed the room.");
    }, 150);
  };

  const handleLeaveRoom = () => {
    leaveToLanding("You left the room.");
  };

  const handleAskAI = async () => {
    const code = editorRef.current?.getValue() || "";
    if (!code.trim()) {
      setAiError("Editor is empty. Write some code first.");
      setAiReply("");
      return;
    }

    setAiLoading(true);
    setAiError("");
    setAiReply("");

    try {
      const response = await fetch("/ai-help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language }),
      });

      const data = await response.json();
      if (!response.ok) {
        setAiError(data.error || "Failed to get AI help.");
      } else {
        setAiReply(data.reply);
      }
    } catch {
      setAiError("Could not reach the backend server.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleRunCode = async () => {
    const code = editorRef.current?.getValue() || "";
    if (!code.trim()) {
      setRunError("Editor is empty. Write some code first.");
      setRunOutput("");
      return;
    }

    setRunError("");
    setRunOutput("");

    if (language === "javascript") {
      const logs = [];
      const originalLog = console.log;
      const originalError = console.error;

      console.log = (...args) => logs.push(args.map(String).join(" "));
      console.error = (...args) => logs.push("ERROR: " + args.map(String).join(" "));

      try {
        new Function(code)();
        setRunOutput(logs.length > 0 ? logs.join("\n") : "Code finished with no output.");
      } catch (err) {
        setRunError(err.message);
      } finally {
        console.log = originalLog;
        console.error = originalError;
      }
      return;
    }

    setRunLoading(true);
    try {
      const response = await fetch("/run-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language }),
      });

      const data = await response.json();
      if (!response.ok) {
        setRunError(data.error || "Failed to run code.");
      } else {
        setRunOutput(data.output);
      }
    } catch {
      setRunError("Could not reach the backend server.");
    } finally {
      setRunLoading(false);
    }
  };

  useEffect(() => {
    if (!username || !roomId || !editorReady || !editorRef.current) return;

    const editor = editorRef.current;
    const provider = new SocketIOProvider("/", roomId, ydoc, {
      autoConnect: true,
    });

    provider.awareness.setLocalStateField("user", { username });

    const handleAwarenessChange = () => {
      const states = Array.from(provider.awareness.getStates().values());
      const uniqueUsers = new Map();
      states.forEach((state) => {
        if (state?.user?.username) {
          uniqueUsers.set(state.user.username, state.user);
        }
      });
      setUsers(Array.from(uniqueUsers.values()));
    };

    provider.awareness.on("change", handleAwarenessChange);
    handleAwarenessChange();

    const handleBeforeUnload = () => {
      provider.awareness.setLocalStateField("user", null);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    const handleSettingsChange = () => {
      const nextLanguage = ysettings.get("language");
      const changedBy = ysettings.get("changedBy");
      const currentOwner = ysettings.get("owner") || "";
      const nextKicked = ysettings.get("kickedUsers") || [];
      const nextBanned = ysettings.get("bannedChatUsers") || [];
      const isClosed = ysettings.get("closed");

      if (isClosed) {
        leaveToLanding("The owner closed the room.");
        return;
      }

      if (nextKicked.includes(username)) {
        leaveToLanding("You were removed from the room by the owner.");
        return;
      }

      setOwner(currentOwner);
      setKickedUsers(nextKicked);
      setBannedChatUsers(nextBanned);

      if (!nextLanguage) return;
      setLanguage(nextLanguage);

      if (changedBy && changedBy !== username) {
        const label =
          LANGUAGES.find((lang) => lang.value === nextLanguage)?.label ||
          nextLanguage;
        setNotification(`${changedBy} changed language to ${label}`);

        if (notificationTimerRef.current) {
          clearTimeout(notificationTimerRef.current);
        }
        notificationTimerRef.current = setTimeout(() => {
          setNotification("");
        }, 3000);
      }
    };

    if (isCreator && !ysettings.get("owner")) {
      ysettings.set("owner", username);
    }

    ysettings.observe(handleSettingsChange);
    handleSettingsChange();

    const handleChatChange = () => {
      setMessages(ychat.toArray());
    };

    ychat.observe(handleChatChange);
    handleChatChange();

    const handleRequestsChange = () => {
      setKickRequests(yrequests.toArray());
    };

    yrequests.observe(handleRequestsChange);
    handleRequestsChange();

    const monacoBinding = new MonacoBinding(
      ytext,
      editor.getModel(),
      new Set([editor]),
      provider.awareness
    );

    return () => {
      monacoBinding.destroy();
      ysettings.unobserve(handleSettingsChange);
      ychat.unobserve(handleChatChange);
      yrequests.unobserve(handleRequestsChange);
      if (notificationTimerRef.current) {
        clearTimeout(notificationTimerRef.current);
      }
      provider.awareness.off("change", handleAwarenessChange);
      provider.disconnect();
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [username, roomId, isCreator, editorReady, ydoc, ytext, ysettings, ychat, yrequests]);

  if (!username || !roomId) {
    return (
      <main
        className="min-h-screen w-full bg-[#0b0b0c] text-white flex flex-col"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      >
        <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="h-8 w-8 rounded-lg bg-white text-[#0b0b0c] font-black flex items-center justify-center text-sm">
              {"</>"}
            </span>
            <span className="font-semibold tracking-tight text-sm text-neutral-200">
              CollabCode
            </span>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-neutral-300">
            Real-time Collaborative Editor
          </span>
        </header>

        <section className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 flex flex-col lg:flex-row items-center justify-between gap-12">
          <div className="flex-1">
            <h1
              className="text-6xl sm:text-7xl lg:text-8xl font-extrabold leading-[0.95] tracking-tight bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  "linear-gradient(135deg, #a8c0ff 0%, #8de5db 100%)",
              }}
            >
              Code.
              <br />
              With your.
              <br />
              Friends.
            </h1>
            <p className="mt-6 text-neutral-400 max-w-md text-sm sm:text-base">
              Share a room link, edit code together in real time, chat with your
              team, run snippets, and ask AI for help — all in one minimal workspace.
            </p>
          </div>

          <form
            onSubmit={handleJoinRoom}
            className="w-full max-w-sm bg-[#121214]/90 border border-neutral-800 rounded-2xl p-6 flex flex-col gap-4 shadow-2xl"
          >
            <div>
              <h2 className="text-lg font-bold text-white">Jump into a room</h2>
              <p className="text-xs text-neutral-400 mt-1">
                Create a new session or paste a friend&apos;s room link.
              </p>
            </div>

            {exitMessage && (
              <p className="text-xs text-amber-200 bg-neutral-900 border border-neutral-700 rounded-lg p-2.5">
                {exitMessage}
              </p>
            )}

            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter your username"
              className="p-2.5 text-sm rounded-lg bg-[#1a1a1d] text-white border border-neutral-800 focus:outline-none focus:border-neutral-600"
            />

            <input
              type="text"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="Paste room link or room ID"
              className="p-2.5 text-sm rounded-lg bg-[#1a1a1d] text-white border border-neutral-800 focus:outline-none focus:border-neutral-600"
            />

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={handleCreateRoom}
                className="flex-1 py-2.5 text-sm rounded-lg bg-white text-[#0b0b0c] font-semibold cursor-pointer hover:bg-neutral-200 transition-colors"
              >
                Create Room
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 text-sm rounded-lg bg-neutral-800 text-white border border-neutral-700 font-semibold cursor-pointer hover:bg-neutral-700 transition-colors"
              >
                Join Room
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className={`h-screen w-full flex gap-4 p-4 transition-colors ${theme.page}`}>
      <aside className={`h-full w-64 shrink-0 flex flex-col overflow-hidden ${theme.panel}`}>
        <div className={`p-4 border-b flex flex-col gap-2 ${theme.divider}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold truncate">
              Room <span className="font-mono">{roomId}</span>
            </span>
            <button
              type="button"
              onClick={handleCopyLink}
              className={`px-3 py-1 text-xs font-medium cursor-pointer shrink-0 transition-all ${theme.button}`}
            >
              {copied ? "Copied!" : "Copy link"}
            </button>
          </div>
        </div>

        <h2 className={`text-xs font-semibold uppercase tracking-wide px-4 pt-3 pb-1 ${theme.muted}`}>
          People
        </h2>
        <ul className={`px-3 pb-3 max-h-44 overflow-y-auto border-b ${theme.divider}`}>
          {users.map((user, index) => {
            const isSelf = user.username === username;
            const isUserOwner = user.username === owner;
            const isUserChatBanned = bannedChatUsers.includes(user.username);
            const isSelected = selectedUser === user.username;

            return (
              <li key={index} className="mb-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isSelf) return;
                    setSelectedUser(isSelected ? null : user.username);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 text-sm flex items-center justify-between transition-colors ${theme.userRow} ${
                    isSelf ? "cursor-default" : "cursor-pointer"
                  }`}
                >
                  <span className="truncate">
                    • {user.username}
                    {isSelf ? " (you)" : ""}
                  </span>
                  <span className={`text-[11px] ml-2 ${theme.ownerBadge}`}>
                    {isUserOwner ? "Owner" : isUserChatBanned ? "Muted" : ""}
                  </span>
                </button>

                {isSelected && !isSelf && (
                  <div className="mt-1 flex gap-1">
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleKickUser(user.username)}
                          className="flex-1 py-1 text-xs rounded bg-red-700 text-white font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBanChat(user.username)}
                          className={`flex-1 py-1 text-xs font-semibold cursor-pointer ${theme.button}`}
                        >
                          {isUserChatBanned ? "Unban Chat" : "Ban Chat"}
                        </button>
                      </>
                    ) : (
                      !isUserOwner && (
                        <button
                          type="button"
                          onClick={() => handleRequestRemove(user.username)}
                          className="flex-1 py-1 text-xs rounded bg-amber-700 text-white font-semibold cursor-pointer"
                        >
                          Request Remove
                        </button>
                      )
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {isOwner && kickRequests.length > 0 && (
          <div className={`p-3 flex flex-col gap-2 ${theme.requestBox}`}>
            <h3 className="text-xs font-bold">Remove Requests</h3>
            {kickRequests.map((req, index) => (
              <div
                key={index}
                className={`text-xs p-2 flex flex-col gap-1 ${theme.chatMessage}`}
              >
                <p>
                  <strong>{req.requestedBy}</strong> requested to remove{" "}
                  <strong>{req.target}</strong>
                </p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleKickUser(req.target);
                      handleDismissRequest(index);
                    }}
                    className="flex-1 py-1 rounded bg-red-700 text-white font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDismissRequest(index)}
                    className={`flex-1 py-1 font-semibold cursor-pointer ${theme.button}`}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <h2 className={`text-xs font-semibold uppercase tracking-wide px-4 pt-3 pb-1 ${theme.muted}`}>
          Chat
        </h2>
        <div className="flex-1 overflow-y-auto px-3 pb-3 flex flex-col gap-2 min-h-0">
          {messages.length === 0 ? (
            <p className={`text-xs px-1 ${theme.muted}`}>No messages yet.</p>
          ) : (
            messages.map((msg, index) => (
              <div key={index} className={`p-2 text-sm ${theme.chatMessage}`}>
                <div className={`flex justify-between text-xs mb-0.5 ${theme.muted}`}>
                  <span className="font-semibold text-current">
                    {msg.username}
                  </span>
                  <span>{msg.time}</span>
                </div>
                <p className="break-words">{msg.text}</p>
              </div>
            ))
          )}
        </div>

        <div className={`p-3 border-t flex flex-col gap-2 ${theme.divider}`}>
          {isChatBanned ? (
            <div className="p-2 rounded text-xs font-semibold text-red-600 bg-red-500/10 text-center">
              Owner has banned you from chat.
            </div>
          ) : (
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message"
                className={`flex-1 min-w-0 px-2.5 py-1.5 text-sm ${theme.input}`}
              />
              <button
                type="submit"
                className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${theme.sendButton}`}
              >
                Send
              </button>
            </form>
          )}

          {isOwner ? (
            <button
              type="button"
              onClick={handleCloseRoom}
              className={`w-full py-1.5 text-xs font-semibold cursor-pointer transition-all ${theme.closeButton}`}
            >
              Close room
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLeaveRoom}
              className={`w-full py-1.5 text-xs font-semibold cursor-pointer transition-all ${theme.leaveButton}`}
            >
              Leave room
            </button>
          )}
        </div>
      </aside>

      <section className={`flex-1 min-w-0 overflow-hidden flex flex-col ${theme.panel}`}>
        <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-4 flex-wrap ${theme.divider}`}>
          <div className="flex items-center gap-2">
            <select
              value={language}
              onChange={handleLanguageChange}
              className={`px-3 py-1.5 text-sm font-medium cursor-pointer ${theme.button}`}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>

            <select
              value={themeId}
              onChange={(e) => setThemeId(e.target.value)}
              className={`px-3 py-1.5 text-sm font-medium cursor-pointer ${theme.button}`}
              title="Choose editor theme"
            >
              {THEME_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {notification && (
              <span className={`text-xs px-3 py-1.5 ${theme.notification}`}>
                {notification}
              </span>
            )}

            <button
              type="button"
              onClick={handleAskAI}
              disabled={aiLoading}
              className={`px-3 py-1.5 text-sm font-medium cursor-pointer disabled:opacity-50 transition-all ${theme.button}`}
            >
              {aiLoading ? "Thinking..." : "Ask AI"}
            </button>

            <button
              type="button"
              onClick={handleRunCode}
              disabled={runLoading}
              className={`px-3.5 py-1.5 text-sm font-semibold cursor-pointer disabled:opacity-50 transition-all ${theme.runButton}`}
            >
              {runLoading ? "Running..." : "▶ Run"}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0">
          <Editor
            height="100%"
            language={language}
            defaultValue="// Some Comment"
            theme={theme.monacoTheme}
            onMount={handleMount}
          />
        </div>

        {(runOutput || runError) && (
          <div className={`max-h-48 overflow-y-auto p-4 text-sm font-mono ${theme.outputPanel}`}>
            <div className="flex items-center justify-between mb-2 font-sans">
              <span className={`text-xs font-semibold ${theme.muted}`}>
                {runError ? "Run Error" : "Output"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setRunOutput("");
                  setRunError("");
                }}
                className={`text-xs px-2 py-0.5 cursor-pointer ${theme.button}`}
              >
                Close
              </button>
            </div>
            <pre
              className={`whitespace-pre-wrap text-xs ${
                runError ? "text-red-500" : theme.outputText
              }`}
            >
              {runError || runOutput}
            </pre>
          </div>
        )}

        {(aiReply || aiError) && (
          <div className={`max-h-56 overflow-y-auto p-4 text-sm ${theme.outputPanel}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={`text-xs font-semibold ${theme.muted}`}>
                {aiError ? "AI Error" : "AI Help"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAiReply("");
                  setAiError("");
                }}
                className={`text-xs px-2 py-0.5 cursor-pointer ${theme.button}`}
              >
                Close
              </button>
            </div>
            <p
              className={`whitespace-pre-wrap text-xs ${
                aiError ? "text-red-500" : theme.outputText
              }`}
            >
              {aiError || aiReply}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}

export default App;