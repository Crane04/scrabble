// src/server.ts
import express from "express";
import http from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import { Game } from "./game/Game";
import { Player, PlayWordPayload } from "./game/types";
import uuid from "uuid";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const games = new Map<string, Game>();
const socketToPlayerName = new Map<string, string>();

io.on("connection", (socket: Socket) => {
  console.log("New client connected:", socket.id);

  socket.on("createGame", (playerName: string, callback: Function) => {
    try {
      const gameId = uuid.v4().toString().split("-")[0];
      const game = new Game(gameId);
      games.set(gameId, game);

      const player = game.addPlayer(socket.id, playerName);
      socket.join(gameId);

      if (callback) {
        callback({
          success: true,
          gameId,
          player: {
            id: player.id,
            name: player.name,
          },
        });
      }

      io.to(gameId).emit("gameState", game.getState());
      // socket.emit("gameState", game.getState(socket.id));
    } catch (error) {
      console.error("Error creating game:", error);
      if (callback) {
        callback({ success: false, message: "Failed to create game" });
      }
    }
  });

  socket.on(
    "joinGame",
    (
      { gameId, playerName }: { gameId: string; playerName: string },
      callback: Function
    ) => {
      const game = games.get(gameId);
      if (!game) {
        return callback({ success: false, message: "Game not found" });
      }

      if (game.getState().players.length >= 4) {
        return callback({ success: false, message: "Game is full" });
      }

      // Check if player with same name already exists (disconnected)
      const existingDisconnected = game
        .getState()
        .players.find((p) => p.name === playerName && !p.isConnected);

      let player: Player;

      if (existingDisconnected) {
        // Reconnect!
        player = game.reconnectPlayer(existingDisconnected.id, socket.id)!;
        if (!player) {
          return callback({ success: false, message: "Reconnect failed" });
        }
        console.log(`${playerName} reconnected!`);
      } else {
        // New player
        player = game.addPlayer(socket.id, playerName);
      }

      socketToPlayerName.set(socket.id, playerName);
      socket.join(gameId);

      callback({
        success: true,
        gameId,
        player: { id: player.id, name: player.name },
        reconnected: !!existingDisconnected,
      });

      // Broadcast full state to all (with hidden tiles)
      io.to(gameId).emit("gameState", game.getState());

      if (existingDisconnected) {
        io.to(gameId).emit("playerJoined", {
          playerName,
          totalPlayers: game.getState().players.length,
          reconnected: true,
        });
      } else {
        io.to(gameId).emit("playerJoined", {
          playerId: socket.id,
          playerName,
          totalPlayers: game.getState().players.length,
        });
      }
    }
  );

  socket.on(
    "playWord",
    (
      { gameId, payload }: { gameId: string; payload: PlayWordPayload },
      callback: Function
    ) => {
      try {
        const game = games.get(gameId);
        if (!game) {
          if (callback)
            callback({ success: false, message: "Game not found", score: 0 });
          return;
        }

        const result = game.playWord(socket.id, payload);

        if (result.success) {
          io.to(gameId).emit("gameState", game.getState());
          io.to(gameId).emit("wordPlayed", {
            playerId: socket.id,
            word: payload.word.toUpperCase(),
            score: result.score,
            details: result.details,
          });
        }

        if (callback) {
          callback(result);
        }
      } catch (error) {
        console.error("Error playing word:", error);
        if (callback) {
          callback({ success: false, message: "Server error", score: 0 });
        }
      }
    }
  );

  socket.on(
    "exchangeTiles",
    (
      { gameId, tileIds }: { gameId: string; tileIds: string[] },
      callback: Function
    ) => {
      try {
        const game = games.get(gameId);
        if (!game) {
          if (callback)
            callback({
              success: false,
              message: "Game not found",
              newTiles: [],
            });
          return;
        }

        const result = game.exchangeTiles(socket.id, tileIds);
        if (result.success) {
          io.to(gameId).emit("gameState", game.getState());
        }

        if (callback) {
          callback(result);
        }
      } catch (error) {
        console.error("Error exchanging tiles:", error);
        if (callback) {
          callback({ success: false, message: "Server error", newTiles: [] });
        }
      }
    }
  );

  socket.on(
    "skipTurn",
    ({ gameId }: { gameId: string }, callback: Function) => {
      try {
        const game = games.get(gameId);
        if (!game) {
          if (callback) callback({ success: false, message: "Game not found" });
          return;
        }

        const result = game.skipTurn(socket.id);
        if (result.success) {
          io.to(gameId).emit("gameState", game.getState());
          io.to(gameId).emit("turnSkipped", { playerId: socket.id });
        }

        if (callback) {
          callback(result);
        }
      } catch (error) {
        console.error("Error skipping turn:", error);
        if (callback) {
          callback({ success: false, message: "Server error" });
        }
      }
    }
  );

  socket.on(
    "getGameState",
    ({ gameId }: { gameId: string }, callback: Function) => {
      try {
        const game = games.get(gameId);
        if (!game) {
          if (callback) callback({ success: false, message: "Game not found" });
          return;
        }

        if (callback) {
          callback({ success: true, state: game.getState() });
        }
      } catch (error) {
        console.error("Error getting game state:", error);
        if (callback) {
          callback({ success: false, message: "Server error" });
        }
      }
    }
  );

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    const playerName = socketToPlayerName.get(socket.id);

    games.forEach((game, gameId) => {
      const player = game.getPlayer(socket.id);
      if (player) {
        game.markPlayerAsDisconnected(socket.id);
        socketToPlayerName.delete(socket.id);

        io.to(gameId).emit("gameState", game.getState());
        io.to(gameId).emit("playerLeft", {
          playerId: socket.id,
          playerName,
          temporary: true, // Indicates they might come back
        });
      }
    });
  });
});

app.get("/api/games", (req, res) => {
  const gameList = Array.from(games.entries()).map(([id, game]) => ({
    id,
    players: game.getState().players.length,
    status: game.getState().gameStatus,
    created: game.getState().created,
  }));
  res.json({ success: true, games: gameList });
});

app.get("/api/game/:id", (req, res) => {
  const game = games.get(req.params.id);
  if (!game) {
    return res.status(404).json({ success: false, error: "Game not found" });
  }
  res.json({ success: true, state: game.getState() });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
