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
  }
}

export const db = new TypewriterDatabase();

const createId = () => crypto.randomUUID();

export async function initializeWorkspace(): Promise<void> {
  const bookId = createId();
  const documentId = createId();
  const now = Date.now();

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
    });
    await db.documents.add({
      id: documentId,
      bookId,
      order: 0,
      title: "Chapter one",
      content:
        "The house at the end of Alder Street had been empty for eleven years.\n\nMara knew because she had counted. Every summer, on the day the lilacs came back, she walked past the iron gate and added another year to the small list she kept in the pocket of her coat.\n\nThis year, the front door was open.\n\nShe stopped on the sidewalk. The morning was all soft rain and the smell of wet stone. Somewhere behind her, a bus sighed at the corner and moved on without her.\n\nA light flickered in the upstairs window.\n\nMara took one step toward the gate.",
      cursorPosition: 0,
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
      },
    ]);
    await db.characters.bulkAdd([
      {
        id: createId(),
        bookId,
        name: "Mara Ellery",
        role: "Protagonist",
        description: "A careful observer who has mistaken waiting for healing.",
        arc: "Learning that the past can be entered without being repeated.",
        color: "sage",
      },
      {
        id: createId(),
        bookId,
        name: "Jonah Vale",
        role: "The missing neighbor",
        description: "The boy who disappeared from the house in the summer of 2014.",
        arc: "A mystery shaped by what everyone chose not to say.",
        color: "ochre",
      },
    ]);
  });
}
