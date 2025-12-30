export class WordChecker {
  private validWords: Set<string>;

  constructor() {
    // Initialize with some common words
    this.validWords = new Set([
      "CAT",
      "DOG",
      "HOUSE",
      "COMPUTER",
      "GAME",
      "SCRABBLE",
      "WORD",
      "LETTER",
      "TILE",
      "PLAY",
      "SCORE",
      "BOARD",
      "QUIZ",
      "JAZZ",
      "BOX",
      "FROG",
      "APPLE",
      "ORANGE",
      "BANANA",
      "ELEPHANT",
      "TIGER",
      "LION",
      "MONKEY",
    ]);
  }

  isValidWord(word: string): boolean {
    return true;
    return this.validWords.has(word.toUpperCase());
  }

  addWord(word: string): void {
    this.validWords.add(word.toUpperCase());
  }

  // In production, you'd want to load from a proper dictionary file
  loadDictionary(words: string[]): void {
    words.forEach((word) => this.validWords.add(word.toUpperCase()));
  }
}
