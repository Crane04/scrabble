import { Tile } from "./types";

export class TileBag {
  private tiles: Tile[];

  constructor() {
    this.tiles = this.initializeTiles();
    this.shuffle();
  }

  private initializeTiles(): Tile[] {
    const tileDistribution = [
      { letter: "A", count: 9, value: 1 },
      { letter: "B", count: 2, value: 3 },
      { letter: "C", count: 2, value: 3 },
      { letter: "D", count: 4, value: 2 },
      { letter: "E", count: 12, value: 1 },
      { letter: "F", count: 2, value: 4 },
      { letter: "G", count: 3, value: 2 },
      { letter: "H", count: 2, value: 4 },
      { letter: "I", count: 9, value: 1 },
      { letter: "J", count: 1, value: 8 },
      { letter: "K", count: 1, value: 5 },
      { letter: "L", count: 4, value: 1 },
      { letter: "M", count: 2, value: 3 },
      { letter: "N", count: 6, value: 1 },
      { letter: "O", count: 8, value: 1 },
      { letter: "P", count: 2, value: 3 },
      { letter: "Q", count: 1, value: 10 },
      { letter: "R", count: 6, value: 1 },
      { letter: "S", count: 4, value: 1 },
      { letter: "T", count: 6, value: 1 },
      { letter: "U", count: 4, value: 1 },
      { letter: "V", count: 2, value: 4 },
      { letter: "W", count: 2, value: 4 },
      { letter: "X", count: 1, value: 8 },
      { letter: "Y", count: 2, value: 4 },
      { letter: "Z", count: 1, value: 10 },
      { letter: " ", count: 2, value: 0 },
    ];

    const tiles: Tile[] = [];
    tileDistribution.forEach(({ letter, count, value }) => {
      for (let i = 0; i < count; i++) {
        tiles.push({
          letter,
          value,
          id: `${letter}-${i}-${Date.now()}-${Math.random()}`,
        });
      }
    });

    return tiles;
  }

  private shuffle(): void {
    for (let i = this.tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.tiles[i], this.tiles[j]] = [this.tiles[j], this.tiles[i]];
    }
  }

  drawTiles(count: number): Tile[] {
    return this.tiles.splice(0, Math.min(count, this.tiles.length));
  }

  exchangeTiles(tilesToExchange: Tile[]): Tile[] {
    this.tiles.push(...tilesToExchange);
    this.shuffle();
    return this.drawTiles(tilesToExchange.length);
  }

  getRemainingCount(): number {
    return this.tiles.length;
  }

  addTiles(tiles: Tile[]): void {
    this.tiles.push(...tiles);
    this.shuffle();
  }
}
