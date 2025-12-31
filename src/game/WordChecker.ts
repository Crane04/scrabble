import { readFileSync } from "fs";
import { join, dirname } from "path";

export class WordChecker {
  private validWords: Set<string> = new Set();
  private dictionaryLoaded: boolean = false;
  private minWordLength: number = 3;

  constructor(dictionaryPath?: string) {
    if (dictionaryPath) {
      this.initializeSync(dictionaryPath);
    } else {
      this.initializeSync();
    }
  }

  initializeSync(customPath?: string): void {
    try {
      let content = "";

      if (customPath) {
        content = readFileSync(customPath, "utf8");
        console.log(`Loaded dictionary from custom path: ${customPath}`);
      } else {
        const possiblePaths = this.getPossibleDictionaryPaths();

        for (const path of possiblePaths) {
          try {
            content = readFileSync(path, "utf8");
            console.log(`Found dictionary at: ${path}`);
            break;
          } catch {
            continue;
          }
        }

        if (!content) {
          throw new Error("Dictionary file not found in any expected location");
        }
      }

      this.processDictionaryText(content);
      this.dictionaryLoaded = true;
      console.log(
        `Successfully loaded ${this.validWords.size} words from dictionary`
      );
    } catch (error) {
      console.error("Error loading dictionary:", error);
      this.dictionaryLoaded = false;
      throw error;
    }
  }

  /**
   * Get possible paths where dictionary.txt might be located
   */
  private getPossibleDictionaryPaths(): string[] {
    const currentDir = __dirname;

    return [join(currentDir, "dictionary.txt")];
  }

  async initializeAsync(dictionaryPath?: string): Promise<void> {
    const { readFile } = await import("fs/promises");

    try {
      let content = "";

      if (dictionaryPath) {
        content = await readFile(dictionaryPath, "utf8");
        console.log(`Loaded dictionary from custom path: ${dictionaryPath}`);
      } else {
        const possiblePaths = this.getPossibleDictionaryPaths();

        for (const path of possiblePaths) {
          try {
            content = await readFile(path, "utf8");
            console.log(`Found dictionary at: ${path}`);
            break;
          } catch {
            continue;
          }
        }

        if (!content) {
          throw new Error("Dictionary file not found in any expected location");
        }
      }

      this.processDictionaryText(content);
      this.dictionaryLoaded = true;
      console.log(
        `Successfully loaded ${this.validWords.size} words from dictionary`
      );
    } catch (error) {
      console.error("Error loading dictionary:", error);
      this.dictionaryLoaded = false;
      throw error;
    }
  }

  /**
   * Check if a word is valid
   */
  isValidWord(word: string): boolean {
    if (!this.dictionaryLoaded) {
      try {
        this.initializeSync();
      } catch {
        throw new Error(
          "Dictionary not loaded. Call initializeSync() or pass dictionary path to constructor first."
        );
      }
    }

    if (word.length < this.minWordLength) {
      return false;
    }

    const normalizedWord = this.normalizeWord(word);
    if (!normalizedWord) {
      return false;
    }

    return this.validWords.has(normalizedWord);
  }

  private normalizeWord(word: string): string | null {
    if (!word || typeof word !== "string") {
      return null;
    }

    const trimmed = word.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const upper = trimmed.toUpperCase();

    if (!/^[A-Z]+$/.test(upper)) {
      return null;
    }

    return upper;
  }

  /**
   * Process the dictionary text file
   */
  private processDictionaryText(text: string): void {
    const words = text
      .toUpperCase()
      .split("\n")
      .map((word) => word.trim())
      .filter((word) => {
        return word.length >= this.minWordLength && /^[A-Z]+$/.test(word);
      });

    this.validWords.clear();
    words.forEach((word) => this.validWords.add(word));
  }

  getWordCount(): number {
    return this.validWords.size;
  }

  isDictionaryLoaded(): boolean {
    return this.dictionaryLoaded;
  }

  setMinWordLength(length: number): void {
    if (length < 1) {
      throw new Error("Minimum word length must be at least 1");
    }
    this.minWordLength = length;

    if (this.dictionaryLoaded) {
      console.warn(
        "Changing minWordLength after dictionary is loaded requires reloading the dictionary"
      );
    }
  }

  reloadDictionary(dictionaryPath?: string): void {
    this.dictionaryLoaded = false;
    this.validWords.clear();
    this.initializeSync(dictionaryPath);
  }

  hasWordExact(word: string): boolean {
    if (!this.dictionaryLoaded) {
      throw new Error("Dictionary not loaded");
    }

    return this.validWords.has(word);
  }

  /**
   * Add a custom word to the dictionary (runtime addition)
   */
  addWord(word: string): void {
    const normalized = this.normalizeWord(word);
    if (normalized && normalized.length >= this.minWordLength) {
      this.validWords.add(normalized);
    }
  }

  /**
   * Remove a word from the dictionary (runtime removal)
   */
  removeWord(word: string): boolean {
    const normalized = this.normalizeWord(word);
    if (normalized) {
      return this.validWords.delete(normalized);
    }
    return false;
  }

  /**
   * Get all words in dictionary (for debugging/testing)
   */
  getAllWords(): string[] {
    return Array.from(this.validWords).sort();
  }
}
