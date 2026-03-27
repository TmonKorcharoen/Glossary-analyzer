export interface GlossaryEntry {
  id: string;
  term: string;
  translation: string;
  description: string;
  category: string;
  context?: string;
  suggestions?: string[];
  frequency?: number;
  partOfSpeech?: string;
  sourceFile?: string;
}

export interface AnalysisResult {
  glossary: Omit<GlossaryEntry, 'id'>[];
  suggestedCategories: string[];
}
