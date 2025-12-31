import { Board } from "./Board";
import { TileBag } from "./TileBag";
import { WordChecker } from "./WordChecker";
import {
  GameState,
  Player,
  PlayWordPayload,
  Tile,
  WordValidationResult,
} from "./types";

export class Game {
  private state: GameState;
  private board: Board;
  private tileBag: TileBag;
  private wordChecker: WordChecker;
  private turnTimeout: NodeJS.Timeout | null = null;
  private readonly TURN_TIME_LIMIT = 120000;

  constructor(gameId: string) {
    this.board = new Board();
    this.tileBag = new TileBag();
    this.wordChecker = new WordChecker();

    this.state = {
      gameId,
      players: [],
      board: this.board.getBoardState(),
      tileBag: [],
      currentPlayerId: null,
      gameStatus: "waiting",
      turnStartTime: 0,
      moves: [],
      created: Date.now(),
    };
  }

  addPlayer(playerId: string, name: string): Player {
    console.log(`Adding player ${name} (${playerId})`);
    const tiles = this.tileBag.drawTiles(7);
    console.log(
      `Drawn tiles:`,
      tiles.map((t) => t.letter)
    );

    const player: Player = {
      id: playerId,
      name,
      score: 0,
      tiles,
      isConnected: true,
    };

    this.state.players.push(player);

    if (this.state.players.length === 1) {
      this.state.currentPlayerId = playerId;
    }

    if (this.state.players.length >= 2 && this.state.gameStatus === "waiting") {
      this.startGame();
    }

    return player;
  }

  removePlayer(playerId: string): void {
    const playerIndex = this.state.players.findIndex((p) => p.id === playerId);
    if (playerIndex !== -1) {
      const player = this.state.players[playerIndex];
      this.tileBag.addTiles(player.tiles);
      this.state.players.splice(playerIndex, 1);

      if (this.state.currentPlayerId === playerId) {
        this.nextTurn();
      }
    }
  }

  // Replace removePlayer with markAsDisconnected
  markPlayerAsDisconnected(playerId: string): void {
    const player = this.state.players.find((p) => p.id === playerId);
    if (player) {
      player.isConnected = false;
      console.log(`Player ${player.name} (${playerId}) marked as disconnected`);
    }

    // If it was their turn, skip to next connected player
    if (this.state.currentPlayerId === playerId) {
      this.nextTurn(); // This will skip disconnected players
    }
  }

  // Add new method: reconnectPlayer
  reconnectPlayer(oldPlayerId: string, newSocketId: string): Player | null {
    const player = this.state.players.find((p) => p.id === oldPlayerId);
    if (!player) return null;

    // Transfer identity to new socket
    player.id = newSocketId;
    player.isConnected = true;
    console.log(
      `Player ${player.name} reconnected with new socket ${newSocketId}`
    );

    return player;
  }

  private startGame(): void {
    this.state.gameStatus = "playing";
    this.state.turnStartTime = Date.now();
    this.startTurnTimer();
  }

  private startTurnTimer(): void {
    if (this.turnTimeout) {
      clearTimeout(this.turnTimeout);
    }

    this.turnTimeout = setTimeout(() => {
      this.nextTurn();
    }, this.TURN_TIME_LIMIT);
  }

  getState(): GameState {
    return {
      ...this.state,
      board: this.board.getBoardState(),
      players: this.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        tiles: p.tiles,
        isConnected: p.isConnected,
      })),
      tileBag: [],
    };
  }
  // getState(viewerId?: string): GameState {
  //   return {
  //     ...this.state,
  //     board: this.board.getBoardState(),
  //     players: this.state.players.map((p) => ({
  //       id: p.id,
  //       name: p.name,
  //       score: p.score,
  //       tiles: p.id === viewerId ? p.tiles : p.tiles.map(() => null),
  //       isConnected: p.isConnected,
  //     })),
  //     tileBag: [],
  //   };
  // }
  playWord(
    playerId: string,
    payload: PlayWordPayload
  ): {
    success: boolean;
    score: number;
    message: string;
    returnedTiles?: Tile[];
    details?: {
      mainWord: string;
      mainScore: number;
      additionalWords: Array<{ word: string; score: number }>;
      bingo: boolean;
    };
  } {
    if (this.state.gameStatus !== "playing") {
      return { success: false, score: 0, message: "Game is not in progress" };
    }

    if (this.state.currentPlayerId !== playerId) {
      return { success: false, score: 0, message: "Not your turn" };
    }

    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) {
      return { success: false, score: 0, message: "Player not found" };
    }

    // Validate word formation
    const validation = this.validateWordFormation(player, payload);
    if (!validation.valid) {
      return {
        success: false,
        score: 0,
        message: validation.message,
        returnedTiles: validation.tilesUsed,
      };
    }

    // Validate placement
    const placementValidation = this.validatePlacement(payload);
    if (!placementValidation.valid) {
      return {
        success: false,
        score: 0,
        message: placementValidation.message,
        returnedTiles: validation.tilesUsed,
      };
    }

    // Validate all words
    const allWordsValidation = this.validateAllWords(
      payload,
      validation.tilesUsed
    );
    if (!allWordsValidation.valid) {
      return {
        success: false,
        score: 0,
        message: allWordsValidation.message,
        returnedTiles: validation.tilesUsed,
      };
    }

    // Calculate score with details
    const scoringResult = this.calculateAllWordsScore(
      payload,
      validation.tilesUsed
    );
    let totalScore = scoringResult.mainWordScore;

    scoringResult.perpendicularWords.forEach((pw) => {
      totalScore += pw.score;
    });

    if (validation.tilesUsed.length === 7) {
      totalScore += 50;
    }

    this.placeTilesOnBoard(payload, validation.tilesUsed);

    player.score += totalScore;

    validation.tilesUsed.forEach((tile) => {
      const tileIndex = player.tiles.findIndex((t) => t.id === tile.id);
      if (tileIndex !== -1) {
        player.tiles.splice(tileIndex, 1);
      }
    });

    // Draw new tiles
    const newTiles = this.tileBag.drawTiles(validation.tilesUsed.length);
    player.tiles.push(...newTiles);

    // Record move
    this.state.moves.push({
      playerId,
      word: payload.word.toUpperCase(),
      score: totalScore,
      position: { row: payload.row, col: payload.col },
      direction: payload.direction,
      timestamp: Date.now(),
    });

    // Move to next player
    this.nextTurn();

    return {
      success: true,
      score: totalScore,
      message: "Word played successfully",
      details: {
        mainWord: scoringResult.mainWord,
        mainScore: scoringResult.mainWordScore,
        additionalWords: scoringResult.perpendicularWords,
        bingo: validation.tilesUsed.length === 7,
      },
    };
  }

  private validateWordFormation(
    player: Player,
    payload: PlayWordPayload
  ): WordValidationResult {
    const { row, col, direction, word } = payload;
    const tilesUsed: Tile[] = [];
    const playerTiles = [...player.tiles];

    console.log(`Validating word: ${word}, direction: ${direction}`);
    console.log(
      `Player has tiles:`,
      playerTiles.map((t) => t.letter)
    );

    // Check each letter in the word
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;
      const letter = word[i].toUpperCase();

      // If cell already has a tile, skip (it's an intersecting letter)
      if (!this.board.isCellEmpty(currentRow, currentCol)) {
        console.log(
          `Cell (${currentRow},${currentCol}) already has letter - skipping`
        );
        continue;
      }

      // Need to find this letter in player's tiles
      let tileFound = false;

      // First try exact match
      for (let j = 0; j < playerTiles.length; j++) {
        if (playerTiles[j].letter === letter) {
          tilesUsed.push(playerTiles[j]);
          playerTiles.splice(j, 1);
          tileFound = true;
          console.log(`Found exact match for ${letter}`);
          break;
        }
      }

      // Try blank tile if no exact match
      if (!tileFound) {
        for (let j = 0; j < playerTiles.length; j++) {
          if (playerTiles[j].letter === " ") {
            const blankTile = { ...playerTiles[j], letter };
            tilesUsed.push(blankTile);
            playerTiles.splice(j, 1);
            tileFound = true;
            console.log(`Used blank tile for ${letter}`);
            break;
          }
        }
      }

      if (!tileFound) {
        console.log(`Failed to find tile for ${letter}`);
        return {
          valid: false,
          message: `Cannot form word: missing letter ${letter}`,
          tilesUsed: [],
        };
      }
    }

    console.log(
      `Validation successful. Tiles used:`,
      tilesUsed.map((t) => t.letter)
    );
    return { valid: true, message: "Word can be formed", tilesUsed };
  }

  private validatePlacement(payload: PlayWordPayload): {
    valid: boolean;
    message: string;
  } {
    const { row, col, direction, word } = payload;
    const isFirstMove = !this.board.hasAnyTiles();

    // Check boundaries
    if (direction === "horizontal") {
      if (col + word.length > this.board.size) {
        return { valid: false, message: "Word goes beyond board boundary" };
      }
    } else {
      if (row + word.length > this.board.size) {
        return { valid: false, message: "Word goes beyond board boundary" };
      }
    }

    // FIRST MOVE: Must cover center (7,7)
    if (isFirstMove) {
      let coversCenter = false;
      for (let i = 0; i < word.length; i++) {
        const currentRow = direction === "horizontal" ? row : row + i;
        const currentCol = direction === "horizontal" ? col + i : col;

        if (currentRow === 7 && currentCol === 7) {
          coversCenter = true;
          break;
        }
      }

      if (!coversCenter) {
        return {
          valid: false,
          message: "First word must cover the center square (H8)",
        };
      }
    } else {
      // SUBSEQUENT MOVES: Must connect to existing tiles
      let connectsToExisting = false;

      for (let i = 0; i < word.length; i++) {
        const currentRow = direction === "horizontal" ? row : row + i;
        const currentCol = direction === "horizontal" ? col + i : col;

        // Check if this position already has a tile
        if (!this.board.isCellEmpty(currentRow, currentCol)) {
          connectsToExisting = true;
        }

        // Check adjacent cells
        const adjacentOffsets = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];

        for (const [dx, dy] of adjacentOffsets) {
          const adjRow = currentRow + dx;
          const adjCol = currentCol + dy;

          if (
            this.board.isValidPosition(adjRow, adjCol) &&
            !this.board.isCellEmpty(adjRow, adjCol)
          ) {
            connectsToExisting = true;
          }
        }

        if (connectsToExisting) break;
      }

      if (!connectsToExisting) {
        return {
          valid: false,
          message: "Must connect to existing tiles on the board",
        };
      }
    }

    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      if (!this.board.isValidPosition(currentRow, currentCol)) {
        return { valid: false, message: "Invalid board position" };
      }
    }

    return { valid: true, message: "Valid placement" };
  }

  private validateAllWords(
    payload: PlayWordPayload,
    tilesUsed: Tile[]
  ): WordValidationResult {
    const { row, col, direction, word } = payload;
    const allWords: string[] = [];

    const getLetterAt = (r: number, c: number): string => {
      if (!this.board.isCellEmpty(r, c)) {
        return this.board.getCell(r, c).letter || "";
      }

      for (let i = 0; i < word.length; i++) {
        const currentRow = direction === "horizontal" ? row : row + i;
        const currentCol = direction === "horizontal" ? col + i : col;

        if (currentRow === r && currentCol === c) {
          return word[i].toUpperCase();
        }
      }

      return "";
    };

    // Check main word
    let mainWord = "";
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;
      mainWord += getLetterAt(currentRow, currentCol);
    }

    // Extend main word
    if (direction === "horizontal") {
      let leftCol = col - 1;
      while (leftCol >= 0 && !this.board.isCellEmpty(row, leftCol)) {
        mainWord = this.board.getCell(row, leftCol).letter + mainWord;
        leftCol--;
      }

      let rightCol = col + word.length;
      while (
        rightCol < this.board.size &&
        !this.board.isCellEmpty(row, rightCol)
      ) {
        mainWord = mainWord + this.board.getCell(row, rightCol).letter;
        rightCol++;
      }
    } else {
      let topRow = row - 1;
      while (topRow >= 0 && !this.board.isCellEmpty(topRow, col)) {
        mainWord = this.board.getCell(topRow, col).letter + mainWord;
        topRow--;
      }

      let bottomRow = row + word.length;
      while (
        bottomRow < this.board.size &&
        !this.board.isCellEmpty(bottomRow, col)
      ) {
        mainWord = mainWord + this.board.getCell(bottomRow, col).letter;
        bottomRow++;
      }
    }

    if (mainWord.length > 1) {
      allWords.push(mainWord);
      if (!this.wordChecker.isValidWord(mainWord.replace(/\?/g, ""))) {
        return {
          valid: false,
          message: `"${mainWord}" is not a valid word`,
          tilesUsed: [],
        };
      }
    }

    // Check perpendicular words
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      if (!this.board.isCellEmpty(currentRow, currentCol)) {
        continue;
      }

      if (direction === "horizontal") {
        // Check vertical word
        let verticalWord = getLetterAt(currentRow, currentCol);

        // Go up
        let r = currentRow - 1;
        while (r >= 0 && !this.board.isCellEmpty(r, currentCol)) {
          verticalWord =
            this.board.getCell(r, currentCol).letter + verticalWord;
          r--;
        }

        // Go down
        r = currentRow + 1;
        while (r < this.board.size && !this.board.isCellEmpty(r, currentCol)) {
          verticalWord =
            verticalWord + this.board.getCell(r, currentCol).letter;
          r++;
        }

        if (verticalWord.length > 1) {
          allWords.push(verticalWord);
          if (!this.wordChecker.isValidWord(verticalWord.replace(/\?/g, ""))) {
            return {
              valid: false,
              message: `"${verticalWord}" is not a valid word`,
              tilesUsed: [],
            };
          }
        }
      } else {
        // Check horizontal word
        let horizontalWord = getLetterAt(currentRow, currentCol);

        // Go left
        let c = currentCol - 1;
        while (c >= 0 && !this.board.isCellEmpty(currentRow, c)) {
          horizontalWord =
            this.board.getCell(currentRow, c).letter + horizontalWord;
          c--;
        }

        // Go right
        c = currentCol + 1;
        while (c < this.board.size && !this.board.isCellEmpty(currentRow, c)) {
          horizontalWord =
            horizontalWord + this.board.getCell(currentRow, c).letter;
          c++;
        }

        if (horizontalWord.length > 1) {
          allWords.push(horizontalWord);
          if (
            !this.wordChecker.isValidWord(horizontalWord.replace(/\?/g, ""))
          ) {
            return {
              valid: false,
              message: `"${horizontalWord}" is not a valid word`,
              tilesUsed: [],
            };
          }
        }
      }
    }

    return {
      valid: true,
      message: "All words are valid",
      tilesUsed: [],
      allWords,
    };
  }

  private calculateAllWordsScore(
    payload: PlayWordPayload,
    tilesUsed: Tile[]
  ): {
    mainWord: string;
    mainWordScore: number;
    perpendicularWords: Array<{ word: string; score: number }>;
  } {
    const mainWordResult = this.calculateMainWordScore(payload, tilesUsed);
    const perpendicularWords = this.calculatePerpendicularWordsScore(
      payload,
      tilesUsed
    );

    return {
      mainWord: mainWordResult.word,
      mainWordScore: mainWordResult.score,
      perpendicularWords,
    };
  }

  private calculateMainWordScore(
    payload: PlayWordPayload,
    tilesUsed: Tile[]
  ): {
    word: string;
    score: number;
  } {
    const { row, col, direction, word } = payload;
    let mainWord = "";
    let mainWordScore = 0;
    let wordMultiplier = 1;

    console.log(`Calculating main word score for "${word}"`);
    console.log(
      `Tiles used (newly placed):`,
      tilesUsed.map((t) => t.letter)
    );

    // Map each position in the word to either:
    // 1. Existing tile on board
    // 2. New tile from tilesUsed (if cell is empty)
    // 3. Nothing (shouldn't happen)

    // First, create a map of new tile positions
    const newTilePositions = new Map<string, Tile>();

    // We need to match tilesUsed to their correct positions
    // Since tilesUsed only contains tiles for EMPTY cells
    let tileIndex = 0;
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      if (this.board.isCellEmpty(currentRow, currentCol)) {
        // This position needs a new tile
        if (tileIndex < tilesUsed.length) {
          newTilePositions.set(
            `${currentRow},${currentCol}`,
            tilesUsed[tileIndex]
          );
          tileIndex++;
        }
      }
    }

    // Find start of word (including existing tiles)
    let startRow = row;
    let startCol = col;

    if (direction === "horizontal") {
      while (startCol > 0 && !this.board.isCellEmpty(startRow, startCol - 1)) {
        startCol--;
      }
    } else {
      while (startRow > 0 && !this.board.isCellEmpty(startRow - 1, startCol)) {
        startRow--;
      }
    }

    // Calculate score from start to end
    let currentRow = startRow;
    let currentCol = startCol;

    while (true) {
      if (!this.board.isValidPosition(currentRow, currentCol)) {
        break;
      }

      const cell = this.board.getCell(currentRow, currentCol);
      const cellHasTile = !this.board.isCellEmpty(currentRow, currentCol);

      // Check if we're beyond the word AND there are no more tiles in this direction
      // This is tricky because words can extend beyond the placed tiles
      if (
        !cellHasTile &&
        ((direction === "horizontal" && currentCol >= col + word.length) ||
          (direction === "vertical" && currentRow >= row + word.length))
      ) {
        // Check if there are any more tiles in this direction
        let hasMoreTiles = false;
        if (direction === "horizontal") {
          for (let c = currentCol; c < this.board.size; c++) {
            if (!this.board.isCellEmpty(currentRow, c)) {
              hasMoreTiles = true;
              break;
            }
          }
        } else {
          for (let r = currentRow; r < this.board.size; r++) {
            if (!this.board.isCellEmpty(r, currentCol)) {
              hasMoreTiles = true;
              break;
            }
          }
        }
        if (!hasMoreTiles) break;
      }

      let letterScore = 0;
      let letter = "";
      const posKey = `${currentRow},${currentCol}`;
      const isNewTile = newTilePositions.has(posKey);

      if (isNewTile) {
        // New tile being placed
        const tile = newTilePositions.get(posKey)!;
        letterScore = tile.value;
        letter = tile.letter === " " ? "?" : tile.letter;

        // Apply premium squares for new tiles
        if (!cell.isPremiumUsed && cell.multiplier !== "NONE") {
          switch (cell.multiplier) {
            case "DL":
              letterScore *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TL":
              letterScore *= 3;
              cell.isPremiumUsed = true;
              break;
            case "DW":
              wordMultiplier *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TW":
              wordMultiplier *= 3;
              cell.isPremiumUsed = true;
              break;
          }
        }
      } else if (cellHasTile) {
        // Existing tile on board
        letterScore = cell.tile?.value || 0;
        letter = cell.letter || "";
      } else {
        // Empty cell beyond our word - stop
        break;
      }

      if (letter) {
        mainWord += letter;
        mainWordScore += letterScore;
      }

      // Move to next position
      if (direction === "horizontal") {
        currentCol++;
      } else {
        currentRow++;
      }
    }

    // Apply word multiplier
    mainWordScore *= wordMultiplier;

    console.log(
      `Main word: "${mainWord}", Score: ${mainWordScore}, Multiplier: ${wordMultiplier}x`
    );

    return { word: mainWord, score: mainWordScore };
  }

  private calculatePerpendicularWordsScore(
    payload: PlayWordPayload,
    tilesUsed: Tile[]
  ): Array<{ word: string; score: number }> {
    const { row, col, direction, word } = payload;
    const perpendicularWords: Array<{ word: string; score: number }> = [];

    console.log(`Calculating perpendicular words for "${word}"`);

    // Create map of new tile positions (same as in calculateMainWordScore)
    const newTilePositions = new Map<string, Tile>();
    let tileIndex = 0;
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      if (this.board.isCellEmpty(currentRow, currentCol)) {
        if (tileIndex < tilesUsed.length) {
          newTilePositions.set(
            `${currentRow},${currentCol}`,
            tilesUsed[tileIndex]
          );
          tileIndex++;
        }
      }
    }

    // Check each position for perpendicular words
    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      // Only check positions where we place new tiles
      const posKey = `${currentRow},${currentCol}`;
      if (!newTilePositions.has(posKey)) {
        continue;
      }

      // Check in opposite direction of main word
      if (direction === "horizontal") {
        // Check vertical word
        const verticalResult = this.calculatePerpendicularWord(
          currentRow,
          currentCol,
          "vertical",
          newTilePositions
        );
        if (verticalResult.word.length > 1) {
          console.log(
            `Vertical word: "${verticalResult.word}", Score: ${verticalResult.score}`
          );
          perpendicularWords.push(verticalResult);
        }
      } else {
        // Check horizontal word
        const horizontalResult = this.calculatePerpendicularWord(
          currentRow,
          currentCol,
          "horizontal",
          newTilePositions
        );
        if (horizontalResult.word.length > 1) {
          console.log(
            `Horizontal word: "${horizontalResult.word}", Score: ${horizontalResult.score}`
          );
          perpendicularWords.push(horizontalResult);
        }
      }
    }

    return perpendicularWords;
  }

  private calculatePerpendicularWord(
    row: number,
    col: number,
    direction: "horizontal" | "vertical",
    newTilePositions: Map<string, Tile>
  ): { word: string; score: number } {
    let word = "";
    let score = 0;
    let wordMultiplier = 1;

    // Find start of perpendicular word
    let currentRow = row;
    let currentCol = col;

    if (direction === "horizontal") {
      while (
        currentCol > 0 &&
        !this.board.isCellEmpty(currentRow, currentCol - 1)
      ) {
        currentCol--;
      }
    } else {
      while (
        currentRow > 0 &&
        !this.board.isCellEmpty(currentRow - 1, currentCol)
      ) {
        currentRow--;
      }
    }

    const startRow = currentRow;
    const startCol = currentCol;

    // Calculate score
    while (true) {
      if (!this.board.isValidPosition(currentRow, currentCol)) {
        break;
      }

      const cell = this.board.getCell(currentRow, currentCol);
      const cellHasTile = !this.board.isCellEmpty(currentRow, currentCol);

      // Stop if no tile and we're past the intersecting point
      if (!cellHasTile && !(currentRow === row && currentCol === col)) {
        break;
      }

      let letterScore = 0;
      let letter = "";
      const posKey = `${currentRow},${currentCol}`;
      const isNewTile = newTilePositions.has(posKey);

      if (isNewTile && currentRow === row && currentCol === col) {
        // This is the new tile at the intersection
        const tile = newTilePositions.get(posKey)!;
        letterScore = tile.value;
        letter = tile.letter === " " ? "?" : tile.letter;

        // Apply premium squares
        if (!cell.isPremiumUsed && cell.multiplier !== "NONE") {
          switch (cell.multiplier) {
            case "DL":
              letterScore *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TL":
              letterScore *= 3;
              cell.isPremiumUsed = true;
              break;
            case "DW":
              wordMultiplier *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TW":
              wordMultiplier *= 3;
              cell.isPremiumUsed = true;
              break;
          }
        }
      } else if (cellHasTile) {
        // Existing tile
        letterScore = cell.tile?.value || 0;
        letter = cell.letter || "";
      } else {
        break;
      }

      if (letter) {
        word += letter;
        score += letterScore;
      }

      // Move to next position
      if (direction === "horizontal") {
        currentCol++;
      } else {
        currentRow++;
      }
    }

    // Only count if word has 2+ letters
    if (word.length < 2) {
      return { word: "", score: 0 };
    }

    // Apply word multiplier
    score *= wordMultiplier;

    return { word, score };
  }

  private calculateWordInDirection(
    row: number,
    col: number,
    direction: "horizontal" | "vertical",
    newTilePositions: Map<string, { row: number; col: number; tile: Tile }>
  ): { word: string; score: number } {
    let word = "";
    let score = 0;
    let wordMultiplier = 1;

    // Find start of word
    let currentRow = row;
    let currentCol = col;

    if (direction === "horizontal") {
      while (
        currentCol > 0 &&
        !this.board.isCellEmpty(currentRow, currentCol - 1)
      ) {
        currentCol--;
      }
    } else {
      while (
        currentRow > 0 &&
        !this.board.isCellEmpty(currentRow - 1, currentCol)
      ) {
        currentRow--;
      }
    }

    const startRow = currentRow;
    const startCol = currentCol;

    // Calculate score
    while (true) {
      if (!this.board.isValidPosition(currentRow, currentCol)) {
        break;
      }

      const cell = this.board.getCell(currentRow, currentCol);
      if (cell.letter === null && !(currentRow === row && currentCol === col)) {
        break;
      }

      const posKey = `${currentRow},${currentCol}`;
      let letterScore = 0;

      if (newTilePositions.has(posKey)) {
        // New tile
        const { tile } = newTilePositions.get(posKey)!;
        letterScore = tile.value;
        word += tile.letter === " " ? "?" : tile.letter;

        // Apply premium squares
        if (!cell.isPremiumUsed && cell.multiplier !== "NONE") {
          switch (cell.multiplier) {
            case "DL":
              letterScore *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TL":
              letterScore *= 3;
              cell.isPremiumUsed = true;
              break;
            case "DW":
              wordMultiplier *= 2;
              cell.isPremiumUsed = true;
              break;
            case "TW":
              wordMultiplier *= 3;
              cell.isPremiumUsed = true;
              break;
          }
        }
      } else if (!this.board.isCellEmpty(currentRow, currentCol)) {
        // Existing tile
        letterScore = cell.tile?.value || 0;
        word += cell.letter || "";
      } else {
        break;
      }

      score += letterScore;

      // Move to next position
      if (direction === "horizontal") {
        currentCol++;
      } else {
        currentRow++;
      }
    }

    // Apply word multiplier
    score *= wordMultiplier;

    return { word, score };
  }

  private placeTilesOnBoard(payload: PlayWordPayload, tilesUsed: Tile[]): void {
    const { row, col, direction, word } = payload;

    for (let i = 0; i < word.length; i++) {
      const currentRow = direction === "horizontal" ? row : row + i;
      const currentCol = direction === "horizontal" ? col + i : col;

      if (this.board.isCellEmpty(currentRow, currentCol)) {
        const tile = tilesUsed[i];
        this.board.placeTile(currentRow, currentCol, tile);
      }
    }
  }

  private nextTurn(): void {
    if (this.state.players.length === 0) return;

    let nextIndex = 0;
    if (this.state.currentPlayerId) {
      const currentIndex = this.state.players.findIndex(
        (p) => p.id === this.state.currentPlayerId
      );
      nextIndex =
        currentIndex === -1
          ? 0
          : (currentIndex + 1) % this.state.players.length;
    }

    // Find next CONNECTED player
    let attempts = 0;
    while (attempts < this.state.players.length) {
      const candidate = this.state.players[nextIndex];
      if (candidate.isConnected) {
        this.state.currentPlayerId = candidate.id;
        this.state.turnStartTime = Date.now();
        this.startTurnTimer();
        return;
      }
      nextIndex = (nextIndex + 1) % this.state.players.length;
      attempts++;
    }

    // If no connected players, just update time
    this.state.turnStartTime = Date.now();
  }

  exchangeTiles(
    playerId: string,
    tileIds: string[]
  ): { success: boolean; message: string; newTiles: Tile[] } {
    if (this.state.currentPlayerId !== playerId) {
      return { success: false, message: "Not your turn", newTiles: [] };
    }

    const player = this.state.players.find((p) => p.id === playerId);
    if (!player) {
      return { success: false, message: "Player not found", newTiles: [] };
    }

    const tilesToExchange: Tile[] = [];
    const remainingTiles: Tile[] = [];

    player.tiles.forEach((tile) => {
      if (tileIds.includes(tile.id)) {
        tilesToExchange.push(tile);
      } else {
        remainingTiles.push(tile);
      }
    });

    if (tilesToExchange.length === 0) {
      return { success: false, message: "No tiles selected", newTiles: [] };
    }

    if (this.tileBag.getRemainingCount() < tilesToExchange.length) {
      return {
        success: false,
        message: "Not enough tiles in bag",
        newTiles: [],
      };
    }

    const newTiles = this.tileBag.exchangeTiles(tilesToExchange);
    player.tiles = [...remainingTiles, ...newTiles];

    this.nextTurn();

    return { success: true, message: "Tiles exchanged", newTiles };
  }

  skipTurn(playerId: string): { success: boolean; message: string } {
    if (this.state.currentPlayerId !== playerId) {
      return { success: false, message: "Not your turn" };
    }

    this.nextTurn();
    return { success: true, message: "Turn skipped" };
  }

  getPlayer(playerId: string): Player | undefined {
    return this.state.players.find((p) => p.id === playerId);
  }

  isFirstMove(): boolean {
    return !this.board.hasAnyTiles();
  }

  getTileBagCount(): number {
    return this.tileBag.getRemainingCount();
  }
}
