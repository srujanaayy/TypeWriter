export interface Book {
  id: string;
  title: string;
  subtitle: string;
  color: string;
  targetWords: number;
  lastDocumentId: string;
  updatedAt: number;
  archived: boolean;
  plotThreads: PlotThread[];
}

export interface ManuscriptDocument {
  id: string;
  bookId: string;
  order: number;
  title: string;
  content: string;
  cursorPosition: number;
  updatedAt: number;
}

export interface Scene {
  id: string;
  bookId: string;
  documentId: string;
  title: string;
  summary: string;
  act: number;
  order: number;
  pov: string;
  color: string;
  threadIds: string[];
  characterIds: string[];
  location: string;
  timeline: string;
  purpose: string;
}

export interface PlotThread {
  id: string;
  title: string;
  description: string;
  color: string;
}

export interface Character {
  id: string;
  bookId: string;
  name: string;
  role: string;
  description: string;
  arc: string;
  relationships: string;
  color: string;
}
