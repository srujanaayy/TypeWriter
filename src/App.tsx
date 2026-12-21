import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Feather,
  FileText,
  FolderOpen,
  GripVertical,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Save,
  Search,
  Settings2,
  Sparkles,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { db, initializeWorkspace } from "./db";
import type { Book, Character, ManuscriptDocument, Scene } from "./types";

type View = "write" | "plan";
type ModalKind = "book" | "document" | "scene" | "character" | "goal";
type ModalState = { kind: ModalKind; itemId?: string } | null;
type SaveState = "saved" | "saving" | "error";

const colors = ["sage", "ochre", "rose", "blue"];
const acts = [
  { number: 1, title: "Act one", subtitle: "The beginning" },
  { number: 2, title: "Act two", subtitle: "The middle" },
  { number: 3, title: "Act three", subtitle: "The end" },
];

function wordCount(text: string): number {
  return text.trim() ? text.trim().split(/\s+/u).length : 0;
}

function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [activeBookId, setActiveBookId] = useState("");
  const [documents, setDocuments] = useState<ManuscriptDocument[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [activeDocumentId, setActiveDocumentId] = useState("");
  const [view, setView] = useState<View>("write");
  const [showArchived, setShowArchived] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [errorMessage, setErrorMessage] = useState("");
  const [soundOn, setSoundOn] = useState(false);
  const [focusMode, setFocusMode] = useState<"off" | "line" | "paragraph">("off");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const dragSceneId = useRef<string | null>(null);
  const initialized = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);

  const activeBook = books.find((book) => book.id === activeBookId);
  const activeDocument = documents.find((document) => document.id === activeDocumentId);
  const manuscriptWords = useMemo(
    () => documents.reduce((total, document) => total + wordCount(document.content), 0),
    [documents],
  );
  const progress = activeBook
    ? Math.min(100, Math.round((manuscriptWords / Math.max(1, activeBook.targetWords)) * 100))
    : 0;
  const filteredBooks = books
    .filter((book) => book.archived === showArchived)
    .filter((book) => book.title.toLowerCase().includes(searchText.toLowerCase()));

  const loadBook = useCallback(async (bookId: string, preferredDocumentId?: string) => {
    const book = await db.books.get(bookId);
    if (!book) return;
    const [bookDocuments, bookScenes, bookCharacters] = await Promise.all([
      db.documents.where("bookId").equals(bookId).toArray(),
      db.scenes.where("bookId").equals(bookId).toArray(),
      db.characters.where("bookId").equals(bookId).toArray(),
    ]);
    setActiveBookId(bookId);
    setDocuments(bookDocuments.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
    setScenes(bookScenes.sort((a, b) => a.act - b.act || a.order - b.order));
    setCharacters(bookCharacters);
    setActiveDocumentId(
      preferredDocumentId ??
        (bookDocuments.some((document) => document.id === book.lastDocumentId)
          ? book.lastDocumentId
          : bookDocuments[0]?.id ?? ""),
    );
    setBooks(await db.books.orderBy("updatedAt").reverse().toArray());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await initializeWorkspace();
        const allBooks = await db.books.orderBy("updatedAt").reverse().toArray();
        if (cancelled) return;
        setBooks(allBooks);
        const firstBook = allBooks.find((book) => !book.archived);
        if (firstBook) await loadBook(firstBook.id);
        initialized.current = true;
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error instanceof Error ? error.message : "Could not open your workspace.");
          setSaveState("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadBook]);

  useEffect(() => {
    if (!initialized.current || !activeDocument) return;
    setSaveState("saving");
    const timeout = window.setTimeout(() => {
      void db.documents
        .update(activeDocument.id, {
          content: activeDocument.content,
          cursorPosition: activeDocument.cursorPosition,
          updatedAt: Date.now(),
        })
        .then(async () => {
          if (activeBook) {
            await db.books.update(activeBook.id, { updatedAt: Date.now() });
            setBooks(await db.books.orderBy("updatedAt").reverse().toArray());
          }
          setSaveState("saved");
        })
        .catch((error: unknown) => {
          setSaveState("error");
          setErrorMessage(error instanceof Error ? error.message : "Your latest changes could not be saved.");
        });
    }, 550);
    return () => window.clearTimeout(timeout);
  }, [activeDocument, activeBook, documents]);

  useEffect(() => {
    if (!activeBookId) return;
    void db.books.update(activeBookId, { lastDocumentId: activeDocumentId });
  }, [activeBookId, activeDocumentId]);

  const refreshBook = useCallback(async () => {
    if (activeBookId) await loadBook(activeBookId, activeDocumentId);
  }, [activeBookId, activeDocumentId, loadBook]);

  const saveNow = useCallback(async () => {
    if (!activeDocument) return;
    setSaveState("saving");
    try {
      await db.documents.update(activeDocument.id, {
        content: activeDocument.content,
        cursorPosition: activeDocument.cursorPosition,
        updatedAt: Date.now(),
      });
      if (activeBook) await db.books.update(activeBook.id, { updatedAt: Date.now() });
      setSaveState("saved");
      setErrorMessage("");
    } catch (error) {
      setSaveState("error");
      setErrorMessage(error instanceof Error ? error.message : "Your changes could not be saved.");
    }
  }, [activeBook, activeDocument]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void saveNow();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        openModal("book");
      }
      if (event.key === "Escape") {
        setModal(null);
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveNow]);

  const openModal = (kind: ModalKind, itemId?: string) => setModal({ kind, itemId });

  async function handleModalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal) return;
    const values = new FormData(event.currentTarget);
    const now = Date.now();
    try {
      if (modal.kind === "book") {
        const title = String(values.get("title") ?? "").trim();
        const subtitle = String(values.get("subtitle") ?? "").trim();
        if (!title) return;
        if (modal.itemId) {
          await db.books.update(modal.itemId, { title, subtitle, updatedAt: now });
          setBooks(await db.books.orderBy("updatedAt").reverse().toArray());
        } else {
          const bookId = crypto.randomUUID();
          const documentId = crypto.randomUUID();
          await db.transaction("rw", db.books, db.documents, async () => {
            await db.books.add({
              id: bookId,
              title,
              subtitle: subtitle || "A novel in progress",
              color: colors[books.length % colors.length] ?? "sage",
              targetWords: 80000,
              lastDocumentId: documentId,
              updatedAt: now,
              archived: false,
            });
            await db.documents.add({
              id: documentId,
              bookId,
              order: 0,
              title: "Chapter one",
              content: "",
              cursorPosition: 0,
              updatedAt: now,
            });
          });
          await loadBook(bookId, documentId);
          setView("write");
        }
      }
      if (modal.kind === "document" && activeBook) {
        const title = String(values.get("title") ?? "").trim();
        if (!title) return;
        if (modal.itemId) {
          await db.documents.update(modal.itemId, { title, updatedAt: now });
          await refreshBook();
        } else {
          const documentId = crypto.randomUUID();
          await db.documents.add({
            id: documentId,
            bookId: activeBook.id,
            order: documents.length,
            title,
            content: "",
            cursorPosition: 0,
            updatedAt: now,
          });
          await db.books.update(activeBook.id, { lastDocumentId: documentId, updatedAt: now });
          await loadBook(activeBook.id, documentId);
          setView("write");
        }
      }
      if (modal.kind === "scene" && activeBook) {
        const title = String(values.get("title") ?? "").trim();
        const summary = String(values.get("summary") ?? "").trim();
        if (!title) return;
        const scene: Scene = {
          id: modal.itemId ?? crypto.randomUUID(),
          bookId: activeBook.id,
          documentId: activeDocumentId,
          title,
          summary,
          act: Number(values.get("act") ?? 1),
          order: scenes.length,
          pov: String(values.get("pov") ?? "").trim() || "Unassigned",
          color: colors[scenes.length % colors.length] ?? "sage",
        };
        await db.scenes.put(scene);
        await refreshBook();
      }
      if (modal.kind === "character" && activeBook) {
        const name = String(values.get("name") ?? "").trim();
        const role = String(values.get("role") ?? "").trim();
        const description = String(values.get("description") ?? "").trim();
        if (!name) return;
        const previous = modal.itemId
          ? characters.find((character) => character.id === modal.itemId)
          : undefined;
        const character: Character = {
          id: modal.itemId ?? crypto.randomUUID(),
          bookId: activeBook.id,
          name,
          role: role || "Character",
          description,
          arc: String(values.get("arc") ?? "").trim(),
          color: previous?.color ?? colors[characters.length % colors.length] ?? "sage",
        };
        await db.characters.put(character);
        await refreshBook();
      }
      if (modal.kind === "goal" && activeBook) {
        const targetWords = Math.max(1, Number(values.get("targetWords") ?? 80000));
        await db.books.update(activeBook.id, { targetWords });
        setBooks(await db.books.orderBy("updatedAt").reverse().toArray());
      }
      setModal(null);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "That change could not be saved.");
    }
  }

  function updateDocument(patch: Partial<ManuscriptDocument>) {
    if (!activeDocument) return;
    setDocuments((current) =>
      current.map((document) =>
        document.id === activeDocument.id ? { ...document, ...patch } : document,
      ),
    );
  }

  async function chooseDocument(document: ManuscriptDocument) {
    setActiveDocumentId(document.id);
    await db.books.update(document.bookId, { lastDocumentId: document.id });
  }

  async function archiveBook(book: Book) {
    try {
      await db.books.update(book.id, { archived: !book.archived, updatedAt: Date.now() });
      const allBooks = await db.books.orderBy("updatedAt").reverse().toArray();
      setBooks(allBooks);
      const nextBook = allBooks.find((candidate) => !candidate.archived);
      if (book.id === activeBookId && nextBook) await loadBook(nextBook.id);
      setShowArchived(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The book could not be archived.");
    }
  }

  async function reorderScene(sceneId: string, act: number, targetId?: string) {
    const dragged = scenes.find((scene) => scene.id === sceneId);
    if (!dragged) return;
    const destination = scenes
      .filter((scene) => scene.act === act && scene.id !== sceneId)
      .sort((a, b) => a.order - b.order);
    const targetIndex = targetId ? destination.findIndex((scene) => scene.id === targetId) : -1;
    destination.splice(targetIndex < 0 ? destination.length : targetIndex, 0, { ...dragged, act });
    const untouched = scenes.filter((scene) => scene.act !== act && scene.id !== sceneId);
    const updated = [...untouched, ...destination.map((scene, index) => ({ ...scene, act, order: index }))];
    setScenes(updated.sort((a, b) => a.act - b.act || a.order - b.order));
    try {
      await db.scenes.bulkPut(updated);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "The scene order could not be saved.");
      await refreshBook();
    }
  }

  async function deleteItem(type: "scene" | "character", id: string) {
    try {
      if (type === "scene") await db.scenes.delete(id);
      else await db.characters.delete(id);
      await refreshBook();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "That item could not be deleted.");
    }
  }

  function exportBook(format: "md" | "txt") {
    if (!activeBook) return;
    const content = documents
      .map((document) =>
        format === "md" ? `# ${document.title}\n\n${document.content}` : `${document.title}\n\n${document.content}`,
      )
      .join("\n\n---\n\n");
    const blob = new Blob([content], { type: format === "md" ? "text/markdown" : "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = window.document.createElement("a");
    anchor.href = url;
    anchor.download = `${activeBook.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function playTypeSound() {
    if (!soundOn) return;
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    if (!audioContext.current || audioContext.current.state === "closed") {
      audioContext.current = new AudioContextClass();
    }
    const context = audioContext.current;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 560 + Math.random() * 180;
    gain.gain.setValueAtTime(0.018, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.025);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.025);
  }

  if (!activeBook) {
    return (
      <div className="loading-screen">
        <div className="loading-mark"><Feather size={22} /></div>
        <p>{errorMessage || "Opening your writing room…"}</p>
        {errorMessage && <button className="button button-outline" onClick={() => window.location.reload()}>Try again</button>}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark"><Feather size={17} strokeWidth={1.8} /></div>
          <span className="brand-name">typewriter<span className="brand-period">.</span></span>
          <button className="icon-button sidebar-search" title="Search books (⌘K)" onClick={() => setSearchOpen(true)}><Search size={16} /></button>
        </div>

        <button className="new-book-button" onClick={() => openModal("book")}>
          <Plus size={16} />
          <span>New book</span>
          <span className="shortcut">⌘ N</span>
        </button>

        <div className="sidebar-label-row">
          <span className="sidebar-label">{showArchived ? "ARCHIVE" : "YOUR LIBRARY"}</span>
          <button className="text-icon-button" title={showArchived ? "Back to library" : "View archived books"} onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? <ArrowLeft size={14} /> : <Archive size={14} />}
          </button>
        </div>

        <div className="book-list">
          {filteredBooks.map((book) => (
            <button
              className={`book-list-item ${book.id === activeBookId ? "selected" : ""}`}
              key={book.id}
              onClick={() => void loadBook(book.id)}
            >
              <span className={`book-dot ${book.color}`} />
              <span className="book-list-copy">
                <span className="book-list-title">{book.title}</span>
                <span className="book-list-subtitle">{book.archived ? "Archived" : book.subtitle}</span>
              </span>
              {book.id === activeBookId && <ChevronRight className="book-chevron" size={14} />}
            </button>
          ))}
          {filteredBooks.length === 0 && <p className="empty-sidebar">{showArchived ? "Nothing archived yet." : "No books found."}</p>}
        </div>

        <div className="sidebar-divider" />
        <div className="sidebar-section-heading">
          <span className="sidebar-label">IN THIS BOOK</span>
          <button className="text-icon-button" title="Add a chapter" onClick={() => openModal("document")}><Plus size={15} /></button>
        </div>
        <div className="document-list">
          {documents.map((document, index) => (
            <div className={`document-row ${document.id === activeDocumentId && view === "write" ? "active" : ""}`} key={document.id}>
              <button className="document-select" onClick={() => { void chooseDocument(document); setView("write"); }}>
                <FileText size={15} strokeWidth={1.7} />
                <span>{document.title}</span>
              </button>
              <button className="document-edit" aria-label={`Rename ${document.title}`} onClick={() => openModal("document", document.id)}><Pencil size={12} /></button>
              {index === 0 && <span className="doc-status-dot" />}
            </div>
          ))}
          {documents.length === 0 && <p className="empty-sidebar">Add a chapter to begin.</p>}
        </div>

        <div className="sidebar-bottom">
          <div className="local-note"><span className="local-note-dot" /><span>Stored on this device</span></div>
          <div className="profile-row">
            <div className="avatar">W</div>
            <div className="profile-copy"><strong>Writer</strong><span>Your private workspace</span></div>
            <button className="icon-button profile-settings" title="Workspace settings"><Settings2 size={16} /></button>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div className="breadcrumbs">
            <span className="breadcrumb-muted">My books</span>
            <ChevronRight size={14} />
            <span className="breadcrumb-current">{activeBook.title}</span>
            <button className="icon-button rename-book" title="Rename book" onClick={() => openModal("book", activeBook.id)}><Pencil size={13} /></button>
          </div>
          <div className="topbar-actions">
            <div className={`save-indicator ${saveState}`}>
              {saveState === "saved" ? <Check size={14} /> : saveState === "saving" ? <Clock3 size={14} /> : <CircleHelp size={14} />}
              <span>{saveState === "saved" ? "All changes saved" : saveState === "saving" ? "Saving…" : "Save issue"}</span>
            </div>
            <button className={`sound-button ${soundOn ? "enabled" : ""}`} onClick={() => setSoundOn(!soundOn)} title={soundOn ? "Turn typing sounds off" : "Turn typing sounds on"}>
              <span className="sound-wave">{soundOn ? "♪" : "·"}</span>
              <span>Sound {soundOn ? "on" : "off"}</span>
            </button>
            <div className="export-wrap">
              <button className="button button-outline export-button" onClick={() => exportBook("md")}><ArrowDownToLine size={15} /> Export <ChevronDown size={13} /></button>
              <div className="export-menu">
                <button onClick={() => exportBook("md")}>Markdown (.md)</button>
                <button onClick={() => exportBook("txt")}>Plain text (.txt)</button>
              </div>
            </div>
          </div>
        </header>

        <div className="project-heading">
          <div className="project-heading-copy">
            <div className="eyebrow"><span className="eyebrow-mark" /> YOUR WRITING ROOM</div>
            <h1>{activeBook.title}</h1>
            <p>{activeBook.subtitle || "A novel in progress"} <span className="heading-separator">·</span> <span>{manuscriptWords.toLocaleString()} words</span></p>
          </div>
          <div className="view-switcher" role="tablist" aria-label="Workspace view">
            <button className={view === "write" ? "active" : ""} role="tab" aria-selected={view === "write"} onClick={() => setView("write")}><Feather size={15} /> Write</button>
            <button className={view === "plan" ? "active" : ""} role="tab" aria-selected={view === "plan"} onClick={() => setView("plan")}><LayoutGrid size={15} /> Plan</button>
          </div>
        </div>

        {view === "write" ? (
          <section className="writing-layout">
            <div className="editor-column">
              <div className="editor-toolbar">
                <div className="document-title">
                  <span className="chapter-kicker">MANUSCRIPT</span>
                  <span className="chapter-title">{activeDocument?.title ?? "No chapter selected"}</span>
                </div>
                <div className="editor-tools">
                  <div className="focus-menu">
                    <select aria-label="Focus mode" value={focusMode} onChange={(event) => setFocusMode(event.target.value as typeof focusMode)}>
                      <option value="off">Focus: off</option>
                      <option value="line">Focus: line</option>
                      <option value="paragraph">Focus: paragraph</option>
                    </select>
                    <ChevronDown size={12} />
                  </div>
                  <button className="icon-button save-button" title="Save now (⌘S)" onClick={() => void saveNow()}><Save size={15} /></button>
                  <button className="icon-button" title="More document actions" onClick={() => openModal("document", activeDocumentId)}><MoreHorizontal size={17} /></button>
                </div>
              </div>

              <div className="paper-stage">
                <div className={`paper ${focusMode !== "off" ? `focus-${focusMode}` : ""}`}>
                  <div className="paper-topline">
                    <span>{activeBook.title.toUpperCase()}</span>
                    <span>{activeDocument?.title.toUpperCase()}</span>
                  </div>
                  <div className="paper-body">
                    <div className="paper-chapter-heading">
                      <span className="chapter-number">{String(Math.max(1, documents.findIndex((doc) => doc.id === activeDocumentId) + 1)).padStart(2, "0")}</span>
                      <span className="chapter-rule" />
                    </div>
                    <textarea
                      ref={editorRef}
                      className="manuscript-editor"
                      aria-label="Manuscript editor"
                      placeholder="The first sentence is waiting for you…"
                      value={activeDocument?.content ?? ""}
                      onChange={(event) => {
                        updateDocument({ content: event.target.value, cursorPosition: event.target.selectionStart });
                        playTypeSound();
                      }}
                      onSelect={(event) => updateDocument({ cursorPosition: event.currentTarget.selectionStart })}
                      onFocus={(event) => {
                        const position = activeDocument?.cursorPosition ?? 0;
                        event.currentTarget.setSelectionRange(position, position);
                      }}
                      spellCheck
                    />
                  </div>
                  <div className="paper-footer"><span>— {activeBook.title} —</span><span>{wordCount(activeDocument?.content ?? "").toLocaleString()} words</span></div>
                </div>
                <div className="paper-shadow" />
              </div>

              <div className="editor-footer">
                <div className="editor-footer-left"><span className="status-dot" /> Autosaved just now <span className="footer-divider">·</span> {wordCount(activeDocument?.content ?? "").toLocaleString()} words <span className="footer-divider">·</span> {(activeDocument?.content ?? "").length.toLocaleString()} characters</div>
                <span className="keyboard-hint"><kbd>⌘</kbd><kbd>S</kbd> to save</span>
              </div>
            </div>

            <aside className="writing-rail">
              <div className="rail-card progress-card">
                <div className="rail-card-heading"><span className="rail-icon target-icon"><Target size={16} /></span><span>THE LONG GAME</span><button className="text-icon-button" title="Set word goal" onClick={() => openModal("goal")}><Pencil size={13} /></button></div>
                <div className="goal-number">{manuscriptWords.toLocaleString()} <span>/ {activeBook.targetWords.toLocaleString()}</span></div>
                <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
                <div className="progress-caption"><span>{progress}% of your draft</span><span>{Math.max(0, activeBook.targetWords - manuscriptWords).toLocaleString()} to go</span></div>
                <div className="goal-note"><Sparkles size={13} /> One page at a time.</div>
              </div>

              <div className="rail-card today-card">
                <div className="rail-card-heading"><span className="rail-icon"><Clock3 size={15} /></span><span>YOUR SESSION</span></div>
                <div className="session-time">A little progress<br />is still progress.</div>
                <div className="session-note">Pick up where you left off. Your last place is saved automatically.</div>
                <div className="last-place"><span className="last-place-dot" /><span>Last open</span><strong>{activeDocument?.title ?? "No chapter"}</strong></div>
              </div>

              <div className="quiet-note">
                <div className="quiet-note-icon"><BookOpen size={16} /></div>
                <div><strong>Make room for the story.</strong><p>A good draft starts with showing up. You’re here.</p></div>
              </div>
              <button className="rail-plan-link" onClick={() => setView("plan")}><span><LayoutGrid size={15} /> Go to your story plan</span><ChevronRight size={14} /></button>
              <div className="rail-help"><CircleHelp size={13} /> Your work is private and stored on this device.</div>
            </aside>
          </section>
        ) : (
          <section className="planning-layout">
            <div className="planning-toolbar">
              <div><span className="section-eyebrow">THE BIG PICTURE</span><h2>Story board</h2><p>Move scenes around. Find the shape of your story.</p></div>
              <button className="button button-dark" onClick={() => openModal("scene")}><Plus size={15} /> Add a scene</button>
            </div>
            <div className="board-scroll">
              <div className="scene-board">
                {acts.map((act) => {
                  const actScenes = scenes.filter((scene) => scene.act === act.number).sort((a, b) => a.order - b.order);
                  return (
                    <div
                      className="act-column"
                      key={act.number}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const id = dragSceneId.current;
                        if (id) void reorderScene(id, act.number);
                        dragSceneId.current = null;
                      }}
                    >
                      <div className="act-heading">
                        <div><span className="act-number">0{act.number}</span><div><h3>{act.title}</h3><span>{act.subtitle}</span></div></div>
                        <span className="scene-count">{actScenes.length} {actScenes.length === 1 ? "scene" : "scenes"}</span>
                      </div>
                      <div className="scene-stack">
                        {actScenes.map((scene, index) => (
                          <article
                            className={`scene-card scene-${scene.color}`}
                            key={scene.id}
                            draggable
                            onDragStart={() => { dragSceneId.current = scene.id; }}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              const id = dragSceneId.current;
                              if (id && id !== scene.id) void reorderScene(id, act.number, scene.id);
                              dragSceneId.current = null;
                            }}
                          >
                            <div className="scene-card-top"><span className="scene-label">SCENE {String(index + 1).padStart(2, "0")}</span><div className="scene-card-actions"><button title="Edit scene" onClick={() => openModal("scene", scene.id)}><Pencil size={13} /></button><button title="Delete scene" onClick={() => void deleteItem("scene", scene.id)}><Trash2 size={13} /></button><GripVertical size={14} /></div></div>
                            <button className="scene-card-content" onClick={() => { const doc = documents.find((document) => document.id === scene.documentId); if (doc) { void chooseDocument(doc); setView("write"); } }}>
                              <h4>{scene.title}</h4>
                              <p>{scene.summary || "A new moment in the story. Add a note to remember what happens here."}</p>
                            </button>
                            <div className="scene-card-bottom"><span className="pov-avatar">{scene.pov.slice(0, 1).toUpperCase()}</span><span>{scene.pov}</span><span className="scene-card-link"><FileText size={12} /> Linked</span></div>
                          </article>
                        ))}
                        <button className="add-scene-card" onClick={() => openModal("scene")}><Plus size={15} /><span>Add scene</span></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <section className="character-section">
              <div className="character-section-heading"><div><span className="section-eyebrow">PEOPLE IN YOUR STORY</span><h2>Characters <span>{characters.length}</span></h2></div><button className="button button-outline" onClick={() => openModal("character")}><Plus size={15} /> Add character</button></div>
              <div className="character-grid">
                {characters.map((character) => (
                  <CharacterCard key={character.id} character={character} onEdit={() => openModal("character", character.id)} onDelete={() => void deleteItem("character", character.id)} />
                ))}
                <button className="add-character-card" onClick={() => openModal("character")}><span className="add-character-icon"><Plus size={18} /></span><strong>Add someone to your story</strong><span>Character, antagonist, or passing stranger</span></button>
              </div>
            </section>
          </section>
        )}

        <footer className="app-footer"><span>TYPEWRITER <span>·</span> A QUIET SPACE TO WRITE</span><span>Made for the long story.</span></footer>
      </main>

      {errorMessage && <div className="error-toast" role="alert"><CircleHelp size={16} /><span>{errorMessage}</span><button onClick={() => setErrorMessage("")} aria-label="Dismiss error"><X size={15} /></button></div>}

      {modal && <ModalDialog modal={modal} documents={documents} scenes={scenes} characters={characters} activeBook={activeBook} onClose={() => setModal(null)} onSubmit={handleModalSubmit} />}
      {searchOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSearchOpen(false); setSearchText(""); } }}>
          <div className="search-dialog">
            <Search size={18} />
            <input autoFocus placeholder="Search your library…" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
            <kbd>ESC</kbd>
            <div className="search-results">
              {filteredBooks.map((book) => <button key={book.id} onClick={() => { void loadBook(book.id); setSearchOpen(false); setSearchText(""); }}><FolderOpen size={15} /><span>{book.title}</span><span>{book.archived ? "Archived" : "Book"}</span></button>)}
              {filteredBooks.length === 0 && <span className="search-empty">No books match that search.</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CharacterCard({ character, onEdit, onDelete }: { character: Character; onEdit: () => void; onDelete: () => void }) {
  return (
    <article className={`character-card character-${character.color}`}>
      <div className="character-card-top"><div className={`character-avatar ${character.color}`}>{character.name.slice(0, 1).toUpperCase()}</div><div className="character-card-actions"><button title={`Edit ${character.name}`} onClick={onEdit}><Pencil size={13} /></button><button title={`Delete ${character.name}`} onClick={onDelete}><Trash2 size={13} /></button></div></div>
      <h3>{character.name}</h3><span className="character-role">{character.role}</span>
      <p>{character.description || "A character waiting to be discovered."}</p>
      {character.arc && <div className="character-arc"><span>THEIR ARC</span><p>{character.arc}</p></div>}
    </article>
  );
}

function ModalDialog({
  modal,
  documents,
  scenes,
  characters,
  activeBook,
  onClose,
  onSubmit,
}: {
  modal: Exclude<ModalState, null>;
  documents: ManuscriptDocument[];
  scenes: Scene[];
  characters: Character[];
  activeBook: Book;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => titleRef.current?.focus(), []);

  const existingBook = modal.kind === "book" && modal.itemId ? activeBook : undefined;
  const existingDocument = modal.kind === "document" ? documents.find((document) => document.id === modal.itemId) : undefined;
  const existingScene = modal.kind === "scene" ? scenes.find((scene) => scene.id === modal.itemId) : undefined;
  const existingCharacter = modal.kind === "character" ? characters.find((character) => character.id === modal.itemId) : undefined;
  const labels: Record<ModalKind, { title: string; description: string; submit: string }> = {
    book: { title: existingBook ? "Book details" : "Start a new book", description: existingBook ? "Give this project a name that feels like yours." : "A new story, a fresh page. You can change these details later.", submit: existingBook ? "Save changes" : "Create book" },
    document: { title: existingDocument ? "Rename chapter" : "Add a chapter", description: "Keep your manuscript in manageable pieces.", submit: existingDocument ? "Save changes" : "Add chapter" },
    scene: { title: existingScene ? "Edit scene" : "Add a scene", description: "Capture the moment while it’s still clear in your mind.", submit: existingScene ? "Save scene" : "Add scene" },
    character: { title: existingCharacter ? "Edit character" : "Add a character", description: "Give this person a place in your story.", submit: existingCharacter ? "Save character" : "Add character" },
    goal: { title: "Set your word goal", description: "A gentle target to keep the larger story in view.", submit: "Save goal" },
  };
  const label = labels[modal.kind];

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="form-dialog" onSubmit={onSubmit}>
        <div className="dialog-top"><div><span className="dialog-kicker">YOUR WRITING ROOM</span><h2>{label.title}</h2><p>{label.description}</p></div><button type="button" className="icon-button dialog-close" onClick={onClose} aria-label="Close"><X size={17} /></button></div>
        <div className="dialog-fields">
          {modal.kind === "book" && <><label>Book title<input ref={titleRef} name="title" defaultValue={existingBook?.title ?? ""} placeholder="The story you’re telling" required maxLength={80} /></label><label>Short description <span className="field-optional">OPTIONAL</span><input name="subtitle" defaultValue={existingBook?.subtitle ?? ""} placeholder="A novel in progress" maxLength={100} /></label></>}
          {modal.kind === "document" && <label>Chapter name<input ref={titleRef} name="title" defaultValue={existingDocument?.title ?? `Chapter ${documents.length + 1}`} placeholder="Chapter one" required maxLength={80} /></label>}
          {modal.kind === "scene" && <><label>Scene title<input ref={titleRef} name="title" defaultValue={existingScene?.title ?? ""} placeholder="The moment everything shifts" required maxLength={100} /></label><label>What happens?<textarea name="summary" defaultValue={existingScene?.summary ?? ""} placeholder="A few words to hold onto the heart of this scene…" rows={3} maxLength={400} /></label><div className="dialog-field-row"><label>Story act<select name="act" defaultValue={existingScene?.act ?? 1}>{acts.map((act) => <option value={act.number} key={act.number}>{act.title}</option>)}</select></label><label>Point of view<input name="pov" defaultValue={existingScene?.pov ?? ""} placeholder="Character name" maxLength={40} /></label></div></>}
          {modal.kind === "character" && <><label>Character name<input ref={titleRef} name="name" defaultValue={existingCharacter?.name ?? ""} placeholder="Who are they?" required maxLength={80} /></label><label>Role in the story<input name="role" defaultValue={existingCharacter?.role ?? ""} placeholder="Protagonist, old friend…" maxLength={60} /></label><label>A little about them<textarea name="description" defaultValue={existingCharacter?.description ?? ""} placeholder="What should you remember about this person?" rows={2} maxLength={300} /></label><label>Their arc <span className="field-optional">OPTIONAL</span><input name="arc" defaultValue={existingCharacter?.arc ?? ""} placeholder="Where do they begin — and where might they end?" maxLength={180} /></label></>}
          {modal.kind === "goal" && <label>Draft word count target<div className="number-input-wrap"><input ref={titleRef} name="targetWords" type="number" min={1} max={1000000} step={1000} defaultValue={activeBook.targetWords} required /><span>words</span></div></label>}
        </div>
        <div className="dialog-actions"><button type="button" className="button button-quiet" onClick={onClose}>Cancel</button><button className="button button-dark" type="submit">{label.submit}</button></div>
      </form>
    </div>
  );
}

export default App;
