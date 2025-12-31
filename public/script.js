const socket = io();
let currentGameId = null;
let currentPlayer = null;
let currentGameState = null;
let selectedTiles = new Set();
let currentPlacement = {
  tiles: [],
  direction: null,
  startPos: null,
};
let draggedTile = null;
let turnTimer = null;
let turnEndTime = 0;

window.addEventListener("load", () => {
  const savedName = localStorage.getItem("scrabblePlayerName");
  if (savedName) {
    document.getElementById("playerName").value = savedName;
  }
});

socket.on("connect", () => {
  addMessage("Connected to game server", "success");
});

socket.on("disconnect", () => {
  addMessage("Disconnected from server", "error");
});

socket.on("gameState", (state) => {
  console.log("Game state received:", state);
  currentGameState = state;
  updateGameState(state);
});

socket.on("wordPlayed", (data) => {
  if (data.details) {
    let message = `${getPlayerName(data.playerId)} played "${
      data.details.mainWord
    }" for ${data.score} points`;
    if (
      data.details.additionalWords &&
      data.details.additionalWords.length > 0
    ) {
      message += ` (Main: ${data.details.mainScore}`;
      data.details.additionalWords.forEach((wordInfo) => {
        message += ` + ${wordInfo.word}: ${wordInfo.score}`;
      });
      message += ")";
    }
    if (data.details.bingo) {
      message += " 🎯 BINGO!";
    }
    addMessage(message, "success");
  } else {
    addMessage(
      `${getPlayerName(data.playerId)} played a word for ${data.score} points`,
      "success"
    );
  }
});

socket.on("turnSkipped", (data) => {
  addMessage(`${getPlayerName(data.playerId)} skipped their turn`, "info");
});

socket.on("playerJoined", (data) => {
  addMessage(
    `${data.playerName} joined the game (${data.totalPlayers}/4 players)`,
    "info"
  );
});

socket.on("playerLeft", (data) => {
  addMessage(`${getPlayerName(data.playerId)} left the game`, "info");
});

function createGame() {
  const playerName = document.getElementById("playerName").value.trim();
  if (!playerName) {
    alert("Please enter your name");
    return;
  }
  socket.emit("createGame", playerName, (response) => {
    if (response.success) {
      currentGameId = response.gameId;
      currentPlayer = response.player;
      document.getElementById("setup").style.display = "none";
      document.getElementById("game").style.display = "flex";
      document.getElementById("displayGameId").textContent = response.gameId;
      addMessage(
        `Game created! Share this ID with friends: ${response.gameId}`,
        "success"
      );
    } else {
      alert("Failed to create game: " + response.message);
    }
  });
}

function showJoinForm() {
  document.getElementById("joinForm").style.display = "block";
}

function joinGame() {
  const playerName = document.getElementById("playerName").value.trim();
  const gameId = document.getElementById("gameId").value.trim();
  if (!playerName || !gameId) {
    alert("Please enter your name and game ID");
    return;
  }
  localStorage.setItem("scrabblePlayerName", playerName);
  socket.emit("joinGame", { gameId, playerName }, (response) => {
    if (response.success) {
      currentGameId = response.gameId;
      currentPlayer = response.player;

      document.getElementById("setup").style.display = "none";
      document.getElementById("game").style.display = "flex";
      document.getElementById("displayGameId").textContent = response.gameId;

      if (response.reconnected) {
        addMessage(
          `Welcome back, ${playerName}! Your game has resumed.`,
          "success"
        );
      } else {
        addMessage(`Joined game as ${playerName}`, "success");
      }
    } else {
      alert("Failed to join game: " + response.message);
    }
  });
}

function updateGameState(state) {
  renderBoard(state.board);
  updatePlayersList(state.players, state.currentPlayerId);
  updateGameInfo(state);
  updatePlayerTiles(state);
  updateTurnTimer(state.turnStartTime);
}

function renderBoard(board) {
  const boardElement = document.getElementById("board");
  boardElement.innerHTML = "";

  board.forEach((row, rowIndex) => {
    row.forEach((cell, colIndex) => {
      const cellDiv = document.createElement("div");
      cellDiv.className = `cell ${
        cell.multiplier !== "NONE" ? "premium-" + cell.multiplier : ""
      } ${cell.letter ? "has-letter" : ""}`;
      cellDiv.dataset.row = rowIndex;
      cellDiv.dataset.col = colIndex;

      if (cell.letter) {
        const tileDiv = document.createElement("div");
        tileDiv.className = "tile";
        tileDiv.innerHTML = `
                <div class="tile-letter">${cell.letter}</div>
                <div class="tile-value">${cell.tile?.value || 0}</div>
              `;
        cellDiv.appendChild(tileDiv);
      } else if (rowIndex === 7 && colIndex === 7) {
        cellDiv.innerHTML = '<div class="center-star">★</div>';
      }

      cellDiv.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (draggedTile && !cell.letter) {
          cellDiv.classList.add("drop-target");
        }
      });

      cellDiv.addEventListener("dragleave", () => {
        cellDiv.classList.remove("drop-target");
      });

      cellDiv.addEventListener("drop", (e) => {
        e.preventDefault();
        cellDiv.classList.remove("drop-target");
        if (draggedTile && !cell.letter) {
          placeTileOnBoard(rowIndex, colIndex, draggedTile);
        }
      });

      boardElement.appendChild(cellDiv);
    });
  });

  updateBoardPreview();
}

function placeTileOnBoard(row, col, tile) {
  const existingIndex = currentPlacement.tiles.findIndex(
    (t) => t.tile.id === tile.id
  );
  if (existingIndex !== -1) {
    currentPlacement.tiles[existingIndex] = { row, col, tile };
  } else {
    currentPlacement.tiles.push({ row, col, tile });
    hideTileInRack(tile.id);
  }
  updatePlacementInfo();
  updateBoardPreview();
}

function hideTileInRack(tileId) {
  const tileElement = document.querySelector(
    `.player-tile[data-tile-id="${tileId}"]`
  );
  if (tileElement) tileElement.style.display = "none";
}

function showTileInRack(tileId) {
  const tileElement = document.querySelector(
    `.player-tile[data-tile-id="${tileId}"]`
  );
  if (tileElement) tileElement.style.display = "block";
}

function updatePlacementInfo() {
  const placementInfo = document.getElementById("placementInfo");
  const playButton = document.getElementById("playButton");
  const cancelButton = document.getElementById("cancelButton");

  if (currentPlacement.tiles.length === 0) {
    placementInfo.innerHTML = "Drag tiles from your rack to the board";
    playButton.disabled = true;
    cancelButton.disabled = true;
  } else {
    const word = constructWordFromPlacement();
    const { direction, startPos } = calculatePlacementDirection();

    playButton.disabled = false;
    cancelButton.disabled = false;
  }
}

function constructWordFromPlacement() {
  if (currentPlacement.tiles.length === 0) return "";
  const { direction } = calculatePlacementDirection();
  const sortedTiles = [...currentPlacement.tiles].sort((a, b) => {
    if (direction === "horizontal") return a.col - b.col;
    return a.row - b.row;
  });
  return sortedTiles
    .map((t) => (t.tile.letter === " " ? "?" : t.tile.letter))
    .join("");
}

function updateBoardPreview() {
  document.querySelectorAll(".temp-tile").forEach((tile) => tile.remove());
  currentPlacement.tiles.forEach(({ row, col, tile }) => {
    const cell = document.querySelector(
      `.cell[data-row="${row}"][data-col="${col}"]`
    );
    if (cell && !cell.querySelector(".tile")) {
      const tileDiv = document.createElement("div");
      tileDiv.className = "tile temp-tile";
      tileDiv.innerHTML = `
              <div class="tile-letter">${
                tile.letter === " " ? "?" : tile.letter
              }</div>
              <div class="tile-value">${tile.value}</div>
            `;
      tileDiv.draggable = true;
      tileDiv.addEventListener("dragstart", (e) => {
        draggedTile = tile;
        tileDiv.classList.add("dragging");
      });
      tileDiv.addEventListener("dragend", () => {
        tileDiv.classList.remove("dragging");
        draggedTile = null;
      });
      tileDiv.addEventListener("dblclick", () => {
        removeTileFromPlacement(tile.id);
      });
      cell.appendChild(tileDiv);
    }
  });
}

function removeTileFromPlacement(tileId) {
  const index = currentPlacement.tiles.findIndex((t) => t.tile.id === tileId);
  if (index !== -1) {
    showTileInRack(tileId);
    currentPlacement.tiles.splice(index, 1);
    if (currentPlacement.tiles.length < 2) {
      currentPlacement.direction = null;
      currentPlacement.startPos = null;
    }
    updatePlacementInfo();
    updateBoardPreview();
  }
}

function confirmPlacement() {
  if (currentPlacement.tiles.length === 0) {
    addMessage("No tiles placed on board", "error");
    return;
  }
  const word = constructWordFromPlacement();
  const { direction, startPos } = calculatePlacementDirection();
  if (!direction || !startPos) {
    addMessage("Could not determine word direction", "error");
    return;
  }
  socket.emit(
    "playWord",
    {
      gameId: currentGameId,
      payload: {
        word: word.toUpperCase(),
        row: startPos.row,
        col: startPos.col,
        direction,
      },
    },
    (response) => {
      if (response.success) {
        let message = `Word played successfully for ${response.score} points!`;
        if (response.details) {
          if (
            response.details.additionalWords &&
            response.details.additionalWords.length > 0
          ) {
            message += ` (Main: ${response.details.mainScore}`;
            response.details.additionalWords.forEach((wordInfo) => {
              message += ` + ${wordInfo.word}: ${wordInfo.score}`;
            });
            message += ")";
          }
          if (response.details.bingo) message += " 🎯 BINGO!";
        }
        addMessage(message, "success");
        currentPlacement = { tiles: [], direction: null, startPos: null };
        updatePlacementInfo();
        updateBoardPreview();
      } else {
        addMessage(`Failed: ${response.message}`, "error");
        if (response.returnedTiles) {
          response.returnedTiles.forEach((tile) => showTileInRack(tile.id));
          currentPlacement.tiles = currentPlacement.tiles.filter(
            (placedTile) =>
              !response.returnedTiles.some((rt) => rt.id === placedTile.tile.id)
          );
          updatePlacementInfo();
          updateBoardPreview();
        }
      }
    }
  );
}

function calculatePlacementDirection() {
  if (currentPlacement.tiles.length === 0)
    return { direction: null, startPos: null };
  if (currentPlacement.tiles.length === 1) {
    const tile = currentPlacement.tiles[0];
    return {
      direction: "horizontal",
      startPos: { row: tile.row, col: tile.col },
    };
  }
  const rows = currentPlacement.tiles.map((t) => t.row);
  const cols = currentPlacement.tiles.map((t) => t.col);
  const allSameRow = rows.every((r) => r === rows[0]);
  const allSameCol = cols.every((c) => c === cols[0]);
  if (allSameRow && !allSameCol) {
    const sorted = [...currentPlacement.tiles].sort((a, b) => a.col - b.col);
    return {
      direction: "horizontal",
      startPos: { row: sorted[0].row, col: sorted[0].col },
    };
  } else if (allSameCol && !allSameRow) {
    const sorted = [...currentPlacement.tiles].sort((a, b) => a.row - b.row);
    return {
      direction: "vertical",
      startPos: { row: sorted[0].row, col: sorted[0].col },
    };
  }
  return { direction: null, startPos: null };
}

function cancelPlacement() {
  currentPlacement.tiles.forEach(({ tile }) => showTileInRack(tile.id));
  currentPlacement = { tiles: [], direction: null, startPos: null };
  updatePlacementInfo();
  updateBoardPreview();
}

function skipTurn() {
  socket.emit("skipTurn", { gameId: currentGameId }, (response) => {
    if (response.success) addMessage("Turn skipped", "info");
    else addMessage(`Failed: ${response.message}`, "error");
  });
}

function exchangeSelectedTiles() {
  if (selectedTiles.size === 0) {
    addMessage("Please select tiles to exchange (Ctrl+Click)", "error");
    return;
  }
  socket.emit(
    "exchangeTiles",
    { gameId: currentGameId, tileIds: Array.from(selectedTiles) },
    (response) => {
      if (response.success) {
        addMessage("Tiles exchanged successfully", "success");
        selectedTiles.clear();
        updateSelectedCount();
      } else {
        addMessage(`Failed: ${response.message}`, "error");
      }
    }
  );
}

function updatePlayersList(players, currentPlayerId) {
  const playersElement = document.getElementById("players");
  playersElement.innerHTML = "";
  players.forEach((player) => {
    const playerDiv = document.createElement("div");
    playerDiv.className = `player-card ${
      player.id === currentPlayer?.id ? "current" : ""
    } ${player.id === currentPlayerId ? "current-turn" : ""}`;
    playerDiv.innerHTML = `
            <div class="player-name">${player.name} ${
      player.id === currentPlayer?.id ? "(You)" : ""
    }</div>
            <div class="player-score">${player.score} pts</div>
            <div class="player-status">${
              player.id === currentPlayerId ? "🎯 Playing" : "Waiting"
            } • ${player.tiles?.length || 0} tiles</div>
          `;
    playersElement.appendChild(playerDiv);
  });
}

function updateGameInfo(state) {
  const currentPlayerData = state.players.find(
    (p) => p.id === state.currentPlayerId
  );
  document.getElementById("currentTurn").textContent = currentPlayerData
    ? `${currentPlayerData.name}'s turn`
    : "None";
  const myPlayer = state.players.find((p) => p.id === socket.id);
  //   if (myPlayer)
  //     document.getElementById("playerScore").textContent = myPlayer.score;
}

function updatePlayerTiles(state) {
  const myPlayer = state.players.find((p) => p.id === socket.id);
  updatePlayerTilesDisplay(myPlayer?.tiles || []);
}

function updatePlayerTilesDisplay(tiles) {
  const tilesContainer = document.getElementById("playerTiles");
  tilesContainer.innerHTML = "";
  if (!tiles || tiles.length === 0) {
    tilesContainer.innerHTML =
      '<div style="padding: 10px; color: #71767b;">No tiles available</div>';
    return;
  }
  tiles.forEach((tile) => {
    const tileElement = document.createElement("div");
    tileElement.className = "player-tile draggable";
    if (selectedTiles.has(tile.id)) tileElement.classList.add("selected");
    tileElement.dataset.tileId = tile.id;
    tileElement.setAttribute("draggable", "true");
    tileElement.innerHTML = `
            <div class="tile">
              <div class="tile-letter">${
                tile.letter === " " ? "?" : tile.letter
              }</div>
              <div class="tile-value">${tile.value || 0}</div>
            </div>
          `;
    tileElement.addEventListener("dragstart", (e) => {
      if (currentGameState && currentGameState.currentPlayerId === socket.id) {
        draggedTile = tile;
        tileElement.classList.add("dragging");
        e.dataTransfer.setData("text/plain", tile.id);
        e.dataTransfer.effectAllowed = "move";
        setTimeout(() => (tileElement.style.opacity = "0.4"), 0);
      } else {
        e.preventDefault();
        addMessage("Wait for your turn to play!", "error");
      }
    });
    tileElement.addEventListener("dragend", () => {
      tileElement.classList.remove("dragging");
      tileElement.style.opacity = "1";
      draggedTile = null;
    });
    tileElement.addEventListener("click", (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        if (selectedTiles.has(tile.id)) {
          selectedTiles.delete(tile.id);
          tileElement.classList.remove("selected");
        } else {
          selectedTiles.add(tile.id);
          tileElement.classList.add("selected");
        }
        updateSelectedCount();
      }
    });
    // Touch support for mobile
    tileElement.addEventListener(
      "touchstart",
      (e) => {
        if (
          currentGameState &&
          currentGameState.currentPlayerId === socket.id
        ) {
          e.preventDefault();
          draggedTile = tile;
          tileElement.classList.add("dragging");
        } else {
          addMessage("Wait for your turn to play!", "error");
        }
      },
      { passive: false }
    );

    tileElement.addEventListener(
      "touchmove",
      (e) => {
        if (draggedTile) {
          e.preventDefault();
          const touch = e.touches[0];
          tileElement.style.position = "fixed";
          tileElement.style.left = touch.clientX - 26 + "px";
          tileElement.style.top = touch.clientY - 26 + "px";
          tileElement.style.zIndex = "1000";
          tileElement.style.pointerEvents = "none";
        }
      },
      { passive: false }
    );

    tileElement.addEventListener("touchend", (e) => {
      if (draggedTile) {
        const touch = e.changedTouches[0];
        const cell = document.elementFromPoint(touch.clientX, touch.clientY);
        const boardCell = cell?.closest(".cell");
        if (boardCell && !boardCell.querySelector(".tile")) {
          const row = parseInt(boardCell.dataset.row);
          const col = parseInt(boardCell.dataset.col);
          placeTileOnBoard(row, col, draggedTile);
        }
        // Reset tile
        tileElement.style.position = "";
        tileElement.style.left = "";
        tileElement.style.top = "";
        tileElement.style.zIndex = "";
        tileElement.style.pointerEvents = "";
        tileElement.classList.remove("dragging");
        draggedTile = null;
      }
    });
    tilesContainer.appendChild(tileElement);
  });
  updateSelectedCount();
}

function updateSelectedCount() {
  //   document.getElementById(
  //     "selectedCount"
  //   ).textContent = `${selectedTiles.size} tiles selected (Ctrl+Click)`;
}

function updateTurnTimer(turnStartTime) {
  if (turnTimer) clearInterval(turnTimer);
  turnEndTime = turnStartTime + 120000;
  turnTimer = setInterval(() => {
    const remaining = Math.max(0, turnEndTime - Date.now());
    const percentage = (remaining / 120000) * 100;
    document.getElementById("timerBar").style.width = percentage + "%";
    if (remaining === 0) clearInterval(turnTimer);
  }, 1000);
}

function getPlayerName(playerId) {
  if (!currentGameState || !currentGameState.players) return "Player";
  const player = currentGameState.players.find((p) => p.id === playerId);
  return player
    ? player.id === currentPlayer?.id
      ? "You"
      : player.name
    : "Player";
}

function addMessage(text, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  // Remove any existing toast (only one at a time)
  const existing = container.querySelector(".toast");
  if (existing) {
    existing.remove();
  }

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = text;

  container.appendChild(toast);

  // Trigger show animation
  requestAnimationFrame(() => toast.classList.add("show"));

  // Auto remove after 3 seconds
  setTimeout(() => {
    toast.classList.remove("show");
    toast.addEventListener("transitionend", () => toast.remove());
  }, 3000);
}

document.addEventListener("dragover", (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = "move";
});
document.addEventListener("drop", (e) => e.preventDefault());
