(function () {
  'use strict';

  var FILES = 'abcdefgh';
  var SPRITES = {
    white: 'Images/WhiteChecker.png',
    black: 'Images/BlackChecker.png'
  };
  var START = {
    white: ['c2', 'd2', 'e2', 'f2'],
    black: ['c7', 'd7', 'e7', 'f7']
  };
  var NEIGHBORS = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1]
  ];

  var board = document.querySelector('.board');
  if (!board) return;

  var cells = Array.prototype.slice.call(board.querySelectorAll('.cell'));
  var size = cells[0].getBoundingClientRect().width;
  var drag = null;
  var marked = [];
  var pointer = { x: 0, y: 0 };

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function boardBox() {
    var rect = cells[0].getBoundingClientRect();
    return { left: rect.left, top: rect.top, size: rect.width };
  }

  function parse(notation) {
    return { row: 8 - Number(notation[1]), col: FILES.indexOf(notation[0]) };
  }

  function cellAt(row, col) {
    return cells[row * 8 + col];
  }

  function pieceAt(row, col) {
    return board.querySelector('.piece[data-row="' + row + '"][data-col="' + col + '"]');
  }

  function moveTo(piece, row, col) {
    piece.dataset.row = row;
    piece.dataset.col = col;
    piece.style.transform = 'translate(' + col * size + 'px, ' + row * size + 'px)';
  }

  function createPiece(notation, side) {
    var pos = parse(notation);
    var piece = document.createElement('div');

    piece.className = 'piece piece--' + side;
    piece.dataset.side = side;
    piece.style.width = size + 'px';
    piece.style.height = size + 'px';

    var img = document.createElement('img');
    img.src = SPRITES[side];
    img.alt = '';
    img.draggable = false;
    piece.appendChild(img);

    moveTo(piece, pos.row, pos.col);
    board.appendChild(piece);
    return piece;
  }

  function startPieces() {
    Object.keys(START).forEach(function (side) {
      board.dataset[side + 'Eaten'] = 0;
      START[side].forEach(function (notation) {
        createPiece(notation, side);
      });
    });
  }

  function neighborsOf(piece) {
    var row = Number(piece.dataset.row);
    var col = Number(piece.dataset.col);

    return NEIGHBORS.map(function (offset) {
      return { row: row + offset[0], col: col + offset[1] };
    }).filter(function (cell) {
      return cell.row >= 0 && cell.row < 8 && cell.col >= 0 && cell.col < 8;
    });
  }

  function freeTargetsOf(piece) {
    return neighborsOf(piece).filter(function (cell) {
      return !pieceAt(cell.row, cell.col);
    });
  }

  function capturesOf(piece) {
    var row = Number(piece.dataset.row);
    var col = Number(piece.dataset.col);

    return NEIGHBORS.map(function (offset) {
      var victim = { row: row + offset[0], col: col + offset[1] };
      var landing = { row: row + offset[0] * 2, col: col + offset[1] * 2 };
      var target = pieceAt(victim.row, victim.col);

      if (landing.row < 0 || landing.row > 7 || landing.col < 0 || landing.col > 7) return null;
      if (!target) return null;
      if (pieceAt(landing.row, landing.col)) return null;

      return { row: landing.row, col: landing.col, victim: victim };
    }).filter(Boolean);
  }

  function clearMarks() {
    marked.forEach(function (mark) {
      cellAt(mark.row, mark.col).classList.remove(mark.cls);
    });
    marked = [];
  }

  function mark(row, col, cls) {
    cellAt(row, col).classList.add(cls);
    marked.push({ row: row, col: col, cls: cls });
  }

  function showMarks(piece, held) {
    clearMarks();

    if (!piece) return;

    neighborsOf(piece).forEach(function (cell) {
      mark(cell.row, cell.col, pieceAt(cell.row, cell.col) ? 'cell--blocked' : 'cell--target');
    });

    capturesOf(piece).forEach(function (cell) {
      mark(cell.row, cell.col, 'cell--capture');
    });

    if (held) mark(Number(piece.dataset.row), Number(piece.dataset.col), 'cell--held');
  }

  function isTarget(list, cell) {
    return list.some(function (item) {
      return item.row === cell.row && item.col === cell.col;
    });
  }

  function findCapture(list, cell) {
    return list.filter(function (item) {
      return item.row === cell.row && item.col === cell.col;
    })[0] || null;
  }

  function targetCell() {
    var box = boardBox();
    var rect = drag.piece.getBoundingClientRect();
    return {
      row: clamp(Math.round((rect.top - box.top) / box.size), 0, 7),
      col: clamp(Math.round((rect.left - box.left) / box.size), 0, 7)
    };
  }

  function pieceUnderPointer() {
    var under = document.elementFromPoint(pointer.x, pointer.y);
    return under && under.closest ? under.closest('.piece') : null;
  }

  function refreshMarks() {
    showMarks(pieceUnderPointer(), false);
  }

  function endDrag(cancel) {
    if (!drag) return;

    var piece = drag.piece;
    var row = drag.row;
    var col = drag.col;
    var target = targetCell();
    var capture = cancel ? null : findCapture(drag.captures, target);

    if (capture) {
      board.dataset[piece.dataset.side + 'Eaten'] = Number(board.dataset[piece.dataset.side + 'Eaten'] || 0) + 1;
      pieceAt(capture.victim.row, capture.victim.col).remove();
      row = target.row;
      col = target.col;
    } else if (!cancel && isTarget(drag.free, target)) {
      row = target.row;
      col = target.col;
    }

    piece.classList.remove('piece--dragging');
    moveTo(piece, row, col);
    drag = null;
    refreshMarks();
  }

  board.addEventListener('pointerdown', function (event) {
    if (window.RAGEBAIT_ONLINE &&
        window.RagebaitOnline &&
        !window.RagebaitOnline.canDrag(event.target.closest('.piece'))) {
      event.stopImmediatePropagation();
      event.preventDefault();
      return;
    }

    if (drag || (event.pointerType === 'mouse' && event.button !== 0)) return;

    var piece = event.target.closest('.piece');
    if (!piece) return;

    var box = boardBox();
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    drag = {
      piece: piece,
      row: Number(piece.dataset.row),
      col: Number(piece.dataset.col),
      grabX: event.clientX - box.left - Number(piece.dataset.col) * box.size,
      grabY: event.clientY - box.top - Number(piece.dataset.row) * box.size,
      free: freeTargetsOf(piece),
      captures: capturesOf(piece)
    };

    showMarks(piece, true);
    piece.classList.add('piece--dragging');
    piece.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  board.addEventListener('pointermove', function (event) {
    if (!drag) return;

    pointer.x = event.clientX;
    pointer.y = event.clientY;

    var box = boardBox();
    var x = clamp(event.clientX - box.left - drag.grabX, 0, 7 * box.size);
    var y = clamp(event.clientY - box.top - drag.grabY, 0, 7 * box.size);

    drag.piece.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
  });

  board.addEventListener('pointerup', function () {
    endDrag(false);
  });

  board.addEventListener('pointercancel', function () {
    endDrag(true);
  });

  board.addEventListener('pointerover', function (event) {
    if (drag) return;
    showMarks(event.target.closest('.piece'), false);
  });

  board.addEventListener('pointerleave', function () {
    if (!drag) clearMarks();
  });

  /* В онлайн-режиме доску строит js/online.js по кадрам сервера. */
  window.RagebaitBoard = {
    board: board,
    cells: cells,
    FILES: FILES,
    parse: parse,
    cellAt: cellAt,
    pieceAt: pieceAt,
    moveTo: moveTo,
    createPiece: createPiece,
    clearMarks: clearMarks,
    showMarks: showMarks,
    startPieces: startPieces
  };

  if (!window.RAGEBAIT_ONLINE) {
    startPieces();
  }
})();
