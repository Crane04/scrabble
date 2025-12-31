// src/game/types.ts
export interface Tile {
  letter: string;
  value: number;
  id: string;
}

export interface Player {
  id: string;
  name: string;
  score: number;
  tiles: (Tile | any)[];
  isConnected: boolean;
}

export type PublicPlayer = {
  id: string;
  name: string;
  score: number;
  tiles: (Tile | null)[];
  isConnected: boolean;
};

export interface BoardCell {
  letter: string | null;
  tile: Tile | null;
  multiplier: "NONE" | "DL" | "TL" | "DW" | "TW";
  isPremiumUsed: boolean;
}

export interface GameState {
  gameId: string;
  players: Player[];
  board: BoardCell[][];
  tileBag: Tile[];
  currentPlayerId: string | null;
  gameStatus: "waiting" | "playing" | "finished";
  turnStartTime: number;
  moves: GameMove[];
  created: number;
}

export interface GameMove {
  playerId: string;
  word: string;
  score: number;
  position: { row: number; col: number };
  direction: "horizontal" | "vertical";
  timestamp: number;
}

export interface PlayWordPayload {
  word: string;
  row: number;
  col: number;
  direction: "horizontal" | "vertical";
}

export interface PlacedTile {
  row: number;
  col: number;
  tile: Tile;
}

export interface Placement {
  tiles: PlacedTile[];
  direction: "horizontal" | "vertical" | null;
  startPos: { row: number; col: number } | null;
}

export interface WordValidationResult {
  valid: boolean;
  message: string;
  tilesUsed: Tile[];
  allWords?: string[];
}
