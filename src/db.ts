import Dexie, { type Table } from "dexie";
import type { Book, Character, ManuscriptDocument, Scene } from "./types";

class TypewriterDatabase extends Dexie {
  books!: Table<Book, string>;
  documents!: Table<ManuscriptDocument, string>;
  scenes!: Table<Scene, string>;
  characters!: Table<Character, string>;

  constructor() {
    super("typewriter-workspace");
    this.version(1).stores({
      books: "id, updatedAt, archived",
      documents: "id, bookId, updatedAt",
      scenes: "id, bookId, act, order",
      characters: "id, bookId",
    });
    this.version(2)
      .stores({
        books: "id, updatedAt, archived",
        documents: "id, bookId, updatedAt",
        scenes: "id, bookId, act, order",
        characters: "id, bookId",
      })
      .upgrade(async (transaction) => {
        const booksTable = transaction.table<Book, string>("books");
        const documentsTable = transaction.table<ManuscriptDocument, string>("documents");
        const scenesTable = transaction.table<Scene, string>("scenes");
        const charactersTable = transaction.table<Character, string>("characters");
        const books = await booksTable.toArray();
        const documents = await documentsTable.toArray();
        const scenes = await scenesTable.toArray();
        const characters = await charactersTable.toArray();

        for (const book of books) {
          await booksTable.update(book.id, { plotThreads: book.plotThreads ?? [] });
        }
        const documentsByBook = new Map<string, ManuscriptDocument[]>();
        for (const document of documents) {
          const group = documentsByBook.get(document.bookId) ?? [];
          group.push(document);
          documentsByBook.set(document.bookId, group);
        }
        for (const group of documentsByBook.values()) {
          group.sort((a, b) => a.updatedAt - b.updatedAt);
          for (const [index, document] of group.entries()) {
            await documentsTable.update(document.id, { order: document.order ?? index });
          }
        }
        for (const scene of scenes) {
          await scenesTable.update(scene.id, {
            threadIds: scene.threadIds ?? [],
            characterIds: scene.characterIds ?? [],
            location: scene.location ?? "",
            timeline: scene.timeline ?? "",
            purpose: scene.purpose ?? "",
          });
        }
        for (const character of characters) {
          await charactersTable.update(character.id, { relationships: character.relationships ?? "" });
        }
      });
  }
}

export const db = new TypewriterDatabase();

const createId = () => crypto.randomUUID();

export async function initializeWorkspace(): Promise<void> {
  const bookId = createId();
  const documentId = createId();
  const maraId = createId();
  const jonahId = createId();
  const mysteryThreadId = createId();
  const relationshipThreadId = createId();
  const familyThreadId = createId();
  const now = Date.now();
  const openingPassage =
    "The house at the end of Alder Street had been empty for eleven years.\n\nMara knew because she had counted. Every summer, on the day the lilacs came back, she walked past the iron gate and added another year to the small list she kept in the pocket of her coat.\n\nThis year, the front door was open.\n\nShe stopped on the sidewalk. The morning was all soft rain and the smell of wet stone. Somewhere behind her, a bus sighed at the corner and moved on without her.\n\nA light flickered in the upstairs window.\n\nMara took one step toward the gate.";

  await db.transaction("rw", db.books, db.documents, db.scenes, db.characters, async () => {
    if ((await db.books.count()) > 0) return;
    await db.books.add({
      id: bookId,
      title: "The Last Quiet Place",
      subtitle: "A novel in progress",
      color: "sage",
      targetWords: 80000,
      lastDocumentId: documentId,
      updatedAt: now,
      archived: false,
      plotThreads: [
        {
          id: mysteryThreadId,
          title: "The house's secret",
          description: "What happened behind the open door — and why now?",
          color: "sage",
        },
        {
          id: relationshipThreadId,
          title: "Mara & Jonah",
          description: "Two neighbors connected by a summer neither remembers the same way.",
          color: "ochre",
        },
        {
          id: familyThreadId,
          title: "Family silences",
          description: "The truths Mara inherited, and the ones she was never told.",
          color: "rose",
        },
      ],
    });
    await db.documents.add({
      id: documentId,
      bookId,
      order: 0,
      title: "Chapter one",
      content: openingPassage,
      cursorPosition: openingPassage.length,
      updatedAt: now,
    });
    await db.scenes.bulkAdd([
      {
        id: createId(),
        bookId,
        documentId,
        title: "The house is open",
        summary: "Mara finds the door open after eleven years of watching.",
        act: 1,
        order: 0,
        pov: "Mara",
        color: "sage",
        threadIds: [mysteryThreadId, relationshipThreadId],
        characterIds: [maraId, jonahId],
        location: "Alder Street",
        timeline: "Day 1 · morning",
        purpose: "Bring Mara back to the house she has spent years avoiding.",
      },
      {
        id: createId(),
        bookId,
        documentId,
        title: "A light upstairs",
        summary: "A familiar signal brings back the night everything changed.",
        act: 1,
        order: 1,
        pov: "Mara",
        color: "ochre",
        threadIds: [mysteryThreadId, familyThreadId],
        characterIds: [maraId],
        location: "The old house",
        timeline: "Day 1 · afternoon",
        purpose: "Turn a familiar signal into an invitation she cannot ignore.",
      },
      {
        id: createId(),
        bookId,
        documentId,
        title: "The name in the ledger",
        summary: "An unexpected name connects the house to Mara's mother.",
        act: 2,
        order: 2,
        pov: "Mara",
        color: "rose",
        threadIds: [relationshipThreadId, familyThreadId],
        characterIds: [maraId, jonahId],
        location: "Town archive",
        timeline: "Day 2",
        purpose: "Connect the missing neighbor to Mara's family history.",
      },
    ]);
    await db.characters.bulkAdd([
      {
        id: maraId,
        bookId,
        name: "Mara Ellery",
        role: "Protagonist",
        description: "A careful observer who has mistaken waiting for healing.",
        arc: "Learning that the past can be entered without being repeated.",
        relationships: "Jonah — the childhood friend she remembers losing.",
        color: "sage",
      },
      {
        id: jonahId,
        bookId,
        name: "Jonah Vale",
        role: "The missing neighbor",
        description: "The boy who disappeared from the house in the summer of 2014.",
        arc: "A mystery shaped by what everyone chose not to say.",
        relationships: "Mara — a connection neither of them has fully understood.",
        color: "ochre",
      },
    ]);
  });
}
