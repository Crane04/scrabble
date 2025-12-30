import { BoardCell, Tile } from "./types";

export class Board {
  private grid: BoardCell[][];
  readonly size = 15;

  constructor() {
    this.grid = this.initializeBoard();
  }

  private initializeBoard(): BoardCell[][] {
    const grid: BoardCell[][] = [];

    const premiumLayout = [
      [
        "TW",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "TW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "TW",
      ],
      [
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
      ],
      [
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
      ],
      [
        "DL",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "DL",
      ],
      [
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
      ],
      [
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
      ],
      [
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
      ],
      [
        "TW",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "TW",
      ],
      [
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
      ],
      [
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
      ],
      [
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "NONE",
      ],
      [
        "DL",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "DL",
      ],
      [
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
        "NONE",
      ],
      [
        "NONE",
        "DW",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "TL",
        "NONE",
        "NONE",
        "NONE",
        "DW",
        "NONE",
      ],
      [
        "TW",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "NONE",
        "TW",
        "NONE",
        "NONE",
        "NONE",
        "DL",
        "NONE",
        "NONE",
        "TW",
      ],
    ];

    for (let row = 0; row < this.size; row++) {
      grid[row] = [];
      for (let col = 0; col < this.size; col++) {
        grid[row][col] = {
          letter: null,
          tile: null,
          multiplier: premiumLayout[row][col] as any,
          isPremiumUsed: false,
        };
      }
    }

    return grid;
  }

  getCell(row: number, col: number): BoardCell {
    if (row < 0 || row >= this.size || col < 0 || col >= this.size) {
      throw new Error("Cell out of bounds");
    }
    return this.grid[row][col];
  }

  placeTile(row: number, col: number, tile: Tile): boolean {
    if (this.grid[row][col].letter !== null) {
      return false;
    }

    this.grid[row][col] = {
      ...this.grid[row][col],
      letter: tile.letter === " " ? "?" : tile.letter,
      tile: tile,
    };

    return true;
  }

  markPremiumUsed(row: number, col: number): void {
    if (this.isValidPosition(row, col)) {
      this.grid[row][col].isPremiumUsed = true;
    }
  }

  removeTile(row: number, col: number): void {
    this.grid[row][col] = {
      ...this.grid[row][col],
      letter: null,
      tile: null,
    };
  }

  isCellEmpty(row: number, col: number): boolean {
    return this.grid[row][col].letter === null;
  }

  getBoardState(): BoardCell[][] {
    return this.grid;
  }

  reset(): void {
    this.grid = this.initializeBoard();
  }

  isValidPosition(row: number, col: number): boolean {
    return row >= 0 && row < this.size && col >= 0 && col < this.size;
  }

  hasAnyTiles(): boolean {
    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        if (!this.isCellEmpty(row, col)) {
          return true;
        }
      }
    }
    return false;
  }
}
